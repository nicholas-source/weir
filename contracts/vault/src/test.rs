extern crate std;

use super::{lock, unlock, Error, Vault, VaultClient, VIRTUAL_SHARES};
use proptest::prelude::*;
use soroban_sdk::{
    testutils::Address as _,
    token::{StellarAssetClient, TokenClient},
    Address, Env,
};

struct Setup<'a> {
    env: Env,
    vault: VaultClient<'a>,
    usdc: TokenClient<'a>,
    usdc_admin: StellarAssetClient<'a>,
}

fn setup<'a>() -> Setup<'a> {
    let env = Env::default();
    env.mock_all_auths();
    let issuer = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(issuer);
    let usdc = TokenClient::new(&env, &sac.address());
    let usdc_admin = StellarAssetClient::new(&env, &sac.address());
    let admin = Address::generate(&env);
    let id = env.register(Vault, (admin, sac.address()));
    let vault = VaultClient::new(&env, &id);
    Setup {
        env,
        vault,
        usdc,
        usdc_admin,
    }
}

fn funded(s: &Setup, amount: i128) -> Address {
    let who = Address::generate(&s.env);
    s.usdc_admin.mint(&who, &amount);
    who
}

const USDC: i128 = 10_000_000; // 7 decimals

#[test]
fn first_deposit_mints_shares_and_moves_usdc() {
    let s = setup();
    let lp = funded(&s, 1_000 * USDC);
    let shares = s.vault.deposit(&lp, &(1_000 * USDC));
    assert_eq!(shares, 1_000 * USDC * VIRTUAL_SHARES);
    assert_eq!(s.vault.shares(&lp), shares);
    assert_eq!(s.usdc.balance(&lp), 0);
    let st = s.vault.state();
    assert_eq!(st.total_assets, 1_000 * USDC);
    assert_eq!(st.free_assets, 1_000 * USDC);
    assert_eq!(st.locked, 0);
}

#[test]
fn deposit_then_full_withdraw_returns_everything() {
    let s = setup();
    let lp = funded(&s, 500 * USDC);
    let shares = s.vault.deposit(&lp, &(500 * USDC));
    let back = s.vault.withdraw(&lp, &shares);
    assert_eq!(back, 500 * USDC);
    assert_eq!(s.usdc.balance(&lp), 500 * USDC);
    assert_eq!(s.vault.shares(&lp), 0);
}

#[test]
fn zero_and_negative_amounts_are_refused() {
    let s = setup();
    let lp = funded(&s, USDC);
    assert_eq!(s.vault.try_deposit(&lp, &0), Err(Ok(Error::InvalidAmount)));
    assert_eq!(s.vault.try_deposit(&lp, &-5), Err(Ok(Error::InvalidAmount)));
    assert_eq!(s.vault.try_withdraw(&lp, &0), Err(Ok(Error::InvalidAmount)));
}

#[test]
fn cannot_withdraw_more_shares_than_owned() {
    let s = setup();
    let lp = funded(&s, 10 * USDC);
    let shares = s.vault.deposit(&lp, &(10 * USDC));
    assert_eq!(
        s.vault.try_withdraw(&lp, &(shares + 1)),
        Err(Ok(Error::InsufficientShares))
    );
    let other = Address::generate(&s.env);
    assert_eq!(
        s.vault.try_withdraw(&other, &1),
        Err(Ok(Error::InsufficientShares))
    );
}

#[test]
fn locked_collateral_cannot_be_withdrawn() {
    let s = setup();
    let lp = funded(&s, 1_000 * USDC);
    let shares = s.vault.deposit(&lp, &(1_000 * USDC));
    s.env
        .as_contract(&s.vault.address, || lock(&s.env, 600 * USDC))
        .unwrap();
    let st = s.vault.state();
    assert_eq!(st.locked, 600 * USDC);
    assert_eq!(st.free_assets, 400 * USDC);
    // Everything at once would dip into the locked 600.
    assert_eq!(
        s.vault.try_withdraw(&lp, &shares),
        Err(Ok(Error::InsufficientFreeAssets))
    );
    // The free part can leave.
    let max = s.vault.max_withdraw_shares(&lp);
    let out = s.vault.withdraw(&lp, &max);
    assert!(out <= 400 * USDC && out > 399 * USDC);
    assert!(s.vault.state().total_assets >= 600 * USDC);
    // After release, the rest can leave too.
    s.env
        .as_contract(&s.vault.address, || unlock(&s.env, 600 * USDC))
        .unwrap();
    let rest = s.vault.shares(&lp);
    s.vault.withdraw(&lp, &rest);
    assert_eq!(s.vault.shares(&lp), 0);
}

#[test]
fn cannot_lock_more_than_free_assets() {
    let s = setup();
    let lp = funded(&s, 100 * USDC);
    s.vault.deposit(&lp, &(100 * USDC));
    let r = s
        .env
        .as_contract(&s.vault.address, || lock(&s.env, 100 * USDC + 1));
    assert_eq!(r, Err(Error::InsufficientFreeAssets));
    assert_eq!(s.vault.state().locked, 0);
    let r = s.env.as_contract(&s.vault.address, || unlock(&s.env, 1));
    assert_eq!(r, Err(Error::InvalidAmount));
}

#[test]
fn premium_income_raises_share_value_for_existing_providers() {
    let s = setup();
    let a = funded(&s, 1_000 * USDC);
    let a_shares = s.vault.deposit(&a, &(1_000 * USDC));
    // Premium paid into the vault by a buyer.
    s.usdc_admin.mint(&s.vault.address, &(100 * USDC));
    let b = funded(&s, 1_000 * USDC);
    let b_shares = s.vault.deposit(&b, &(1_000 * USDC));
    assert!(
        b_shares < a_shares,
        "a later deposit buys fewer shares after income"
    );
    let a_out = s.vault.withdraw(&a, &a_shares);
    assert!(a_out > 1_099 * USDC && a_out <= 1_100 * USDC);
}

#[test]
fn donation_cannot_round_a_later_depositor_to_zero() {
    let s = setup();
    let attacker = funded(&s, 1 + 1_000 * USDC);
    s.vault.deposit(&attacker, &1);
    // Attacker donates a large balance directly to inflate the share price.
    s.usdc
        .transfer(&attacker, &s.vault.address, &(1_000 * USDC));
    let victim = funded(&s, 10 * USDC);
    let shares = s.vault.deposit(&victim, &(10 * USDC));
    assert!(shares > 0);
    let out = s.vault.preview_withdraw(&shares);
    // The victim keeps at least 99.99% of the deposit; the virtual offset absorbs the attack.
    assert!(out * 10_000 >= 10 * USDC * 9_999, "victim kept {out}");
}

// ---- invariants over random sequences ----

#[derive(Clone, Debug)]
enum Op {
    Deposit(u8, i128),
    Withdraw(u8, u16),
    Lock(i128),
    Unlock(i128),
    Income(i128),
}

fn op() -> impl Strategy<Value = Op> {
    prop_oneof![
        (0u8..3, 1i128..5_000 * USDC).prop_map(|(w, a)| Op::Deposit(w, a)),
        (0u8..3, 1u16..=1000).prop_map(|(w, p)| Op::Withdraw(w, p)),
        (1i128..3_000 * USDC).prop_map(Op::Lock),
        (1i128..3_000 * USDC).prop_map(Op::Unlock),
        (1i128..200 * USDC).prop_map(Op::Income),
    ]
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(64))]
    #[test]
    fn locked_never_exceeds_total_and_withdrawals_never_touch_it(ops in proptest::collection::vec(op(), 1..40)) {
        let s = setup();
        let lps = [
            funded(&s, 100_000 * USDC),
            funded(&s, 100_000 * USDC),
            funded(&s, 100_000 * USDC),
        ];
        for o in ops {
            match o {
                Op::Deposit(w, a) => { let _ = s.vault.try_deposit(&lps[w as usize], &a); }
                Op::Withdraw(w, permille) => {
                    let lp = &lps[w as usize];
                    let n = s.vault.shares(lp) * permille as i128 / 1000;
                    let before = s.vault.state();
                    match s.vault.try_withdraw(lp, &n) {
                        Ok(Ok(out)) => {
                            let after = s.vault.state();
                            prop_assert!(out <= before.free_assets);
                            prop_assert_eq!(after.locked, before.locked);
                        }
                        _ => prop_assert_eq!(s.vault.state(), before),
                    }
                }
                Op::Lock(a) => {
                    let env = s.env.clone(); let id = s.vault.address.clone();
                    let free = s.vault.state().free_assets;
                    if a <= free { env.as_contract(&id, || lock(&env, a)).unwrap(); }
                }
                Op::Unlock(a) => {
                    let env = s.env.clone(); let id = s.vault.address.clone();
                    let locked = s.vault.state().locked;
                    if a <= locked { env.as_contract(&id, || unlock(&env, a)).unwrap(); }
                }
                Op::Income(a) => { s.usdc_admin.mint(&s.vault.address, &a); }
            }
            let st = s.vault.state();
            prop_assert!(st.locked >= 0);
            prop_assert!(st.locked <= st.total_assets);
            prop_assert_eq!(st.free_assets, st.total_assets - st.locked);
            let sum: i128 = lps.iter().map(|lp| s.vault.shares(lp)).sum();
            prop_assert_eq!(sum, st.total_shares);
        }
    }
}
