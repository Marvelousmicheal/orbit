//! Orbit: rotating savings circles on Stellar.
//!
//! A circle is a group of members who each pay the same `contribution` every
//! round. Each round, one member (in join order) receives the whole pot. After
//! every member has had a turn, the circle is complete.
//!
//! Members put down a `collateral` deposit when they join. If a member misses a
//! round's deadline, anyone can call `settle`, which covers the missing payment
//! from that member's collateral so the round can still pay out. Leftover
//! collateral is returned when the circle completes.
//!
//! One deployed contract holds every circle, keyed by a numeric id.

#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, token,
    Address, Env, String, Vec,
};

#[cfg(test)]
mod test;

// ---------------------------------------------------------------------------
// Limits and storage lifetimes
// ---------------------------------------------------------------------------

pub const MIN_MEMBERS: u32 = 2;
/// The last transaction of a circle refunds every deposit and updates every
/// member's record, so its cost grows with the circle. Measured in
/// `test::max_size_circle_fits_network_limits`: 20 members uses about a fifth
/// of testnet's memory limit, while 40 members goes over it and could never
/// finish.
pub const MAX_MEMBERS: u32 = 20;
/// Shortest allowed round, in seconds (useful for demos; real circles use days or weeks).
pub const MIN_PERIOD: u64 = 60;
pub const MAX_NAME_LEN: u32 = 64;

const DAY_IN_LEDGERS: u32 = 17_280;
const TTL_THRESHOLD: u32 = 30 * DAY_IN_LEDGERS;
const TTL_EXTEND_TO: u32 = 90 * DAY_IN_LEDGERS;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    CircleNotFound = 1,
    InvalidContribution = 2,
    InvalidCollateral = 3,
    InvalidPeriod = 4,
    InvalidMemberCount = 5,
    InvalidName = 6,
    NotForming = 7,
    NotActive = 8,
    AlreadyMember = 9,
    NotMember = 10,
    CircleFull = 11,
    AlreadyPaid = 12,
    DeadlineNotReached = 13,
    NotCreator = 14,
    CreatorCannotLeave = 15,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Status {
    /// Waiting for members to join.
    Forming,
    /// Full and running rounds.
    Active,
    /// Every member has received a payout.
    Completed,
    /// Cancelled by the creator before it started.
    Cancelled,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Circle {
    pub id: u32,
    pub name: String,
    pub creator: Address,
    /// Stablecoin (Stellar Asset Contract or any SEP-41 token).
    pub token: Address,
    /// Amount every member pays each round.
    pub contribution: i128,
    /// Deposit each member puts down on joining.
    pub collateral: i128,
    /// Round length in seconds.
    pub period: u64,
    pub max_members: u32,
    /// Payout order is join order: `members[round]` is paid in `round`.
    pub members: Vec<Address>,
    pub status: Status,
    /// Current round, starting at 0.
    pub round: u32,
    /// Unix time (seconds) by which this round's contributions are due.
    pub deadline: u64,
    /// Members who have paid (or been covered) this round.
    pub paid_count: u32,
    /// Amount collected so far this round.
    pub pot: i128,
}

/// A member's standing inside one circle.
#[contracttype]
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct MemberInfo {
    pub collateral_left: i128,
    pub missed: u32,
}

/// A member's track record across every circle in this contract.
#[contracttype]
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct Stats {
    pub circles_completed: u32,
    pub on_time: u32,
    pub late: u32,
    pub missed: u32,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Count,
    Circle(u32),
    Member(u32, Address),
    Paid(u32, u32, Address),
    Stats(Address),
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Created {
    #[topic]
    pub circle_id: u32,
    pub creator: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Joined {
    #[topic]
    pub circle_id: u32,
    pub member: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Left {
    #[topic]
    pub circle_id: u32,
    pub member: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Started {
    #[topic]
    pub circle_id: u32,
    pub deadline: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Contributed {
    #[topic]
    pub circle_id: u32,
    pub member: Address,
    pub round: u32,
    pub late: bool,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Missed {
    #[topic]
    pub circle_id: u32,
    pub member: Address,
    pub round: u32,
    pub covered: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PaidOut {
    #[topic]
    pub circle_id: u32,
    pub recipient: Address,
    pub round: u32,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Completed {
    #[topic]
    pub circle_id: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Cancelled {
    #[topic]
    pub circle_id: u32,
}

// ---------------------------------------------------------------------------
// Contract
// ---------------------------------------------------------------------------

#[contract]
pub struct CircleContract;

#[contractimpl]
impl CircleContract {
    /// Create a circle. The creator joins as the first member (and so is paid
    /// first) and puts down their collateral now.
    #[allow(clippy::too_many_arguments)] // one call creates a fully configured circle
    pub fn create_circle(
        env: Env,
        creator: Address,
        name: String,
        token: Address,
        contribution: i128,
        collateral: i128,
        period: u64,
        max_members: u32,
    ) -> u32 {
        creator.require_auth();

        if name.is_empty() || name.len() > MAX_NAME_LEN {
            panic_with_error!(&env, Error::InvalidName);
        }
        if contribution <= 0 {
            panic_with_error!(&env, Error::InvalidContribution);
        }
        if collateral < 0 {
            panic_with_error!(&env, Error::InvalidCollateral);
        }
        if period < MIN_PERIOD {
            panic_with_error!(&env, Error::InvalidPeriod);
        }
        if !(MIN_MEMBERS..=MAX_MEMBERS).contains(&max_members) {
            panic_with_error!(&env, Error::InvalidMemberCount);
        }

        let id: u32 = env.storage().instance().get(&DataKey::Count).unwrap_or(0);
        env.storage().instance().set(&DataKey::Count, &(id + 1));
        bump_instance(&env);

        let mut circle = Circle {
            id,
            name,
            creator: creator.clone(),
            token,
            contribution,
            collateral,
            period,
            max_members,
            members: Vec::new(&env),
            status: Status::Forming,
            round: 0,
            deadline: 0,
            paid_count: 0,
            pot: 0,
        };

        Created {
            circle_id: id,
            creator: creator.clone(),
        }
        .publish(&env);

        add_member(&env, &mut circle, &creator);
        save_circle(&env, &circle);
        id
    }

    /// Join a forming circle, paying the collateral deposit. The circle starts
    /// automatically when the last seat is filled.
    pub fn join(env: Env, circle_id: u32, member: Address) {
        member.require_auth();
        bump_instance(&env);
        let mut circle = load_circle(&env, circle_id);

        if circle.status != Status::Forming {
            panic_with_error!(&env, Error::NotForming);
        }
        if circle.members.contains(&member) {
            panic_with_error!(&env, Error::AlreadyMember);
        }
        if circle.members.len() >= circle.max_members {
            panic_with_error!(&env, Error::CircleFull);
        }

        add_member(&env, &mut circle, &member);
        save_circle(&env, &circle);
    }

    /// Leave a circle that has not started yet. Collateral is refunded.
    pub fn leave(env: Env, circle_id: u32, member: Address) {
        member.require_auth();
        bump_instance(&env);
        let mut circle = load_circle(&env, circle_id);

        if circle.status != Status::Forming {
            panic_with_error!(&env, Error::NotForming);
        }
        if member == circle.creator {
            panic_with_error!(&env, Error::CreatorCannotLeave);
        }
        let index = match circle.members.first_index_of(&member) {
            Some(i) => i,
            None => panic_with_error!(&env, Error::NotMember),
        };

        refund_collateral(&env, &circle, &member);
        circle.members.remove(index);
        env.storage()
            .persistent()
            .remove(&DataKey::Member(circle_id, member.clone()));
        save_circle(&env, &circle);

        Left { circle_id, member }.publish(&env);
    }

    /// Cancel a circle that has not started yet. Everyone's collateral is refunded.
    pub fn cancel(env: Env, circle_id: u32, creator: Address) {
        creator.require_auth();
        bump_instance(&env);
        let mut circle = load_circle(&env, circle_id);

        if circle.creator != creator {
            panic_with_error!(&env, Error::NotCreator);
        }
        if circle.status != Status::Forming {
            panic_with_error!(&env, Error::NotForming);
        }

        for member in circle.members.iter() {
            refund_collateral(&env, &circle, &member);
        }
        circle.status = Status::Cancelled;
        save_circle(&env, &circle);

        Cancelled { circle_id }.publish(&env);
    }

    /// Pay this round's contribution. If this is the last payment the round
    /// needs, the pot is paid out straight away.
    pub fn contribute(env: Env, circle_id: u32, member: Address) {
        member.require_auth();
        bump_instance(&env);
        let mut circle = load_circle(&env, circle_id);

        if circle.status != Status::Active {
            panic_with_error!(&env, Error::NotActive);
        }
        if !circle.members.contains(&member) {
            panic_with_error!(&env, Error::NotMember);
        }
        let paid_key = DataKey::Paid(circle_id, circle.round, member.clone());
        if env.storage().persistent().has(&paid_key) {
            panic_with_error!(&env, Error::AlreadyPaid);
        }

        token::TokenClient::new(&env, &circle.token).transfer(
            &member,
            env.current_contract_address(),
            &circle.contribution,
        );

        set_persistent(&env, &paid_key, &true);
        // Their deposit record is otherwise only written when they join; keep
        // it from expiring during a long circle.
        env.storage().persistent().extend_ttl(
            &DataKey::Member(circle_id, member.clone()),
            TTL_THRESHOLD,
            TTL_EXTEND_TO,
        );
        circle.paid_count += 1;
        circle.pot += circle.contribution;

        let late = env.ledger().timestamp() > circle.deadline;
        update_stats(&env, &member, |s| {
            if late {
                s.late += 1
            } else {
                s.on_time += 1
            }
        });

        Contributed {
            circle_id,
            member,
            round: circle.round,
            late,
        }
        .publish(&env);

        if circle.paid_count == circle.members.len() {
            pay_out(&env, &mut circle);
        }
        save_circle(&env, &circle);
    }

    /// After a round's deadline, cover every missing payment from the late
    /// members' collateral and pay out the round. Anyone can call this.
    pub fn settle(env: Env, circle_id: u32) {
        bump_instance(&env);
        let mut circle = load_circle(&env, circle_id);

        if circle.status != Status::Active {
            panic_with_error!(&env, Error::NotActive);
        }
        if env.ledger().timestamp() <= circle.deadline {
            panic_with_error!(&env, Error::DeadlineNotReached);
        }

        for member in circle.members.iter() {
            let paid_key = DataKey::Paid(circle_id, circle.round, member.clone());
            if env.storage().persistent().has(&paid_key) {
                continue;
            }

            let member_key = DataKey::Member(circle_id, member.clone());
            let mut info: MemberInfo = env
                .storage()
                .persistent()
                .get(&member_key)
                .unwrap_or_default();
            let covered = info.collateral_left.min(circle.contribution);
            info.collateral_left -= covered;
            info.missed += 1;
            set_persistent(&env, &member_key, &info);
            set_persistent(&env, &paid_key, &true);

            circle.paid_count += 1;
            circle.pot += covered;
            update_stats(&env, &member, |s| s.missed += 1);

            Missed {
                circle_id,
                member,
                round: circle.round,
                covered,
            }
            .publish(&env);
        }

        pay_out(&env, &mut circle);
        save_circle(&env, &circle);
    }

    // ---- Read-only views -------------------------------------------------

    pub fn get_circle(env: Env, circle_id: u32) -> Circle {
        load_circle(&env, circle_id)
    }

    pub fn circle_count(env: Env) -> u32 {
        env.storage().instance().get(&DataKey::Count).unwrap_or(0)
    }

    pub fn has_paid(env: Env, circle_id: u32, round: u32, member: Address) -> bool {
        env.storage()
            .persistent()
            .has(&DataKey::Paid(circle_id, round, member))
    }

    /// Members who have not paid the current round yet.
    pub fn unpaid(env: Env, circle_id: u32) -> Vec<Address> {
        let circle = load_circle(&env, circle_id);
        let mut out = Vec::new(&env);
        if circle.status != Status::Active {
            return out;
        }
        for member in circle.members.iter() {
            if !env
                .storage()
                .persistent()
                .has(&DataKey::Paid(circle_id, circle.round, member.clone()))
            {
                out.push_back(member);
            }
        }
        out
    }

    pub fn member_info(env: Env, circle_id: u32, member: Address) -> MemberInfo {
        env.storage()
            .persistent()
            .get(&DataKey::Member(circle_id, member))
            .unwrap_or_default()
    }

    pub fn stats(env: Env, member: Address) -> Stats {
        env.storage()
            .persistent()
            .get(&DataKey::Stats(member))
            .unwrap_or_default()
    }
}

// ---------------------------------------------------------------------------
// Internals
// ---------------------------------------------------------------------------

fn load_circle(env: &Env, id: u32) -> Circle {
    match env.storage().persistent().get(&DataKey::Circle(id)) {
        Some(c) => c,
        None => panic_with_error!(env, Error::CircleNotFound),
    }
}

/// Keep the contract's own storage (and so the contract itself) alive while
/// it's being used, not only when circles are created.
fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn save_circle(env: &Env, circle: &Circle) {
    set_persistent(env, &DataKey::Circle(circle.id), circle);
}

fn set_persistent<V: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(
    env: &Env,
    key: &DataKey,
    value: &V,
) {
    env.storage().persistent().set(key, value);
    env.storage()
        .persistent()
        .extend_ttl(key, TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn update_stats(env: &Env, member: &Address, f: impl FnOnce(&mut Stats)) {
    let key = DataKey::Stats(member.clone());
    let mut stats: Stats = env.storage().persistent().get(&key).unwrap_or_default();
    f(&mut stats);
    set_persistent(env, &key, &stats);
}

/// Take the member's collateral, add them to the circle, and start the circle
/// if this filled the last seat.
fn add_member(env: &Env, circle: &mut Circle, member: &Address) {
    if circle.collateral > 0 {
        token::TokenClient::new(env, &circle.token).transfer(
            member,
            env.current_contract_address(),
            &circle.collateral,
        );
    }
    set_persistent(
        env,
        &DataKey::Member(circle.id, member.clone()),
        &MemberInfo {
            collateral_left: circle.collateral,
            missed: 0,
        },
    );
    circle.members.push_back(member.clone());

    Joined {
        circle_id: circle.id,
        member: member.clone(),
    }
    .publish(env);

    if circle.members.len() == circle.max_members {
        circle.status = Status::Active;
        circle.deadline = env.ledger().timestamp() + circle.period;
        Started {
            circle_id: circle.id,
            deadline: circle.deadline,
        }
        .publish(env);
    }
}

fn refund_collateral(env: &Env, circle: &Circle, member: &Address) {
    let key = DataKey::Member(circle.id, member.clone());
    let mut info: MemberInfo = env.storage().persistent().get(&key).unwrap_or_default();
    if info.collateral_left > 0 {
        token::TokenClient::new(env, &circle.token).transfer(
            &env.current_contract_address(),
            member,
            &info.collateral_left,
        );
        info.collateral_left = 0;
        set_persistent(env, &key, &info);
    }
}

/// Pay the pot to this round's recipient and move to the next round, or finish
/// the circle if everyone has had their turn.
fn pay_out(env: &Env, circle: &mut Circle) {
    let recipient = circle.members.get_unchecked(circle.round);
    if circle.pot > 0 {
        token::TokenClient::new(env, &circle.token).transfer(
            &env.current_contract_address(),
            &recipient,
            &circle.pot,
        );
    }

    PaidOut {
        circle_id: circle.id,
        recipient,
        round: circle.round,
        amount: circle.pot,
    }
    .publish(env);

    circle.round += 1;
    circle.paid_count = 0;
    circle.pot = 0;

    if circle.round == circle.members.len() {
        circle.status = Status::Completed;
        for member in circle.members.iter() {
            refund_collateral(env, circle, &member);
            update_stats(env, &member, |s| s.circles_completed += 1);
        }
        Completed {
            circle_id: circle.id,
        }
        .publish(env);
    } else {
        // Keep to the original schedule; if we're already past it (a late
        // settle), give the next round a full period from now.
        let now = env.ledger().timestamp();
        let next = circle.deadline + circle.period;
        circle.deadline = if next > now { next } else { now + circle.period };
    }
}
