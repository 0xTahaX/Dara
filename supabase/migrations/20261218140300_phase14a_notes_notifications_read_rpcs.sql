CREATE OR REPLACE FUNCTION public.get_notes(
  p_query text DEFAULT NULL,p_include_archived boolean DEFAULT false,p_limit integer DEFAULT 50
) RETURNS TABLE(
  note_id uuid,title text,content text,target_type text,target_id uuid,is_pinned boolean,
  archived_at timestamptz,created_at timestamptz,updated_at timestamptz
) LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_query text:=NULLIF(pg_catalog.btrim(p_query),'');
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
     OR (v_query IS NOT NULL AND pg_catalog.length(v_query)>200) THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_NOTES_QUERY'; END IF;
  RETURN QUERY
  SELECT n.id,n.title,n.content,
    CASE WHEN n.transaction_id IS NOT NULL THEN 'transaction'
      WHEN n.account_id IS NOT NULL THEN 'account' WHEN n.goal_id IS NOT NULL THEN 'goal'
      WHEN n.installment_id IS NOT NULL THEN 'installment' WHEN n.debt_id IS NOT NULL THEN 'debt'
      WHEN n.asset_id IS NOT NULL THEN 'asset' WHEN n.portfolio_trade_id IS NOT NULL THEN 'portfolio_trade'
      ELSE NULL END,
    COALESCE(n.transaction_id,n.account_id,n.goal_id,n.installment_id,n.debt_id,n.asset_id,n.portfolio_trade_id),
    n.is_pinned,n.archived_at,n.created_at,n.updated_at
  FROM public.notes n
  WHERE n.user_id=v_user AND (COALESCE(p_include_archived,false) OR n.archived_at IS NULL)
    AND (v_query IS NULL OR n.title ILIKE '%'||v_query||'%' OR n.content ILIKE '%'||v_query||'%')
  ORDER BY (n.is_pinned AND n.archived_at IS NULL) DESC,n.updated_at DESC,n.id DESC
  LIMIT p_limit;
END; $$;

CREATE OR REPLACE FUNCTION public.get_notifications(
  p_unread_only boolean DEFAULT false,p_limit integer DEFAULT 50
) RETURNS TABLE(
  notification_id uuid,notification_type text,debt_id uuid,installment_id uuid,due_date date,
  title text,body text,read_at timestamptz,dismissed_at timestamptz,created_at timestamptz
) LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_NOTIFICATION_LIMIT'; END IF;
  RETURN QUERY
  SELECT n.id,n.notification_type,n.debt_id,n.installment_id,n.due_date,n.title,n.body,
    n.read_at,n.dismissed_at,n.created_at
  FROM public.notifications n
  WHERE n.user_id=v_user AND n.dismissed_at IS NULL
    AND (NOT COALESCE(p_unread_only,false) OR n.read_at IS NULL)
  ORDER BY n.created_at DESC,n.id DESC LIMIT p_limit;
END; $$;

CREATE OR REPLACE FUNCTION public.get_notification_unread_count()
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_count bigint;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  SELECT pg_catalog.count(*) INTO v_count FROM public.notifications n
    WHERE n.user_id=v_user AND n.read_at IS NULL AND n.dismissed_at IS NULL;
  RETURN v_count;
END; $$;

CREATE OR REPLACE FUNCTION public.get_installment_reminder_days()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_days integer;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  SELECT p.installment_reminder_days INTO v_days
    FROM public.user_notification_preferences p WHERE p.user_id=v_user;
  RETURN COALESCE(v_days,3);
END; $$;

REVOKE ALL ON FUNCTION public.get_notes(text,boolean,integer) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.get_notifications(boolean,integer) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.get_notification_unread_count() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.get_installment_reminder_days() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_notes(text,boolean,integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_notifications(boolean,integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_notification_unread_count() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_installment_reminder_days() TO authenticated;
