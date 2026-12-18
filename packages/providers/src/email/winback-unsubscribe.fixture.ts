interface SubscriptionScope {
  recipientRef: string;
  stream: string;
}

interface ConsentSnapshot extends SubscriptionScope {
  revision: string;
  permission: string;
}

type Decision =
  | { kind: "withheld" }
  | { kind: "already_suppressed" }
  | {
      kind: "propose_suppression";
      recipientRef: string;
      stream: "trial-winback";
      expectedRevision: string;
    };

/** Offline decision only. The proof is synthetic; this does not parse HTTP or verify a token. */
export function decideWinbackUnsubscribeFixture(input: {
  request: { method: string; fields: readonly (readonly [string, string])[] };
  verifiedProof: SubscriptionScope | null;
  snapshots: readonly ConsentSnapshot[];
}): Decision {
  const { request, verifiedProof, snapshots } = input;
  const field = request.fields[0];
  if (
    request.method !== "POST" ||
    request.fields.length !== 1 ||
    field?.[0] !== "List-Unsubscribe" ||
    field[1] !== "One-Click" ||
    verifiedProof?.stream !== "trial-winback" ||
    !verifiedProof.recipientRef ||
    snapshots.length !== 1
  ) {
    return { kind: "withheld" };
  }
  const consent = snapshots[0];
  if (
    consent?.recipientRef !== verifiedProof.recipientRef ||
    consent.stream !== verifiedProof.stream ||
    !consent.revision
  ) {
    return { kind: "withheld" };
  }
  if (consent.permission === "opted_out") return { kind: "already_suppressed" };
  if (consent.permission !== "opted_in") return { kind: "withheld" };
  return {
    kind: "propose_suppression",
    recipientRef: consent.recipientRef,
    stream: "trial-winback",
    expectedRevision: consent.revision,
  };
}
