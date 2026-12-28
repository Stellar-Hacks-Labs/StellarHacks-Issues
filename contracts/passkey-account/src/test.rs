//! What `__check_auth` must refuse, and the one assertion it must accept.
//!
//! A pass that accepts the wrong ceremony is a wallet anybody can spend from.
//! A fail that rejects a real assertion is a participant who cannot enter.
//! Both are checked here against signatures produced the way an authenticator
//! produces them, not against a mock that always says yes.

extern crate std;

use p256::ecdsa::{signature::hazmat::PrehashSigner, Signature, SigningKey};
use sha2::{Digest, Sha256};
use soroban_sdk::{Address, Bytes, BytesN, Env};

use crate::{webauthn, Error, PasskeyAccount, PasskeyAccountClient, PasskeySignature};

const RP_ID: &[u8] = b"localhost";

struct Key {
    signing: SigningKey,
    public: [u8; 65],
}

fn key() -> Key {
    let signing = SigningKey::from_slice(&[7u8; 32]).expect("a fixed seed is a valid scalar");
    let encoded = signing.verifying_key().to_encoded_point(false);
    let mut public = [0u8; 65];
    public.copy_from_slice(encoded.as_bytes());

    Key { signing, public }
}

fn sha256(bytes: &[u8]) -> [u8; 32] {
    Sha256::digest(bytes).into()
}

fn base64url(bytes: &[u8]) -> std::string::String {
    const ALPHABET: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let mut out = std::string::String::new();
    let mut index = 0;

    while index < bytes.len() {
        let b0 = bytes[index] as u32;
        let b1 = if index + 1 < bytes.len() {
            bytes[index + 1] as u32
        } else {
            0
        };
        let b2 = if index + 2 < bytes.len() {
            bytes[index + 2] as u32
        } else {
            0
        };
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(ALPHABET[((n >> 18) & 63) as usize] as char);
        out.push(ALPHABET[((n >> 12) & 63) as usize] as char);
        if index + 1 < bytes.len() {
            out.push(ALPHABET[((n >> 6) & 63) as usize] as char);
        }
        if index + 2 < bytes.len() {
            out.push(ALPHABET[(n & 63) as usize] as char);
        }
        index += 3;
    }

    out
}

fn assertion(
    env: &Env,
    key: &Key,
    payload: &[u8; 32],
    ceremony: &str,
    flags: u8,
) -> PasskeySignature {
    let client = std::format!(
        "{{\"type\":\"{ceremony}\",\"challenge\":\"{}\",\"origin\":\"http://localhost\"}}",
        base64url(payload)
    );
    let client_bytes = client.as_bytes();

    let mut authenticator = [0u8; 37];
    authenticator[..32].copy_from_slice(&sha256(RP_ID));
    authenticator[32] = flags;

    let mut signed = authenticator.to_vec();
    signed.extend_from_slice(&sha256(client_bytes));
    let digest = sha256(&signed);

    let signature: Signature = key
        .signing
        .sign_prehash(&digest)
        .expect("a 32 byte digest is a valid prehash");
    /* Soroban refuses a high-S signature, which is the same scalar written the
    other way up. Authenticators are not required to produce the low form. */
    let signature = signature.normalize_s().unwrap_or(signature);
    let raw = signature.to_bytes();
    let mut compact = [0u8; 64];
    compact.copy_from_slice(&raw);

    PasskeySignature {
        authenticator_data: Bytes::from_slice(env, &authenticator),
        client_data_json: Bytes::from_slice(env, client_bytes),
        signature: BytesN::from_array(env, &compact),
    }
}

fn deploy(env: &Env, key: &Key) -> PasskeyAccountClient<'static> {
    env.mock_all_auths();
    let rp = BytesN::from_array(env, &sha256(RP_ID));
    let public = BytesN::from_array(env, &key.public);
    let id = env.register(PasskeyAccount, (public, rp));

    PasskeyAccountClient::new(env, &id)
}

fn check(
    env: &Env,
    client: &PasskeyAccountClient,
    payload: &[u8; 32],
    signature: PasskeySignature,
) -> Result<(), Error> {
    let public = client.public_key();
    let rp = BytesN::from_array(env, &sha256(RP_ID));
    let payload = BytesN::from_array(env, payload);

    env.as_contract(&client.address, || {
        webauthn::verify(env, &public, &rp, &payload, &signature)
    })
}

#[test]
fn a_real_assertion_over_the_payload_is_accepted() {
    let env = Env::default();
    let key = key();
    let client = deploy(&env, &key);
    let payload = [9u8; 32];
    let signature = assertion(&env, &key, &payload, "webauthn.get", 0x01);

    assert_eq!(check(&env, &client, &payload, signature), Ok(()));
}

#[test]
fn a_registration_ceremony_cannot_authorize_a_call() {
    let env = Env::default();
    let key = key();
    let client = deploy(&env, &key);
    let payload = [9u8; 32];
    let signature = assertion(&env, &key, &payload, "webauthn.create", 0x01);

    assert_eq!(
        check(&env, &client, &payload, signature),
        Err(Error::BadAssertion)
    );
}

#[test]
fn an_assertion_over_a_different_payload_is_refused() {
    let env = Env::default();
    let key = key();
    let client = deploy(&env, &key);
    let signature = assertion(&env, &key, &[1u8; 32], "webauthn.get", 0x01);

    assert_eq!(
        check(&env, &client, &[2u8; 32], signature),
        Err(Error::ChallengeMismatch)
    );
}

#[test]
fn an_assertion_without_user_presence_is_refused() {
    let env = Env::default();
    let key = key();
    let client = deploy(&env, &key);
    let payload = [9u8; 32];
    let signature = assertion(&env, &key, &payload, "webauthn.get", 0x00);

    assert_eq!(
        check(&env, &client, &payload, signature),
        Err(Error::UserNotPresent)
    );
}

#[test]
fn the_stored_public_key_is_the_one_the_constructor_was_given() {
    let env = Env::default();
    let key = key();
    let client = deploy(&env, &key);

    assert_eq!(client.public_key().to_array(), key.public);
}

/// The same `require_auth` a hackathon uses, so the account can stand in as
/// an applicant once authorization is granted.
#[test]
fn a_call_that_asks_this_account_to_authorize_can_name_it() {
    let env = Env::default();
    let key = key();
    env.mock_all_auths();
    let rp = BytesN::from_array(&env, &sha256(RP_ID));
    let public = BytesN::from_array(&env, &key.public);
    let account = env.register(PasskeyAccount, (public, rp));

    let gate = env.register(Gate, ());
    GateClient::new(&env, &gate).enter(&account);
}

#[soroban_sdk::contract]
struct Gate;

#[soroban_sdk::contractimpl]
impl Gate {
    pub fn enter(account: Address) {
        account.require_auth();
    }
}

#[test]
fn challenge_bytes_are_read_out_of_the_client_data() {
    let env = Env::default();
    let json = Bytes::from_slice(
        &env,
        br#"{"type":"webauthn.get","challenge":"abc123","origin":"http://localhost"}"#,
    );

    assert_eq!(
        webauthn::challenge_of(&json).unwrap(),
        Bytes::from_slice(&env, b"abc123")
    );
}
