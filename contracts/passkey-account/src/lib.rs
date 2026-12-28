#![no_std]

//! A participant wallet whose only key is a passkey.
//!
//! The account is a contract rather than a Stellar keypair because a passkey
//! never leaves the authenticator and never produces an Ed25519 signature.
//! `__check_auth` is what turns a WebAuthn assertion into the authorization
//! Soroban already knows how to ask for. Nothing here holds prize money; it
//! only decides whether this address agreed to a call.

mod webauthn;

use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contracterror, contractimpl, contracttype,
    crypto::Hash,
    BytesN, Env, Vec,
};

pub use webauthn::PasskeySignature;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// The stored key is not an uncompressed secp256r1 point.
    BadPublicKey = 1,
    /// The assertion is not a WebAuthn get for this relying party.
    BadAssertion = 2,
    /// The authenticator did not set the user-present flag.
    UserNotPresent = 3,
    /// The challenge is not the payload this authorization asked to sign.
    ChallengeMismatch = 4,
}

#[contracttype]
enum DataKey {
    PublicKey,
    RpIdHash,
}

#[contract]
pub struct PasskeyAccount;

#[contractimpl]
impl PasskeyAccount {
    /// Bind this address to one passkey and one relying party, once.
    ///
    /// The public key is the uncompressed P-256 point the authenticator
    /// returned at registration. The relying party hash is SHA-256 of the
    /// site's domain, which is what a later assertion has to name or it was
    /// made for somebody else's page.
    pub fn __constructor(env: Env, public_key: BytesN<65>, rp_id_hash: BytesN<32>) {
        if public_key.get(0) != Some(0x04) {
            panic!("public key must be an uncompressed secp256r1 point");
        }

        env.storage()
            .instance()
            .set(&DataKey::PublicKey, &public_key);
        env.storage()
            .instance()
            .set(&DataKey::RpIdHash, &rp_id_hash);
    }

    /// The key this account checks assertions against.
    ///
    /// Linking a profile to this address reads it, so the server can refuse a
    /// signature that did not come from the passkey the chain already named.
    pub fn public_key(env: Env) -> BytesN<65> {
        env.storage()
            .instance()
            .get(&DataKey::PublicKey)
            .expect("account is missing its public key")
    }
}

#[contractimpl]
impl CustomAccountInterface for PasskeyAccount {
    type Signature = PasskeySignature;
    type Error = Error;

    fn __check_auth(
        env: Env,
        signature_payload: Hash<32>,
        signatures: PasskeySignature,
        _auth_contexts: Vec<Context>,
    ) -> Result<(), Error> {
        let public_key: BytesN<65> = env
            .storage()
            .instance()
            .get(&DataKey::PublicKey)
            .ok_or(Error::BadPublicKey)?;
        let rp_id_hash: BytesN<32> = env
            .storage()
            .instance()
            .get(&DataKey::RpIdHash)
            .ok_or(Error::BadAssertion)?;

        webauthn::verify(
            &env,
            &public_key,
            &rp_id_hash,
            &signature_payload.to_bytes(),
            &signatures,
        )
    }
}

#[cfg(test)]
mod test;
