/**
 * Номер миграции — её место в списке, он же `user_version` базы. Выпущенные
 * миграции не меняем, новые добавляем в конец.
 */
export const MIGRATIONS: readonly string[] = [
  `
  CREATE TABLE chat (
    id TEXT PRIMARY KEY,
    agent_id TEXT NOT NULL,
    title TEXT NOT NULL,
    runtime_session_id TEXT,
    read_position INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  ) STRICT;
  CREATE INDEX chat_agent ON chat (agent_id);

  CREATE TABLE run (
    id TEXT PRIMARY KEY,
    chat_id TEXT NOT NULL REFERENCES chat (id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    status TEXT NOT NULL,
    failure_reason TEXT,
    UNIQUE (chat_id, position)
  ) STRICT;

  CREATE TABLE item (
    id TEXT PRIMARY KEY,
    chat_id TEXT NOT NULL REFERENCES chat (id) ON DELETE CASCADE,
    run_id TEXT NOT NULL REFERENCES run (id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    kind TEXT NOT NULL,
    -- У сообщения аккаунта здесь доставка.
    status TEXT NOT NULL,
    is_sending INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    author TEXT,
    text TEXT,
    title TEXT,
    description TEXT,
    options TEXT,
    selected_option_id TEXT,
    questions TEXT,
    answers TEXT,
    UNIQUE (chat_id, position)
  ) STRICT;

  CREATE INDEX item_run ON item (run_id);

  -- Одна строка на чат, run или запись: новое изменение заменяет прежнее.
  CREATE TABLE change (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    entity TEXT NOT NULL,
    entity_id TEXT NOT NULL UNIQUE,
    chat_id TEXT NOT NULL
  ) STRICT;
  CREATE INDEX change_chat ON change (chat_id);

  CREATE TABLE command (
    id TEXT PRIMARY KEY,
    rejection TEXT
  ) STRICT;

  CREATE TABLE deleted_agent (
    id TEXT PRIMARY KEY
  ) STRICT;
  `,
];
