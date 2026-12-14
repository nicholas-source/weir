extern crate std;

use crate::cover::{Kind, OracleAsset, PriceData, SeriesTerms, MAX_SPOT_AGE_SECONDS};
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
    pub fn price(_env: Env, _asset: OracleAsset, _timestamp: u64) -> Option<PriceData> {
        None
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
        year_fraction(32 * DAY),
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
    assert_eq!(st.locked, q.max_payout);
    assert_eq!(st.total_assets, 10_000 * USDC + q.premium);
    assert_eq!(st.free_assets, st.total_assets - q.max_payout);
    assert_eq!(s.usdc.balance(&buyer), 1_000 * USDC - q.premium);
    let c = s.vault.cover(&cover);
    assert_eq!(
        (c.series, c.owner.clone(), c.notional),
        (id, buyer, 50_000 * EUR)
    );
    assert_eq!((c.premium, c.max_payout), (q.premium, q.max_payout));
    let ser = s.vault.series(&id);
    assert_eq!((ser.sold, ser.locked), (50_000 * EUR, q.max_payout));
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
    };
    let id = s.vault.create_series(&terms);
    let notional = 100_000 * EUR; // 100,000 BRL
    let q = s.vault.quote(&id, &notional);
    let per_unit = put_spread(
        173_870_000_000_000_000,
        173_870_000_000_000_000,
        169_870_000_000_000_000,
        15 * WAD / 100,
        year_fraction(32 * DAY),
    )
    .unwrap();
    let exact = notional * per_unit;
    assert_eq!(q.premium, exact / WAD + i128::from(exact % WAD != 0));
    assert_eq!(q.max_payout, 400 * USDC); // 100,000 × 0.004
    let buyer = funded(&s, 1_000 * USDC);
    s.vault.buy(&buyer, &id, &notional, &q.premium);
    assert_eq!(s.vault.state().locked, 400 * USDC);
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
