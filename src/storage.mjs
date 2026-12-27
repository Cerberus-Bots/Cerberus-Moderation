import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function openWarnings(filename = ':memory:') {
  if (filename !== ':memory:') mkdirSync(dirname(filename), { mode: 0o700, recursive: true });
  const db = new DatabaseSync(filename);
  db.exec(`
    CREATE TABLE IF NOT EXISTS warnings (
      id INTEGER PRIMARY KEY,
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      moderator_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS warning_lookup ON warnings (guild_id, user_id, id DESC);
  `);
  const insert = db.prepare('INSERT INTO warnings(guild_id,user_id,moderator_id,reason,created_at) VALUES (?,?,?,?,?)');
  const list = db.prepare('SELECT id,moderator_id,reason,created_at FROM warnings WHERE guild_id = ? AND user_id = ? ORDER BY id DESC LIMIT 5');
  return {
    add(guildId, userId, moderatorId, reason) {
      const result = insert.run(guildId, userId, moderatorId, reason, new Date().toISOString());
      return Number(result.lastInsertRowid);
    },
    recent(guildId, userId) { return list.all(guildId, userId); },
    close() { db.close(); }
  };
}
