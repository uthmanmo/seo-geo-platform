export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export interface SendResult {
  id: string;
  /** Present for providers that store the message locally (development). */
  path?: string;
}

/** All outbound email goes through this interface (spec Section 3). */
export interface EmailProvider {
  send(message: EmailMessage): Promise<SendResult>;
}
