//! Ranked-preference community ballots, counted by Borda score.

use soroban_sdk::testutils::{Address as _, Ledger};
use soroban_sdk::{symbol_short, vec, Address, BytesN, Env, String, Vec};

use crate::ballot::VoteChoice;
use crate::constitution::{JudgingMode, TieBreakRule, VoteMethod, VotePolicy};
use crate::errors::Error;
use crate::hashing::ballot_leaf;
use crate::merkle;
use crate::results::DecidedBy;
use crate::test::Fixture;

/// Teams and approved voters sitting in the judging window of a ranked
/// hackathon. Voters are not members of the entered teams, so a self-vote
/// test has to name a captain on purpose.
struct Ranked {
    fixture: Fixture,
    teams: Vec<u32>,
    captains: Vec<Address>,
    voters: Vec<Address>,
}

impl Ranked {
    fn with_teams(count: u32) -> Ranked {
        let fixture = Fixture::funded_and_open_with(|constitution| {
            constitution.vote = VotePolicy::ranked();
            constitution.tie_break = vec![
                &constitution.prize_tiers.env(),
                TieBreakRule::CommunityScore,
                TieBreakRule::SubmissionOrder,
            ];
        });
        let schedule = fixture.client.state().schedule;
        fixture
            .env
            .ledger()
            .set_timestamp(schedule.registration_opens_at + 3_600);

        let mut teams = Vec::new(&fixture.env);
        let mut captains = Vec::new(&fixture.env);
        for digest in 1..=count {
            let (team, captain) = Self::enter(&fixture, digest as u8);
            teams.push_back(team);
            captains.push_back(captain);
        }

        let mut voters = Vec::new(&fixture.env);
        for _ in 0..3 {
            voters.push_back(Self::approve(&fixture));
        }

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

        Ranked {
            fixture,
            teams,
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

    fn sealer(&self) -> Address {
        match self.fixture.client.constitution().judging_mode {
            JudgingMode::Easy(sealer) => sealer,
            JudgingMode::Strict => panic!("the sample hackathon runs the easy mode"),
        }
    }

    fn team(&self, index: u32) -> u32 {
        self.teams.get(index).unwrap()
    }

    fn voter(&self, index: u32) -> Address {
        self.voters.get(index).unwrap()
    }

    fn seal(&self, ballots: &[(Address, Vec<VoteChoice>); 2]) -> Vec<Vec<BytesN<32>>> {
        let env = &self.fixture.env;

        let left = ballot_leaf(env, &ballots[0].0, &ballots[0].1);
        let right = ballot_leaf(env, &ballots[1].0, &ballots[1].1);
        let root = merkle::node(env, &left, &right);

        let schedule = self.fixture.client.state().schedule;
        env.ledger()
            .set_timestamp(schedule.community_vote_closes_at);

        let _ = self.sealer();
        self.fixture.client.publish_ballot_root(&root);

        env.ledger().set_timestamp(schedule.judging_closes_at + 1);
        self.fixture.client.advance_phase();

        vec![env, vec![env, right], vec![env, left]]
    }
}

/// A ranked ballot, spelled the way the contract hashes it: ascending by team,
/// with the rank carried as the weight.
fn ranking(env: &Env, picks: &[(u32, u32)]) -> Vec<VoteChoice> {
    let mut ordered = picks.to_vec();
    ordered.sort_by_key(|(team, _)| *team);

    let mut choices = Vec::new(env);
    for (team, rank) in ordered {
        choices.push_back(VoteChoice { team, weight: rank });
    }

    choices
}

#[test]
fn a_ranked_ballot_awards_borda_points_from_the_frozen_ceiling() {
    let ranked = Ranked::with_teams(3);
    let env = &ranked.fixture.env;
    let ballots = [
        (
            ranked.voter(0),
            ranking(
                env,
                &[
                    (ranked.team(0), 1),
                    (ranked.team(1), 2),
                    (ranked.team(2), 3),
                ],
            ),
        ),
        (
            ranked.voter(1),
            ranking(
                env,
                &[
                    (ranked.team(1), 1),
                    (ranked.team(2), 2),
                    (ranked.team(0), 3),
                ],
            ),
        ),
    ];
    let proofs = ranked.seal(&ballots);

    ranked
        .fixture
        .client
        .reveal_ballot(&ballots[0].0, &ballots[0].1, &proofs.get(0).unwrap());
    ranked
        .fixture
        .client
        .reveal_ballot(&ballots[1].0, &ballots[1].1, &proofs.get(1).unwrap());

    // Ballot one: 3, 2, 1. Ballot two: 1, 3, 2. Totals 4, 5, 3.
    assert_eq!(ranked.fixture.client.vote_weight(&ranked.team(0)), 4);
    assert_eq!(ranked.fixture.client.vote_weight(&ranked.team(1)), 5);
    assert_eq!(ranked.fixture.client.vote_weight(&ranked.team(2)), 3);
    assert_eq!(ranked.fixture.client.top_vote_weight(), 5);

    ranked.fixture.client.finalize_results();
    let ranking = ranked.fixture.client.ranking(&symbol_short!("payments"));
    assert_eq!(ranking.get(0).unwrap().team, ranked.team(1));
    assert_eq!(ranking.get(1).unwrap().team, ranked.team(0));
    assert_eq!(ranking.get(2).unwrap().team, ranked.team(2));
}

/// The points method still lets a captain back their own project. Ranked
/// preferences do not, because a first-place self-vote would buy the whole
/// Borda ceiling.
#[test]
fn a_ranked_ballot_naming_the_voters_own_project_is_refused() {
    let ranked = Ranked::with_teams(2);
    let captain = ranked.captains.get(0).unwrap();
    let env = &ranked.fixture.env;
    let ballots = [
        (captain.clone(), ranking(env, &[(ranked.team(0), 1)])),
        (ranked.voter(0), ranking(env, &[(ranked.team(1), 1)])),
    ];
    let proofs = ranked.seal(&ballots);

    assert_eq!(
        ranked
            .fixture
            .client
            .try_reveal_ballot(&captain, &ballots[0].1, &proofs.get(0).unwrap())
            .err(),
        Some(Ok(Error::BallotMalformed))
    );
}

#[test]
fn a_ranked_ballot_that_repeats_a_project_is_refused() {
    let ranked = Ranked::with_teams(2);
    let env = &ranked.fixture.env;
    let doubled = ranking(env, &[(ranked.team(0), 1), (ranked.team(0), 2)]);
    let ballots = [
        (ranked.voter(0), doubled),
        (ranked.voter(1), ranking(env, &[(ranked.team(1), 1)])),
    ];
    let proofs = ranked.seal(&ballots);

    assert_eq!(
        ranked
            .fixture
            .client
            .try_reveal_ballot(&ballots[0].0, &ballots[0].1, &proofs.get(0).unwrap())
            .err(),
        Some(Ok(Error::BallotMalformed))
    );
}

#[test]
fn a_ranked_ballot_wider_than_the_frozen_ceiling_is_refused() {
    let ranked = Ranked::with_teams(3);
    let env = &ranked.fixture.env;
    let mut wide = ranking(
        env,
        &[
            (ranked.team(0), 1),
            (ranked.team(1), 2),
            (ranked.team(2), 3),
        ],
    );
    wide.push_back(VoteChoice {
        team: ranked.team(2) + 1,
        weight: 4,
    });
    let ballots = [
        (ranked.voter(0), wide),
        (ranked.voter(1), ranking(env, &[(ranked.team(0), 1)])),
    ];
    let proofs = ranked.seal(&ballots);

    assert_eq!(
        ranked
            .fixture
            .client
            .try_reveal_ballot(&ballots[0].0, &ballots[0].1, &proofs.get(0).unwrap())
            .err(),
        Some(Ok(Error::BallotMalformed))
    );
}

/// Equal Borda totals leave the ranking on the frozen tie-break chain rather
/// than on whichever ballot happened to be counted first.
#[test]
fn equal_borda_totals_fall_through_to_the_existing_tie_break_chain() {
    let ranked = Ranked::with_teams(2);
    let env = &ranked.fixture.env;
    let ballots = [
        (
            ranked.voter(0),
            ranking(env, &[(ranked.team(0), 1), (ranked.team(1), 2)]),
        ),
        (
            ranked.voter(1),
            ranking(env, &[(ranked.team(1), 1), (ranked.team(0), 2)]),
        ),
    ];
    let proofs = ranked.seal(&ballots);

    ranked
        .fixture
        .client
        .reveal_ballot(&ballots[0].0, &ballots[0].1, &proofs.get(0).unwrap());
    ranked
        .fixture
        .client
        .reveal_ballot(&ballots[1].0, &ballots[1].1, &proofs.get(1).unwrap());

    assert_eq!(ranked.fixture.client.vote_weight(&ranked.team(0)), 5);
    assert_eq!(ranked.fixture.client.vote_weight(&ranked.team(1)), 5);

    ranked.fixture.client.finalize_results();

    let ranking = ranked.fixture.client.ranking(&symbol_short!("payments"));
    assert_eq!(ranking.get(0).unwrap().team, ranked.team(0));
    assert_eq!(ranking.get(1).unwrap().team, ranked.team(1));
    assert_eq!(
        ranking.get(1).unwrap().decided_by,
        DecidedBy::SubmissionOrder
    );
}

/// Existing points hackathons keep the ten-point ballot. A ranked fixture
/// must not leak into the default constitution the rest of the suite locks.
#[test]
fn a_points_hackathon_still_counts_the_weights_it_was_given() {
    let fixture = Fixture::funded_and_open();
    assert_eq!(
        fixture.client.constitution().vote.method,
        VoteMethod::Points
    );
    assert_eq!(fixture.client.constitution().vote.power, 10);
}
