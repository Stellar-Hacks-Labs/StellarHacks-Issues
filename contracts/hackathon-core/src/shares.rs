use soroban_sdk::{contracttype, Address, Env, Vec};

use crate::errors::Error;
use crate::roster::Team;

/// An agreed split names every member's part in basis points, and the parts
/// add up to this.
pub const SPLIT_TOTAL_BPS: u32 = 10_000;

/// How long a proposed split waits for the rest of the team.
//
// Long enough to cover a weekend, short enough that a proposal somebody
// ignored does not sit there to be completed weeks later by a signature given
// in a different mood. The submission deadline cuts it shorter when it comes
// first.
pub const SPLIT_PROPOSAL_LIFETIME: u64 = 3 * 24 * 60 * 60;

/// One member's part of whatever the team wins.
//
// The address travels with the number rather than being implied by position.
// A roster can change between somebody reading it and their proposal landing,
// and a bare list of numbers would then quietly pay the wrong people.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MemberShare {
    pub member: Address,
    pub bps: u32,
}

/// A split the whole team signed.
//
// The numbers are weights against each other rather than fractions of a fixed
// total. They add up to ten thousand on the day they are agreed; if somebody
// leaves afterwards their weight goes with them and the rest are untouched, so
// what the remaining members signed for, how they stand relative to one
// another, still holds without a second round of signatures.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct TeamSplit {
    /// Which proposal this came from.
    pub proposal: u32,
    pub agreed_at: u64,
    /// One entry per member, in roster order.
    pub shares: Vec<MemberShare>,
}

impl TeamSplit {
    /// Makes room for somebody who joined after the split was agreed.
    //
    // They start at nothing. Any other number would have to come out of parts
    // other people signed for, and the only way to move those is a new
    // proposal that everybody, the newcomer included, agrees to.
    pub fn with_newcomer(&self, member: &Address) -> TeamSplit {
        let mut shares = self.shares.clone();
        shares.push_back(MemberShare {
            member: member.clone(),
            bps: 0,
        });

        TeamSplit {
            shares,
            ..self.clone()
        }
    }

    /// The same split without one member, or nothing when no weight is left.
    //
    // Whoever remains may all have agreed to take nothing. There is no ratio to
    // keep in that case, so the team falls back to equal shares instead of
    // leaving a prize that divides by zero.
    pub fn without(&self, env: &Env, member: &Address) -> Option<TeamSplit> {
        let mut shares = Vec::new(env);
        for share in self.shares.iter() {
            if &share.member != member {
                shares.push_back(share);
            }
        }

        if shares.iter().all(|share| share.bps == 0) {
            return None;
        }

        Some(TeamSplit {
            shares,
            ..self.clone()
        })
    }
}

/// A split waiting for the rest of the team.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SplitProposal {
    /// Counts up per team and is never reused.
    //
    // An approval names it, so a signature given for one set of numbers cannot
    // land on another.
    pub id: u32,
    pub proposer: Address,
    pub shares: Vec<MemberShare>,
    pub expires_at: u64,
    /// Who has signed so far, the proposer first.
    pub approvals: Vec<Address>,
}

impl SplitProposal {
    /// Records one more signature.
    pub fn approve(&self, member: &Address, now: u64) -> Result<SplitProposal, Error> {
        if now > self.expires_at {
            return Err(Error::CaseNotOpen);
        }
        if self.approvals.contains(member) {
            return Err(Error::AlreadySigned);
        }

        let mut approvals = self.approvals.clone();
        approvals.push_back(member.clone());

        Ok(SplitProposal {
            approvals,
            ..self.clone()
        })
    }

    /// Whether every current member has signed.
    //
    // Asked of the roster by name rather than by comparing two counts, because
    // this is the one condition the whole feature rests on.
    pub fn is_unanimous(&self, team: &Team) -> bool {
        team.members
            .iter()
            .all(|member| self.approvals.contains(&member))
    }
}

/// Rejects a split that does not describe this team exactly.
pub fn validate_shares(team: &Team, shares: &Vec<MemberShare>) -> Result<(), Error> {
    if shares.len() != team.size() {
        return Err(Error::NotTeamMember);
    }

    let mut total: u32 = 0;
    for (share, member) in shares.iter().zip(team.members.iter()) {
        if share.member != member {
            return Err(Error::NotTeamMember);
        }
        total = total
            .checked_add(share.bps)
            .ok_or(Error::ConstitutionInvalid)?;
    }

    if total != SPLIT_TOTAL_BPS {
        return Err(Error::ConstitutionInvalid);
    }

    Ok(())
}
