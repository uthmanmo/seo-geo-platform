import { catalogProblems, flattenMessages } from "./messages";

const problems = catalogProblems("ar", "en");
const count = [...flattenMessages("en").values()].filter(
  (value) => typeof value === "string",
).length;
if (problems.length > 0) {
  process.stderr.write(problems.join("\n") + "\n");
  process.exit(1);
}
process.stdout.write(`catalog-check: ${String(count)} keys in ar and en\n`);
