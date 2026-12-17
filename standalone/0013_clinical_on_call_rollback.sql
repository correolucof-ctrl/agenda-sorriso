-- Reversão apenas se ainda não houver configuração nem alertas registrados.
begin;
lock table public.clinic_on_call,public.clinical_alerts,public.clinical_notifications in access exclusive mode;
do $$ begin
  if exists(select 1 from public.clinic_on_call) or exists(select 1 from public.clinical_alerts)
    or exists(select 1 from public.clinical_notifications) then
    raise exception 'Existem registros clínicos. Prepare uma migração específica que preserve os dados.';
  end if;
end $$;
drop function public.get_my_on_call(),public.save_my_on_call(jsonb),public.my_clinical_alerts(),
  public.ack_clinical_alert(uuid),public.ack_clinical_notification(uuid),public.record_clinical_alert(uuid,uuid,text),
  public.claim_clinical_notifications(integer,uuid),public.finish_clinical_notification(uuid,boolean);
drop table public.clinical_notifications,public.clinical_alerts,public.clinic_on_call;
commit;
