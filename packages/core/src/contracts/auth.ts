import { z } from "zod";

export const signupBody = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.email(),
  // Provisional minimum from p0-spec. TO VERIFY before it is treated as final.
  password: z.string().min(12).max(256),
  acceptTerms: z.literal(true),
  adultConfirmed: z.literal(true),
  locale: z.enum(["ar", "en"]),
});

export const loginBody = z.object({
  email: z.email(),
  password: z.string().min(1).max(256),
  returnTo: z.string().optional(),
});

export type SignupBody = z.infer<typeof signupBody>;
export type LoginBody = z.infer<typeof loginBody>;

export function signupIssueKey(error: z.ZodError): string {
  const issue = error.issues[0];
  const field = issue?.path[0];
  if (field === "password") return "errors.validation.tooShort";
  if (field === "email") return "errors.validation.email";
  if (field === "acceptTerms") return "errors.validation.required";
  return "errors.validation.required";
}
