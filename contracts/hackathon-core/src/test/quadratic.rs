//! Quadratic community ballots: votes cost their square, and the tally adds
//! the votes rather than the credits.

use soroban_sdk::testutils::{Address as _, Ledger};
use soroban_sdk::{symbol_short, vec, Address, BytesN, Env, String, Vec};

use crate::ballot::VoteChoice;
use crate::constitution::{JudgingMode, TieBreakRule, VoteMethod, VotePolicy};
use crate::errors::Error;
use crate::hashing::ballot_leaf;
use crate::merkle;
use crate::test::Fixture;

/// Teams and approved voters sitting in the judging window of a quadratic
/// hackathon. Voters are not members of the entered teams.
struct Quadratic {
    fixture: Fixture,
    teams: Vec<u32>,
    captains: Vec<Address>,
    voters: Vec<Address>,
}

impl Quadratic {
    fn with_teams(count: u32) -> Quadratic {
        let fixture = Fixture::funded_and_open_with(|constitution| {
            constitution.vote = VotePolicy::quadratic();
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

        Quadratic {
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

fn votes(env: &Env, picks: &[(u32, u32)]) -> Vec<VoteChoice> {
    let mut ordered = picks.to_vec();
    ordered.sort_by_key(|(team, _)| *team);

    let mut choices = Vec::new(env);
    for (team, weight) in ordered {
        choices.push_back(VoteChoice { team, weight });
    }

    choices
}

#[test]
fn a_quadratic_ballot_adds_votes_rather_than_the_credits_they_cost() {
    let quadratic = Quadratic::with_teams(2);
    let env = &quadratic.fixture.env;
    let ballots = [
        (quadratic.voter(0), votes(env, &[(quadratic.team(0), 3)])),
        (
            quadratic.voter(1),
            votes(env, &[(quadratic.team(0), 1), (quadratic.team(1), 1)]),
        ),
    ];
    let proofs = quadratic.seal(&ballots);

    quadratic
        .fixture
        .client
        .reveal_ballot(&ballots[0].0, &ballots[0].1, &proofs.get(0).unwrap());
    quadratic
        .fixture
        .client
        .reveal_ballot(&ballots[1].0, &ballots[1].1, &proofs.get(1).unwrap());

    // Three votes plus one vote, not nine credits plus one.
    assert_eq!(quadratic.fixture.client.vote_weight(&quadratic.team(0)), 4);
    assert_eq!(quadratic.fixture.client.vote_weight(&quadratic.team(1)), 1);
    assert_eq!(quadratic.fixture.client.top_vote_weight(), 4);
}

/// The acceptance criterion, on chain: a sealed ballot whose squared costs
/// exceed the frozen credit budget is refused at the reveal.
#[test]
fn a_quadratic_ballot_exceeding_the_budget_is_refused_on_chain() {
    let quadratic = Quadratic::with_teams(2);
    let env = &quadratic.fixture.env;
    let over = votes(env, &[(quadratic.team(0), 3), (quadratic.team(1), 2)]);
    let ballots = [
        (quadratic.voter(0), over),
        (quadratic.voter(1), votes(env, &[(quadratic.team(1), 1)])),
    ];
    let proofs = quadratic.seal(&ballots);

    assert_eq!(
        quadratic
            .fixture
            .client
            .try_reveal_ballot(&ballots[0].0, &ballots[0].1, &proofs.get(0).unwrap())
            .err(),
        Some(Ok(Error::BallotMalformed))
    );
}

#[test]
fn a_quadratic_ballot_naming_the_voters_own_project_is_refused() {
    let quadratic = Quadratic::with_teams(2);
    let captain = quadratic.captains.get(0).unwrap();
    let env = &quadratic.fixture.env;
    let ballots = [
        (captain.clone(), votes(env, &[(quadratic.team(0), 1)])),
        (quadratic.voter(0), votes(env, &[(quadratic.team(1), 1)])),
    ];
    let proofs = quadratic.seal(&ballots);

    assert_eq!(
        quadratic
            .fixture
            .client
            .try_reveal_ballot(&captain, &ballots[0].1, &proofs.get(0).unwrap())
            .err(),
        Some(Ok(Error::BallotMalformed))
    );
}

#[test]
fn leftover_quadratic_credits_are_allowed() {
    let quadratic = Quadratic::with_teams(1);
    let env = &quadratic.fixture.env;
    let ballots = [
        (quadratic.voter(0), votes(env, &[(quadratic.team(0), 1)])),
        (quadratic.voter(1), votes(env, &[(quadratic.team(0), 2)])),
    ];
    let proofs = quadratic.seal(&ballots);

    quadratic
        .fixture
        .client
        .reveal_ballot(&ballots[0].0, &ballots[0].1, &proofs.get(0).unwrap());
    quadratic
        .fixture
        .client
        .reveal_ballot(&ballots[1].0, &ballots[1].1, &proofs.get(1).unwrap());

    assert_eq!(quadratic.fixture.client.vote_weight(&quadratic.team(0)), 3);
}

#[test]
fn a_points_hackathon_is_unchanged_by_the_quadratic_module() {
    let fixture = Fixture::funded_and_open();
    assert_eq!(
        fixture.client.constitution().vote.method,
        VoteMethod::Points
    );
}
