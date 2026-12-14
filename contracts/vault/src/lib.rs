#![no_std]
//! Weir vault: liquidity providers deposit USDC and receive shares. Collateral
//! locked behind sold cover is never withdrawable, so every cover stays fully
//! funded from the moment it is sold.
//!
//! Share accounting uses a virtual offset (`VIRTUAL_SHARES`, `VIRTUAL_ASSETS`) so
//! that a first depositor cannot inflate the share price by donating tokens to
//! the vault and rounding later depositors down to zero shares.

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, Env,
};

/// Shares added to the supply in every conversion. Makes share-price inflation
/// by donation uneconomic.
pub const VIRTUAL_SHARES: i128 = 1_000_000;
/// Assets added to the balance in every conversion, paired with `VIRTUAL_SHARES`.
pub const VIRTUAL_ASSETS: i128 = 1;

const DAY_IN_LEDGERS: u32 = 17_280;
pub(crate) const TTL_THRESHOLD: u32 = 30 * DAY_IN_LEDGERS;
pub(crate) const TTL_EXTEND_TO: u32 = 60 * DAY_IN_LEDGERS;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// The amount must be greater than zero.
    InvalidAmount = 1,
    /// The deposit is too small to mint a single share.
    ZeroShares = 2,
    /// The owner holds fewer shares than requested.
    InsufficientShares = 3,
    /// The request exceeds the assets not locked behind open cover.
    InsufficientFreeAssets = 4,
    /// An intermediate value does not fit in 128 bits.
    Overflow = 5,
    /// The withdrawal is too small to return any assets.
    ZeroAssets = 6,
    /// No series has this id.
    SeriesNotFound = 7,
    /// The series terms are inconsistent (shape, volatility or expiry slot).
    InvalidTerms = 8,
    /// The series no longer sells cover.
    SeriesClosed = 9,
    /// The oracle's latest record is too old to quote from.
    StaleSpot = 10,
    /// The premium is above the buyer's limit.
    PremiumAboveLimit = 11,
    /// The oracle has no price for this asset.
    NoSpot = 12,
    /// No cover has this id.
    CoverNotFound = 13,
    /// The series has not reached its expiry.
    TooEarly = 14,
    /// The fix window has closed; the series can only be voided.
    FixWindowClosed = 15,
    /// The series is already fixed or void.
    AlreadySettled = 16,
    /// The oracle has no record for the expiry slot.
    NoRecord = 17,
    /// The expiry record repeats the earlier records exactly: the feed is frozen.
    Frozen = 18,
    /// The guard source has no record for the expiry slot.
    GuardMissing = 19,
    /// The two sources disagree by more than the series allows.
    Diverged = 20,
    /// The expiry record passes every check, so the series must be fixed, not voided.
    NotVoidable = 21,
    /// The cover has already been paid or refunded.
    AlreadyClaimed = 22,
    /// The series has not been fixed or voided yet.
    NotSettled = 23,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Asset,
    TotalShares,
    Locked,
    Shares(Address),
}

/// A liquidity provider deposited assets and received shares.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Deposit {
    #[topic]
    pub provider: Address,
    pub assets: i128,
    pub shares: i128,
}

/// A liquidity provider redeemed shares for assets.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Withdraw {
    #[topic]
    pub provider: Address,
    pub assets: i128,
    pub shares: i128,
}

/// The vault's position at one moment, read in a single call.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VaultState {
    pub asset: Address,
    pub total_assets: i128,
    pub locked: i128,
    pub free_assets: i128,
    pub total_shares: i128,
}

#[contract]
pub struct Vault;

#[contractimpl]
impl Vault {
    /// Creates the vault for one settlement asset (USDC on Stellar). `admin`
    /// may create series; it cannot move deposits or locked collateral.
    pub fn __constructor(env: Env, admin: Address, asset: Address) {
        cover::set_admin(&env, &admin);
        let store = env.storage().instance();
        store.set(&DataKey::Asset, &asset);
        store.set(&DataKey::TotalShares, &0_i128);
        store.set(&DataKey::Locked, &0_i128);
    }

    /// Deposits `assets` from `provider` and mints shares at the current share
    /// value, rounded down in the vault's favour. Returns the shares minted.
    pub fn deposit(env: Env, provider: Address, assets: i128) -> Result<i128, Error> {
        provider.require_auth();
        if assets <= 0 {
            return Err(Error::InvalidAmount);
        }
        let shares = Self::preview_deposit(env.clone(), assets)?;
        if shares <= 0 {
            return Err(Error::ZeroShares);
        }
        token::TokenClient::new(&env, &asset(&env)).transfer(
            &provider,
            env.current_contract_address(),
            &assets,
        );
        set_total_shares(&env, add(total_shares(&env), shares)?);
        set_shares_of(&env, &provider, add(shares_of(&env, &provider), shares)?);
        bump(&env);
        Deposit {
            provider,
            assets,
            shares,
        }
        .publish(&env);
        Ok(shares)
    }

    /// Redeems `shares` owned by `provider` for assets at the current share
    /// value, rounded down in the vault's favour. Refused when the assets would
    /// come out of collateral locked behind open cover. Returns the assets paid.
    pub fn withdraw(env: Env, provider: Address, shares: i128) -> Result<i128, Error> {
        provider.require_auth();
        if shares <= 0 {
            return Err(Error::InvalidAmount);
        }
        let owned = shares_of(&env, &provider);
        if shares > owned {
            return Err(Error::InsufficientShares);
        }
        let assets = Self::preview_withdraw(env.clone(), shares)?;
        if assets <= 0 {
            return Err(Error::ZeroAssets);
        }
        if assets > free_assets(&env) {
            return Err(Error::InsufficientFreeAssets);
        }
        set_total_shares(&env, total_shares(&env) - shares);
        set_shares_of(&env, &provider, owned - shares);
        token::TokenClient::new(&env, &asset(&env)).transfer(
            &env.current_contract_address(),
            provider.clone(),
            &assets,
        );
        bump(&env);
        Withdraw {
            provider,
            assets,
            shares,
        }
        .publish(&env);
        Ok(assets)
    }

    /// Shares that `assets` would mint now.
    pub fn preview_deposit(env: Env, assets: i128) -> Result<i128, Error> {
        mul_div(
            assets,
            add(total_shares(&env), VIRTUAL_SHARES)?,
            add(total_assets(&env), VIRTUAL_ASSETS)?,
        )
    }

    /// Assets that redeeming `shares` would return now, before the free-assets check.
    pub fn preview_withdraw(env: Env, shares: i128) -> Result<i128, Error> {
        mul_div(
            shares,
            add(total_assets(&env), VIRTUAL_ASSETS)?,
            add(total_shares(&env), VIRTUAL_SHARES)?,
        )
    }

    /// The most `provider` can withdraw now, in shares: their balance, capped by
    /// the assets not locked behind open cover.
    pub fn max_withdraw_shares(env: Env, provider: Address) -> Result<i128, Error> {
        let owned = shares_of(&env, &provider);
        let free_as_shares = mul_div(
            free_assets(&env),
            add(total_shares(&env), VIRTUAL_SHARES)?,
            add(total_assets(&env), VIRTUAL_ASSETS)?,
        )?;
        Ok(owned.min(free_as_shares))
    }

    /// Shares held by `provider`.
    pub fn shares(env: Env, provider: Address) -> i128 {
        shares_of(&env, &provider)
    }

    /// Total assets, locked collateral, free assets and share supply.
    pub fn state(env: Env) -> VaultState {
        VaultState {
            asset: asset(&env),
            total_assets: total_assets(&env),
            locked: locked(&env),
            free_assets: free_assets(&env),
            total_shares: total_shares(&env),
        }
    }
}

// ---- collateral locking, used by the cover logic in this crate ----

/// Locks `amount` of free assets behind newly sold cover. Refused when the
/// vault's free assets cannot fund it in full.
pub(crate) fn lock(env: &Env, amount: i128) -> Result<(), Error> {
    if amount <= 0 {
        return Err(Error::InvalidAmount);
    }
    if amount > free_assets(env) {
        return Err(Error::InsufficientFreeAssets);
    }
    set_locked(env, add(locked(env), amount)?);
    Ok(())
}

/// Releases `amount` of locked collateral, after a cover is paid or voided.
pub(crate) fn unlock(env: &Env, amount: i128) -> Result<(), Error> {
    let current = locked(env);
    if amount <= 0 || amount > current {
        return Err(Error::InvalidAmount);
    }
    set_locked(env, current - amount);
    Ok(())
}

// ---- storage ----

pub(crate) fn asset(env: &Env) -> Address {
    env.storage().instance().get(&DataKey::Asset).unwrap()
}

fn total_assets(env: &Env) -> i128 {
    token::TokenClient::new(env, &asset(env)).balance(&env.current_contract_address())
}

fn locked(env: &Env) -> i128 {
    env.storage().instance().get(&DataKey::Locked).unwrap_or(0)
}

fn set_locked(env: &Env, value: i128) {
    env.storage().instance().set(&DataKey::Locked, &value);
}

fn free_assets(env: &Env) -> i128 {
    (total_assets(env) - locked(env)).max(0)
}

fn total_shares(env: &Env) -> i128 {
    env.storage()
        .instance()
        .get(&DataKey::TotalShares)
        .unwrap_or(0)
}

fn set_total_shares(env: &Env, value: i128) {
    env.storage().instance().set(&DataKey::TotalShares, &value);
}

fn shares_of(env: &Env, provider: &Address) -> i128 {
    let key = DataKey::Shares(provider.clone());
    let value = env.storage().persistent().get(&key).unwrap_or(0);
    if value > 0 {
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
    }
    value
}

fn set_shares_of(env: &Env, provider: &Address, value: i128) {
    let key = DataKey::Shares(provider.clone());
    if value == 0 {
        env.storage().persistent().remove(&key);
    } else {
        env.storage().persistent().set(&key, &value);
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
    }
}

pub(crate) fn bump(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
}

// ---- checked arithmetic ----

fn add(a: i128, b: i128) -> Result<i128, Error> {
    a.checked_add(b).ok_or(Error::Overflow)
}

/// `a * b / d`, rounded down.
fn mul_div(a: i128, b: i128, d: i128) -> Result<i128, Error> {
    Ok(a.checked_mul(b).ok_or(Error::Overflow)? / d)
}

pub mod cover;
pub mod pricing;
#[cfg(test)]
mod pricing_reference;

#[cfg(test)]
mod test;
#[cfg(test)]
mod test_cover;
#[cfg(test)]
mod test_pricing;
