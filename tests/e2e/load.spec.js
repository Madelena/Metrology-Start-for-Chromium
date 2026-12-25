// =============================================================================
// LOAD TEST
// =============================================================================
// Loads this folder as Load unpacked does, which is stricter than the
// --load-extension flag that extension.js uses on a copy of it.

import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, expect, test } from "@playwright/test";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));


// UNPACKED LOADER
// Loads a folder in a new browser and returns the browser's answer, which has
// an `error` when it refuses.
async function loadUnpacked(folder) {
  const profile = await mkdtemp(join(tmpdir(), "metrology-start-"));
  // Only a browser driven through a pipe accepts this command.
  const browser = spawn(chromium.executablePath(), [
    "--headless=new", "--remote-debugging-pipe", "--enable-unsafe-extension-debugging", "--no-first-run", `--user-data-dir=${profile}`,
  ], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
  const [, , , input, output] = browser.stdio;
  try {
    input.write(JSON.stringify({ id: 1, method: "Extensions.loadUnpacked", params: { path: folder } }) + "\0");
    let text = "";
    for await (const part of output) {
      text += part;
      const answer = text.split("\0").slice(0, -1).map((message) => JSON.parse(message)).find(({ id }) => id === 1);
      if (answer) return answer;
    }
    throw new Error("The browser closed without an answer");
  } finally {
    const closed = new Promise((done) => browser.once("exit", done));
    browser.kill();
    await closed;
    await rm(profile, { recursive: true, force: true, maxRetries: 5 });
  }
}


test("the folder loads as it is", async () => {
  const { error, result } = await loadUnpacked(ROOT);
  expect(error).toBeUndefined();
  expect(result.id).toMatch(/^[a-p]{32}$/);
});
