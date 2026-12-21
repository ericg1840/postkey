// Removes an account and what identifies its owner. Deleting the user row
// cascades to their content, but the activity log only drops the link to them
// (ON DELETE SET NULL) and its details hold emails, listing addresses and
// handles, so those are cleared first. One transaction: all or nothing.
export async function deleteAccount(db, userId, email) {
  const address = String(email).toLowerCase();
  await db.sql.transaction([
    db.sql`UPDATE activity_events SET details = NULL WHERE user_id = ${userId}`,
    db.sql`DELETE FROM rate_limits WHERE key IN (${`login:email:${address}`}, ${`reset:email:${address}`})`,
    db.sql`DELETE FROM users WHERE id = ${userId}`,
    db.sql`INSERT INTO activity_events (user_id, event_type, details) VALUES (NULL, 'account_deleted', ${JSON.stringify({ deletedByAdmin: true })})`,
  ]);
}
