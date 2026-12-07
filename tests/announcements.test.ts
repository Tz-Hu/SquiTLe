import test from "node:test";
import assert from "node:assert/strict";
import { announcements } from "../lib/presentation/announcements.ts";
import { english } from "../lib/presentation/i18n.ts";

test("published notices have unique receipt IDs, bilingual copy and dated times in newest-first order", () => {
  assert.equal(new Set(announcements.map(item => item.id)).size, announcements.length);
  let previous = Infinity;
  for (const { id, publishedAt, title, paragraphs } of announcements) {
    assert.ok(id.trim());
    assert.match(publishedAt, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:Z|[+-]\d\d:\d\d)$/);
    const time = Date.parse(publishedAt);
    assert.ok(Number.isFinite(time) && time <= previous);
    previous = time;
    assert.ok(paragraphs.length);
    for (const text of [title, ...paragraphs]) assert.ok(english[text], text);
  }
});
