-- How often an activity is planned (AP-3): every N days (1 = daily, 7 = weekly, counted from added_at)
-- and an optional repeat every N hours after the first reminder until a time (SO-1 exercise snacking).
alter table plan_items
  add column every_days smallint not null default 1 check (every_days between 1 and 7),
  add column every_hours smallint check (every_hours between 1 and 6),
  add column repeat_until text;
