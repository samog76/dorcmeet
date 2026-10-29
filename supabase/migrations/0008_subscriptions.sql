-- Optional auto-renewing Monthly Plus via Paystack Subscriptions, next to the one-time passes.
-- The Paystack plan is created by the billing function the first time someone subscribes.
alter table public.plans
  add column recurring boolean not null default false,
  add column paystack_plan_code text;

-- starts inactive so the old Plus page never shows it; switched on once the new page is live
insert into public.plans (id, name, amount_kobo, days, sort, recurring, active)
values ('monthly_auto', 'Monthly · auto-renew', 150000, 30, 3, true, false)
on conflict (id) do nothing;

-- one subscription per student; Paystack's codes let billing cancel it or send a card-update link
create table public.subscriptions (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  plan_id text not null references public.plans(id),
  customer_code text,
  subscription_code text unique,
  email_token text,
  status text not null default 'pending'
    check (status in ('pending', 'active', 'non-renewing', 'attention', 'cancelled', 'completed')),
  next_payment_at timestamptz,
  card text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.subscriptions enable row level security;
create policy "own subscription" on public.subscriptions for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

-- renewals arrive from Paystack with only the customer's email; the webhook maps it back to the student
create or replace function public.user_id_for_email(p_email text)
returns uuid language sql stable security definer set search_path = public, auth as $$
  select id from auth.users where lower(email) = lower(p_email) limit 1;
$$;
revoke execute on function public.user_id_for_email(text) from public, anon, authenticated;
grant execute on function public.user_id_for_email(text) to service_role;
