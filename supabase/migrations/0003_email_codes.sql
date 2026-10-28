-- one-time sign-in codes sent by the email-code edge function (service role only; no client access)
create table public.email_codes (
  email text primary key,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts smallint not null default 0,
  sent_at timestamptz not null default now(),
  window_start timestamptz not null default now(),
  sends_in_window smallint not null default 1
);
alter table public.email_codes enable row level security;
