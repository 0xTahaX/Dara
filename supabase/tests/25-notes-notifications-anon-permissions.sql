BEGIN;
SET LOCAL ROLE anon;
DO $$ DECLARE v_checks integer:=0; BEGIN
  BEGIN EXECUTE 'SELECT id FROM public.notes'; RAISE EXCEPTION 'anon notes read succeeded'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN EXECUTE 'INSERT INTO public.notes(user_id,title,content,idempotency_key) VALUES(NULL,''x'',''x'',''x'')'; RAISE EXCEPTION 'anon notes insert succeeded'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN EXECUTE 'UPDATE public.notes SET title=''x'''; RAISE EXCEPTION 'anon notes update succeeded'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN EXECUTE 'DELETE FROM public.notes'; RAISE EXCEPTION 'anon notes delete succeeded'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;

  BEGIN EXECUTE 'SELECT user_id FROM public.user_notification_preferences'; RAISE EXCEPTION 'anon preferences read succeeded'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN EXECUTE 'INSERT INTO public.user_notification_preferences(user_id) VALUES(NULL)'; RAISE EXCEPTION 'anon preferences insert succeeded'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN EXECUTE 'UPDATE public.user_notification_preferences SET installment_reminder_days=1'; RAISE EXCEPTION 'anon preferences update succeeded'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN EXECUTE 'DELETE FROM public.user_notification_preferences'; RAISE EXCEPTION 'anon preferences delete succeeded'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;

  BEGIN EXECUTE 'SELECT id FROM public.notifications'; RAISE EXCEPTION 'anon notifications read succeeded'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN EXECUTE 'INSERT INTO public.notifications(user_id,notification_type,due_date,event_key,title,body) VALUES(NULL,''debt_due'',CURRENT_DATE,''x'',''x'',''x'')'; RAISE EXCEPTION 'anon notification insert succeeded'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN EXECUTE 'UPDATE public.notifications SET read_at=now()'; RAISE EXCEPTION 'anon notification update succeeded'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN EXECUTE 'DELETE FROM public.notifications'; RAISE EXCEPTION 'anon notification delete succeeded'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;

  BEGIN PERFORM public.create_note(NULL,NULL,NULL,NULL,NULL); RAISE EXCEPTION 'anon create_note succeeded'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN PERFORM public.update_note(NULL,NULL,NULL,NULL,NULL,NULL); RAISE EXCEPTION 'anon update_note succeeded'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN PERFORM public.archive_note(NULL); RAISE EXCEPTION 'anon archive_note succeeded'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN PERFORM public.set_installment_reminder_days(NULL); RAISE EXCEPTION 'anon preference write succeeded'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN PERFORM public.sync_due_notifications(CURRENT_DATE); RAISE EXCEPTION 'anon notification sync succeeded'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN PERFORM public.mark_notification_read(NULL); RAISE EXCEPTION 'anon mark read succeeded'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN PERFORM public.dismiss_notification(NULL); RAISE EXCEPTION 'anon dismiss succeeded'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN PERFORM * FROM public.get_notes(NULL,false,1); RAISE EXCEPTION 'anon get_notes succeeded'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN PERFORM * FROM public.get_notifications(false,1); RAISE EXCEPTION 'anon get_notifications succeeded'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN PERFORM public.get_notification_unread_count(); RAISE EXCEPTION 'anon unread count succeeded'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN PERFORM public.get_installment_reminder_days(); RAISE EXCEPTION 'anon preference read succeeded'; EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;

  IF v_checks<>23 THEN RAISE EXCEPTION 'expected 23 anonymous denials; got %',v_checks; END IF;
END $$;
RESET ROLE;
SELECT 23 AS checks,23 AS passed,0 AS failed;
ROLLBACK;
