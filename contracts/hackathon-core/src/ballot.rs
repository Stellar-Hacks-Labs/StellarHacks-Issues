use soroban_sdk::{contracttype, Vec};

use crate::constitution::VotePolicy;
use crate::errors::Error;

/// One project a voter backed, and how much of their ballot went to it.
//
// A wallet used to have a vote and now has an amount to place, which is the
// difference between asking somebody which project is best and asking them
// what they thought of the field. Both are defensible; the second is the one
// the rules can express, and a hackathon that wants the first locks a power of
// one and a single choice.
//
// Under ranked preferences the same pair is reused: `weight` is the rank, one
// for first place, and the Borda count turns that rank into points at tally
// time. Keeping one sealed shape means the leaf encoding does not fork.
#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub struct VoteChoice {
    pub team: u32,
    /// Whole points, never zero: a choice worth nothing is not a choice, and
    /// allowing it would let a ballot name a project without backing it.
    //
    // Under ranked preferences this is the rank rather than the points.
    pub weight: u32,
}

/// Borda points for one rank on a ballot that may name `max_ranks` projects.
//
// First place is worth `max_ranks`, last place on a full ballot is worth one,
// and a rank outside `1..=max_ranks` is worth nothing. Truncated ballots keep
// the same scale, so ranking only a first choice still awards `max_ranks` to
// that project rather than inventing a second scale for short lists.
pub fn borda_points(rank: u32, max_ranks: u32) -> u32 {
    if rank == 0 || rank > max_ranks {
        return 0;
    }

    max_ranks - rank + 1
}

/// Checks a ballot against the rules that were frozen before anybody voted.
//
// Every condition here is one the voter's own wallet could have checked before
// sealing, and the page does check them. It is repeated because the page is
// not what decides: a ballot arrives at this contract as a digest under a root
// published by the collection service, and neither of those two can tell a
// well formed ballot from a malformed one. The only place that can is here,
// after the proof has shown what the voter actually sealed.
pub fn validate_ballot(choices: &Vec<VoteChoice>, policy: &VotePolicy) -> Result<(), Error> {
    if choices.is_empty() || choices.len() > policy.max_choices {
        return Err(Error::BallotMalformed);
    }

    if policy.ranked_preferences() {
        return validate_ranked(choices, policy.max_choices);
    }

    if policy.quadratic_credits() {
        return validate_quadratic(choices, policy.power);
    }

    let mut spent = 0u32;
    let mut highest = 0u32;

    for choice in choices.iter() {
        /* Ascending, which also settles repeats. The order is not a
        presentation detail: the leaf is hashed over this sequence, so a ballot
        spelled two ways would be two different digests, and a voter could seal
        one spelling and reveal the other. Teams are numbered from one, so a
        first entry of zero is refused by the same comparison. */
        if choice.team <= highest {
            return Err(Error::BallotMalformed);
        }

        if choice.weight == 0 {
            return Err(Error::BallotMalformed);
        }

        highest = choice.team;
        spent = spent
            .checked_add(choice.weight)
            .ok_or(Error::BallotMalformed)?;
    }

    /* Spent to the last point rather than up to the limit. Two ballots that
    place different totals are two different amounts of influence, and nothing
    in the rules says what a half used ballot is worth against a full one, so
    the contract refuses to be the place that decides it. */
    if spent != policy.power {
        return Err(Error::BallotMalformed);
    }

    Ok(())
}

/// Credits spent by casting `votes` for one project.
///
/// Cost is `votes²`. The tally later adds `votes`, not this cost, so two
/// voters putting one vote each outweigh one voter putting two. A vote count
/// whose square does not fit in a `u32` is refused by the caller rather than
/// wrapped.
pub fn quadratic_cost(votes: u32) -> Option<u32> {
    votes.checked_mul(votes)
}

/// Quadratic ballots keep the points method's ascending team order.
///
/// `weight` is the number of votes, not the credits those votes cost. The
/// budget is checked against the sum of squares, and leftover credits are
/// allowed. Spending more than the frozen budget is the failure this function
/// exists to refuse.
fn validate_quadratic(choices: &Vec<VoteChoice>, budget: u32) -> Result<(), Error> {
    let mut highest = 0u32;
    let mut spent = 0u32;

    for choice in choices.iter() {
        if choice.team <= highest {
            return Err(Error::BallotMalformed);
        }

        if choice.weight == 0 {
            return Err(Error::BallotMalformed);
        }

        let cost = quadratic_cost(choice.weight).ok_or(Error::BallotMalformed)?;
        spent = spent.checked_add(cost).ok_or(Error::BallotMalformed)?;
        highest = choice.team;
    }

    if spent > budget {
        return Err(Error::BallotMalformed);
    }

    Ok(())
}

/// Ranked ballots keep the same canonical team order as points ballots.
///
/// Preference lives in the rank carried as `weight`, not in the sequence, so
/// the leaf encoding and the collection service's ascending check stay the
/// same shape. Ranks must be exactly `1..=len` with no gaps and no repeats:
/// a gap would invent a place nobody named, and a repeat would give one voter
/// two firsts.
fn validate_ranked(choices: &Vec<VoteChoice>, max_ranks: u32) -> Result<(), Error> {
    let mut highest = 0u32;
    let count = choices.len();

    for choice in choices.iter() {
        if choice.team <= highest {
            return Err(Error::BallotMalformed);
        }

        if choice.weight == 0 || choice.weight > count || choice.weight > max_ranks {
            return Err(Error::BallotMalformed);
        }

        highest = choice.team;
    }

    /* Every rank from one to the length has to appear once. Checking the set
    after the walk rather than with a bit mask keeps the rule independent of
    how wide a ballot the organizer allowed. */
    for rank in 1..=count {
        let mut found = 0u32;
        for choice in choices.iter() {
            if choice.weight == rank {
                found += 1;
            }
        }
        if found != 1 {
            return Err(Error::BallotMalformed);
        }
    }

    Ok(())
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{vec, Env};

    /// Ten points across at most three projects, the shape the product ships.
    fn policy() -> VotePolicy {
        VotePolicy {
            judge_bps: 7_000,
            community_bps: 3_000,
            power: 10,
            max_choices: 3,
            method: crate::constitution::VoteMethod::Points,
        }
    }

    fn ranked_policy() -> VotePolicy {
        VotePolicy {
            judge_bps: 0,
            community_bps: 10_000,
            power: 0,
            max_choices: 3,
            method: crate::constitution::VoteMethod::Ranked,
        }
    }

    fn quadratic_policy() -> VotePolicy {
        VotePolicy {
            judge_bps: 0,
            community_bps: 10_000,
            power: 10,
            max_choices: 3,
            method: crate::constitution::VoteMethod::Quadratic,
        }
    }

    fn choice(team: u32, weight: u32) -> VoteChoice {
        VoteChoice { team, weight }
    }

    #[test]
    fn a_ballot_spending_every_point_across_three_projects_is_accepted() {
        let env = Env::default();
        let spread = vec![&env, choice(1, 5), choice(2, 3), choice(4, 2)];

        assert_eq!(validate_ballot(&spread, &policy()), Ok(()));
    }

    #[test]
    fn everything_on_one_project_is_a_ballot_too() {
        let env = Env::default();
        let all_in = vec![&env, choice(2, 10)];

        assert_eq!(validate_ballot(&all_in, &policy()), Ok(()));
    }

    #[test]
    fn a_ballot_naming_nobody_is_refused() {
        let env = Env::default();
        let empty: Vec<VoteChoice> = vec![&env];

        assert_eq!(
            validate_ballot(&empty, &policy()),
            Err(Error::BallotMalformed)
        );
    }

    #[test]
    fn a_ballot_spread_wider_than_the_rules_allow_is_refused() {
        let env = Env::default();
        let four = vec![&env, choice(1, 3), choice(2, 3), choice(3, 2), choice(4, 2)];

        assert_eq!(
            validate_ballot(&four, &policy()),
            Err(Error::BallotMalformed)
        );
    }

    /// Both directions of the same mistake: a ballot is worth what the rules
    /// say it is worth, no more and no less.
    #[test]
    fn a_ballot_that_does_not_spend_exactly_its_power_is_refused() {
        let env = Env::default();
        let short = vec![&env, choice(1, 4), choice(2, 2)];
        let over = vec![&env, choice(1, 8), choice(2, 8)];

        assert_eq!(
            validate_ballot(&short, &policy()),
            Err(Error::BallotMalformed)
        );
        assert_eq!(
            validate_ballot(&over, &policy()),
            Err(Error::BallotMalformed)
        );
    }

    /// Without this a voter could name one project twice and have their ballot
    /// read as two backers rather than one.
    #[test]
    fn the_same_project_cannot_be_named_twice() {
        let env = Env::default();
        let doubled = vec![&env, choice(2, 5), choice(2, 5)];

        assert_eq!(
            validate_ballot(&doubled, &policy()),
            Err(Error::BallotMalformed)
        );
    }

    /// The order is part of what was hashed, so the contract has to insist on
    /// the one spelling rather than sort what it is given.
    #[test]
    fn choices_out_of_order_are_refused_rather_than_sorted() {
        let env = Env::default();
        let backwards = vec![&env, choice(3, 5), choice(1, 5)];

        assert_eq!(
            validate_ballot(&backwards, &policy()),
            Err(Error::BallotMalformed)
        );
    }

    #[test]
    fn a_choice_worth_nothing_is_refused() {
        let env = Env::default();
        let hollow = vec![&env, choice(1, 10), choice(2, 0)];

        assert_eq!(
            validate_ballot(&hollow, &policy()),
            Err(Error::BallotMalformed)
        );
    }

    /// A team numbered zero does not exist, and the ascending check is what
    /// catches it, so this pins the behaviour to the rule rather than to luck.
    #[test]
    fn a_ballot_naming_team_zero_is_refused() {
        let env = Env::default();
        let nonexistent = vec![&env, choice(0, 10)];

        assert_eq!(
            validate_ballot(&nonexistent, &policy()),
            Err(Error::BallotMalformed)
        );
    }

    #[test]
    fn weights_that_would_overflow_the_total_are_refused() {
        let env = Env::default();
        let absurd = vec![&env, choice(1, u32::MAX), choice(2, u32::MAX)];

        assert_eq!(
            validate_ballot(&absurd, &policy()),
            Err(Error::BallotMalformed)
        );
    }

    #[test]
    fn a_ranked_ballot_of_three_distinct_ranks_is_accepted() {
        let env = Env::default();
        let ranked = vec![&env, choice(1, 2), choice(2, 1), choice(4, 3)];

        assert_eq!(validate_ballot(&ranked, &ranked_policy()), Ok(()));
    }

    #[test]
    fn a_ranked_ballot_may_name_fewer_projects_than_the_ceiling() {
        let env = Env::default();
        let short = vec![&env, choice(2, 1)];

        assert_eq!(validate_ballot(&short, &ranked_policy()), Ok(()));
    }

    /// Two firsts would let one voter count as two people preferring the same
    /// place, which is the ranked form of naming a project twice.
    #[test]
    fn a_ranked_ballot_cannot_repeat_a_rank() {
        let env = Env::default();
        let doubled = vec![&env, choice(1, 1), choice(2, 1)];

        assert_eq!(
            validate_ballot(&doubled, &ranked_policy()),
            Err(Error::BallotMalformed)
        );
    }

    #[test]
    fn a_ranked_ballot_cannot_skip_a_rank() {
        let env = Env::default();
        let skipped = vec![&env, choice(1, 1), choice(2, 3)];

        assert_eq!(
            validate_ballot(&skipped, &ranked_policy()),
            Err(Error::BallotMalformed)
        );
    }

    #[test]
    fn a_ranked_ballot_wider_than_the_ceiling_is_refused() {
        let env = Env::default();
        let four = vec![&env, choice(1, 1), choice(2, 2), choice(3, 3), choice(4, 4)];

        assert_eq!(
            validate_ballot(&four, &ranked_policy()),
            Err(Error::BallotMalformed)
        );
    }

    #[test]
    fn borda_awards_the_ceiling_to_first_place_and_one_to_last() {
        assert_eq!(borda_points(1, 3), 3);
        assert_eq!(borda_points(2, 3), 2);
        assert_eq!(borda_points(3, 3), 1);
        assert_eq!(borda_points(0, 3), 0);
        assert_eq!(borda_points(4, 3), 0);
    }

    #[test]
    fn a_quadratic_ballot_within_the_credit_budget_is_accepted() {
        let env = Env::default();
        // 2² + 1² = 5, which is inside a budget of 10 and leaves credits unused.
        let spread = vec![&env, choice(1, 2), choice(2, 1)];

        assert_eq!(validate_ballot(&spread, &quadratic_policy()), Ok(()));
    }

    #[test]
    fn a_quadratic_ballot_may_spend_the_budget_exactly() {
        let env = Env::default();
        // 3² + 1² = 10.
        let exact = vec![&env, choice(1, 3), choice(4, 1)];

        assert_eq!(validate_ballot(&exact, &quadratic_policy()), Ok(()));
    }

    /// The acceptance criterion: a ballot whose squared costs exceed the
    /// frozen budget is refused, including when the vote counts themselves
    /// would have fitted a points ballot of the same size.
    #[test]
    fn a_quadratic_ballot_exceeding_the_budget_is_refused() {
        let env = Env::default();
        // 3² + 2² = 13 > 10.
        let over = vec![&env, choice(1, 3), choice(2, 2)];

        assert_eq!(
            validate_ballot(&over, &quadratic_policy()),
            Err(Error::BallotMalformed)
        );
    }

    #[test]
    fn a_quadratic_ballot_of_four_votes_on_one_project_exceeds_a_budget_of_ten() {
        let env = Env::default();
        // 4² = 16 > 10, while 3² = 9 fits and leaves one credit.
        let fits = vec![&env, choice(1, 3)];
        let over = vec![&env, choice(1, 4)];

        assert_eq!(validate_ballot(&fits, &quadratic_policy()), Ok(()));
        assert_eq!(
            validate_ballot(&over, &quadratic_policy()),
            Err(Error::BallotMalformed)
        );
    }

    #[test]
    fn quadratic_cost_is_the_square_of_the_votes_and_overflow_is_refused() {
        assert_eq!(quadratic_cost(0), Some(0));
        assert_eq!(quadratic_cost(1), Some(1));
        assert_eq!(quadratic_cost(3), Some(9));
        assert_eq!(quadratic_cost(u32::MAX), None);
    }
}
