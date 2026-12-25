// =============================================================================
// INTERFACE TEXT TESTS
// =============================================================================
// Checks that the code and _locales/en/messages.json name the same text.

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const root = new URL("../../", import.meta.url);
const messages = JSON.parse(readFileSync(new URL("_locales/en/messages.json", root), "utf8"));
const code = readdirSync(new URL("src/", root), { recursive: true, withFileTypes: true })
  .filter((file) => file.isFile())
  .map((file) => readFileSync(`${file.parentPath}/${file.name}`, "utf8")).join("\n");
const manifest = readFileSync(new URL("manifest.json", root), "utf8");


test("every text the code asks for exists", () => {
  const direct = [...code.matchAll(/\bt\("([^"]+)"(?! \+)/g)].map((m) => m[1]);
  const counted = [...code.matchAll(/\bcount\("([^"]+)"/g)].flatMap((m) => [m[1] + "One", m[1] + "Many"]);
  const chosen = [...code.matchAll(/\bt\([^()"]*\? "([^"]+)" : "([^"]+)"/g)].flatMap((m) => [m[1], m[2]]);
  const weather = [...code.matchAll(/"(weather[A-Z]\w+)"/g)].map((m) => m[1]);
  const missing = new Set([...direct, ...counted, ...chosen, ...weather].filter((key) => !messages[key]));
  assert.deepEqual([...missing], []);
});

test("every text in the file is used", () => {
  const prefixes = [...code.matchAll(/\bt\("([a-z]+_)" \+/g)].map((m) => m[1]);
  const unused = Object.keys(messages).filter((key) => {
    const base = key.replace(/(One|Many)$/, "");
    return !code.includes(`"${key}"`) && !code.includes(`count("${base}"`) && !manifest.includes(key) &&
      !prefixes.some((prefix) => key.startsWith(prefix));
  });
  assert.deepEqual(unused, []);
});
