import assert from "node:assert/strict";
import { test } from "node:test";

const { mapSlots } = await import("../controllers/serviceController.js");

test("mapSlots parses standard DD Mon YYYY • HH:MM AM/PM slots by ISO date", () => {
  const result = mapSlots(JSON.stringify(["15 Dec 2026 • 09:00 AM", "15 Dec 2026 • 02:30 PM"]));
  assert.deepEqual(result, {
    "2026-12-15": ["09:00 AM", "02:30 PM"],
  });
  assert.equal(result.unspecified, undefined);
});

test("mapSlots recovers legacy mojibake-separated slots without falling back to unspecified", () => {
  const result = mapSlots(JSON.stringify(["15 Dec 2026 Ã¢â‚¬Â¢ 09:00 AM"]));
  assert.deepEqual(result, {
    "2026-12-15": ["09:00 AM"],
  });
  assert.equal(result.unspecified, undefined);
});
