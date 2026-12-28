//! Checking a WebAuthn assertion against a stored passkey.
//!
//! Authenticators do not sign the Soroban payload. They sign
//! `authenticatorData || SHA-256(clientDataJSON)`, and the payload is only
//! named inside that JSON as a challenge. Skipping either half would accept a
//! signature over some other ceremony, which is the whole of the check.

use soroban_sdk::{contracttype, Bytes, BytesN, Env};

use crate::Error;

/// What `__check_auth` is handed: the three fields a browser produces.
#[contracttype]
#[derive(Clone)]
pub struct PasskeySignature {
    pub authenticator_data: Bytes,
    pub client_data_json: Bytes,
    pub signature: BytesN<64>,
}

const FLAG_USER_PRESENT: u8 = 0x01;

pub fn verify(
    env: &Env,
    public_key: &BytesN<65>,
    rp_id_hash: &BytesN<32>,
    payload: &BytesN<32>,
    signature: &PasskeySignature,
) -> Result<(), Error> {
    let auth_data = &signature.authenticator_data;

    if auth_data.len() < 37 {
        return Err(Error::BadAssertion);
    }

    if !starts_with(auth_data, rp_id_hash) {
        return Err(Error::BadAssertion);
    }

    let flags = auth_data.get(32).ok_or(Error::BadAssertion)?;
    if flags & FLAG_USER_PRESENT == 0 {
        return Err(Error::UserNotPresent);
    }

    if !type_is_get(&signature.client_data_json) {
        return Err(Error::BadAssertion);
    }

    if !challenge_matches(&signature.client_data_json, payload) {
        return Err(Error::ChallengeMismatch);
    }

    let client_hash = env.crypto().sha256(&signature.client_data_json);
    let mut signed = auth_data.clone();
    signed.append(&Bytes::from_array(env, &client_hash.to_array()));
    let digest = env.crypto().sha256(&signed);

    env.crypto()
        .secp256r1_verify(public_key, &digest, &signature.signature);

    Ok(())
}

fn starts_with(data: &Bytes, prefix: &BytesN<32>) -> bool {
    let expected = prefix.to_array();

    for (index, byte) in expected.iter().enumerate() {
        if data.get(index as u32) != Some(*byte) {
            return false;
        }
    }

    true
}

/// `"type":"webauthn.get"` somewhere in the JSON, with the quotes intact.
///
/// A registration ceremony produces `webauthn.create`. Accepting that here
/// would let a signature collected while creating a wallet authorize a later
/// call.
fn type_is_get(json: &Bytes) -> bool {
    contains(json, b"\"type\":\"webauthn.get\"")
}

fn challenge_matches(json: &Bytes, payload: &BytesN<32>) -> bool {
    let Some(found) = challenge_of(json) else {
        return false;
    };

    let encoded = base64url_32(payload);
    if found.len() != encoded.len() {
        /* Browsers omit padding. A challenge that kept it is still the same
        bytes, so trailing `=` is ignored rather than treated as a mismatch. */
        return strip_padding(&found) == encoded;
    }

    found == encoded
}

pub fn challenge_of(json: &Bytes) -> Option<Bytes> {
    let needle = b"\"challenge\":\"";
    let start = find(json, needle)? + needle.len() as u32;
    let mut end = start;

    while end < json.len() {
        if json.get(end) == Some(b'"') {
            let mut out = Bytes::new(json.env());
            for index in start..end {
                out.push_back(json.get(index)?);
            }
            return Some(out);
        }
        end += 1;
    }

    None
}

fn strip_padding(value: &Bytes) -> Bytes {
    let mut end = value.len();
    while end > 0 && value.get(end - 1) == Some(b'=') {
        end -= 1;
    }

    let mut out = Bytes::new(value.env());
    for index in 0..end {
        if let Some(byte) = value.get(index) {
            out.push_back(byte);
        }
    }
    out
}

fn contains(haystack: &Bytes, needle: &[u8]) -> bool {
    find(haystack, needle).is_some()
}

fn find(haystack: &Bytes, needle: &[u8]) -> Option<u32> {
    if needle.is_empty() || haystack.len() < needle.len() as u32 {
        return None;
    }

    let last = haystack.len() - needle.len() as u32;
    'outer: for start in 0..=last {
        for (offset, expected) in needle.iter().enumerate() {
            if haystack.get(start + offset as u32) != Some(*expected) {
                continue 'outer;
            }
        }
        return Some(start);
    }

    None
}

/// Unpadded base64url of exactly thirty two bytes, which is what WebAuthn
/// writes a challenge as.
fn base64url_32(payload: &BytesN<32>) -> Bytes {
    const ALPHABET: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

    let bytes = payload.to_array();
    let env = payload.env();
    let mut out = Bytes::new(env);
    let mut index = 0;

    while index + 3 <= 32 {
        let n = ((bytes[index] as u32) << 16)
            | ((bytes[index + 1] as u32) << 8)
            | (bytes[index + 2] as u32);
        out.push_back(ALPHABET[((n >> 18) & 63) as usize]);
        out.push_back(ALPHABET[((n >> 12) & 63) as usize]);
        out.push_back(ALPHABET[((n >> 6) & 63) as usize]);
        out.push_back(ALPHABET[(n & 63) as usize]);
        index += 3;
    }

    /* Two bytes left, which encode as three characters with no padding. */
    let n = ((bytes[30] as u32) << 16) | ((bytes[31] as u32) << 8);
    out.push_back(ALPHABET[((n >> 18) & 63) as usize]);
    out.push_back(ALPHABET[((n >> 12) & 63) as usize]);
    out.push_back(ALPHABET[((n >> 6) & 63) as usize]);

    out
}
