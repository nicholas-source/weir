//! Series and cover. A series fixes its terms when it is created and never
//! changes them. A cover is one buyer's protection on a series: buying it
//! locks the cover's full maximum payout in the vault and pays the premium in.

use crate::pricing::{self, WAD};
use crate::{lock, Error, Vault, VaultArgs, VaultClient};
use soroban_sdk::{
    contractclient, contractevent, contractimpl, contracttype, token, Address, Env, Symbol,
};

/// Covers can be bought until this many seconds before expiry.
pub const SALE_CUTOFF_SECONDS: u64 = 300;
/// A spot older than this is refused for quoting.
pub const MAX_SPOT_AGE_SECONDS: u64 = 900;
/// Volatility above 300% a year is refused as a configuration error.
pub const MAX_SIGMA: i128 = 3 * WAD;

/// An asset as the Reflector oracle names it (same shape as its `Asset` type).
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum OracleAsset {
    Stellar(Address),
    Other(Symbol),
}

/// A price record as the Reflector oracle returns it.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PriceData {
    pub price: i128,
    pub timestamp: u64,
}

/// The Reflector calls Weir makes, with the signatures read from the deployed
/// contract's interface on testnet (`stellar contract info interface`).
#[contractclient(name = "OracleClient")]
pub trait Oracle {
    fn decimals(env: Env) -> u32;
    fn resolution(env: Env) -> u32;
    fn lastprice(env: Env, asset: OracleAsset) -> Option<PriceData>;
    fn price(env: Env, asset: OracleAsset, timestamp: u64) -> Option<PriceData>;
}

/// Call: protection against the price rising from `strike` to `bound` (the
/// ceiling). Put: protection against it falling from `strike` to `bound` (the floor).
#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Kind {
    Call,
    Put,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SeriesTerms {
    pub oracle: Address,
    pub asset: OracleAsset,
    pub kind: Kind,
    /// In the oracle's price decimals.
    pub strike: i128,
    /// Ceiling for a call, floor for a put, in the oracle's price decimals.
    pub bound: i128,
    /// Unix seconds, a multiple of the oracle's resolution.
    pub expiry: u64,
    /// Annual volatility used for quotes, 18 decimals (0.07 = 7%).
    pub sigma: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum SeriesStatus {
    Open,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Series {
    pub terms: SeriesTerms,
    /// The oracle's price decimals, read once at creation.
    pub price_decimals: u32,
    /// Total notional sold, in the base currency with 7 decimals.
    pub sold: i128,
    /// Collateral locked behind this series' covers, in the vault asset.
    pub locked: i128,
    pub status: SeriesStatus,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Cover {
    pub series: u32,
    pub owner: Address,
    /// In the base currency with 7 decimals (€50,000 = 500_000_000_000).
    pub notional: i128,
    pub premium: i128,
    pub max_payout: i128,
}

/// A price for cover on a series, read against the oracle's latest record.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Quote {
    pub premium: i128,
    pub max_payout: i128,
    pub spot: i128,
    pub spot_timestamp: u64,
}

#[contracttype]
#[derive(Clone)]
enum CoverKey {
    Admin,
    SeriesCount,
    Series(u32),
    CoverCount,
    Cover(u32),
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SeriesCreated {
    #[topic]
    pub series: u32,
    pub terms: SeriesTerms,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CoverBought {
    #[topic]
    pub series: u32,
    #[topic]
    pub owner: Address,
    pub cover: u32,
    pub notional: i128,
    pub premium: i128,
    pub max_payout: i128,
    pub spot: i128,
}

pub(crate) fn set_admin(env: &Env, admin: &Address) {
    env.storage().instance().set(&CoverKey::Admin, admin);
}

fn admin(env: &Env) -> Address {
    env.storage().instance().get(&CoverKey::Admin).unwrap()
}

fn load_series(env: &Env, id: u32) -> Result<Series, Error> {
    env.storage()
        .persistent()
        .get(&CoverKey::Series(id))
        .ok_or(Error::SeriesNotFound)
}

fn save_series(env: &Env, id: u32, series: &Series) {
    let key = CoverKey::Series(id);
    env.storage().persistent().set(&key, series);
    env.storage()
        .persistent()
        .extend_ttl(&key, crate::TTL_THRESHOLD, crate::TTL_EXTEND_TO);
}

/// Oracle price in its own decimals → 18 decimals.
fn to_wad(price: i128, decimals: u32) -> Result<i128, Error> {
    if decimals <= 18 {
        price
            .checked_mul(10_i128.pow(18 - decimals))
            .ok_or(Error::Overflow)
    } else {
        Ok(price / 10_i128.pow(decimals - 18))
    }
}

/// `n × v / WAD`, rounded up so the vault never under-collects or under-locks.
fn mul_wad_up(n: i128, v: i128) -> Result<i128, Error> {
    let p = n.checked_mul(v).ok_or(Error::Overflow)?;
    Ok((p + WAD - 1) / WAD)
}

fn quote_series(env: &Env, series: &Series, notional: i128) -> Result<Quote, Error> {
    let t = &series.terms;
    let now = env.ledger().timestamp();
    if now + SALE_CUTOFF_SECONDS > t.expiry {
        return Err(Error::SeriesClosed);
    }
    let spot = OracleClient::new(env, &t.oracle)
        .lastprice(&t.asset)
        .ok_or(Error::NoSpot)?;
    if spot.timestamp + MAX_SPOT_AGE_SECONDS < now {
        return Err(Error::StaleSpot);
    }
    let d = series.price_decimals;
    let (f, k, b) = (
        to_wad(spot.price, d)?,
        to_wad(t.strike, d)?,
        to_wad(t.bound, d)?,
    );
    let years = pricing::year_fraction(t.expiry - now);
    let per_unit = match t.kind {
        Kind::Call => pricing::call_spread(f, k, b, t.sigma, years)?,
        Kind::Put => pricing::put_spread(f, k, b, t.sigma, years)?,
    };
    let width = (b - k).abs();
    Ok(Quote {
        premium: mul_wad_up(notional, per_unit)?,
        max_payout: mul_wad_up(notional, width)?,
        spot: spot.price,
        spot_timestamp: spot.timestamp,
    })
}

#[contractimpl]
impl Vault {
    /// The account that may create series.
    pub fn admin(env: Env) -> Address {
        admin(&env)
    }

    /// Creates a series. Its terms are fixed from this moment.
    pub fn create_series(env: Env, terms: SeriesTerms) -> Result<u32, Error> {
        admin(&env).require_auth();
        let oracle = OracleClient::new(&env, &terms.oracle);
        let resolution = oracle.resolution() as u64;
        let now = env.ledger().timestamp();
        let shape_ok = match terms.kind {
            Kind::Call => terms.bound > terms.strike,
            Kind::Put => terms.bound < terms.strike,
        };
        if terms.strike <= 0
            || terms.bound <= 0
            || !shape_ok
            || terms.sigma <= 0
            || terms.sigma > MAX_SIGMA
            || resolution == 0
            || !terms.expiry.is_multiple_of(resolution)
            || terms.expiry < now + SALE_CUTOFF_SECONDS + resolution
        {
            return Err(Error::InvalidTerms);
        }
        let series = Series {
            terms: terms.clone(),
            price_decimals: oracle.decimals(),
            sold: 0,
            locked: 0,
            status: SeriesStatus::Open,
        };
        let id: u32 = env
            .storage()
            .instance()
            .get(&CoverKey::SeriesCount)
            .unwrap_or(0);
        save_series(&env, id, &series);
        env.storage()
            .instance()
            .set(&CoverKey::SeriesCount, &(id + 1));
        crate::bump(&env);
        SeriesCreated { series: id, terms }.publish(&env);
        Ok(id)
    }

    /// A series and its running totals.
    pub fn series(env: Env, id: u32) -> Result<Series, Error> {
        load_series(&env, id)
    }

    /// Number of series created.
    pub fn series_count(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&CoverKey::SeriesCount)
            .unwrap_or(0)
    }

    /// The premium and maximum payout for `notional` on a series, now.
    pub fn quote(env: Env, series: u32, notional: i128) -> Result<Quote, Error> {
        if notional <= 0 {
            return Err(Error::InvalidAmount);
        }
        quote_series(&env, &load_series(&env, series)?, notional)
    }

    /// Buys cover. Refused if the premium would exceed `max_premium`, or if the
    /// vault's free assets cannot lock the full maximum payout.
    pub fn buy(
        env: Env,
        buyer: Address,
        series: u32,
        notional: i128,
        max_premium: i128,
    ) -> Result<u32, Error> {
        buyer.require_auth();
        if notional <= 0 {
            return Err(Error::InvalidAmount);
        }
        let mut s = load_series(&env, series)?;
        let q = quote_series(&env, &s, notional)?;
        if q.premium > max_premium {
            return Err(Error::PremiumAboveLimit);
        }
        lock(&env, q.max_payout)?;
        token::TokenClient::new(&env, &crate::asset(&env)).transfer(
            &buyer,
            env.current_contract_address(),
            &q.premium,
        );
        s.sold = s.sold.checked_add(notional).ok_or(Error::Overflow)?;
        s.locked = s.locked.checked_add(q.max_payout).ok_or(Error::Overflow)?;
        save_series(&env, series, &s);
        let id: u32 = env
            .storage()
            .instance()
            .get(&CoverKey::CoverCount)
            .unwrap_or(0);
        let cover = Cover {
            series,
            owner: buyer.clone(),
            notional,
            premium: q.premium,
            max_payout: q.max_payout,
        };
        let key = CoverKey::Cover(id);
        env.storage().persistent().set(&key, &cover);
        env.storage()
            .persistent()
            .extend_ttl(&key, crate::TTL_THRESHOLD, crate::TTL_EXTEND_TO);
        env.storage()
            .instance()
            .set(&CoverKey::CoverCount, &(id + 1));
        crate::bump(&env);
        CoverBought {
            series,
            owner: buyer,
            cover: id,
            notional,
            premium: q.premium,
            max_payout: q.max_payout,
            spot: q.spot,
        }
        .publish(&env);
        Ok(id)
    }

    /// A cover by id.
    pub fn cover(env: Env, id: u32) -> Result<Cover, Error> {
        env.storage()
            .persistent()
            .get(&CoverKey::Cover(id))
            .ok_or(Error::CoverNotFound)
    }
}
