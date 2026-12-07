import { createAuthPost } from "../../../../lib/auth-route";
import { getAuthServer } from "../../../../lib/auth-service";
import { publicSignupOpen } from "../../../../lib/legal";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ action: string }> },
): Promise<Response> {
  const { action } = await params;
  return createAuthPost(getAuthServer().handlers, { signupOpen: publicSignupOpen })(
    action,
    request,
  );
}
