extern crate std;

use crate::pricing::{call_spread, exp, ln, norm_cdf, put_spread, sqrt, year_fraction, WAD};
use crate::pricing_reference::CASES;
use std::println;

fn w(x: f64) -> i128 {
    (x * 1e18).round() as i128
}

fn f(x: i128) -> f64 {
    x as f64 / 1e18
}

#[test]
fn exp_ln_sqrt_match_double_precision() {
    for x in [
        -30.0,
        -5.5,
        -1.0,
        -0.25,
        0.0,
        0.1,
        core::f64::consts::LN_2,
        1.0,
        3.3,
        10.0,
    ] {
        let got = f(exp(w(x)).unwrap());
        let want = x.exp();
        assert!(
            (got - want).abs() <= want * 1e-12 + 1e-17,
            "exp({x}) = {got}, want {want}"
        );
    }
    for x in [1e-6, 0.004, 0.5, 0.99, 1.0, 1.0754, 2.0, 7.389, 1e4] {
        let got = f(ln(w(x)).unwrap());
        let want = x.ln();
        assert!((got - want).abs() <= 1e-12, "ln({x}) = {got}, want {want}");
    }
    for x in [0.0, 1e-8, 0.000_42, 0.0877, 1.0, 2.0, 12_345.678] {
        let got = f(sqrt(w(x)).unwrap());
        let want = x.sqrt();
        assert!(
            (got - want).abs() <= want * 1e-12 + 1e-15,
            "sqrt({x}) = {got}, want {want}"
        );
    }
}

#[test]
fn normal_cdf_is_accurate_and_symmetric() {
    // Values of N(x) from standard tables (to 15 significant digits).
    let table = [
        (0.0, 0.5),
        (0.5, 0.691_462_461_274_013),
        (1.0, 0.841_344_746_068_543),
        (1.96, 0.975_002_104_851_780),
        (3.0, 0.998_650_101_968_370),
        (-2.33, 0.009_903_075_559_164_25),
        (-6.0, 9.865_876_450_377e-10),
        // Either side of the switch from the series to the continued fraction.
        (3.5, 0.999_767_370_920_964_5),
        (3.6, 0.999_840_891_409_842_4),
        (-3.6, 0.000_159_108_590_157_534),
        (-4.0, 3.167_124_183_311_996e-5),
        (5.0, 0.999_999_713_348_428_1),
    ];
    for (x, want) in table {
        let got = f(norm_cdf(w(x)).unwrap());
        assert!((got - want).abs() <= 1e-12, "N({x}) = {got}, want {want}");
        let mirror = f(norm_cdf(w(-x)).unwrap());
        assert!(
            (got + mirror - 1.0).abs() <= 1e-15,
            "N(x) + N(-x) = {}",
            got + mirror
        );
    }
    assert_eq!(norm_cdf(w(9.0)).unwrap(), WAD);
    assert_eq!(norm_cdf(w(-9.0)).unwrap(), 0);
}

#[test]
fn spreads_match_the_reference_table() {
    let mut worst_rel = 0.0f64;
    for &(kind, spot, k, other, sigma, secs, want) in CASES {
        let t = year_fraction(secs);
        let got = if kind == "call" {
            call_spread(w(spot), w(k), w(other), w(sigma), t)
        } else {
            put_spread(w(spot), w(k), w(other), w(sigma), t)
        }
        .unwrap();
        let got = f(got);
        let err = (got - want).abs();
        // Within 0.5% of the reference, or under 1e-9 per unit of notional
        // (five hundredths of a cent on a 50,000 cover) where the value is tiny.
        assert!(
            err <= want * 0.005 || err <= 1e-9,
            "{kind} spot {spot} K {k} other {other} sigma {sigma} {secs}s: got {got}, want {want}"
        );
        if want > 1e-6 {
            worst_rel = worst_rel.max(err / want);
        }
    }
    println!(
        "pricing: {} cases, worst relative error {worst_rel:.2e} (values above 1e-6)",
        CASES.len()
    );
}

#[test]
fn spreads_are_bounded_by_their_width_and_never_negative() {
    let k = w(1.08);
    let c = w(1.10);
    for spot in [0.9, 1.0, 1.08, 1.09, 1.10, 1.2, 1.5] {
        for secs in [0u64, 60, 86_400, 365 * 86_400] {
            let v = call_spread(w(spot), k, c, w(0.07), year_fraction(secs)).unwrap();
            assert!(v >= 0 && v <= c - k, "spot {spot}, {secs}s: {v}");
            let p = put_spread(w(spot), c, k, w(0.07), year_fraction(secs)).unwrap();
            assert!(p >= 0 && p <= c - k, "spot {spot}, {secs}s: {p}");
        }
    }
    // At expiry the value is the payout.
    assert_eq!(call_spread(w(1.09), k, c, w(0.07), 0).unwrap(), w(0.01));
    assert_eq!(call_spread(w(1.2), k, c, w(0.07), 0).unwrap(), c - k);
    assert_eq!(call_spread(w(1.0), k, c, w(0.07), 0).unwrap(), 0);
}
