// Login and reset throttling with a progressive lock. The state lives behind an async store. The
// in-memory store is per process (tests, one instance). Production uses PgThrottleStore, which is
// shared by every instance and survives a restart (migration 0026). The count and the lock are
// decided inside the store, atomically, so parallel requests cannot dodge the limit.

export interface ThrottlePolicy {
  maxFailures: number;
  windowSeconds: number;
  baseLockSeconds: number;
  maxLockSeconds: number;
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

export interface ThrottleStore {
  check(key: string, nowMs: number): Promise<ThrottleCheck>;
  recordFailure(key: string, policy: ThrottlePolicy, nowMs: number): Promise<FailureResult>;
  delete(key: string): Promise<void>;
}

interface ThrottleState {
  failures: number;
  windowStart: number;
  lockedUntil: number;
}

export class InMemoryThrottleStore implements ThrottleStore {
  private readonly map = new Map<string, ThrottleState>();

  check(key: string, at: number): Promise<ThrottleCheck> {
    const state = this.map.get(key);
    if (state !== undefined && state.lockedUntil > at) {
      return Promise.resolve({
        blocked: true,
        retryAfterSeconds: Math.ceil((state.lockedUntil - at) / 1000),
      });
    }
    return Promise.resolve({ blocked: false, retryAfterSeconds: 0 });
  }

  recordFailure(key: string, policy: ThrottlePolicy, at: number): Promise<FailureResult> {
    let state = this.map.get(key);
    if (state === undefined || at - state.windowStart > policy.windowSeconds * 1000) {
      state = { failures: 0, windowStart: at, lockedUntil: 0 };
    }
    const wasLocked = state.lockedUntil > at;
    state.failures += 1;
    let justLocked = false;
    if (state.failures >= policy.maxFailures) {
      const extra = state.failures - policy.maxFailures;
      const seconds = Math.min(
        policy.baseLockSeconds * 2 ** Math.min(extra, 30),
        policy.maxLockSeconds,
      );
      state.lockedUntil = at + seconds * 1000;
      justLocked = !wasLocked && extra === 0;
    }
    this.map.set(key, state);
    const locked = state.lockedUntil > at;
    return Promise.resolve({
      blocked: locked,
      retryAfterSeconds: locked ? Math.ceil((state.lockedUntil - at) / 1000) : 0,
      failures: state.failures,
      justLocked,
    });
  }

  delete(key: string): Promise<void> {
    this.map.delete(key);
    return Promise.resolve();
  }
}

export class Throttle {
  constructor(
    private readonly store: ThrottleStore,
    private readonly policy: ThrottlePolicy,
    private readonly now: () => number,
  ) {}

  check(key: string): Promise<ThrottleCheck> {
    return this.store.check(key, this.now());
  }

  recordFailure(key: string): Promise<FailureResult> {
    return this.store.recordFailure(key, this.policy, this.now());
  }

  reset(key: string): Promise<void> {
    return this.store.delete(key);
  }
}
