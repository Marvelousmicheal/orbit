#![cfg(test)]
extern crate std;

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token::{StellarAssetClient, TokenClient},
    Address, Env, String,
};

/// The contract panics with typed errors; `try_*` calls surface them as host errors.
fn err(e: Error) -> soroban_sdk::Error {
    soroban_sdk::Error::from_contract_error(e as u32)
}

const CONTRIBUTION: i128 = 1_000_000_000; // 100 USDC (7 decimals)
const COLLATERAL: i128 = 1_000_000_000;
const PERIOD: u64 = 7 * 24 * 60 * 60; // one week
const START_BALANCE: i128 = 10_000_000_000;

struct Setup<'a> {
    env: Env,
    client: CircleContractClient<'a>,
    token: TokenClient<'a>,
    token_id: Address,
    users: std::vec::Vec<Address>,
}

fn setup(n: usize) -> Setup<'static> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_000_000);

    let issuer = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(issuer);
    let token_id = sac.address();
    let minter = StellarAssetClient::new(&env, &token_id);

    let users: std::vec::Vec<Address> = (0..n).map(|_| Address::generate(&env)).collect();
    for u in &users {
        minter.mint(u, &START_BALANCE);
    }

    let contract_id = env.register(CircleContract, ());
    let client = CircleContractClient::new(&env, &contract_id);
    let token = TokenClient::new(&env, &token_id);

    Setup {
        env,
        client,
        token,
        token_id,
        users,
    }
}

fn create(s: &Setup, members: u32) -> u32 {
    s.client.create_circle(
        &s.users[0],
        &String::from_str(&s.env, "Friday Circle"),
        &s.token_id,
        &CONTRIBUTION,
        &COLLATERAL,
        &PERIOD,
        &members,
    )
}

/// Create a circle of `n` and have everyone join, so it is Active.
fn full_circle(s: &Setup, n: u32) -> u32 {
    let id = create(s, n);
    for u in s.users.iter().skip(1).take(n as usize - 1) {
        s.client.join(&id, u);
    }
    id
}

fn advance(s: &Setup, secs: u64) {
    let now = s.env.ledger().timestamp();
    s.env.ledger().set_timestamp(now + secs);
}

#[test]
fn happy_path_everyone_gets_one_pot() {
    let s = setup(3);
    let id = create(&s, 3);

    let c = s.client.get_circle(&id);
    assert_eq!(c.status, Status::Forming);
    assert_eq!(c.members.len(), 1);
    assert_eq!(s.token.balance(&s.users[0]), START_BALANCE - COLLATERAL);

    s.client.join(&id, &s.users[1]);
    s.client.join(&id, &s.users[2]);

    let c = s.client.get_circle(&id);
    assert_eq!(c.status, Status::Active);
    assert_eq!(c.deadline, 1_000_000 + PERIOD);

    for round in 0..3u32 {
        for u in &s.users {
            s.client.contribute(&id, u);
        }
        let c = s.client.get_circle(&id);
        if round < 2 {
            assert_eq!(c.round, round + 1);
            assert_eq!(c.pot, 0);
            assert_eq!(c.paid_count, 0);
        }
    }

    let c = s.client.get_circle(&id);
    assert_eq!(c.status, Status::Completed);

    // Each member paid 3 contributions and received one pot of 3: back where
    // they started, collateral included.
    for u in &s.users {
        assert_eq!(s.token.balance(u), START_BALANCE);
        let st = s.client.stats(u);
        assert_eq!(st.circles_completed, 1);
        assert_eq!(st.on_time, 3);
        assert_eq!(st.late, 0);
        assert_eq!(st.missed, 0);
    }
    assert_eq!(s.token.balance(&s.client.address), 0);
}

#[test]
fn payout_goes_to_members_in_join_order() {
    let s = setup(3);
    let id = full_circle(&s, 3);

    // Round 0: everyone pays, member 0 receives 3 contributions.
    for u in &s.users {
        s.client.contribute(&id, u);
    }
    assert_eq!(
        s.token.balance(&s.users[0]),
        START_BALANCE - COLLATERAL - CONTRIBUTION + 3 * CONTRIBUTION
    );
    assert_eq!(
        s.token.balance(&s.users[1]),
        START_BALANCE - COLLATERAL - CONTRIBUTION
    );
}

#[test]
fn late_payment_is_recorded_but_accepted() {
    let s = setup(2);
    let id = full_circle(&s, 2);

    s.client.contribute(&id, &s.users[0]);
    advance(&s, PERIOD + 1);
    s.client.contribute(&id, &s.users[1]);

    assert_eq!(s.client.stats(&s.users[0]).on_time, 1);
    assert_eq!(s.client.stats(&s.users[1]).late, 1);
    assert_eq!(s.client.get_circle(&id).round, 1);
}

#[test]
fn settle_covers_missed_payment_from_collateral() {
    let s = setup(3);
    let id = full_circle(&s, 3);

    s.client.contribute(&id, &s.users[0]);
    s.client.contribute(&id, &s.users[1]);
    assert_eq!(s.client.unpaid(&id).len(), 1);

    advance(&s, PERIOD + 1);
    s.client.settle(&id);

    // Member 0 still received a full pot.
    assert_eq!(
        s.token.balance(&s.users[0]),
        START_BALANCE - COLLATERAL - CONTRIBUTION + 3 * CONTRIBUTION
    );
    let info = s.client.member_info(&id, &s.users[2]);
    assert_eq!(info.collateral_left, 0);
    assert_eq!(info.missed, 1);
    assert_eq!(s.client.stats(&s.users[2]).missed, 1);

    let c = s.client.get_circle(&id);
    assert_eq!(c.round, 1);
    assert_eq!(c.deadline, 1_000_000 + 2 * PERIOD);
}

#[test]
fn settle_with_no_collateral_left_pays_a_smaller_pot() {
    let s = setup(2);
    let id = full_circle(&s, 2);

    // Member 1 misses round 0 (collateral covers it) and round 1 (nothing left).
    s.client.contribute(&id, &s.users[0]);
    advance(&s, PERIOD + 1);
    s.client.settle(&id);

    s.client.contribute(&id, &s.users[0]);
    advance(&s, PERIOD + 1);
    s.client.settle(&id);

    let c = s.client.get_circle(&id);
    assert_eq!(c.status, Status::Completed);
    // Member 1 got only member 0's contribution in round 1.
    assert_eq!(
        s.token.balance(&s.users[1]),
        START_BALANCE - COLLATERAL + CONTRIBUTION
    );
    assert_eq!(s.token.balance(&s.client.address), 0);
}

#[test]
fn settle_before_deadline_fails() {
    let s = setup(2);
    let id = full_circle(&s, 2);
    assert_eq!(
        s.client.try_settle(&id),
        Err(Ok(err(Error::DeadlineNotReached)))
    );
}

#[test]
fn cannot_pay_twice_in_a_round() {
    let s = setup(3);
    let id = full_circle(&s, 3);
    s.client.contribute(&id, &s.users[0]);
    assert_eq!(
        s.client.try_contribute(&id, &s.users[0]),
        Err(Ok(err(Error::AlreadyPaid)))
    );
}

#[test]
fn outsiders_cannot_contribute() {
    let s = setup(3);
    let id = full_circle(&s, 2);
    assert_eq!(
        s.client.try_contribute(&id, &s.users[2]),
        Err(Ok(err(Error::NotMember)))
    );
}

#[test]
fn cannot_contribute_before_circle_starts() {
    let s = setup(2);
    let id = create(&s, 3);
    assert_eq!(
        s.client.try_contribute(&id, &s.users[0]),
        Err(Ok(err(Error::NotActive)))
    );
}

#[test]
fn join_rules() {
    let s = setup(3);
    let id = create(&s, 2);
    assert_eq!(
        s.client.try_join(&id, &s.users[0]),
        Err(Ok(err(Error::AlreadyMember)))
    );
    s.client.join(&id, &s.users[1]);
    // Now full and active.
    assert_eq!(
        s.client.try_join(&id, &s.users[2]),
        Err(Ok(err(Error::NotForming)))
    );
    assert_eq!(
        s.client.try_join(&99, &s.users[2]),
        Err(Ok(err(Error::CircleNotFound)))
    );
}

#[test]
fn leave_refunds_collateral() {
    let s = setup(3);
    let id = create(&s, 3);
    s.client.join(&id, &s.users[1]);
    assert_eq!(s.token.balance(&s.users[1]), START_BALANCE - COLLATERAL);

    s.client.leave(&id, &s.users[1]);
    assert_eq!(s.token.balance(&s.users[1]), START_BALANCE);
    assert_eq!(s.client.get_circle(&id).members.len(), 1);

    assert_eq!(
        s.client.try_leave(&id, &s.users[0]),
        Err(Ok(err(Error::CreatorCannotLeave)))
    );
    assert_eq!(
        s.client.try_leave(&id, &s.users[2]),
        Err(Ok(err(Error::NotMember)))
    );
}

#[test]
fn cancel_refunds_everyone() {
    let s = setup(3);
    let id = create(&s, 3);
    s.client.join(&id, &s.users[1]);

    assert_eq!(
        s.client.try_cancel(&id, &s.users[1]),
        Err(Ok(err(Error::NotCreator)))
    );
    s.client.cancel(&id, &s.users[0]);

    assert_eq!(s.client.get_circle(&id).status, Status::Cancelled);
    assert_eq!(s.token.balance(&s.users[0]), START_BALANCE);
    assert_eq!(s.token.balance(&s.users[1]), START_BALANCE);
}

#[test]
fn zero_collateral_circle_works() {
    let s = setup(2);
    let id = s.client.create_circle(
        &s.users[0],
        &String::from_str(&s.env, "No deposit"),
        &s.token_id,
        &CONTRIBUTION,
        &0,
        &PERIOD,
        &2,
    );
    s.client.join(&id, &s.users[1]);
    for _ in 0..2 {
        for u in &s.users {
            s.client.contribute(&id, u);
        }
    }
    assert_eq!(s.client.get_circle(&id).status, Status::Completed);
    assert_eq!(s.token.balance(&s.users[0]), START_BALANCE);
}

#[test]
fn create_validates_inputs() {
    let s = setup(1);
    let name = String::from_str(&s.env, "x");
    let u = &s.users[0];
    let t = &s.token_id;

    assert_eq!(
        s.client
            .try_create_circle(u, &name, t, &0, &0, &PERIOD, &3),
        Err(Ok(err(Error::InvalidContribution)))
    );
    assert_eq!(
        s.client
            .try_create_circle(u, &name, t, &CONTRIBUTION, &-1, &PERIOD, &3),
        Err(Ok(err(Error::InvalidCollateral)))
    );
    assert_eq!(
        s.client
            .try_create_circle(u, &name, t, &CONTRIBUTION, &0, &10, &3),
        Err(Ok(err(Error::InvalidPeriod)))
    );
    assert_eq!(
        s.client
            .try_create_circle(u, &name, t, &CONTRIBUTION, &0, &PERIOD, &1),
        Err(Ok(err(Error::InvalidMemberCount)))
    );
    assert_eq!(
        s.client.try_create_circle(
            u,
            &String::from_str(&s.env, ""),
            t,
            &CONTRIBUTION,
            &0,
            &PERIOD,
            &3
        ),
        Err(Ok(err(Error::InvalidName)))
    );
}

#[test]
fn circles_are_independent() {
    let s = setup(4);
    let a = full_circle(&s, 2);
    let b = s.client.create_circle(
        &s.users[2],
        &String::from_str(&s.env, "Second"),
        &s.token_id,
        &CONTRIBUTION,
        &COLLATERAL,
        &PERIOD,
        &2,
    );
    s.client.join(&b, &s.users[3]);

    assert_eq!(s.client.circle_count(), 2);
    s.client.contribute(&a, &s.users[0]);
    assert!(s.client.has_paid(&a, &0, &s.users[0]));
    assert!(!s.client.has_paid(&b, &0, &s.users[0]));
    assert_eq!(s.client.unpaid(&b).len(), 2);
}
