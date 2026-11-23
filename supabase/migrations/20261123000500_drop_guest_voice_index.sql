begin;
set local lock_timeout = '3s';

drop index if exists public.outbox_guest_voice_scope_time;

commit;
