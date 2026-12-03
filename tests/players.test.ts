import test from "node:test";
import assert from "node:assert/strict";
import { normalizePlayerName, playerNameKey } from "@/lib/players";

test("names: outer whitespace goes, inner spacing and case stay; the key ignores case", () => {
  assert.equal(normalizePlayerName("  Mary  Jo\t\n"), "Mary  Jo");
  assert.equal(normalizePlayerName("Curtis "), "Curtis");
  assert.deepEqual(["Curtis ", " CURTIS", "Mary Jo"].map(playerNameKey), ["curtis", "curtis", "mary jo"]);
  assert.equal(normalizePlayerName("   "), "");
});
