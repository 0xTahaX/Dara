CREATE OR REPLACE FUNCTION public.create_note(
  p_title text,p_content text,p_target_type text,p_target_id uuid,p_idempotency_key text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_note_id uuid; v_existing public.notes%ROWTYPE;
  v_title text:=pg_catalog.btrim(p_title); v_content text:=pg_catalog.btrim(p_content);
  v_transaction_id uuid; v_account_id uuid; v_goal_id uuid; v_installment_id uuid;
  v_debt_id uuid; v_asset_id uuid; v_portfolio_trade_id uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF v_title IS NULL OR pg_catalog.length(v_title) NOT BETWEEN 1 AND 120
     OR v_content IS NULL OR pg_catalog.length(v_content) NOT BETWEEN 1 AND 10000 THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_NOTE'; END IF;
  IF (p_target_type IS NULL) IS DISTINCT FROM (p_target_id IS NULL)
     OR (p_target_type IS NOT NULL AND p_target_type NOT IN
       ('transaction','account','goal','installment','debt','asset','portfolio_trade')) THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_NOTE_TARGET'; END IF;
  IF p_target_type='transaction' THEN v_transaction_id:=p_target_id;
  ELSIF p_target_type='account' THEN v_account_id:=p_target_id;
  ELSIF p_target_type='goal' THEN v_goal_id:=p_target_id;
  ELSIF p_target_type='installment' THEN v_installment_id:=p_target_id;
  ELSIF p_target_type='debt' THEN v_debt_id:=p_target_id;
  ELSIF p_target_type='asset' THEN v_asset_id:=p_target_id;
  ELSIF p_target_type='portfolio_trade' THEN v_portfolio_trade_id:=p_target_id; END IF;
  IF p_idempotency_key IS NULL OR pg_catalog.length(pg_catalog.btrim(p_idempotency_key)) NOT BETWEEN 1 AND 180 THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_IDEMPOTENCY_KEY'; END IF;
  p_idempotency_key:=pg_catalog.btrim(p_idempotency_key);
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text||':note:'||p_idempotency_key,0));
  SELECT n.* INTO v_existing FROM public.notes n
    WHERE n.user_id=v_user AND n.idempotency_key=p_idempotency_key;
  IF FOUND THEN
    IF v_existing.title=v_title AND v_existing.content=v_content
       AND v_existing.transaction_id IS NOT DISTINCT FROM v_transaction_id
       AND v_existing.account_id IS NOT DISTINCT FROM v_account_id
       AND v_existing.goal_id IS NOT DISTINCT FROM v_goal_id
       AND v_existing.installment_id IS NOT DISTINCT FROM v_installment_id
       AND v_existing.debt_id IS NOT DISTINCT FROM v_debt_id
       AND v_existing.asset_id IS NOT DISTINCT FROM v_asset_id
       AND v_existing.portfolio_trade_id IS NOT DISTINCT FROM v_portfolio_trade_id THEN
      RETURN v_existing.id;
    END IF;
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='IDEMPOTENCY_KEY_REUSED';
  END IF;
  INSERT INTO public.notes(user_id,title,content,transaction_id,account_id,goal_id,installment_id,debt_id,asset_id,portfolio_trade_id,idempotency_key)
  VALUES(v_user,v_title,v_content,v_transaction_id,v_account_id,v_goal_id,v_installment_id,
    v_debt_id,v_asset_id,v_portfolio_trade_id,p_idempotency_key)
  RETURNING id INTO v_note_id;
  RETURN v_note_id;
END; $$;

CREATE OR REPLACE FUNCTION public.update_note(
  p_note_id uuid,p_title text,p_content text,p_target_type text,p_target_id uuid,p_is_pinned boolean
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_note public.notes%ROWTYPE;
  v_title text:=pg_catalog.btrim(p_title); v_content text:=pg_catalog.btrim(p_content);
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_note_id IS NULL OR p_is_pinned IS NULL OR v_title IS NULL OR pg_catalog.length(v_title) NOT BETWEEN 1 AND 120
     OR v_content IS NULL OR pg_catalog.length(v_content) NOT BETWEEN 1 AND 10000 THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_NOTE'; END IF;
  IF (p_target_type IS NULL) IS DISTINCT FROM (p_target_id IS NULL)
     OR (p_target_type IS NOT NULL AND p_target_type NOT IN
       ('transaction','account','goal','installment','debt','asset','portfolio_trade')) THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_NOTE_TARGET'; END IF;
  SELECT n.* INTO v_note FROM public.notes n WHERE n.user_id=v_user AND n.id=p_note_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='NOTE_NOT_FOUND'; END IF;
  IF v_note.archived_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='NOTE_ARCHIVED'; END IF;
  UPDATE public.notes SET title=v_title,content=v_content,is_pinned=p_is_pinned,
    transaction_id=CASE WHEN p_target_type='transaction' THEN p_target_id END,
    account_id=CASE WHEN p_target_type='account' THEN p_target_id END,
    goal_id=CASE WHEN p_target_type='goal' THEN p_target_id END,
    installment_id=CASE WHEN p_target_type='installment' THEN p_target_id END,
    debt_id=CASE WHEN p_target_type='debt' THEN p_target_id END,
    asset_id=CASE WHEN p_target_type='asset' THEN p_target_id END,
    portfolio_trade_id=CASE WHEN p_target_type='portfolio_trade' THEN p_target_id END
  WHERE user_id=v_user AND id=p_note_id;
  RETURN p_note_id;
END; $$;

CREATE OR REPLACE FUNCTION public.archive_note(p_note_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_archived timestamptz;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  SELECT n.archived_at INTO v_archived FROM public.notes n
    WHERE n.user_id=v_user AND n.id=p_note_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='NOTE_NOT_FOUND'; END IF;
  IF v_archived IS NULL THEN
    UPDATE public.notes SET archived_at=pg_catalog.now() WHERE user_id=v_user AND id=p_note_id;
  END IF;
  RETURN p_note_id;
END; $$;

CREATE OR REPLACE FUNCTION public.set_installment_reminder_days(p_reminder_days integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_reminder_days IS NULL OR p_reminder_days NOT BETWEEN 0 AND 30 THEN
    RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_REMINDER_DAYS'; END IF;
  INSERT INTO public.user_notification_preferences(user_id,installment_reminder_days)
    VALUES(v_user,p_reminder_days)
    ON CONFLICT(user_id) DO UPDATE SET installment_reminder_days=EXCLUDED.installment_reminder_days;
  RETURN p_reminder_days;
END; $$;

CREATE OR REPLACE FUNCTION public.sync_due_notifications(p_today date)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_days integer; v_inserted integer:=0; v_count integer:=0;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  IF p_today IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='INVALID_DATE'; END IF;
  INSERT INTO public.user_notification_preferences(user_id) VALUES(v_user) ON CONFLICT(user_id) DO NOTHING;
  SELECT p.installment_reminder_days INTO v_days
    FROM public.user_notification_preferences p WHERE p.user_id=v_user;

  INSERT INTO public.notifications(user_id,notification_type,debt_id,due_date,event_key,title,body)
  SELECT v_user,'debt_due',d.id,d.due_date,
    'debt:'||d.id::text||':'||d.due_date::text,'سررسید بدهی',
    'بدهی «'||d.counterparty||'» در تاریخ '||d.due_date::text||' سررسید می‌شود.'
  FROM public.debts d
  WHERE d.user_id=v_user AND d.archived_at IS NULL AND d.due_date IS NOT NULL
    AND d.reminder_days IS NOT NULL
    AND p_today BETWEEN d.due_date-d.reminder_days AND d.due_date
    AND public._debt_remaining_minor(d.user_id,d.id)>0
  ON CONFLICT(user_id,event_key) DO NOTHING;
  GET DIAGNOSTICS v_count=ROW_COUNT;
  v_inserted:=v_inserted+v_count;

  INSERT INTO public.notifications(user_id,notification_type,installment_id,due_date,event_key,title,body)
  SELECT v_user,'installment_due',i.id,i.due_date,
    'installment:'||i.id::text||':'||i.due_date::text,'سررسید قسط',
    'قسط شماره '||i.sequence_no::text||' از «'||p.title||'» در تاریخ '||i.due_date::text||' سررسید می‌شود.'
  FROM public.installments i
  JOIN public.installment_plans p ON p.user_id=i.user_id AND p.id=i.plan_id
  LEFT JOIN LATERAL (
    SELECT COALESCE(pg_catalog.sum(pay.amount_minor),0::numeric) AS paid_minor
    FROM public.installment_payments pay
    WHERE pay.user_id=i.user_id AND pay.installment_id=i.id AND pay.status='active'
  ) paid ON true
  WHERE i.user_id=v_user AND p.cancelled_at IS NULL
    AND p_today BETWEEN i.due_date-v_days AND i.due_date
    AND paid.paid_minor<i.amount_minor
  ON CONFLICT(user_id,event_key) DO NOTHING;
  GET DIAGNOSTICS v_count=ROW_COUNT;
  v_inserted:=v_inserted+v_count;
  RETURN v_inserted;
END; $$;

CREATE OR REPLACE FUNCTION public.mark_notification_read(p_notification_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  UPDATE public.notifications SET read_at=COALESCE(read_at,pg_catalog.now())
    WHERE user_id=v_user AND id=p_notification_id;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='NOTIFICATION_NOT_FOUND'; END IF;
  RETURN p_notification_id;
END; $$;

CREATE OR REPLACE FUNCTION public.dismiss_notification(p_notification_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='UNAUTHORIZED'; END IF;
  UPDATE public.notifications SET read_at=COALESCE(read_at,pg_catalog.now()),dismissed_at=COALESCE(dismissed_at,pg_catalog.now())
    WHERE user_id=v_user AND id=p_notification_id;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001',MESSAGE='NOTIFICATION_NOT_FOUND'; END IF;
  RETURN p_notification_id;
END; $$;

REVOKE ALL ON FUNCTION public.create_note(text,text,text,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.update_note(uuid,text,text,text,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.archive_note(uuid) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.set_installment_reminder_days(integer) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.sync_due_notifications(date) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.mark_notification_read(uuid) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.dismiss_notification(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.create_note(text,text,text,uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_note(uuid,text,text,text,uuid,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.archive_note(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_installment_reminder_days(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sync_due_notifications(date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_notification_read(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.dismiss_notification(uuid) TO authenticated;
