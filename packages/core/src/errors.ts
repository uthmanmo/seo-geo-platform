import { z } from "zod";

const envelopeSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message_key: z.string().min(1),
    message: z.string(),
    request_id: z.string().min(1),
    details: z.unknown().optional(),
  }),
});

export interface ErrorEnvelope {
  code: string;
  messageKey: string;
  message: string;
  requestId: string;
  details?: unknown;
}

export function parseErrorEnvelope(input: unknown): ErrorEnvelope | null {
  const parsed = envelopeSchema.safeParse(input);
  if (!parsed.success) return null;
  const body = parsed.data.error;
  return {
    code: body.code,
    messageKey: body.message_key,
    message: body.message,
    requestId: body.request_id,
    ...(body.details === undefined ? {} : { details: body.details }),
  };
}

/** Retry-After as delta-seconds. HTTP-date values are left for a later parser. */
export function retryAfterSeconds(header: string | null): number | null {
  if (header === null) return null;
  if (!/^\d+$/.test(header)) return null;
  const seconds = Number(header);
  if (!Number.isSafeInteger(seconds)) return null;
  return seconds;
}

export interface PublicError {
  requestId: string;
  detail?: string;
}

/** Production output never includes a stack or the raw error message. */
export function publicError(error: unknown, production: boolean, requestId: string): PublicError {
  if (production) return { requestId };
  if (error instanceof Error) return { requestId, detail: error.message };
  return { requestId };
}
