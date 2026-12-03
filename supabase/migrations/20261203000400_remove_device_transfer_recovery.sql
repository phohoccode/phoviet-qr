-- Remove device-transfer / session-recovery challenge RPC and challenge table.
-- Historical table_session_recovery_audit rows and i01_claim_guard() remain intact
-- so claimed sessions remain immutable without a device transfer path.

drop function if exists public.i01_recovery_execute(text, jsonb);
drop table if exists public.table_session_recovery_challenges;

notify pgrst, 'reload schema';
