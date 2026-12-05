/** Bounded process-local window forwarded through the existing operational logger. */
export class SearchFailureWindow {
  private readonly seconds = new Map<
    number,
    { count: number; failures: number }
  >();
  private lastAlert = -Infinity;

  record(
    failed: boolean,
    now = Date.now(),
  ): { requests: number; failures: number; windowSeconds: number } | undefined {
    const second = Math.floor(now / 1000);
    for (const timestamp of this.seconds.keys())
      if (timestamp <= second - 300) this.seconds.delete(timestamp);
    const current = this.seconds.get(second) ?? { count: 0, failures: 0 };
    current.count++;
    if (failed) current.failures++;
    this.seconds.set(second, current);
    let requests = 0,
      failures = 0;
    for (const bucket of this.seconds.values()) {
      requests += bucket.count;
      failures += bucket.failures;
    }
    if (
      requests >= 100 &&
      failures / requests > 0.05 &&
      now - this.lastAlert >= 60000
    ) {
      this.lastAlert = now;
      return { requests, failures, windowSeconds: 300 };
    }
  }
}
