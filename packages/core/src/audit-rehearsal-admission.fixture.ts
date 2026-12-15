interface Target {
  buildId: string;
  environmentId: string;
  workspaceId: string;
  siteId: string;
  actorId: string;
  runId: string;
  proofRevision: number;
}
interface Limits {
  pages: number;
  depth: number;
  seconds: number;
}
interface Permit extends Target, Limits {
  notBefore: number;
  notAfter: number;
}
interface Request extends Target, Limits {
  ownershipVerified: unknown;
}
const keys = ["buildId", "environmentId", "workspaceId", "siteId", "actorId", "runId"] as const;
const integerAtLeast = (value: number, minimum: number) =>
  Number.isSafeInteger(value) && value >= minimum;
const validLimits = ({ pages, depth, seconds }: Limits) =>
  integerAtLeast(pages, 1) && integerAtLeast(depth, 0) && integerAtLeast(seconds, 1);

/** A test-only model for one in-memory acceptance. It cannot authorize, dispatch or stop work. */
export function createAuditRehearsalAdmissionFixture(permit: Permit, now: () => number) {
  const expected = { ...permit };
  const valid =
    keys.every((key) => expected[key].trim().length > 0) &&
    integerAtLeast(expected.proofRevision, 1) &&
    integerAtLeast(expected.notBefore, 0) &&
    integerAtLeast(expected.notAfter, 1) &&
    expected.notAfter > expected.notBefore &&
    validLimits(expected);
  let closed = false;
  return {
    claim(request: Request) {
      if (closed) return "closed";
      if (
        !valid ||
        request.ownershipVerified !== true ||
        !keys.every((key) => request[key] === expected[key]) ||
        request.proofRevision !== expected.proofRevision ||
        !validLimits(request) ||
        request.pages > expected.pages ||
        request.depth > expected.depth ||
        request.seconds > expected.seconds
      )
        return "denied";
      const time = now();
      if (!integerAtLeast(time, 0) || time < expected.notBefore || time >= expected.notAfter)
        return "denied";
      closed = true;
      return "admitted";
    },
    stop() {
      closed = true;
    },
  };
}
