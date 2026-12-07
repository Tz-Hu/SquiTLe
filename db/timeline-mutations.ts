// D1 executes each batch as a transaction, including promotion of legacy rows.
export const promoteLegacyTimeline = `
  INSERT INTO sync_timelines (user_id, document_id, title, server_revision, document_json, updated_at)
  SELECT user_id, document_id, COALESCE(json_extract(document_json, '$.title'), ''), server_revision, document_json, updated_at
  FROM sync_documents WHERE user_id = ? AND document_id = ?
  ON CONFLICT(user_id, document_id) DO NOTHING`;

export const renameTimeline = `
  UPDATE sync_timelines
  SET title = ?, document_json = json_set(document_json, '$.title', ?),
      server_revision = server_revision + 1, updated_at = ?
  WHERE user_id = ? AND document_id = ?`;

const anotherTimeline = `(
  EXISTS (SELECT 1 FROM sync_timelines WHERE user_id = ?1 AND document_id <> ?2)
  OR EXISTS (SELECT 1 FROM sync_documents WHERE user_id = ?1 AND document_id <> ?2)
)`;
export const deleteTimelineRows = (["sync_documents", "sync_timelines"] as const).map(table =>
  `DELETE FROM ${table} WHERE user_id = ?1 AND document_id = ?2 AND ${anotherTimeline}`
);
export const findRemainingTarget = `
  SELECT document_id FROM sync_timelines WHERE user_id = ?1 AND document_id = ?2
  UNION ALL SELECT document_id FROM sync_documents WHERE user_id = ?1 AND document_id = ?2 LIMIT 1`;
