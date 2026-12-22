import { test } from "node:test";
import assert from "node:assert/strict";
import { clearSuggestions, confirmSuggestions, parseBulkIds } from "../functions/api/content/posts.mjs";

const parse = (q) => parseBulkIds(new URLSearchParams(q));

test("parseBulkIds reads a list, and tells a bad list from no list", () => {
  assert.deepEqual(parse("ids=1,2,2,30"), [1, 2, 30]);
  assert.equal(parse("id=5"), undefined);
  for (const bad of ["", "1,", "0", "-1", "1,x", "1.5", "99999999999"]) assert.equal(parse(`ids=${bad}`), null, bad);
  assert.equal(parse(`ids=${Array(501).fill(1).join()}`), null);
});

test("both bulk actions touch only the user's own, still-suggested posts", async () => {
  for (const action of [confirmSuggestions, clearSuggestions]) {
    const calls = [];
    await action({ sql: async (s, ...values) => { calls.push({ text: s.join("?"), values }); return []; } }, 7, [1, 2]);
    assert.equal(calls.length, 1);
    assert.match(calls[0].text, /id = ANY\(\?\) AND user_id = \? AND status = 'suggested'/);
    assert.deepEqual(calls[0].values.slice(0, 2), [[1, 2], 7]);
  }
});
