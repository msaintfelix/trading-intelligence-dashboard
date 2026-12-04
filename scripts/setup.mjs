import { createInterface } from "node:readline";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const envPath = path.resolve(".env");

if (existsSync(envPath) && /^MISTRAL_API_KEY=mstrl-.+/m.test(readFileSync(envPath, "utf8"))) {
  console.log(".env already has a MISTRAL_API_KEY — nothing to do.");
  process.exit(0);
}

const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
rl._writeToOutput = () => {}; // hide the key while typing

rl.question("Paste your Mistral API key (input will be hidden): ", (answer) => {
  rl.close();
  const key = answer.trim();
  if (!/^mstrl-.+$/.test(key)) {
    console.error("That does not look like a Mistral key (expected mstrl-...). .env was NOT modified.");
    process.exit(1);
  }
  writeFileSync(envPath, `MISTRAL_API_KEY=${key}\nPORT=3000\n`);
  console.log("Wrote .env successfully (key not displayed). Now run: npm run dev");
});
