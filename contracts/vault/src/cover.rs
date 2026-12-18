//! Series and cover. A series fixes its terms when it is created and never
//! changes them. A cover is one buyer's protection on a series: buying it
//! locks the cover's full maximum payout in the vault and pays the premium in.

use crate::pricing::{self, WAD};
use crate::{lock, unlock, Error, Vault, VaultArgs, VaultClient};
use soroban_sdk::{
    contractclient, contractevent, contractimpl, contracttype, token, Address, Env, Symbol,
};

/// Covers can be bought until this many seconds before expiry.
pub const SALE_CUTOFF_SECONDS: u64 = 300;
/// A spot older than this is refused for quoting.
pub const MAX_SPOT_AGE_SECONDS: u64 = 900;
/// Volatility above 300% a year is refused as a configuration error.
pub const MAX_SIGMA: i128 = 3 * WAD;
/// Anyone may fix a series from expiry until this many seconds after it (D-003).
pub const FIX_WINDOW_SECONDS: u64 = 12 * 3600;
/// The widest divergence a series may allow between its two price sources.
pub const MAX_DIVERGENCE_BPS: u32 = 1_000;
/// The most earlier records the frozen check may read.
pub const MAX_UNCHANGED_SLOTS: u32 = 48;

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
    /// The fixing is refused as frozen when the expiry record equals each of
    /// this many earlier records exactly. 0 turns the check off.
    pub max_unchanged_slots: u32,
    /// A second source the fixing must agree with.
    pub guard: GuardSetting,
}

/// Whether a series checks its fixing against a second source.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum GuardSetting {
    Off,
    /// Another Reflector-interface oracle, read at the same expiry slot.
    Reflector(Guard),
}

/// A second Reflector-interface source and the largest divergence allowed.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Guard {
    pub oracle: Address,
    pub asset: OracleAsset,
    /// |primary / guard − 1| in basis points.
    pub max_divergence_bps: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum SeriesStatus {
    /// Selling cover until the cutoff, then awaiting its fixing.
    Open,
    /// Fixed from the expiry record; covers claim their payouts.
    Fixed,
    /// No confirmed price; covers reclaim their premiums.
    Void,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Series {
    pub terms: SeriesTerms,
    /// The oracle's price decimals, read once at creation.
    pub price_decimals: u32,
    /// Total notional sold, in the base currency with 7 decimals.
    pub sold: i128,
    /// Premiums paid on this series. They stay locked until it settles, so a
    /// void can always refund them.
    pub premiums: i128,
    /// Maximum payouts plus premiums before settlement; afterwards, what is
    /// still owed to covers.
    pub locked: i128,
    pub status: SeriesStatus,
    /// The expiry record's price and timestamp, once fixed (zero before).
    pub fixing_price: i128,
    pub fixing_timestamp: u64,
    /// Payout per unit of notional, 18 decimals, once fixed.
    pub payout_per_unit: i128,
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
    pub claimed: bool,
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

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SeriesFixed {
    #[topic]
    pub series: u32,
    pub price: i128,
    pub timestamp: u64,
    pub payout_per_unit: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SeriesVoided {
    #[topic]
    pub series: u32,
    pub reason: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Claimed {
    #[topic]
    pub cover: u32,
    #[topic]
    pub owner: Address,
    pub amount: i128,
    pub refund: bool,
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
    // Time to expiry is measured from the oracle record being priced, not from
    // the ledger clock, so a quote holds for the whole slot: the premium a
    // buyer simulates and signs for is the premium charged when the
    // transaction executes a few ledgers later.
    let years = pricing::year_fraction(t.expiry.saturating_sub(spot.timestamp));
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
            || terms.max_unchanged_slots > MAX_UNCHANGED_SLOTS
        {
            return Err(Error::InvalidTerms);
        }
        if let GuardSetting::Reflector(g) = &terms.guard {
            let g_res = OracleClient::new(&env, &g.oracle).resolution() as u64;
            if g.max_divergence_bps == 0
                || g.max_divergence_bps > MAX_DIVERGENCE_BPS
                || g_res == 0
                || !terms.expiry.is_multiple_of(g_res)
            {
                return Err(Error::InvalidTerms);
            }
        }
        let series = Series {
            terms: terms.clone(),
            price_decimals: oracle.decimals(),
            sold: 0,
            premiums: 0,
            locked: 0,
            status: SeriesStatus::Open,
            fixing_price: 0,
            fixing_timestamp: 0,
            payout_per_unit: 0,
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
        if s.status != SeriesStatus::Open {
            return Err(Error::SeriesClosed);
        }
        // The vault must fund the payout from its own free assets; the premium
        // arrives afterwards and is locked too, until the series settles.
        lock(&env, q.max_payout)?;
        token::TokenClient::new(&env, &crate::asset(&env)).transfer(
            &buyer,
            env.current_contract_address(),
            &q.premium,
        );
        lock(&env, q.premium)?;
        s.sold = s.sold.checked_add(notional).ok_or(Error::Overflow)?;
        s.premiums = s.premiums.checked_add(q.premium).ok_or(Error::Overflow)?;
        s.locked = s
            .locked
            .checked_add(q.max_payout + q.premium)
            .ok_or(Error::Overflow)?;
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
            claimed: false,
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
        load_cover(&env, id)
    }

    /// Fixes a series from the oracle record at its expiry. Anyone may call it
    /// from expiry until `FIX_WINDOW_SECONDS` after. The contract reads every
    /// price itself; the caller chooses nothing but the series. Refused, with the
    /// reason, when the record is missing, frozen or disagrees with the guard.
    pub fn fix(env: Env, series: u32) -> Result<i128, Error> {
        let mut s = load_series(&env, series)?;
        if s.status != SeriesStatus::Open {
            return Err(Error::AlreadySettled);
        }
        let now = env.ledger().timestamp();
        if now < s.terms.expiry {
            return Err(Error::TooEarly);
        }
        if now > s.terms.expiry + FIX_WINDOW_SECONDS {
            return Err(Error::FixWindowClosed);
        }
        let record = confirmed_record(&env, &s)?;
        let per_unit = payout_per_unit(&s, record.price)?;
        // Keep exactly what the covers can claim; release the rest of the
        // maximum payouts and the premiums, which are now the vault's income.
        let owed = mul_wad_up(s.sold, per_unit)?;
        release(&env, s.locked - owed)?;
        s.locked = owed;
        s.status = SeriesStatus::Fixed;
        s.fixing_price = record.price;
        s.fixing_timestamp = record.timestamp;
        s.payout_per_unit = per_unit;
        save_series(&env, series, &s);
        crate::bump(&env);
        SeriesFixed {
            series,
            price: record.price,
            timestamp: record.timestamp,
            payout_per_unit: per_unit,
        }
        .publish(&env);
        Ok(record.price)
    }

    /// Voids a series, so every cover can reclaim its premium. Allowed when the
    /// fix window has closed without a fixing, or when, after expiry, the
    /// posted expiry record fails the checks `fix` applies (frozen, or diverging
    /// from the guard). A record not yet posted voids only once the window has
    /// closed. Re-checks itself.
    pub fn void(env: Env, series: u32) -> Result<u32, Error> {
        let mut s = load_series(&env, series)?;
        if s.status != SeriesStatus::Open {
            return Err(Error::AlreadySettled);
        }
        let now = env.ledger().timestamp();
        if now < s.terms.expiry {
            return Err(Error::TooEarly);
        }
        let reason = if now > s.terms.expiry + FIX_WINDOW_SECONDS {
            Error::FixWindowClosed
        } else {
            match confirmed_record(&env, &s) {
                Ok(_) => return Err(Error::NotVoidable),
                // A missing record is not final: an oracle posts a slot's
                // record some seconds after the slot. Voiding on it inside the
                // fix window would let either side cancel a fixing before the
                // record lands, so only the closed window voids a missing one.
                Err(Error::NoRecord | Error::GuardMissing) => return Err(Error::NotVoidable),
                // A frozen or diverging record is already posted and final.
                Err(e) => e,
            }
        };
        // Release the maximum payouts; keep the premiums for the refunds.
        release(&env, s.locked - s.premiums)?;
        s.locked = s.premiums;
        s.status = SeriesStatus::Void;
        save_series(&env, series, &s);
        crate::bump(&env);
        SeriesVoided {
            series,
            reason: reason as u32,
        }
        .publish(&env);
        Ok(reason as u32)
    }

    /// Pays a cover its payout (fixed series) or its premium back (void series),
    /// to the cover's owner. Anyone may call it.
    pub fn claim(env: Env, cover: u32) -> Result<i128, Error> {
        let mut c = load_cover(&env, cover)?;
        if c.claimed {
            return Err(Error::AlreadyClaimed);
        }
        let mut s = load_series(&env, c.series)?;
        let (amount, refund) = match s.status {
            SeriesStatus::Open => return Err(Error::NotSettled),
            SeriesStatus::Fixed => (
                (c.notional
                    .checked_mul(s.payout_per_unit)
                    .ok_or(Error::Overflow)?
                    / WAD)
                    .min(c.max_payout),
                false,
            ),
            SeriesStatus::Void => (c.premium, true),
        };
        c.claimed = true;
        save_cover(&env, cover, &c);
        if amount > 0 {
            unlock(&env, amount)?;
            s.locked -= amount;
            save_series(&env, c.series, &s);
            token::TokenClient::new(&env, &crate::asset(&env)).transfer(
                &env.current_contract_address(),
                c.owner.clone(),
                &amount,
            );
        }
        crate::bump(&env);
        Claimed {
            cover,
            owner: c.owner,
            amount,
            refund,
        }
        .publish(&env);
        Ok(amount)
    }
}

/// Unlocks collateral, accepting zero (a series with no covers releases nothing).
fn release(env: &Env, amount: i128) -> Result<(), Error> {
    if amount > 0 {
        unlock(env, amount)?;
    }
    Ok(())
}

fn load_cover(env: &Env, id: u32) -> Result<Cover, Error> {
    env.storage()
        .persistent()
        .get(&CoverKey::Cover(id))
        .ok_or(Error::CoverNotFound)
}

fn save_cover(env: &Env, id: u32, cover: &Cover) {
    let key = CoverKey::Cover(id);
    env.storage().persistent().set(&key, cover);
    env.storage()
        .persistent()
        .extend_ttl(&key, crate::TTL_THRESHOLD, crate::TTL_EXTEND_TO);
}

/// The expiry record, if it passes every check: it exists for exactly the
/// expiry slot, it is not frozen, and it agrees with the guard source.
fn confirmed_record(env: &Env, s: &Series) -> Result<PriceData, Error> {
    let t = &s.terms;
    let oracle = OracleClient::new(env, &t.oracle);
    let record = oracle.price(&t.asset, &t.expiry).ok_or(Error::NoRecord)?;
    if record.timestamp != t.expiry || record.price <= 0 {
        return Err(Error::NoRecord);
    }
    if t.max_unchanged_slots > 0 {
        let step = oracle.resolution() as u64;
        let mut all_equal = true;
        let mut k: u64 = 1;
        while k <= t.max_unchanged_slots as u64 {
            match oracle.price(&t.asset, &(t.expiry - k * step)) {
                Some(p) if p.price == record.price => {}
                _ => {
                    all_equal = false;
                    break;
                }
            }
            k += 1;
        }
        if all_equal {
            return Err(Error::Frozen);
        }
    }
    if let GuardSetting::Reflector(g) = &t.guard {
        let gc = OracleClient::new(env, &g.oracle);
        let gr = gc.price(&g.asset, &t.expiry).ok_or(Error::GuardMissing)?;
        if gr.timestamp != t.expiry || gr.price <= 0 {
            return Err(Error::GuardMissing);
        }
        let p = to_wad(record.price, s.price_decimals)?;
        let q = to_wad(gr.price, gc.decimals())?;
        let diff = (p - q).abs().checked_mul(10_000).ok_or(Error::Overflow)?;
        let limit = q
            .checked_mul(g.max_divergence_bps as i128)
            .ok_or(Error::Overflow)?;
        if diff > limit {
            return Err(Error::Diverged);
        }
    }
    Ok(record)
}

/// Payout per unit of notional, 18 decimals: min(max(S − K, 0), C − K) for a
/// call spread, min(max(K − S, 0), K − F) for a put spread.
fn payout_per_unit(s: &Series, price: i128) -> Result<i128, Error> {
    let d = s.price_decimals;
    let (p, k, b) = (
        to_wad(price, d)?,
        to_wad(s.terms.strike, d)?,
        to_wad(s.terms.bound, d)?,
    );
    Ok(match s.terms.kind {
        Kind::Call => (p - k).clamp(0, b - k),
        Kind::Put => (k - p).clamp(0, k - b),
    })
}
