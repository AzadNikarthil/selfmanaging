-- One row per logged thing (a glass of water, a sleep record ...). id is made by the client so offline retries are idempotent.
create table log_entries (
  user_id uuid not null references users(id) on delete cascade,
  id uuid not null,
  activity_id text not null,
  day date not null,                 -- the user's local day
  at timestamptz not null,           -- when it happened
  value jsonb not null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,            -- tombstone: a late retry of the create must not bring it back
  primary key (user_id, id)
);
create index log_entries_day on log_entries(user_id, day);
