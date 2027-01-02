/**
 * Номер миграции — её место в списке, он же `user_version` базы. Выпущенные
 * миграции не меняем, новые добавляем в конец.
 */
export const MIGRATIONS: readonly string[] = [
  `
  -- Чьи это чаты. Строка одна.
  CREATE TABLE machine (
    id TEXT PRIMARY KEY
  ) STRICT;

  CREATE TABLE chat (
    id TEXT PRIMARY KEY,
    agent_id TEXT NOT NULL,
    title TEXT NOT NULL,
    runtime_session_id TEXT,
    -- Прошлая сессия пропала: новой нужно передать выдержку из чата.
    needs_digest INTEGER NOT NULL DEFAULT 0,
    read_position INTEGER NOT NULL DEFAULT 0,
    -- Run и записи чата нумеруются вместе.
    next_position INTEGER NOT NULL DEFAULT 0,
    -- Чата для всех уже нет, осталось стереть его по частям.
    is_deleted INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  ) STRICT;
  CREATE INDEX chat_agent ON chat (agent_id);
  CREATE INDEX chat_deleted ON chat (id) WHERE is_deleted = 1;

  CREATE TABLE run (
    id TEXT PRIMARY KEY,
    chat_id TEXT NOT NULL REFERENCES chat (id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    status TEXT NOT NULL,
    failure_reason TEXT,
    failure_code TEXT,
    continues_work INTEGER NOT NULL DEFAULT 0,
    started_at TEXT NOT NULL,
    ended_at TEXT,
    UNIQUE (chat_id, position)
  ) STRICT;
  CREATE UNIQUE INDEX run_active ON run (chat_id)
    WHERE status IN ('running', 'waiting');

  CREATE TABLE item (
    id TEXT PRIMARY KEY,
    chat_id TEXT NOT NULL REFERENCES chat (id) ON DELETE CASCADE,
    run_id TEXT NOT NULL REFERENCES run (id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    kind TEXT NOT NULL,
    -- У сообщения аккаунта здесь доставка, у пропавшей сессии статуса нет.
    status TEXT,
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
  CREATE INDEX item_open ON item (chat_id, position)
    WHERE status IN ('pending', 'running', 'streaming');
  CREATE INDEX item_of_agent ON item (chat_id, position)
    WHERE author = 'agent';
  CREATE INDEX item_message ON item (chat_id, position)
    WHERE author IS NOT NULL;
  CREATE INDEX item_unknown ON item (run_id) WHERE status = 'unknown';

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
    hash TEXT NOT NULL,
    rejection TEXT,
    created_at TEXT NOT NULL
  ) STRICT;

  CREATE TABLE deleted_agent (
    id TEXT PRIMARY KEY
  ) STRICT;
  `,
  `
  -- Каких инструкций: сессию продолжают с ними, а новые присылают с сообщением.
  ALTER TABLE chat ADD COLUMN instructions_hash TEXT;
  `,
  `
  ALTER TABLE chat ADD COLUMN archived_at TEXT;
  `,
  `
  -- Какую память агента сессия уже получила. Сам текст в базу не попадает.
  ALTER TABLE chat ADD COLUMN memory_hash TEXT;
  `,
];
