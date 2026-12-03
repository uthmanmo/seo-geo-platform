export interface EmailMessage {
  to: string;
  subject: string;
  /** Fragment or a full HTML document (doctype or <html>). */
  html: string;
  text?: string;
  /** Extra headers for the preview file. Names and values must not contain line breaks. */
  headers?: Readonly<Record<string, string>>;
}

export interface SendResult {
  id: string;
  /** Present for providers that store the message locally (development). */
  path?: string;
  /** Plain-text part, when the provider stores it beside the HTML. */
  textPath?: string;
}

/** All outbound email goes through this interface (spec Section 3). */
export interface EmailProvider {
  send(message: EmailMessage): Promise<SendResult>;
}
