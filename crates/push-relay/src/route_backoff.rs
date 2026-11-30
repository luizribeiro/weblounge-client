use std::{collections::HashMap, time::Duration};

use tokio::time::Instant;

const FIRST_RETRY: Duration = Duration::from_secs(1);
const LONGEST_RETRY: Duration = Duration::from_mins(5);
/// No held push outlives the longest TTL a home may set (28 days), so a longer
/// `Retry-After` drops it just the same.
const LONGEST_REQUESTED_WAIT: Duration = Duration::from_hours(28 * 24);

/// Routes whose push service refused a held push, and when each may be tried again.
#[derive(Debug, Default)]
pub(crate) struct RouteBackoff {
    routes: HashMap<String, Backoff>,
}

#[derive(Debug)]
struct Backoff {
    refusals: u32,
    retry_at: Instant,
}

impl RouteBackoff {
    /// Waits `retry_after` when the push service named it, else a doubling delay up to a cap.
    /// Never less than the first delay, so a `Retry-After: 0` can't spin the drain.
    pub(crate) fn refused(
        &mut self,
        route: &str,
        now: Instant,
        retry_after: Option<Duration>,
    ) -> Duration {
        let refusals = self
            .routes
            .get(route)
            .map_or(1, |backoff| backoff.refusals.saturating_add(1));
        let delay = retry_after.map_or_else(
            || doubling_delay(refusals),
            |requested| requested.clamp(FIRST_RETRY, LONGEST_REQUESTED_WAIT),
        );
        self.routes.insert(
            route.to_owned(),
            Backoff {
                refusals,
                retry_at: now + delay,
            },
        );
        delay
    }

    pub(crate) fn clear(&mut self, route: &str) {
        self.routes.remove(route);
    }

    pub(crate) fn waiting(&self, now: Instant) -> Vec<String> {
        self.routes
            .iter()
            .filter(|(_, backoff)| backoff.is_waiting(now))
            .map(|(route, _)| route.clone())
            .collect()
    }

    pub(crate) fn next_retry(&self, now: Instant) -> Option<Instant> {
        self.routes
            .values()
            .filter(|backoff| backoff.is_waiting(now))
            .map(|backoff| backoff.retry_at)
            .min()
    }

    /// Drops routes whose wait is over. Only safe once none of them has a deliverable push,
    /// since a forgotten route's next refusal starts again from the first delay.
    pub(crate) fn forget_elapsed(&mut self, now: Instant) {
        self.routes.retain(|_, backoff| backoff.is_waiting(now));
    }
}

impl Backoff {
    fn is_waiting(&self, now: Instant) -> bool {
        self.retry_at > now
    }
}

fn doubling_delay(refusals: u32) -> Duration {
    FIRST_RETRY
        .saturating_mul(2_u32.saturating_pow(refusals.saturating_sub(1)))
        .min(LONGEST_RETRY)
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use tokio::time::Instant;

    use super::RouteBackoff;

    const ROUTE: &str = "throttled-route";

    fn seconds(seconds: u64) -> Duration {
        Duration::from_secs(seconds)
    }

    #[test]
    fn retry_after_sets_how_long_the_route_waits() {
        let start = Instant::now();
        let mut backoff = RouteBackoff::default();

        assert_eq!(
            backoff.refused(ROUTE, start, Some(seconds(30))),
            seconds(30)
        );

        assert_eq!(backoff.waiting(start + seconds(29)), [ROUTE]);
        assert!(backoff.waiting(start + seconds(30)).is_empty());
        assert_eq!(backoff.next_retry(start), Some(start + seconds(30)));
    }

    #[test]
    fn without_retry_after_each_refusal_doubles_the_wait_up_to_five_minutes() {
        let mut now = Instant::now();
        let mut backoff = RouteBackoff::default();
        let mut delays = Vec::new();
        for _ in 0..12 {
            let delay = backoff.refused(ROUTE, now, None);
            delays.push(delay.as_secs());
            now += delay;
        }
        assert_eq!(delays, [1, 2, 4, 8, 16, 32, 64, 128, 256, 300, 300, 300]);
    }

    #[test]
    fn a_retry_after_between_refusals_keeps_counting_them() {
        let start = Instant::now();
        let mut backoff = RouteBackoff::default();
        backoff.refused(ROUTE, start, None);
        backoff.refused(ROUTE, start, Some(seconds(10)));

        assert_eq!(backoff.refused(ROUTE, start, None), seconds(4));
    }

    #[test]
    fn a_zero_retry_after_still_waits_the_first_delay() {
        let start = Instant::now();
        let mut backoff = RouteBackoff::default();

        assert_eq!(
            backoff.refused(ROUTE, start, Some(Duration::ZERO)),
            seconds(1)
        );
        assert_eq!(backoff.waiting(start), [ROUTE]);
    }

    #[test]
    fn a_far_off_retry_after_is_capped_at_the_longest_held_push_ttl() {
        let start = Instant::now();
        let mut backoff = RouteBackoff::default();

        let delay = backoff.refused(ROUTE, start, Some(Duration::MAX));

        assert_eq!(delay, Duration::from_hours(28 * 24));
    }

    #[test]
    fn an_accepted_or_dead_route_starts_over_from_the_first_delay() {
        let start = Instant::now();
        let mut backoff = RouteBackoff::default();
        for _ in 0..3 {
            backoff.refused(ROUTE, start, None);
        }

        backoff.clear(ROUTE);

        assert!(backoff.waiting(start).is_empty());
        assert_eq!(backoff.next_retry(start), None);
        assert_eq!(backoff.refused(ROUTE, start, None), seconds(1));
    }

    #[test]
    fn routes_back_off_independently() {
        let start = Instant::now();
        let mut backoff = RouteBackoff::default();
        backoff.refused(ROUTE, start, Some(seconds(60)));
        backoff.refused("other-route", start, None);

        assert_eq!(backoff.next_retry(start), Some(start + seconds(1)));
        assert_eq!(backoff.waiting(start + seconds(1)), [ROUTE]);
        assert_eq!(backoff.refused("other-route", start, None), seconds(2));
    }

    #[test]
    fn forgetting_keeps_only_routes_still_waiting() {
        let start = Instant::now();
        let mut backoff = RouteBackoff::default();
        backoff.refused(ROUTE, start, None);
        backoff.refused(ROUTE, start, None);
        backoff.refused("waiting-route", start, Some(seconds(60)));

        backoff.forget_elapsed(start + seconds(2));

        assert_eq!(backoff.waiting(start + seconds(2)), ["waiting-route"]);
        assert_eq!(backoff.refused(ROUTE, start, None), seconds(1));
    }
}
