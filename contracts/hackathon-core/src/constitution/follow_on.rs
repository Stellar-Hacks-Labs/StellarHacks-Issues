use soroban_sdk::{contracttype, BytesN, Symbol, Vec};

use crate::constitution::scoring::PrizeTier;
use crate::errors::Error;

/// One later payment held back from a prize position.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MilestoneSpec {
    /// Amount frozen at the lock, in the smallest unit of the prize asset.
    pub amount: i128,
    /// Digest of the written description of what the winner must ship.
    pub description_hash: BytesN<32>,
    /// Unix seconds after which an unpaid milestone follows the refund route.
    pub deadline: u64,
    /// How many judges must approve, on top of the organizer.
    pub judge_approvals: u32,
}

/// Splits one prize position into an immediate payment and later milestones.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct FollowOnPlan {
    pub track: Symbol,
    pub rank: u32,
    /// Paid with the ordinary prize settlement.
    pub immediate: i128,
    pub milestones: Vec<MilestoneSpec>,
}

/// Rejects a follow-on table that does not add back up to the prize table.
pub fn validate_follow_on(
    plans: &Vec<FollowOnPlan>,
    tiers: &Vec<PrizeTier>,
    judge_count: u32,
) -> Result<(), Error> {
    for (index, plan) in plans.iter().enumerate() {
        if plan.immediate <= 0 || plan.milestones.is_empty() {
            return Err(Error::ConstitutionInvalid);
        }

        let mut total = plan.immediate;
        for milestone in plan.milestones.iter() {
            if milestone.amount <= 0
                || milestone.deadline == 0
                || milestone.judge_approvals > judge_count
                || milestone.description_hash == BytesN::from_array(tiers.env(), &[0u8; 32])
            {
                return Err(Error::ConstitutionInvalid);
            }

            total = total
                .checked_add(milestone.amount)
                .ok_or(Error::ConstitutionInvalid)?;
        }

        let tier = tiers
            .iter()
            .find(|tier| tier.track == plan.track && tier.rank == plan.rank)
            .ok_or(Error::ConstitutionInvalid)?;

        if total != tier.amount {
            return Err(Error::ConstitutionInvalid);
        }

        for other in plans.iter().skip(index + 1) {
            if other.track == plan.track && other.rank == plan.rank {
                return Err(Error::ConstitutionInvalid);
            }
        }
    }

    Ok(())
}
