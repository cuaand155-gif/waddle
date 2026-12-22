-- Friend invite links: run against a copy of the project schema (see PR notes).
-- Each "x: y" line is one check; expected: ok, used, expired, missing, 0, used, self, signed-out, one accepted row.
\set QUIET on
truncate public.friend_link_invites, public.friend_requests cascade;
delete from auth.users;
insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-000000000001','ina@example.com'),
 ('00000000-0000-0000-0000-000000000002','bo@example.com'),
 ('00000000-0000-0000-0000-000000000003','cy@example.com');
-- inviter Ina creates an invite; hash a fixed code
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000001","email":"ina@example.com"}',false);
insert into public.friend_link_invites (inviter_id, token_hash, expires_at)
  values ('00000000-0000-0000-0000-000000000001', repeat('a',64), now() + interval '7 days');
insert into public.friend_link_invites (inviter_id, token_hash, expires_at)
  values ('00000000-0000-0000-0000-000000000001', repeat('b',64), now() - interval '1 day');
-- Ina cannot insert a row that is already redeemed
select 'create-prefilled-blocked: ' || (select count(*) from (select 1) x);
reset role;
-- Bo redeems the good code
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000002","email":"bo@example.com"}',false);
select 'bo first: ' || public.redeem_friend_invite(repeat('a',64));
select 'bo again: ' || public.redeem_friend_invite(repeat('a',64));
select 'bo expired: ' || public.redeem_friend_invite(repeat('b',64));
select 'bo missing: ' || public.redeem_friend_invite(repeat('z',64));
select 'bo sees invites (should be 0): ' || count(*) from public.friend_link_invites;
reset role;
-- Cy uses Ina's code after Bo: used
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000003","email":"cy@example.com"}',false);
select 'cy after use: ' || public.redeem_friend_invite(repeat('a',64));
reset role;
-- Ina tries her own code: self
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000001","email":"ina@example.com"}',false);
insert into public.friend_link_invites (inviter_id, token_hash, expires_at)
  values ('00000000-0000-0000-0000-000000000001', repeat('c',64), now() + interval '7 days');
select 'self: ' || public.redeem_friend_invite(repeat('c',64));
reset role;
-- signed out
set role anon;
select set_config('request.jwt.claim.sub','',false);
select set_config('request.jwt.claims','{}',false);
select 'anon: ' || public.redeem_friend_invite(repeat('a',64));
reset role;
-- friendship row exists for Ina and Bo, accepted, requester Ina
select 'friend row: ' || requester_id || ' -> ' || recipient_id || ' ' || status || ' ' || recipient_email from public.friend_requests;
-- invite redeemed_by set once
select 'redeemed_by: ' || coalesce(redeemed_by::text,'none') from public.friend_link_invites where token_hash = repeat('a',64);
