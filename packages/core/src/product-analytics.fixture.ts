export type ProductMilestone = "account_verified" | "site_verified" | "first_audit_completed";

/** A property-free contract for server-verified milestones. This does not collect or store data. */
export function parseProductMilestone(input: unknown): ProductMilestone | null {
  if (
    input === null ||
    typeof input !== "object" ||
    Object.getPrototypeOf(input) !== Object.prototype
  ) {
    return null;
  }
  const keys = Reflect.ownKeys(input);
  if (keys.length !== 1 || keys[0] !== "milestone") return null;
  const field = Object.getOwnPropertyDescriptor(input, "milestone");
  const value: unknown = field?.value;
  switch (value) {
    case "account_verified":
    case "site_verified":
    case "first_audit_completed":
      return value;
    default:
      return null;
  }
}
