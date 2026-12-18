extern crate std;

use crate::cover::{
    Guard, GuardSetting, Kind, OracleAsset, PriceData, SeriesStatus, SeriesTerms,
    FIX_WINDOW_SECONDS, MAX_SPOT_AGE_SECONDS,
};
use crate::pricing::{call_spread, put_spread, year_fraction, WAD};
use crate::{Error, Vault, VaultClient};
use soroban_sdk::{
    contract, contractimpl, contracttype,
    testutils::{Address as _, Ledger},
    token::{StellarAssetClient, TokenClient},
    Address, Env, Symbol,
};
use std::println;

// ---- a stand-in for the Reflector oracle, implementing only the calls Weir makes ----

#[contracttype]
enum OracleKey {
    Last(OracleAsset),
    At(OracleAsset, u64),
}

#[contract]
pub struct TestOracle;

#[contractimpl]
impl TestOracle {
    pub fn decimals(_env: Env) -> u32 {
        14
    }
    pub fn resolution(_env: Env) -> u32 {
        300
    }
    pub fn lastprice(env: Env, asset: OracleAsset) -> Option<PriceData> {
        env.storage().instance().get(&OracleKey::Last(asset))
    }
    pub fn price(env: Env, asset: OracleAsset, timestamp: u64) -> Option<PriceData> {
        let slot = timestamp - timestamp % 300;
        env.storage()
            .instance()
            .get::<_, i128>(&OracleKey::At(asset, slot))
            .map(|price| PriceData {
                price,
                timestamp: slot,
            })
    }
    pub fn set_at(env: Env, asset: OracleAsset, timestamp: u64, price: i128) {
        env.storage()
            .instance()
            .set(&OracleKey::At(asset, timestamp), &price);
    }
    pub fn set_last(env: Env, asset: OracleAsset, price: i128, timestamp: u64) {
        env.storage()
            .instance()
            .set(&OracleKey::Last(asset), &PriceData { price, timestamp });
    }
}

const USDC: i128 = 10_000_000; // 7 decimals
const EUR: i128 = 10_000_000; // notional, 7 decimals
const PX: i128 = 100_000_000_000_000; // oracle price unit, 14 decimals
const NOW: u64 = 1_797_270_000; // a 300-second slot boundary
const DAY: u64 = 86_400;

struct S<'a> {
    env: Env,
    vault: VaultClient<'a>,
    usdc: TokenClient<'a>,
    usdc_admin: StellarAssetClient<'a>,
    oracle: TestOracleClient<'a>,
    eur: OracleAsset,
}

fn setup<'a>() -> S<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(NOW);
    let issuer = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(issuer);
    let admin = Address::generate(&env);
    let id = env.register(Vault, (admin, sac.address()));
    let oracle_id = env.register(TestOracle, ());
    let s = S {
        vault: VaultClient::new(&env, &id),
        usdc: TokenClient::new(&env, &sac.address()),
        usdc_admin: StellarAssetClient::new(&env, &sac.address()),
        oracle: TestOracleClient::new(&env, &oracle_id),
        eur: OracleAsset::Other(Symbol::new(&env, "EUR")),
        env,
    };
    // 1.07540 EUR/USD, read 100 s ago.
    s.oracle
        .set_last(&s.eur, &(107_540 * PX / 100_000), &(NOW - 100));
    s
}

fn funded(s: &S, amount: i128) -> Address {
    let who = Address::generate(&s.env);
    s.usdc_admin.mint(&who, &amount);
    who
}

/// Strike 1.0808, ceiling 1.1008, 7% volatility, expiry 32 days out.
fn eur_call(s: &S) -> SeriesTerms {
    SeriesTerms {
        oracle: s.oracle.address.clone(),
        asset: s.eur.clone(),
        kind: Kind::Call,
        strike: 108_080 * PX / 100_000,
        bound: 110_080 * PX / 100_000,
        expiry: NOW + 32 * DAY,
        sigma: 7 * WAD / 100,
        max_unchanged_slots: 12,
        guard: GuardSetting::Off,
    }
}

fn seeded(s: &S, assets: i128) {
    let lp = funded(s, assets);
    s.vault.deposit(&lp, &assets);
}

#[test]
fn series_terms_are_validated() {
    let s = setup();
    let good = eur_call(&s);
    let mut bad = good.clone();
    bad.bound = bad.strike; // a call needs ceiling > strike
    assert_eq!(
        s.vault.try_create_series(&bad),
        Err(Ok(Error::InvalidTerms))
    );
    let mut bad = good.clone();
    bad.kind = Kind::Put; // a put needs floor < strike
    assert_eq!(
        s.vault.try_create_series(&bad),
        Err(Ok(Error::InvalidTerms))
    );
    let mut bad = good.clone();
    bad.expiry += 1; // not on a 300-second slot
    assert_eq!(
        s.vault.try_create_series(&bad),
        Err(Ok(Error::InvalidTerms))
    );
    let mut bad = good.clone();
    bad.expiry = NOW + 300; // inside the sale cutoff
    assert_eq!(
        s.vault.try_create_series(&bad),
        Err(Ok(Error::InvalidTerms))
    );
    let mut bad = good.clone();
    bad.sigma = 0;
    assert_eq!(
        s.vault.try_create_series(&bad),
        Err(Ok(Error::InvalidTerms))
    );
    let id = s.vault.create_series(&good);
    assert_eq!(id, 0);
    let stored = s.vault.series(&id);
    assert_eq!(stored.terms, good);
    assert_eq!(stored.price_decimals, 14);
    assert_eq!((stored.sold, stored.locked), (0, 0));
    assert_eq!(s.vault.series_count(), 1);
}

#[test]
fn creating_a_series_needs_the_admin() {
    let s = setup();
    s.vault.create_series(&eur_call(&s));
    let auths = s.env.auths();
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, s.vault.admin());
}

#[test]
fn quote_matches_the_pricing_module_and_rounds_up() {
    let s = setup();
    let id = s.vault.create_series(&eur_call(&s));
    let notional = 50_000 * EUR;
    let q = s.vault.quote(&id, &notional);
    let per_unit = call_spread(
        1_075_400_000_000_000_000,
        1_080_800_000_000_000_000,
        1_100_800_000_000_000_000,
        7 * WAD / 100,
        // Measured from the spot record (read 100 s before now).
        year_fraction(32 * DAY + 100),
    )
    .unwrap();
    let exact = notional * per_unit;
    assert_eq!(q.premium, exact / WAD + i128::from(exact % WAD != 0));
    assert_eq!(q.max_payout, 1_000 * USDC); // 50,000 × (1.1008 − 1.0808)
    assert_eq!(q.spot, 107_540 * PX / 100_000);
    // About $250 on these terms (the specimen quote was $249.81 at 31.9 days).
    assert!(
        q.premium > 240 * USDC && q.premium < 260 * USDC,
        "premium {}",
        q.premium
    );
}

#[test]
fn buying_locks_the_full_maximum_payout_and_takes_the_premium() {
    let s = setup();
    seeded(&s, 10_000 * USDC);
    let id = s.vault.create_series(&eur_call(&s));
    let buyer = funded(&s, 1_000 * USDC);
    let q = s.vault.quote(&id, &(50_000 * EUR));
    let cover = s.vault.buy(&buyer, &id, &(50_000 * EUR), &q.premium);
    let st = s.vault.state();
    // The premium stays locked with the payout until the series settles.
    assert_eq!(st.locked, q.max_payout + q.premium);
    assert_eq!(st.total_assets, 10_000 * USDC + q.premium);
    assert_eq!(st.free_assets, 10_000 * USDC - q.max_payout);
    assert_eq!(s.usdc.balance(&buyer), 1_000 * USDC - q.premium);
    let c = s.vault.cover(&cover);
    assert_eq!(
        (c.series, c.owner.clone(), c.notional),
        (id, buyer, 50_000 * EUR)
    );
    assert_eq!((c.premium, c.max_payout), (q.premium, q.max_payout));
    let ser = s.vault.series(&id);
    assert_eq!(
        (ser.sold, ser.locked, ser.premiums),
        (50_000 * EUR, q.max_payout + q.premium, q.premium)
    );
}

#[test]
fn a_buy_the_vault_cannot_fully_fund_is_refused() {
    let s = setup();
    seeded(&s, 999 * USDC); // one dollar short of the $1,000 maximum payout
    let id = s.vault.create_series(&eur_call(&s));
    let buyer = funded(&s, 1_000 * USDC);
    // The premium itself arrives after the check, so it cannot fund its own cover.
    assert_eq!(
        s.vault
            .try_buy(&buyer, &id, &(50_000 * EUR), &(1_000 * USDC)),
        Err(Ok(Error::InsufficientFreeAssets))
    );
    assert_eq!(s.vault.state().locked, 0);
    assert_eq!(s.usdc.balance(&buyer), 1_000 * USDC);
}

#[test]
fn a_premium_above_the_buyers_limit_is_refused() {
    let s = setup();
    seeded(&s, 10_000 * USDC);
    let id = s.vault.create_series(&eur_call(&s));
    let buyer = funded(&s, 1_000 * USDC);
    let q = s.vault.quote(&id, &(50_000 * EUR));
    assert_eq!(
        s.vault
            .try_buy(&buyer, &id, &(50_000 * EUR), &(q.premium - 1)),
        Err(Ok(Error::PremiumAboveLimit))
    );
}

#[test]
fn stale_missing_or_late_quotes_are_refused() {
    let s = setup();
    seeded(&s, 10_000 * USDC);
    let id = s.vault.create_series(&eur_call(&s));
    // Spot older than the limit.
    s.oracle.set_last(
        &s.eur,
        &(107_540 * PX / 100_000),
        &(NOW - MAX_SPOT_AGE_SECONDS - 1),
    );
    assert_eq!(s.vault.try_quote(&id, &EUR), Err(Ok(Error::StaleSpot)));
    // No spot at all for another asset.
    let mut brl = eur_call(&s);
    brl.asset = OracleAsset::Other(Symbol::new(&s.env, "BRL"));
    let brl_id = s.vault.create_series(&brl);
    assert_eq!(s.vault.try_quote(&brl_id, &EUR), Err(Ok(Error::NoSpot)));
    // Past the sale cutoff.
    s.env.ledger().set_timestamp(NOW + 32 * DAY - 200);
    s.oracle
        .set_last(&s.eur, &(107_540 * PX / 100_000), &(NOW + 32 * DAY - 300));
    assert_eq!(s.vault.try_quote(&id, &EUR), Err(Ok(Error::SeriesClosed)));
    // Unknown series and bad amounts.
    assert_eq!(s.vault.try_quote(&99, &EUR), Err(Ok(Error::SeriesNotFound)));
    assert_eq!(s.vault.try_quote(&id, &0), Err(Ok(Error::InvalidAmount)));
}

#[test]
fn put_spreads_price_and_lock_like_calls() {
    let s = setup();
    seeded(&s, 10_000 * USDC);
    let brl = OracleAsset::Other(Symbol::new(&s.env, "BRL"));
    s.oracle
        .set_last(&brl, &(17_387 * PX / 100_000), &(NOW - 60));
    let terms = SeriesTerms {
        oracle: s.oracle.address.clone(),
        asset: brl,
        kind: Kind::Put,
        strike: 17_387 * PX / 100_000,
        bound: 16_987 * PX / 100_000,
        expiry: NOW + 32 * DAY,
        sigma: 15 * WAD / 100,
        max_unchanged_slots: 12,
        guard: GuardSetting::Off,
    };
    let id = s.vault.create_series(&terms);
    let notional = 100_000 * EUR; // 100,000 BRL
    let q = s.vault.quote(&id, &notional);
    let per_unit = put_spread(
        173_870_000_000_000_000,
        173_870_000_000_000_000,
        169_870_000_000_000_000,
        15 * WAD / 100,
        // Measured from the spot record (read 60 s before now).
        year_fraction(32 * DAY + 60),
    )
    .unwrap();
    let exact = notional * per_unit;
    assert_eq!(q.premium, exact / WAD + i128::from(exact % WAD != 0));
    assert_eq!(q.max_payout, 400 * USDC); // 100,000 × 0.004
    let buyer = funded(&s, 1_000 * USDC);
    s.vault.buy(&buyer, &id, &notional, &q.premium);
    assert_eq!(s.vault.state().locked, 400 * USDC + q.premium);
}

#[test]
fn buy_cost_in_the_native_test_host() {
    let s = setup();
    seeded(&s, 10_000 * USDC);
    let id = s.vault.create_series(&eur_call(&s));
    let buyer = funded(&s, 1_000 * USDC);
    s.vault.buy(&buyer, &id, &(50_000 * EUR), &(1_000 * USDC));
    let b = s.env.cost_estimate().budget();
    // Indicative only: native Rust undercounts against WASM. The recorded figure
    // comes from simulating the deployed contract on testnet.
    println!(
        "buy (native host): {} CPU instructions, {} bytes",
        b.cpu_instruction_cost(),
        b.memory_bytes_cost()
    );
    assert!(b.cpu_instruction_cost() < 100_000_000);
}

// ---- fixing, voiding and claiming ----

const EXP: u64 = NOW + 32 * DAY;

/// A live-looking history: every slot differs slightly, ending at `price` on expiry.
fn history(s: &S, oracle: &TestOracleClient, asset: &OracleAsset, price: i128) {
    for k in 0..24u64 {
        oracle.set_at(asset, &(EXP - k * 300), &(price - (k as i128) * 1_000_000));
    }
    let _ = s;
}

/// Seeds $10,000, opens the EUR call, buys €50,000 of cover, moves past expiry.
fn bought(s: &S, terms: &SeriesTerms) -> (u32, u32, Address, crate::cover::Quote) {
    seeded(s, 10_000 * USDC);
    let id = s.vault.create_series(terms);
    let buyer = funded(s, 1_000 * USDC);
    let q = s.vault.quote(&id, &(50_000 * EUR));
    let cover = s.vault.buy(&buyer, &id, &(50_000 * EUR), &q.premium);
    s.env.ledger().set_timestamp(EXP + 60);
    (id, cover, buyer, q)
}

fn px(x: i128) -> i128 {
    x * PX / 100_000
}

#[test]
fn fix_pays_the_difference_between_strike_and_fixing() {
    let s = setup();
    let (id, cover, buyer, q) = bought(&s, &eur_call(&s));
    history(&s, &s.oracle, &s.eur, px(109_500)); // 1.09500 at expiry
    let before = s.vault.state();
    assert_eq!(s.vault.fix(&id), px(109_500));
    let ser = s.vault.series(&id);
    assert_eq!(ser.status, SeriesStatus::Fixed);
    assert_eq!((ser.fixing_price, ser.fixing_timestamp), (px(109_500), EXP));
    // 50,000 × (1.0950 − 1.0808) = $710 stays locked; the rest and the premium are released.
    assert_eq!(ser.locked, 710 * USDC);
    assert_eq!(s.vault.state().locked, 710 * USDC);
    assert_eq!(
        s.vault.state().free_assets,
        before.free_assets + (q.max_payout + q.premium - 710 * USDC)
    );
    assert_eq!(s.vault.claim(&cover), 710 * USDC);
    assert_eq!(
        s.usdc.balance(&buyer),
        1_000 * USDC - q.premium + 710 * USDC
    );
    assert_eq!(s.vault.state().locked, 0);
    assert_eq!(s.vault.try_claim(&cover), Err(Ok(Error::AlreadyClaimed)));
    assert_eq!(s.vault.try_fix(&id), Err(Ok(Error::AlreadySettled)));
}

#[test]
fn payout_is_capped_at_the_ceiling_and_zero_below_the_strike() {
    let s = setup();
    let (id, cover, _, q) = bought(&s, &eur_call(&s));
    history(&s, &s.oracle, &s.eur, px(112_000)); // above the 1.1008 ceiling
    s.vault.fix(&id);
    assert_eq!(s.vault.claim(&cover), q.max_payout);

    let s = setup();
    let (id, cover, buyer, q) = bought(&s, &eur_call(&s));
    history(&s, &s.oracle, &s.eur, px(107_000)); // below the 1.0808 strike
    s.vault.fix(&id);
    assert_eq!(s.vault.series(&id).locked, 0);
    assert_eq!(s.vault.claim(&cover), 0);
    assert_eq!(s.usdc.balance(&buyer), 1_000 * USDC - q.premium);
    assert!(s.vault.cover(&cover).claimed);
}

#[test]
fn the_fixing_ignores_the_latest_price_and_the_moment_of_the_call() {
    // Two vaults, same history; one is fixed at expiry + 1 minute, the other at
    // expiry + 11 hours with a wild latest price. Both fix at the expiry record.
    let mut fixings = std::vec::Vec::new();
    for (when, last) in [(EXP + 60, px(107_540)), (EXP + 11 * 3600, px(150_000))] {
        let s = setup();
        let (id, _, _, _) = bought(&s, &eur_call(&s));
        history(&s, &s.oracle, &s.eur, px(109_500));
        s.env.ledger().set_timestamp(when);
        s.oracle.set_last(&s.eur, &last, &when);
        fixings.push((s.vault.fix(&id), s.vault.series(&id).payout_per_unit));
    }
    assert_eq!(fixings[0], fixings[1]);
}

#[test]
fn fix_respects_the_window() {
    let s = setup();
    let (id, _, _, _) = bought(&s, &eur_call(&s));
    history(&s, &s.oracle, &s.eur, px(109_500));
    s.env.ledger().set_timestamp(EXP - 1);
    assert_eq!(s.vault.try_fix(&id), Err(Ok(Error::TooEarly)));
    assert_eq!(s.vault.try_void(&id), Err(Ok(Error::TooEarly)));
    s.env.ledger().set_timestamp(EXP + FIX_WINDOW_SECONDS + 1);
    assert_eq!(s.vault.try_fix(&id), Err(Ok(Error::FixWindowClosed)));
}

#[test]
fn a_late_series_is_void_and_refunds_the_premium() {
    let s = setup();
    let (id, cover, buyer, q) = bought(&s, &eur_call(&s));
    history(&s, &s.oracle, &s.eur, px(109_500));
    s.env.ledger().set_timestamp(EXP + FIX_WINDOW_SECONDS + 1);
    assert_eq!(s.vault.void(&id), Error::FixWindowClosed as u32);
    assert_eq!(s.vault.series(&id).status, SeriesStatus::Void);
    // Only the premium stays locked, for the refund.
    assert_eq!(s.vault.state().locked, q.premium);
    assert_eq!(s.vault.claim(&cover), q.premium);
    assert_eq!(s.usdc.balance(&buyer), 1_000 * USDC);
    assert_eq!(s.vault.state().locked, 0);
    assert_eq!(s.vault.state().total_assets, 10_000 * USDC);
}

#[test]
fn a_valid_record_cannot_be_voided() {
    let s = setup();
    let (id, _, _, _) = bought(&s, &eur_call(&s));
    history(&s, &s.oracle, &s.eur, px(109_500));
    assert_eq!(s.vault.try_void(&id), Err(Ok(Error::NotVoidable)));
}

#[test]
fn a_missing_expiry_record_voids_only_when_the_window_closes() {
    let s = setup();
    let (id, cover, _, q) = bought(&s, &eur_call(&s));
    assert_eq!(s.vault.try_fix(&id), Err(Ok(Error::NoRecord)));
    // Not yet posted is not final: nobody can void inside the window.
    assert_eq!(s.vault.try_void(&id), Err(Ok(Error::NotVoidable)));
    s.env.ledger().set_timestamp(EXP + FIX_WINDOW_SECONDS + 1);
    assert_eq!(s.vault.void(&id), Error::FixWindowClosed as u32);
    assert_eq!(s.vault.claim(&cover), q.premium);
}

#[test]
fn nobody_can_void_before_the_expiry_record_lands() {
    // Found by review, 2026-12-18: Reflector posts a slot's record about 25 s
    // after the slot. In that gap a void must be refused, and the fixing must
    // go ahead once the record is posted.
    let s = setup();
    let (id, cover, _, _) = bought(&s, &eur_call(&s));
    s.env.ledger().set_timestamp(EXP + 1);
    assert_eq!(s.vault.try_void(&id), Err(Ok(Error::NotVoidable)));
    history(&s, &s.oracle, &s.eur, px(109_500));
    s.env.ledger().set_timestamp(EXP + 30);
    assert_eq!(s.vault.fix(&id), px(109_500));
    assert_eq!(s.vault.series(&id).status, SeriesStatus::Fixed);
    assert!(s.vault.claim(&cover) > 0);

    // The same holds for a guard record not yet posted.
    let s = setup();
    let g = TestOracleClient::new(&s.env, &s.env.register(TestOracle, ()));
    let (id, _, _, _) = bought(&s, &guarded(&s, &g, 30));
    history(&s, &s.oracle, &s.eur, px(109_500));
    assert_eq!(s.vault.try_void(&id), Err(Ok(Error::NotVoidable)));
    let eurc = OracleAsset::Other(Symbol::new(&s.env, "EURC"));
    g.set_at(&eurc, &EXP, &px(109_500));
    assert_eq!(s.vault.fix(&id), px(109_500));
}

#[test]
fn a_frozen_feed_is_refused_and_a_live_repeat_is_not() {
    // Frozen: the expiry record equals all 12 earlier records (the stale case
    // observed on testnet, 2026-12-14).
    let s = setup();
    let (id, _, _, _) = bought(&s, &eur_call(&s));
    for k in 0..=12u64 {
        s.oracle.set_at(&s.eur, &(EXP - k * 300), &px(108_200));
    }
    assert_eq!(s.vault.try_fix(&id), Err(Ok(Error::Frozen)));
    assert_eq!(s.vault.void(&id), Error::Frozen as u32);

    // Live: a run of 5 identical records (the longest seen live) still fixes.
    let s = setup();
    let (id, _, _, _) = bought(&s, &eur_call(&s));
    history(&s, &s.oracle, &s.eur, px(109_500));
    for k in 0..5u64 {
        s.oracle.set_at(&s.eur, &(EXP - k * 300), &px(109_500));
    }
    assert_eq!(s.vault.fix(&id), px(109_500));
}

fn guarded(s: &S, guard: &TestOracleClient, bps: u32) -> SeriesTerms {
    let mut t = eur_call(s);
    t.guard = GuardSetting::Reflector(Guard {
        oracle: guard.address.clone(),
        asset: OracleAsset::Other(Symbol::new(&s.env, "EURC")),
        max_divergence_bps: bps,
    });
    t
}

#[test]
fn the_guard_source_must_agree() {
    let eurc = |s: &S| OracleAsset::Other(Symbol::new(&s.env, "EURC"));
    // Within 30 bp: fixed.
    let s = setup();
    let g = TestOracleClient::new(&s.env, &s.env.register(TestOracle, ()));
    let (id, _, _, _) = bought(&s, &guarded(&s, &g, 30));
    history(&s, &s.oracle, &s.eur, px(109_500));
    g.set_at(&eurc(&s), &EXP, &px(109_300)); // 18 bp below
    assert_eq!(s.vault.fix(&id), px(109_500));

    // 40 bp apart against a 30 bp limit: refused, then void.
    let s = setup();
    let g = TestOracleClient::new(&s.env, &s.env.register(TestOracle, ()));
    let (id, cover, _, q) = bought(&s, &guarded(&s, &g, 30));
    history(&s, &s.oracle, &s.eur, px(109_500));
    g.set_at(&eurc(&s), &EXP, &px(109_064)); // about 40 bp below
    assert_eq!(s.vault.try_fix(&id), Err(Ok(Error::Diverged)));
    assert_eq!(s.vault.void(&id), Error::Diverged as u32);
    assert_eq!(s.vault.claim(&cover), q.premium);

    // No guard record at the expiry slot: refused.
    let s = setup();
    let g = TestOracleClient::new(&s.env, &s.env.register(TestOracle, ()));
    let (id, _, _, _) = bought(&s, &guarded(&s, &g, 30));
    history(&s, &s.oracle, &s.eur, px(109_500));
    assert_eq!(s.vault.try_fix(&id), Err(Ok(Error::GuardMissing)));
}

#[test]
fn claims_wait_for_settlement() {
    let s = setup();
    let (_, cover, _, _) = bought(&s, &eur_call(&s));
    assert_eq!(s.vault.try_claim(&cover), Err(Ok(Error::NotSettled)));
    assert_eq!(s.vault.try_claim(&99), Err(Ok(Error::CoverNotFound)));
}

#[test]
fn premiums_become_lp_income_only_after_the_fixing() {
    let s = setup();
    let lp = funded(&s, 10_000 * USDC);
    let shares = s.vault.deposit(&lp, &(10_000 * USDC));
    let id = s.vault.create_series(&eur_call(&s));
    let buyer = funded(&s, 1_000 * USDC);
    let q = s.vault.quote(&id, &(50_000 * EUR));
    s.vault.buy(&buyer, &id, &(50_000 * EUR), &q.premium);
    // Before settlement the LP cannot take the premium out.
    assert!(s.vault.max_withdraw_shares(&lp) < shares);
    s.env.ledger().set_timestamp(EXP + 60);
    history(&s, &s.oracle, &s.eur, px(107_000)); // expires worthless
    s.vault.fix(&id);
    let out = s.vault.withdraw(&lp, &s.vault.max_withdraw_shares(&lp));
    assert!(out >= 10_000 * USDC + q.premium - 1, "withdrew {out}");
}

// ---- found on testnet, 2026-12-14 ----

#[test]
fn a_quote_holds_for_the_whole_oracle_slot() {
    // A buyer simulates, signs for the exact premium, and the transaction
    // executes a few ledgers later. The premium must not move in between.
    let s = setup();
    seeded(&s, 10_000 * USDC);
    let id = s.vault.create_series(&eur_call(&s));
    let q1 = s.vault.quote(&id, &(50_000 * EUR));
    s.env.ledger().set_timestamp(NOW + 150);
    let q2 = s.vault.quote(&id, &(50_000 * EUR));
    assert_eq!(q1, q2);
    let buyer = funded(&s, 1_000 * USDC);
    s.vault.buy(&buyer, &id, &(50_000 * EUR), &q1.premium);
    assert_eq!(s.usdc.balance(&buyer), 1_000 * USDC - q1.premium);
}

#[test]
fn a_series_with_no_covers_can_be_fixed_or_voided() {
    let s = setup();
    let id = s.vault.create_series(&eur_call(&s));
    s.env.ledger().set_timestamp(EXP + 60);
    history(&s, &s.oracle, &s.eur, px(109_500));
    assert_eq!(s.vault.fix(&id), px(109_500));
    assert_eq!(s.vault.series(&id).status, SeriesStatus::Fixed);

    let s = setup();
    let id = s.vault.create_series(&eur_call(&s));
    s.env.ledger().set_timestamp(EXP + FIX_WINDOW_SECONDS + 1);
    assert_eq!(s.vault.void(&id), Error::FixWindowClosed as u32);
    assert_eq!(s.vault.series(&id).status, SeriesStatus::Void);
}
