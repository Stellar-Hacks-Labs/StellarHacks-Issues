//! Delegated community voting: one hop, frozen at the snapshot.

use soroban_sdk::testutils::{Address as _, Ledger};
use soroban_sdk::{symbol_short, vec, Address, BytesN, Env, String, Vec};

use crate::ballot::VoteChoice;
use crate::constitution::JudgingMode;
use crate::errors::Error;
use crate::hashing::ballot_leaf;
use crate::merkle;
use crate::test::Fixture;

struct Delegated {
    fixture: Fixture,
    first: u32,
    second: u32,
    captains: Vec<Address>,
    voters: Vec<Address>,
}

impl Delegated {
    fn open() -> Delegated {
        let fixture = Fixture::funded_and_open();
        let schedule = fixture.client.state().schedule;
        fixture
            .env
            .ledger()
            .set_timestamp(schedule.registration_opens_at + 3_600);

        let (first, captain_a) = Self::enter(&fixture, 1);
        let (second, captain_b) = Self::enter(&fixture, 2);

        let mut voters = Vec::new(&fixture.env);
        for _ in 0..3 {
            voters.push_back(Self::approve(&fixture));
        }

        let mut captains = Vec::new(&fixture.env);
        captains.push_back(captain_a);
        captains.push_back(captain_b);

        fixture
            .env
            .ledger()
            .set_timestamp(schedule.submission_closes_at + 1);
        fixture.client.advance_phase();
        fixture
            .env
            .ledger()
            .set_timestamp(schedule.screening_closes_at + 1);
        fixture.client.advance_phase();

        Delegated {
            fixture,
            first,
            second,
            captains,
            voters,
        }
    }

    fn enter(fixture: &Fixture, digest: u8) -> (u32, Address) {
        let captain = Self::approve(fixture);
        let team = fixture.client.create_team(&captain);
        fixture.client.submit_project(
            &captain,
            &team,
            &symbol_short!("payments"),
            &BytesN::from_array(&fixture.env, &[digest; 32]),
            &String::from_str(&fixture.env, "ipfs://cid"),
        );
        (team, captain)
    }

    fn approve(fixture: &Fixture) -> Address {
        let who = Address::generate(&fixture.env);
        fixture.client.apply(&who);
        let organizer = fixture.organizer.clone();
        fixture.client.approve_application(&organizer, &who);
        who
    }

    fn voter(&self, index: u32) -> Address {
        self.voters.get(index).unwrap()
    }

    fn seal_one(&self, voter: &Address, choices: &Vec<VoteChoice>) -> Vec<BytesN<32>> {
        let env = &self.fixture.env;
        let leaf = ballot_leaf(env, voter, choices);
        // A one-leaf tree's root is the leaf itself under this Merkle scheme
        // only when the publisher hashed a pair. Pair the ballot with itself
        // so the proof stays the sibling the reveal expects.
        let root = merkle::node(env, &leaf, &leaf);

        let schedule = self.fixture.client.state().schedule;
        env.ledger()
            .set_timestamp(schedule.community_vote_closes_at);
        let _ = match self.fixture.client.constitution().judging_mode {
            JudgingMode::Easy(sealer) => sealer,
            JudgingMode::Strict => panic!("the sample hackathon runs the easy mode"),
        };
        self.fixture.client.publish_ballot_root(&root);
        env.ledger().set_timestamp(schedule.judging_closes_at + 1);
        self.fixture.client.advance_phase();

        vec![env, leaf]
    }
}

fn ballot(env: &Env, picks: &[(u32, u32)]) -> Vec<VoteChoice> {
    let mut ordered = picks.to_vec();
    ordered.sort_by_key(|(team, _)| *team);
    let mut choices = Vec::new(env);
    for (team, weight) in ordered {
        choices.push_back(VoteChoice { team, weight });
    }
    choices
}

#[test]
fn delegated_weight_is_counted_with_the_delegate_ballot() {
    let delegated = Delegated::open();
    let voter = delegated.voter(0);
    let delegate = delegated.voter(1);
    delegated.fixture.client.delegate_vote(&voter, &delegate);

    assert_eq!(delegated.fixture.client.delegated_weight(&delegate), 1);
    assert_eq!(
        delegated.fixture.client.delegation(&voter),
        Some(delegate.clone())
    );
    assert_eq!(delegated.fixture.client.delegations().len(), 1);

    let env = &delegated.fixture.env;
    let choices = ballot(env, &[(delegated.first, 10)]);
    let proof = delegated.seal_one(&delegate, &choices);
    delegated
        .fixture
        .client
        .reveal_ballot(&delegate, &choices, &proof);

    // The delegate's ten points, plus the same ballot once more for the voter.
    assert_eq!(delegated.fixture.client.vote_weight(&delegated.first), 20);
}

#[test]
fn a_delegation_cycle_is_refused() {
    let delegated = Delegated::open();
    let left = delegated.voter(0);
    let right = delegated.voter(1);
    delegated.fixture.client.delegate_vote(&left, &right);

    assert_eq!(
        delegated
            .fixture
            .client
            .try_delegate_vote(&right, &left)
            .err(),
        Some(Ok(Error::VoterNotEligible))
    );
}

#[test]
fn revocation_after_the_snapshot_is_refused() {
    let delegated = Delegated::open();
    let voter = delegated.voter(0);
    let delegate = delegated.voter(1);
    delegated.fixture.client.delegate_vote(&voter, &delegate);

    let opens = delegated
        .fixture
        .client
        .state()
        .schedule
        .community_vote_opens_at;
    delegated.fixture.env.ledger().set_timestamp(opens);

    assert_eq!(
        delegated.fixture.client.try_revoke_delegation(&voter).err(),
        Some(Ok(Error::DeadlinePassed))
    );
    assert_eq!(delegated.fixture.client.delegated_weight(&delegate), 1);
}

#[test]
fn a_delegate_who_is_also_a_participant_cannot_spend_delegated_weight_on_their_own_project() {
    let delegated = Delegated::open();
    let voter = delegated.voter(0);
    let captain = delegated.captains.get(0).unwrap();
    delegated.fixture.client.delegate_vote(&voter, &captain);

    let env = &delegated.fixture.env;
    let choices = ballot(env, &[(delegated.first, 10)]);
    let proof = delegated.seal_one(&captain, &choices);

    assert_eq!(
        delegated
            .fixture
            .client
            .try_reveal_ballot(&captain, &choices, &proof)
            .err(),
        Some(Ok(Error::BallotMalformed))
    );
}

#[test]
fn a_delegator_cannot_also_reveal_their_own_ballot() {
    let delegated = Delegated::open();
    let voter = delegated.voter(0);
    let delegate = delegated.voter(1);
    delegated.fixture.client.delegate_vote(&voter, &delegate);

    let env = &delegated.fixture.env;
    let choices = ballot(env, &[(delegated.second, 10)]);
    let proof = delegated.seal_one(&voter, &choices);

    assert_eq!(
        delegated
            .fixture
            .client
            .try_reveal_ballot(&voter, &choices, &proof)
            .err(),
        Some(Ok(Error::BallotMalformed))
    );
}

#[test]
fn revocation_before_the_snapshot_returns_the_ballot() {
    let delegated = Delegated::open();
    let voter = delegated.voter(0);
    let delegate = delegated.voter(1);
    delegated.fixture.client.delegate_vote(&voter, &delegate);
    delegated.fixture.client.revoke_delegation(&voter);

    assert_eq!(delegated.fixture.client.delegation(&voter), None);
    assert_eq!(delegated.fixture.client.delegated_weight(&delegate), 0);
    assert_eq!(delegated.fixture.client.delegations().len(), 0);
}
