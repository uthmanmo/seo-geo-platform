// Login and reset throttling with a progressive lock. The state lives behind an interface. The
// in-memory store is per process: it is correct for one instance and for tests. A shared store
// (Postgres or a Redis-compatible service, spec section 6) arrives with T0.12 rate limiting.

export interface ThrottlePolicy {
  maxFailures: number;
  windowSeconds: number;
  baseLockSeconds: number;
  maxLockSeconds: number;
}

export interface ThrottleState {
  failures: number;
  windowStart: number;
  lockedUntil: number;
}

export interface ThrottleStore {
  get(key: string): ThrottleState | undefined;
  set(key: string, state: ThrottleState): void;
  delete(key: string): void;
}

export class InMemoryThrottleStore implements ThrottleStore {
  private readonly map = new Map<string, ThrottleState>();
  get(key: string): ThrottleState | undefined {
    return this.map.get(key);
  }
  set(key: string, state: ThrottleState): void {
    this.map.set(key, state);
  }
  delete(key: string): void {
    this.map.delete(key);
  }
}

export interface ThrottleCheck {
  blocked: boolean;
  retryAfterSeconds: number;
}

export interface FailureResult extends ThrottleCheck {
  failures: number;
  /** True only for the failure that started a new lock (used to send one lockout email, not many). */
  justLocked: boolean;
}

export class Throttle {
  constructor(
    private readonly store: ThrottleStore,
    private readonly policy: ThrottlePolicy,
    private readonly now: () => number,
  ) {}

  check(key: string): ThrottleCheck {
    const state = this.store.get(key);
    const at = this.now();
    if (state !== undefined && state.lockedUntil > at) {
      return { blocked: true, retryAfterSeconds: Math.ceil((state.lockedUntil - at) / 1000) };
    }
    return { blocked: false, retryAfterSeconds: 0 };
  }

  recordFailure(key: string): FailureResult {
    const at = this.now();
    let state = this.store.get(key);
    if (state === undefined || at - state.windowStart > this.policy.windowSeconds * 1000) {
      state = { failures: 0, windowStart: at, lockedUntil: 0 };
    }
    const wasLocked = state.lockedUntil > at;
    state.failures += 1;
    let justLocked = false;
    if (state.failures >= this.policy.maxFailures) {
      const extra = state.failures - this.policy.maxFailures;
      const seconds = Math.min(
        this.policy.baseLockSeconds * 2 ** Math.min(extra, 30),
        this.policy.maxLockSeconds,
      );
      state.lockedUntil = at + seconds * 1000;
      justLocked = !wasLocked && extra === 0;
    }
    this.store.set(key, state);
    return {
      blocked: state.lockedUntil > at,
      retryAfterSeconds: state.lockedUntil > at ? Math.ceil((state.lockedUntil - at) / 1000) : 0,
      failures: state.failures,
      justLocked,
    };
  }

  reset(key: string): void {
    this.store.delete(key);
  }
}
