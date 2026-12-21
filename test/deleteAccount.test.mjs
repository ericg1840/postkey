import { test } from "node:test";
import assert from "node:assert/strict";
import { deleteAccount } from "../functions/_lib/deleteAccount.mjs";

test("deleting an account clears its log details before removing it, in one transaction", async () => {
  let batch;
  const sql = (strings, ...values) => ({ text: strings.join("?"), values });
  sql.transaction = async (statements) => { batch = statements; };
  await deleteAccount({ sql }, 7, "Jane@Example.com");

  assert.match(batch[0].text, /UPDATE activity_events SET details = NULL WHERE user_id = \?/);
  assert.deepEqual(batch[1].values, ["login:email:jane@example.com", "reset:email:jane@example.com"]);
  assert.match(batch[2].text, /DELETE FROM users WHERE id = \?/);
  assert.doesNotMatch(JSON.stringify(batch[3]), /jane/i, "the record of the deletion names nobody");
});
