import { mkdir, mkdtemp, realpath } from "node:fs/promises";
import { join } from "node:path";

const scratch = "/tmp/rasad-scratch";

export async function makeScratchRun(prefix: string): Promise<string> {
  await mkdir(scratch, { recursive: true, mode: 0o700 });
  if ((await realpath(scratch)) !== scratch) throw new Error("Scratch root must not be a symlink");
  return mkdtemp(join(scratch, `${prefix}-`));
}
