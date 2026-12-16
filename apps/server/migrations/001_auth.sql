create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,                -- stored lower-cased
  password_hash text not null,
  display_name text,
  adult_confirmed_at timestamptz not null,   -- user confirmed 18+
  privacy_version text not null,
  privacy_accepted_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table refresh_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  family_id uuid not null,                   -- one sign-in = one family; reuse of an old token revokes the family
  token_hash text not null unique,           -- sha256 of the opaque token
  expires_at timestamptz not null,
  used_at timestamptz,                       -- set when rotated
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index refresh_tokens_family on refresh_tokens(family_id);
