//! Black-76 prices for capped FX cover, in 18-decimal fixed point.
//!
//! A call spread (protection between strike K and ceiling C, for a payer of
//! the foreign currency) is worth call(K) − call(C). A put spread (between
//! strike K and floor L < K) is worth put(K) − put(L). Rates are taken as zero
//! for a cover of weeks, so the forward is the oracle's spot.
//!
//! Every function works on `i128` values scaled by `WAD` (1e18) and returns
//! `Err(Error::Overflow)` instead of wrapping.

use crate::Error;

pub const WAD: i128 = 1_000_000_000_000_000_000;
const LN2: i128 = 693_147_180_559_945_309;
const SQRT2: i128 = 1_414_213_562_373_095_049;
/// 2 / √π
const TWO_OVER_SQRT_PI: i128 = 1_128_379_167_095_512_574;
/// 1 / √π
const INV_SQRT_PI: i128 = 564_189_583_547_756_287;
/// Below this z the erf series is used; above it, the erfc continued fraction.
const SERIES_LIMIT: i128 = 2_500_000_000_000_000_000;
pub const SECONDS_PER_YEAR: i128 = 31_536_000;
/// Beyond |x| = 8, N(x) is within 1e-15 of 0 or 1.
const CDF_CLAMP: i128 = 8 * WAD;

type R = Result<i128, Error>;

fn mul(a: i128, b: i128) -> R {
    if let Some(p) = a.checked_mul(b) {
        return Ok(p / WAD);
    }
    // Split a = q·WAD + r so neither partial product overflows.
    let (q, r) = (a / WAD, a % WAD);
    let hi = q.checked_mul(b).ok_or(Error::Overflow)?;
    let lo = r.checked_mul(b).ok_or(Error::Overflow)? / WAD;
    hi.checked_add(lo).ok_or(Error::Overflow)
}

fn div(a: i128, b: i128) -> R {
    if b == 0 {
        return Err(Error::Overflow);
    }
    Ok(a.checked_mul(WAD).ok_or(Error::Overflow)? / b)
}

/// e^x.
pub fn exp(x: i128) -> R {
    // Below e^-41 the result is under 1e-18 and rounds to zero.
    if x < -41 * WAD {
        return Ok(0);
    }
    if x > 88 * WAD {
        return Err(Error::Overflow);
    }
    // x = k·ln2 + r with |r| ≤ ln2 / 2.
    let k = (x + if x >= 0 { LN2 / 2 } else { -LN2 / 2 }) / LN2;
    let r = x - k * LN2;
    let mut term = WAD;
    let mut sum = WAD;
    let mut n = 1;
    while n < 40 {
        term = mul(term, r)? / n;
        if term == 0 {
            break;
        }
        sum += term;
        n += 1;
    }
    if k >= 0 {
        sum.checked_shl(k as u32).ok_or(Error::Overflow)
    } else {
        Ok(sum >> ((-k) as u32))
    }
}

/// ln(x) for x > 0.
pub fn ln(x: i128) -> R {
    if x <= 0 {
        return Err(Error::Overflow);
    }
    // x = m · 2^k with m in [1, 2).
    let mut m = x;
    let mut k: i128 = 0;
    while m >= 2 * WAD {
        m >>= 1;
        k += 1;
    }
    while m < WAD {
        m <<= 1;
        k -= 1;
    }
    // ln m = 2·atanh(y), y = (m − 1)/(m + 1) ≤ 1/3.
    let y = div(m - WAD, m + WAD)?;
    let y2 = mul(y, y)?;
    let mut pow = y;
    let mut sum = 0;
    let mut n = 1;
    while n < 80 {
        let term = pow / n;
        if term == 0 {
            break;
        }
        sum += term;
        pow = mul(pow, y2)?;
        n += 2;
    }
    Ok(2 * sum + k * LN2)
}

/// √x for x ≥ 0.
pub fn sqrt(x: i128) -> R {
    if x < 0 {
        return Err(Error::Overflow);
    }
    match (x as u128).checked_mul(WAD as u128) {
        Some(v) => Ok(isqrt(v) as i128),
        // √(x·1e18) = √(x·1e2) · 1e8 keeps ten digits beyond the point for large x.
        None => Ok((isqrt((x as u128) * 100) * 100_000_000) as i128),
    }
}

fn isqrt(v: u128) -> u128 {
    if v == 0 {
        return 0;
    }
    let mut r = v;
    let mut next = (r + v / r) / 2;
    while next < r {
        r = next;
        next = (r + v / r) / 2;
    }
    r
}

/// erf(z) for z ≥ 0, from erf(z) = 2/√π · e^(−z²) · Σ 2ⁿ z^(2n+1) / (1·3·…·(2n+1)).
/// Every term is positive, so the sum carries no cancellation error.
fn erf_nonneg(z: i128) -> R {
    let z2 = mul(z, z)?;
    let mut term = z;
    let mut sum = z;
    let mut n: i128 = 1;
    while n < 400 {
        term = mul(term, 2 * z2)? / (2 * n + 1);
        if term == 0 {
            break;
        }
        sum += term;
        n += 1;
    }
    let e = exp(-z2)?;
    mul(mul(TWO_OVER_SQRT_PI, e)?, sum)
}

/// erfc(z) for z ≥ `SERIES_LIMIT`, from the continued fraction
/// erfc(z) = e^(−z²)/√π · 1/(z + (1/2)/(z + 1/(z + (3/2)/(z + …)))),
/// evaluated from the tail. Computing the small tail directly avoids the
/// cancellation of 1 − erf(z).
fn erfc_tail(z: i128) -> R {
    let mut v = z;
    let mut n: i128 = 80;
    while n >= 1 {
        v = z + div(n * WAD / 2, v)?;
        n -= 1;
    }
    div(mul(exp(-mul(z, z)?)?, INV_SQRT_PI)?, v)
}

/// The standard normal CDF, N(x).
pub fn norm_cdf(x: i128) -> R {
    if x >= CDF_CLAMP {
        return Ok(WAD);
    }
    if x <= -CDF_CLAMP {
        return Ok(0);
    }
    let z = div(x.abs(), SQRT2)?;
    // Half the two-sided tail mass beyond |x|.
    let tail = if z < SERIES_LIMIT {
        (WAD - erf_nonneg(z)?.min(WAD)) / 2
    } else {
        erfc_tail(z)? / 2
    };
    Ok(if x >= 0 { WAD - tail } else { tail })
}

/// d1 and d2 of Black-76.
fn d1_d2(f: i128, k: i128, sigma: i128, t: i128) -> Result<(i128, i128), Error> {
    let vol_sqrt_t = mul(sigma, sqrt(t)?)?;
    let half_var = mul(mul(sigma, sigma)?, t)? / 2;
    let d1 = div(ln(div(f, k)?)? + half_var, vol_sqrt_t)?;
    Ok((d1, d1 - vol_sqrt_t))
}

/// Black-76 call with zero rates: F·N(d1) − K·N(d2). At expiry or zero
/// volatility it is the intrinsic value.
pub fn call(f: i128, k: i128, sigma: i128, t: i128) -> R {
    if t <= 0 || sigma <= 0 {
        return Ok((f - k).max(0));
    }
    let (d1, d2) = d1_d2(f, k, sigma, t)?;
    Ok((mul(f, norm_cdf(d1)?)? - mul(k, norm_cdf(d2)?)?).max(0))
}

/// Black-76 put with zero rates: K·N(−d2) − F·N(−d1).
pub fn put(f: i128, k: i128, sigma: i128, t: i128) -> R {
    if t <= 0 || sigma <= 0 {
        return Ok((k - f).max(0));
    }
    let (d1, d2) = d1_d2(f, k, sigma, t)?;
    Ok((mul(k, norm_cdf(-d2)?)? - mul(f, norm_cdf(-d1)?)?).max(0))
}

/// Value per unit of notional of a call spread between `strike` < `ceiling`.
pub fn call_spread(f: i128, strike: i128, ceiling: i128, sigma: i128, t: i128) -> R {
    Ok((call(f, strike, sigma, t)? - call(f, ceiling, sigma, t)?).clamp(0, ceiling - strike))
}

/// Value per unit of notional of a put spread between `floor` < `strike`.
pub fn put_spread(f: i128, strike: i128, floor: i128, sigma: i128, t: i128) -> R {
    Ok((put(f, strike, sigma, t)? - put(f, floor, sigma, t)?).clamp(0, strike - floor))
}

/// Seconds to a year fraction in WAD, computed as `seconds · WAD / YEAR` so
/// short tenors keep their precision.
pub fn year_fraction(seconds: u64) -> i128 {
    (seconds as i128) * WAD / SECONDS_PER_YEAR
}
