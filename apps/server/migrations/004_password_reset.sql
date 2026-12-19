create table password_resets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  code_hash text not null,                   -- sha256(id + code); the code itself is only in the email
  expires_at timestamptz not null,
  attempts int not null default 0,           -- wrong guesses; 5 ends the code
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index password_resets_user on password_resets(user_id, created_at desc);
