-- Activities a user chose for their day. activity_id refers to the catalogue in packages/content (not a table).
create table plan_items (
  user_id uuid not null references users(id) on delete cascade,
  activity_id text not null,
  reminders text[] not null default '{}',   -- local times 'HH:MM', sorted
  added_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, activity_id)
);
