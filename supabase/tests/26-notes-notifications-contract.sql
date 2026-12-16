BEGIN;
INSERT INTO auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data) VALUES
 ('18181818-1818-4818-8818-181818181818','authenticated','authenticated','phase14-notes-a@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb),
 ('19191919-1919-4919-8919-191919191919','authenticated','authenticated','phase14-notes-b@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"18181818-1818-4818-8818-181818181818","role":"authenticated","aud":"authenticated"}',true);
DO $$
DECLARE
  v_user uuid:='18181818-1818-4818-8818-181818181818';
  v_other uuid:='19191919-1919-4919-8919-191919191919';
  v_today date:=(pg_catalog.statement_timestamp() AT TIME ZONE 'Asia/Tehran')::date;
  v_due date:=((pg_catalog.statement_timestamp() AT TIME ZONE 'Asia/Tehran')::date+5);
  v_debt uuid; v_other_debt uuid; v_plan uuid; v_installment uuid; v_note uuid; v_retry uuid;
  v_notification uuid; v_row record; v_error text; v_count integer; v_checks integer:=0;
BEGIN
  v_note:=public.create_note('Meeting','Review monthly plan',NULL,NULL,'phase14-note-key');
  v_retry:=public.create_note('Meeting','Review monthly plan',NULL,NULL,'phase14-note-key');
  IF v_note<>v_retry THEN RAISE EXCEPTION 'note idempotency returned different ids'; END IF; v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM public.create_note('Other','Different payload',NULL,NULL,'phase14-note-key');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'IDEMPOTENCY_KEY_REUSED' THEN RAISE EXCEPTION 'note idempotency conflict code: %',v_error; END IF; v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM public.create_note('','Content',NULL,NULL,'phase14-invalid-title');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'INVALID_NOTE' THEN RAISE EXCEPTION 'blank title accepted: %',v_error; END IF; v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM public.create_note('Target','Content','unknown',NULL,'phase14-invalid-target');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'INVALID_NOTE_TARGET' THEN RAISE EXCEPTION 'invalid target accepted: %',v_error; END IF; v_checks:=v_checks+1;

  v_debt:=public.create_debt('i_owe','Electrician','50000',v_due,3,NULL,NULL);
  PERFORM pg_catalog.set_config('request.jwt.claims','{"sub":"19191919-1919-4919-8919-191919191919","role":"authenticated","aud":"authenticated"}',true);
  v_other_debt:=public.create_debt('owed_to_me','Other owner','90000',v_due,3,NULL,NULL);
  PERFORM pg_catalog.set_config('request.jwt.claims','{"sub":"18181818-1818-4818-8818-181818181818","role":"authenticated","aud":"authenticated"}',true);
  v_note:=public.create_note('Invoice note','Keep receipt details','debt',v_debt,'phase14-linked-note');
  PERFORM public.update_note(v_note,'Pinned invoice','Receipt follow-up','debt',v_debt,true);
  SELECT * INTO v_row FROM public.get_notes('receipt',false,20) WHERE note_id=v_note;
  IF v_row.title<>'Pinned invoice' OR v_row.target_type<>'debt' OR v_row.target_id<>v_debt OR NOT v_row.is_pinned THEN
    RAISE EXCEPTION 'note update/search/link contract mismatch: %',row_to_json(v_row); END IF; v_checks:=v_checks+1;
  BEGIN
    PERFORM public.create_note('Cross-owner','Must not attach','debt',v_other_debt,'phase14-cross-owner-note');
    SET CONSTRAINTS public.notes_debt_owner_fk IMMEDIATE;
    RAISE EXCEPTION 'cross-owner note link accepted';
  EXCEPTION WHEN foreign_key_violation THEN v_checks:=v_checks+1;
  END;
  IF (SELECT count(*) FROM public.get_notes(NULL,false,100) WHERE title='Must not attach')<>0 THEN
    RAISE EXCEPTION 'cross-owner note persisted'; END IF; v_checks:=v_checks+1;
  PERFORM public.archive_note(v_note);
  IF EXISTS(SELECT 1 FROM public.get_notes(NULL,false,100) WHERE note_id=v_note)
     OR NOT EXISTS(SELECT 1 FROM public.get_notes(NULL,true,100) WHERE note_id=v_note AND archived_at IS NOT NULL) THEN
    RAISE EXCEPTION 'soft archive behavior failed'; END IF; v_checks:=v_checks+1;

  IF public.get_installment_reminder_days()<>3 THEN RAISE EXCEPTION 'default installment reminder is not 3 days'; END IF; v_checks:=v_checks+1;
  IF public.set_installment_reminder_days(3)<>3 THEN RAISE EXCEPTION 'preference update failed'; END IF; v_checks:=v_checks+1;
  v_error:=NULL; BEGIN PERFORM public.set_installment_reminder_days(31);
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_error:=SQLERRM; END;
  IF v_error IS DISTINCT FROM 'INVALID_REMINDER_DAYS' THEN RAISE EXCEPTION 'out-of-range preference accepted: %',v_error; END IF; v_checks:=v_checks+1;

  SELECT plan_id,installment_ids[1] INTO v_plan,v_installment
  FROM public.create_installment_plan('Laptop','Store',NULL,'1000','0',1,1,v_due,NULL,
    pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('sequence_no',1,'due_date',v_due::text,'amount_minor','1000')),
    'phase14-plan');
  IF public.sync_due_notifications(v_due-4)<>0 THEN RAISE EXCEPTION 'notifications were created before lead window'; END IF; v_checks:=v_checks+1;
  IF public.sync_due_notifications(v_due-3)<>2 THEN RAISE EXCEPTION 'expected debt and installment reminders at lead date'; END IF; v_checks:=v_checks+1;
  IF public.sync_due_notifications(v_due-3)<>0 THEN RAISE EXCEPTION 'due reminder sync was not idempotent'; END IF; v_checks:=v_checks+1;
  IF public.get_notification_unread_count()<>2 THEN RAISE EXCEPTION 'unread count should be two'; END IF; v_checks:=v_checks+1;
  SELECT * INTO v_row FROM public.get_notifications(true,20) WHERE debt_id=v_debt;
  IF v_row.notification_type<>'debt_due' OR v_row.due_date<>v_due THEN RAISE EXCEPTION 'debt notification mapping failed'; END IF;
  v_notification:=v_row.notification_id; v_checks:=v_checks+1;
  PERFORM public.mark_notification_read(v_notification);
  IF public.get_notification_unread_count()<>1 THEN RAISE EXCEPTION 'mark-read did not update unread count'; END IF; v_checks:=v_checks+1;
  SELECT notification_id INTO v_notification FROM public.get_notifications(true,20) WHERE installment_id=v_installment;
  PERFORM public.dismiss_notification(v_notification);
  IF public.get_notification_unread_count()<>0 OR EXISTS(SELECT 1 FROM public.get_notifications(false,20) WHERE notification_id=v_notification) THEN
    RAISE EXCEPTION 'dismissed notification remains in inbox'; END IF; v_checks:=v_checks+1;

  PERFORM pg_catalog.set_config('request.jwt.claims','{"sub":"19191919-1919-4919-8919-191919191919","role":"authenticated","aud":"authenticated"}',true);
  IF public.get_notification_unread_count()<>0 OR EXISTS(SELECT 1 FROM public.get_notes(NULL,true,100) WHERE note_id=v_note) THEN
    RAISE EXCEPTION 'cross-owner notes or notification data visible'; END IF; v_checks:=v_checks+1;
  v_other_debt:=public.create_debt('i_owe','Other owner debt','1000',v_due,3,NULL,NULL);
  IF public.sync_due_notifications(v_due-3)<>2 THEN RAISE EXCEPTION 'other owner reminder creation failed'; END IF;
  PERFORM pg_catalog.set_config('request.jwt.claims','{"sub":"18181818-1818-4818-8818-181818181818","role":"authenticated","aud":"authenticated"}',true);
  IF public.get_notification_unread_count()<>0 THEN RAISE EXCEPTION 'cross-owner notification leaked'; END IF; v_checks:=v_checks+1;

  BEGIN UPDATE public.notes SET title='direct edit' WHERE id=v_note; RAISE EXCEPTION 'direct notes DML succeeded';
  EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN SELECT * INTO v_row FROM public.notifications LIMIT 1; RAISE EXCEPTION 'direct notification SELECT succeeded';
  EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  IF v_checks<>22 THEN RAISE EXCEPTION 'expected 22 notes/notification assertions; got %',v_checks; END IF;
END $$;
RESET ROLE;
SELECT 22 AS checks,22 AS passed,0 AS failed;
ROLLBACK;
