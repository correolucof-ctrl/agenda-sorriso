-- The Worker checks commercial access before Google Calendar and billing actions.
-- Migration 0001 only granted SELECT to authenticated users, so the service
-- role receives 403 even though it bypasses RLS.
begin;

grant select on public.commercial_access to service_role;

commit;

-- Rollback, if this migration must be reverted:
-- revoke select on public.commercial_access from service_role;
