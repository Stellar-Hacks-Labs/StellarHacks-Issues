# Passkey wallets for participants

Open decision 1 in the PRD asked whether a participant without a Stellar wallet
should get a self-built WebAuthn smart account or one created with the existing
Stellar passkey kit.

## What was compared

**`passkey-kit` (stellar/passkey-kit).** A Foundation SDK around a smart-wallet
contract, a browser ceremony and a relayer. It already knows how to deploy,
sign and sponsor. It also requires `@stellar/stellar-sdk` 16, while this
frontend is on 17; its README still says the contract, the SDKs and the relayer
have had no third party audit; and a working deployment wants an external
relayer this project does not run. Decision 23 refused it for those reasons
when the only participant calls were three.

**A self-built WebAuthn account.** One contract in this repository,
`passkey-account`, whose `__check_auth` accepts a WebAuthn assertion from a
single stored secp256r1 key. The frontend creates the passkey, a testnet
sponsor deploys the account and pays later fees, and linking still goes through
`wallet_challenges`. The surface is small because the product only needs a
participant to apply, form a team, submit, vote and receive a prize.

## Decision

Build the account here.

The kit would have saved writing `__check_auth`, and that is a real saving.
Against it: an SDK major version this app cannot take, an unaudited relayer in
the path of prize money, and a general wallet where a participant needs one
signer. A contract whose source is in this repository can be rebuilt and
checked the same way the hackathon contracts already are.

## What this does not do

Organizers and judges still bring a classic wallet. Recovery is the passkey
manager that created the credential, plus the existing path for adding an
external wallet later. The sponsor key lives only on the server.
