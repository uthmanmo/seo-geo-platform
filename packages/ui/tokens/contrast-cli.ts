import { failingPairs, part1Report, requiredPairs } from "./contrast.js";

const failures = failingPairs(requiredPairs());
const part1 = part1Report();
if (part1.length > 0) {
  process.stdout.write("Part 1 palette pairs below AA (not adopted; palette v2 is the source):\n");
  for (const item of part1) {
    process.stdout.write(`  ${item.name}: ${item.ratio.toFixed(2)} < ${item.min.toFixed(1)}\n`);
  }
} else {
  process.stdout.write("Part 1 sample pairs that were checked all meet AA.\n");
}
if (failures.length > 0) {
  process.stderr.write("palette v2 contrast failures:\n");
  for (const item of failures) {
    process.stderr.write(`  ${item.name}: ${item.ratio.toFixed(2)} < ${item.min.toFixed(1)}\n`);
  }
  process.exit(1);
}
process.stdout.write(`contrast: ${String(requiredPairs().length)} pairs pass AA\n`);
