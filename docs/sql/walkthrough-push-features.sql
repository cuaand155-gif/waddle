-- Walkthrough push features: one-tap RSVP from a push, friend-request push.
-- Run by Alexi in the Supabase SQL editor (never run from the app or a script).
-- Idempotent: safe to run twice.
--
-- Until this runs, the features are off and nothing else changes: the server
-- sends pushes without "Going" / "Can't make it" buttons, friend-request
-- pushes are skipped, and the existing RSVP and plan flow keep working.
-- Quorum needs no SQL: the number is stored on the plan in the group's state.

-- 1. One-tap RSVP links. Only a SHA-256 hash of each link is stored (lib/rsvp-links.js);
--    a link is single-use, bound to one account and one group member, and expires.
create table if not exists public.push_rsvp_tokens (
  token_hash text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  slug text not null,
  plan_id text not null,
  member_id text not null,
  occurrence_at timestamptz not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists push_rsvp_tokens_expires on public.push_rsvp_tokens (expires_at);

-- Only the server (service role, which bypasses RLS) reads or writes these rows.
alter table public.push_rsvp_tokens enable row level security;
revoke all on public.push_rsvp_tokens from public, anon, authenticated;

-- 2. Friend-request push: who should hear about a request. A request by email or
--    phone may have no recipient id yet, so match it to the account that signed
--    in with that address or number. Returns null when nobody matches.
create or replace function public.friend_request_push_target(p_request_id uuid)
returns uuid
language sql
stable
security definer
set search_path = public, auth
as $$
  select coalesce(
    fr.recipient_id,
    (select u.id from auth.users u
      where fr.recipient_email is not null and lower(u.email) = lower(fr.recipient_email)
      limit 1),
    (select u.id from auth.users u
      where fr.recipient_phone is not null and public.phone_digits(u.phone) = public.phone_digits(fr.recipient_phone)
      limit 1)
  )
  from public.friend_requests fr
  where fr.id = p_request_id
$$;

revoke all on function public.friend_request_push_target(uuid) from public, anon, authenticated;
grant execute on function public.friend_request_push_target(uuid) to service_role;
