-- Run as postgres before creating routines from schema.sql. When correcting a
-- completed isolated restore of this baseline, pass -v reconcile_existing=true.
-- The caller supplies ON_ERROR_STOP and the transaction for the restore.
alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated, service_role;

\if :{?reconcile_existing}
  \if :reconcile_existing
    revoke execute on function
      public.netbridge_call_action(text,uuid,uuid),
      public.netbridge_call_state(),
      public.netbridge_communication_operations(boolean),
      public.netbridge_recipient_controls(),
      public.netbridge_record_audio_lab(uuid,integer,bigint),
      public.netbridge_request_simulation(text,text),
      public.netbridge_simulation_account_summary(),
      public.netbridge_update_recipient_controls(text,uuid,text)
      from anon, service_role;
    revoke execute on function public.netbridge_vtpass_acceptance(
      text,uuid,uuid,uuid,text,bigint,text,text,integer)
      from anon, authenticated;
  \endif
\endif
