use std::time::Duration;

/// `initial` after the first failure, doubling with each one after it, never past `max`.
pub(crate) fn exponential(initial: Duration, max: Duration, failures: u32) -> Duration {
    let exponent = failures.saturating_sub(1).min(31);
    initial
        .saturating_mul(2_u32.saturating_pow(exponent))
        .min(max)
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use super::exponential;

    #[test]
    fn delays_double_from_the_first_failure_up_to_the_cap() {
        let delay =
            |failures| exponential(Duration::from_secs(15), Duration::from_secs(120), failures);

        assert_eq!(delay(1), Duration::from_secs(15));
        assert_eq!(delay(2), Duration::from_secs(30));
        assert_eq!(delay(4), Duration::from_secs(120));
        assert_eq!(delay(u32::MAX), Duration::from_secs(120));
    }
}
