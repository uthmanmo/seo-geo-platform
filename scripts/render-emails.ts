import { writeEmailPreviews } from "../packages/providers/src/email/preview.js";

const dir = "tmp/mail";
const from = process.env.EMAIL_FROM ?? "noreply@example.com";
const paths = await writeEmailPreviews(dir, from);
process.stdout.write(`${paths.join("\n")}\n`);
