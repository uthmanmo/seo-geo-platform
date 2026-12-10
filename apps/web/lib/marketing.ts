export function marketingSignupHref(locale: "ar" | "en", signupOpen: boolean): string {
  // While public sign-up is closed (legal text not approved), the marketing call to
  // action leads to the login page instead of a paused sign-up wall.
  return `/${locale}/${signupOpen ? "signup" : "login"}`;
}
