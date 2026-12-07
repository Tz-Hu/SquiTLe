import { test } from "node:test";
import assert from "node:assert/strict";
import { visibleEditorTarget, editorSide } from "../lib/presentation/editor-placement.ts";

const screen = { left: 12, top: 58, right: 988, bottom: 688 };
const grid = { left: 248, top: 220, right: 985, bottom: 615 };

test("only the exposed part of a task anchors its pointer", () => {
  assert.deepEqual(visibleEditorTarget({ left: 100, top: 600, right: 1100, bottom: 624 }, grid),
    { left: 248, top: 600, width: 737, height: 15, visible: true });
  assert.equal(visibleEditorTarget({ left: 100, top: 220, right: 248, bottom: 244 }, grid).visible, false);
  assert.equal(visibleEditorTarget({ left: 350, top: 219, right: 350, bottom: 219 }, grid).visible, false);
  assert.equal(visibleEditorTarget({ left: 350, top: 251, right: 350, bottom: 251 }, grid).visible, true);
});

test("choose an unobstructed side or use the larger vertical space for a wide task", () => {
  const target = { left: 300, top: 400, right: 430, bottom: 424 };
  assert.equal(editorSide(target, screen, 400), "right");
  assert.equal(editorSide({ ...target, left: 730, right: 988 }, screen, 400), "left");
  assert.equal(editorSide({ ...target, right: 860 }, screen, 400), "top");
  assert.equal(editorSide({ ...target, right: 860, top: 270, bottom: 294 }, screen, 400), "bottom");
});
