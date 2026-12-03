import type { Client } from "pg";

// LOCAL AND CI TEST PASSWORDS ONLY. These roles exist in throwaway clusters. Production role
// credentials come from the vault later and never appear in this repository.
export const TEST_APP_OWNER_PASSWORD = "app-owner-test-only";
export const TEST_APP_USER_PASSWORD = "app-user-test-only";

export async function enableTestRoleLogins(admin: Client): Promise<void> {
  await admin.query(`alter role app_owner login password '${TEST_APP_OWNER_PASSWORD}'`);
  await admin.query(`alter role app_user login password '${TEST_APP_USER_PASSWORD}'`);
}
