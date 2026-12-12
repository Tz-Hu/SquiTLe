import test from "node:test";
import assert from "node:assert/strict";
import { MOBILE_LAYOUT_QUERY, layoutFor } from "../lib/presentation/layout-mode.ts";

test("layout follows the phone breakpoint including landscape touch phones", () => {
  assert.equal(layoutFor(true), "mobile");
  assert.equal(layoutFor(false), "gantt");
  assert.equal(
    MOBILE_LAYOUT_QUERY,
    "(max-width: 639.98px), (max-height: 499.98px) and (max-width: 1023.98px) and (pointer: coarse)",
  );
});
