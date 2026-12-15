-- Only after reverting the Worker. Preserves all records for review.
begin;
revoke execute on function public.my_commercial_terms(), public.accept_commercial_terms(text),
  public.request_clinic_privacy(text), public.my_privacy_requests(), public.admin_privacy_requests(),
  public.review_privacy_request(uuid,text,text) from authenticated;
commit;
