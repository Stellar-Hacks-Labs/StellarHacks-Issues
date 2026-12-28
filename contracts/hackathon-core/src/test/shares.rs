//! How a team divides what it wins, and who has to agree before that changes.

extern crate std;

use soroban_sdk::testutils::{Address as _, Events as _, Ledger, MockAuth, MockAuthInvoke};
use soroban_sdk::{symbol_short, vec, Address, BytesN, IntoVal, Vec};

use crate::errors::Error;
use crate::shares::{MemberShare, SPLIT_PROPOSAL_LIFETIME};
use crate::test::settlement::Settled;
use crate::test::Fixture;

const DAY: u64 = 24 * 60 * 60;

fn admitted(fixture: &Fixture) -> Address {
    let who = Address::generate(&fixture.env);
    fixture.client.apply(&who);
    fixture
        .client
        .approve_application(&fixture.organizer.clone(), &who);

    who
}

/// An open hackathon holding one team of `size`, and its members in order.
fn team_of(size: u32) -> (Fixture, u32, Vec<Address>) {
    let fixture = Fixture::funded_and_open();
    let opens_at = fixture.client.state().schedule.registration_opens_at;
    fixture.env.ledger().set_timestamp(opens_at + 3_600);

    let team = fixture.client.create_team(&admitted(&fixture));
    for _ in 1..size {
        let member = admitted(&fixture);
        fixture.client.add_member(&team, &member);
    }

    let members = fixture.client.team_by_id(&team).members;

    (fixture, team, members)
}

/// Names the current roster against a list of numbers.
fn split(fixture: &Fixture, team: u32, bps: &[u32]) -> Vec<MemberShare> {
    let members = fixture.client.team_by_id(&team).members;
    let mut shares = Vec::new(&fixture.env);
    for (member, bps) in members.iter().zip(bps.iter()) {
        shares.push_back(MemberShare { member, bps: *bps });
    }

    shares
}

/// Everybody signs, the first member proposing.
fn agree(fixture: &Fixture, team: u32, bps: &[u32]) {
    let members = fixture.client.team_by_id(&team).members;
    let id =
        fixture
            .client
            .propose_split(&team, &members.get_unchecked(0), &split(fixture, team, bps));
    for member in members.iter().skip(1) {
        fixture.client.approve_split(&team, &member, &id);
    }
}

fn weights(fixture: &Fixture, team: u32) -> std::vec::Vec<u32> {
    fixture
        .client
        .team_split(&team)
        .expect("a split is in force")
        .shares
        .iter()
        .map(|share| share.bps)
        .collect()
}

/// The acceptance criterion, stated on every signature short of the last. If
/// the split moved any earlier, a member could be cut out of their share by
/// teammates who outnumber them.
#[test]
fn no_split_takes_effect_until_every_member_has_signed() {
    let (fixture, team, members) = team_of(4);
    let proposed = split(&fixture, team, &[7_000, 1_000, 1_000, 1_000]);

    let id = fixture
        .client
        .propose_split(&team, &members.get_unchecked(0), &proposed);
    assert_eq!(fixture.client.team_split(&team), None);

    for at in 1..4 {
        assert_eq!(
            fixture.client.team_split(&team),
            None,
            "in force with {at} of 4 signatures"
        );
        fixture
            .client
            .approve_split(&team, &members.get_unchecked(at), &id);
    }

    let agreed = fixture.client.team_split(&team).unwrap();
    assert_eq!(agreed.shares, proposed);
    assert_eq!(agreed.proposal, id);
    assert_eq!(fixture.client.split_proposal(&team), None);
}

/// The agreed split is what stands while a new one is being argued about.
#[test]
fn an_unfinished_proposal_leaves_the_agreed_split_alone() {
    let (fixture, team, members) = team_of(3);
    agree(&fixture, team, &[5_000, 3_000, 2_000]);

    let id = fixture.client.propose_split(
        &team,
        &members.get_unchecked(0),
        &split(&fixture, team, &[10_000, 0, 0]),
    );
    fixture
        .client
        .approve_split(&team, &members.get_unchecked(1), &id);

    assert_eq!(weights(&fixture, team), [5_000, 3_000, 2_000]);
}

/// Every other test here mocks every signature, so this is the one that proves
/// the contract asks for the right one. The captain's signature is offered in
/// place of the member's and has to be worth nothing.
#[test]
#[should_panic(expected = "Unauthorized")]
fn nobody_can_approve_in_a_teammates_name() {
    let (fixture, team, members) = team_of(2);
    let captain = members.get_unchecked(0);
    let member = members.get_unchecked(1);
    let id = fixture
        .client
        .propose_split(&team, &captain, &split(&fixture, team, &[10_000, 0]));

    fixture
        .client
        .mock_auths(&[MockAuth {
            address: &captain,
            invoke: &MockAuthInvoke {
                contract: &fixture.client.address,
                fn_name: "approve_split",
                args: (team, member.clone(), id).into_val(&fixture.env),
                sub_invokes: &[],
            },
        }])
        .approve_split(&team, &member, &id);
}

/// The same for proposing and for leaving: each asks for the person it names.
#[test]
fn proposing_and_leaving_ask_for_the_person_they_name() {
    let (fixture, team, members) = team_of(2);
    let member = members.get_unchecked(1);

    fixture
        .client
        .propose_split(&team, &member, &split(&fixture, team, &[5_000, 5_000]));
    assert_eq!(fixture.env.auths().first().unwrap().0, member);

    fixture.client.leave_team(&team, &member);
    assert_eq!(fixture.env.auths().first().unwrap().0, member);
    assert_eq!(fixture.env.auths().len(), 1);
}

#[test]
fn somebody_outside_the_team_can_neither_propose_nor_approve() {
    let (fixture, team, members) = team_of(2);
    let stranger = admitted(&fixture);
    let shares = split(&fixture, team, &[6_000, 4_000]);

    assert_eq!(
        fixture
            .client
            .try_propose_split(&team, &stranger, &shares)
            .err(),
        Some(Ok(Error::NotTeamMember))
    );

    let id = fixture
        .client
        .propose_split(&team, &members.get_unchecked(0), &shares);
    assert_eq!(
        fixture
            .client
            .try_approve_split(&team, &stranger, &id)
            .err(),
        Some(Ok(Error::NotTeamMember))
    );
}

/// Two signatures from one person must not stand in for a missing teammate.
#[test]
fn a_member_cannot_sign_twice() {
    let (fixture, team, members) = team_of(3);
    let first = members.get_unchecked(0);
    let id = fixture.client.propose_split(
        &team,
        &first,
        &split(&fixture, team, &[4_000, 3_000, 3_000]),
    );

    assert_eq!(
        fixture.client.try_approve_split(&team, &first, &id).err(),
        Some(Ok(Error::AlreadySigned))
    );
}

/// Without the identifier, a member could swap the numbers just before a
/// teammate's approval landed and have it count for the swap.
#[test]
fn an_approval_only_counts_for_the_numbers_it_was_given_for() {
    let (fixture, team, members) = team_of(2);
    let read = fixture.client.propose_split(
        &team,
        &members.get_unchecked(0),
        &split(&fixture, team, &[5_000, 5_000]),
    );
    fixture.client.propose_split(
        &team,
        &members.get_unchecked(0),
        &split(&fixture, team, &[10_000, 0]),
    );

    assert_eq!(
        fixture
            .client
            .try_approve_split(&team, &members.get_unchecked(1), &read)
            .err(),
        Some(Ok(Error::CaseNotOpen))
    );
    assert_eq!(fixture.client.team_split(&team), None);
}

#[test]
fn a_proposal_nobody_finished_expires() {
    let (fixture, team, members) = team_of(2);
    let id = fixture.client.propose_split(
        &team,
        &members.get_unchecked(0),
        &split(&fixture, team, &[9_000, 1_000]),
    );
    let expires_at = fixture.client.split_proposal(&team).unwrap().expires_at;
    let now = fixture.env.ledger().timestamp();
    assert_eq!(expires_at, now + SPLIT_PROPOSAL_LIFETIME);

    fixture.env.ledger().set_timestamp(expires_at + 1);

    assert_eq!(
        fixture
            .client
            .try_approve_split(&team, &members.get_unchecked(1), &id)
            .err(),
        Some(Ok(Error::CaseNotOpen))
    );
    assert_eq!(fixture.client.team_split(&team), None);
}

/// The last second counts, for the lifetime and for the freeze alike.
#[test]
fn a_signature_on_the_last_second_still_counts() {
    let (fixture, team, members) = team_of(2);
    let closes_at = fixture.client.state().schedule.submission_closes_at;
    fixture.env.ledger().set_timestamp(closes_at - DAY);
    let id = fixture.client.propose_split(
        &team,
        &members.get_unchecked(0),
        &split(&fixture, team, &[9_000, 1_000]),
    );
    assert_eq!(
        fixture.client.split_proposal(&team).unwrap().expires_at,
        closes_at,
        "the freeze cuts the lifetime short"
    );

    fixture.env.ledger().set_timestamp(closes_at);
    fixture
        .client
        .approve_split(&team, &members.get_unchecked(1), &id);

    assert_eq!(weights(&fixture, team), [9_000, 1_000]);
}

/// The phase only moves when somebody calls it, so the deadline itself has to
/// be the lock. Otherwise a team could rearrange its money, or its people, in
/// the gap after entries froze.
#[test]
fn everything_about_the_split_locks_at_the_submission_deadline() {
    let (fixture, team, members) = team_of(3);
    let newcomer = admitted(&fixture);
    let closes_at = fixture.client.state().schedule.submission_closes_at;
    fixture.env.ledger().set_timestamp(closes_at - DAY);
    let shares = split(&fixture, team, &[4_000, 3_000, 3_000]);
    let id = fixture
        .client
        .propose_split(&team, &members.get_unchecked(0), &shares);
    let last = members.get_unchecked(2);

    for advance in [false, true] {
        let expected = if advance {
            fixture.client.advance_phase();
            Error::WrongPhase
        } else {
            fixture.env.ledger().set_timestamp(closes_at + 1);
            Error::DeadlinePassed
        };

        assert_eq!(
            fixture
                .client
                .try_propose_split(&team, &last, &shares)
                .err(),
            Some(Ok(expected))
        );
        assert_eq!(
            fixture.client.try_approve_split(&team, &last, &id).err(),
            Some(Ok(expected))
        );
        assert_eq!(
            fixture.client.try_leave_team(&team, &last).err(),
            Some(Ok(expected))
        );
        assert_eq!(
            fixture.client.try_add_member(&team, &newcomer).err(),
            Some(Ok(expected))
        );
    }
}

/// Shares travel with addresses so a roster that changed underneath a proposal
/// makes it fail instead of paying the wrong person.
#[test]
fn a_split_has_to_name_exactly_the_team_and_add_up() {
    let (fixture, team, members) = team_of(2);
    let captain = members.get_unchecked(0);
    let stranger = Address::generate(&fixture.env);
    let share = |member: &Address, bps| MemberShare {
        member: member.clone(),
        bps,
    };
    let env = &fixture.env;
    let second = members.get_unchecked(1);

    for (shares, expected) in [
        (vec![env, share(&captain, 10_000)], Error::NotTeamMember),
        (
            vec![env, share(&captain, 5_000), share(&stranger, 5_000)],
            Error::NotTeamMember,
        ),
        (
            vec![env, share(&second, 5_000), share(&captain, 5_000)],
            Error::NotTeamMember,
        ),
        (
            vec![env, share(&captain, 5_000), share(&second, 4_999)],
            Error::ConstitutionInvalid,
        ),
        (
            vec![env, share(&captain, u32::MAX), share(&second, 10_001)],
            Error::ConstitutionInvalid,
        ),
    ] {
        assert_eq!(
            fixture
                .client
                .try_propose_split(&team, &captain, &shares)
                .err(),
            Some(Ok(expected))
        );
    }
}

/// Nobody else is there to disagree.
#[test]
fn a_team_of_one_agrees_with_itself_at_once() {
    let (fixture, team, _) = team_of(1);
    agree(&fixture, team, &[10_000]);

    assert_eq!(weights(&fixture, team), [10_000]);
}

/// An indexer rebuilds the page from events alone, so the last signature has to
/// announce the split and not only the signature.
#[test]
fn the_last_signature_announces_the_split() {
    let (fixture, team, members) = team_of(2);
    let id = fixture.client.propose_split(
        &team,
        &members.get_unchecked(0),
        &split(&fixture, team, &[6_000, 4_000]),
    );
    assert_eq!(fixture.env.events().all().events().len(), 1);

    fixture
        .client
        .approve_split(&team, &members.get_unchecked(1), &id);
    assert_eq!(fixture.env.events().all().events().len(), 2);
}

mod roster_changes {
    use super::*;

    /// The people who stayed signed for how they stand relative to one another,
    /// and that is what they keep.
    #[test]
    fn somebody_leaving_takes_only_their_own_part() {
        let (fixture, team, members) = team_of(3);
        agree(&fixture, team, &[5_000, 3_000, 2_000]);

        fixture.client.leave_team(&team, &members.get_unchecked(1));

        assert_eq!(weights(&fixture, team), [5_000, 2_000]);
        assert_eq!(fixture.client.team_by_id(&team).members.len(), 2);
    }

    /// A proposal names everybody on the team. Once one of them has gone it is
    /// about a team that no longer exists, and it must not become unanimous
    /// because the person holding out left.
    #[test]
    fn a_holdout_leaving_does_not_complete_the_proposal() {
        let (fixture, team, members) = team_of(3);
        let id = fixture.client.propose_split(
            &team,
            &members.get_unchecked(0),
            &split(&fixture, team, &[8_000, 1_000, 1_000]),
        );
        fixture
            .client
            .approve_split(&team, &members.get_unchecked(1), &id);
        fixture.client.leave_team(&team, &members.get_unchecked(2));

        assert_eq!(fixture.client.team_split(&team), None);
        assert_eq!(fixture.client.split_proposal(&team), None);
    }

    /// Somebody who joins while a split is being signed was never asked about
    /// it. The identifier is not reused either, so signatures gathered before
    /// they arrived cannot be spent on whatever is proposed next.
    #[test]
    fn a_newcomer_voids_what_was_being_signed() {
        let (fixture, team, members) = team_of(2);
        let captain = members.get_unchecked(0);
        let stale =
            fixture
                .client
                .propose_split(&team, &captain, &split(&fixture, team, &[9_000, 1_000]));

        fixture.client.add_member(&team, &admitted(&fixture));
        assert_eq!(fixture.client.split_proposal(&team), None);

        let fresh = fixture.client.propose_split(
            &team,
            &captain,
            &split(&fixture, team, &[4_000, 3_000, 3_000]),
        );
        assert!(fresh > stale);
        assert_eq!(
            fixture
                .client
                .try_approve_split(&team, &members.get_unchecked(1), &stale)
                .err(),
            Some(Ok(Error::CaseNotOpen))
        );
    }

    /// Only the captain and the newcomer sign a join. If it could move money,
    /// a captain could dilute a teammate by admitting friends.
    #[test]
    fn a_newcomer_takes_nothing_from_an_agreed_split() {
        let (fixture, team, _) = team_of(2);
        agree(&fixture, team, &[6_000, 4_000]);

        fixture.client.add_member(&team, &admitted(&fixture));
        assert_eq!(weights(&fixture, team), [6_000, 4_000, 0]);

        agree(&fixture, team, &[5_000, 3_000, 2_000]);
        assert_eq!(weights(&fixture, team), [5_000, 3_000, 2_000]);
    }

    /// Nobody left holds any weight, so there is no ratio to keep.
    #[test]
    fn a_team_left_with_no_weight_shares_equally() {
        let (fixture, team, members) = team_of(3);
        agree(&fixture, team, &[10_000, 0, 0]);

        fixture.client.leave_team(&team, &members.get_unchecked(0));

        assert_eq!(fixture.client.team_split(&team), None);
    }

    #[test]
    fn a_captain_who_leaves_hands_the_team_to_the_next_member() {
        let (fixture, team, members) = team_of(2);
        fixture.client.leave_team(&team, &members.get_unchecked(0));

        let left = fixture.client.team_by_id(&team);
        assert_eq!(left.captain, members.get_unchecked(1));
        assert_eq!(left.members, vec![&fixture.env, members.get_unchecked(1)]);
    }

    /// An entry with nobody behind it could still win a prize no one can take.
    #[test]
    fn the_last_member_cannot_leave() {
        let (fixture, team, members) = team_of(1);

        assert_eq!(
            fixture
                .client
                .try_leave_team(&team, &members.get_unchecked(0))
                .err(),
            Some(Ok(Error::TeamJoinRejected))
        );
    }

    #[test]
    fn whoever_left_is_free_to_join_somebody_else() {
        let (fixture, team, members) = team_of(2);
        let member = members.get_unchecked(1);
        fixture.client.leave_team(&team, &member);

        assert!(fixture.client.membership(&member).is_empty());
        assert_eq!(
            fixture.client.try_leave_team(&team, &member).err(),
            Some(Ok(Error::NotTeamMember))
        );

        let second = fixture.client.create_team(&member);
        assert_eq!(
            fixture.client.membership(&member),
            vec![&fixture.env, second]
        );
    }
}

mod payout {
    use super::*;

    const FIRST_PRIZE: i128 = 5_000;

    fn pay(settled: &Settled) -> std::vec::Vec<i128> {
        let team = settled.winner_team(&symbol_short!("payments"), 1);
        let before = settled.vault.balance();
        let members = settled.fixture.client.team_by_id(&team).members;
        let paid: std::vec::Vec<i128> = members
            .iter()
            .map(|member| {
                let share =
                    settled
                        .fixture
                        .client
                        .settle_prize(&symbol_short!("payments"), &1, &member);
                assert_eq!(settled.token.balance(&member), share);

                share
            })
            .collect();

        assert_eq!(before - settled.vault.balance(), FIRST_PRIZE);
        assert!(settled
            .fixture
            .client
            .is_paid(&symbol_short!("payments"), &1));

        paid
    }

    #[test]
    fn the_vault_pays_the_split_the_team_signed() {
        let settled = Settled::open_arranged(3, |fixture, team| {
            agree(fixture, team, &[5_000, 3_000, 2_000]);
        });

        assert_eq!(pay(&settled), [2_500, 1_500, 1_000]);
    }

    /// One signature short, the money moves as if nobody had proposed anything.
    #[test]
    fn a_split_missing_one_signature_never_reaches_the_money() {
        let settled = Settled::open_arranged(3, |fixture, team| {
            let members = fixture.client.team_by_id(&team).members;
            let id = fixture.client.propose_split(
                &team,
                &members.get_unchecked(0),
                &split(fixture, team, &[10_000, 0, 0]),
            );
            fixture
                .client
                .approve_split(&team, &members.get_unchecked(1), &id);
        });

        assert_eq!(pay(&settled), [1_667, 1_667, 1_666]);
    }

    /// The leftover unit goes to somebody taking part. A member who signed for
    /// nothing gets nothing, and still does not hold the position open.
    #[test]
    fn the_remainder_skips_a_member_who_takes_nothing() {
        let settled = Settled::open_arranged(3, |fixture, team| {
            agree(fixture, team, &[0, 3_333, 6_667]);
        });

        assert_eq!(pay(&settled), [0, 1_667, 3_333]);
    }

    /// Five to two after a third of the team walked out.
    #[test]
    fn the_whole_prize_is_paid_after_somebody_leaves() {
        let settled = Settled::open_arranged(3, |fixture, team| {
            let members = fixture.client.team_by_id(&team).members;
            agree(fixture, team, &[5_000, 3_000, 2_000]);
            fixture.client.leave_team(&team, &members.get_unchecked(1));
        });

        assert_eq!(pay(&settled), [3_572, 1_428]);
    }

    /// A milestone is part of the same prize, so it follows the same split.
    #[test]
    fn a_milestone_pays_the_split_the_team_signed() {
        let settled = Settled::open_arranged_with_milestone(2, |fixture, team| {
            agree(fixture, team, &[7_000, 3_000]);
        });
        let client = &settled.fixture.client;
        let track = symbol_short!("payments");
        let hash = BytesN::from_array(&settled.fixture.env, &[8u8; 32]);
        let members = client.team_by_id(&settled.winner_team(&track, 1)).members;
        let judge = client.constitution().judges.get_unchecked(0).judge;

        client.submit_milestone_evidence(&members.get_unchecked(0), &track, &1, &0, &hash);
        client.approve_milestone(&settled.fixture.organizer, &track, &1, &0, &hash);
        client.approve_milestone(&judge, &track, &1, &0, &hash);

        let paid: std::vec::Vec<i128> = members
            .iter()
            .map(|member| client.pay_milestone(&track, &1, &0, &member))
            .collect();

        assert_eq!(paid, [1_400, 600]);
    }
}
