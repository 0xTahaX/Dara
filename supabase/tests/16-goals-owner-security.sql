BEGIN;
INSERT INTO auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
VALUES ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','authenticated','authenticated','goal-a@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb),
       ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','authenticated','authenticated','goal-b@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb);
SET LOCAL ROLE authenticated;
DO $$
DECLARE
  v_user_a uuid:='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  v_user_b uuid:='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
  v_goal_a uuid; v_goal_b uuid; v_contribution_a uuid; v_contribution_b uuid;
  v_result record; v_count integer; v_checks integer:=0; v_rejected boolean;
BEGIN
  PERFORM pg_catalog.set_config('request.jwt.claims','{"sub":"dddddddd-dddd-4ddd-8ddd-dddddddddddd","role":"authenticated","aud":"authenticated"}',true);
  v_goal_a:=public.create_goal('A private goal','1000','IRT','2026-01-01',NULL,'medium',NULL);
  SELECT * INTO v_result FROM public.add_goal_contribution(v_goal_a,'10','IRT','2026-01-02',NULL,'a-private-key');
  v_contribution_a:=v_result.contribution_id;
  PERFORM pg_catalog.set_config('request.jwt.claims','{"sub":"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee","role":"authenticated","aud":"authenticated"}',true);
  v_goal_b:=public.create_goal('B private goal','2000','IRT','2026-01-01',NULL,'low',NULL);
  SELECT * INTO v_result FROM public.add_goal_contribution(v_goal_b,'20','IRT','2026-01-02',NULL,'b-private-key');
  v_contribution_b:=v_result.contribution_id;

  PERFORM pg_catalog.set_config('request.jwt.claims','{"sub":"dddddddd-dddd-4ddd-8ddd-dddddddddddd","role":"authenticated","aud":"authenticated"}',true);
  SELECT count(*) INTO v_count FROM public.get_goals(CURRENT_DATE);
  IF v_count<>1 THEN RAISE EXCEPTION 'A did not receive only its own goal'; END IF;
  v_checks:=v_checks+1;
  SELECT count(*) INTO v_count FROM public.goals WHERE id=v_goal_b;
  IF v_count<>0 THEN RAISE EXCEPTION 'A read B goal metadata'; END IF;
  v_checks:=v_checks+1;
  SELECT count(*) INTO v_count FROM public.goal_contributions WHERE id=v_contribution_b;
  IF v_count<>0 THEN RAISE EXCEPTION 'A read B contribution metadata'; END IF;
  v_checks:=v_checks+1;

  v_rejected:=false;
  BEGIN PERFORM public.update_goal_details(v_goal_b,'stolen',NULL,'low',NULL,NULL);
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%GOAL_NOT_FOUND%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'A changed B goal or got an unexpected error'; END IF;
  v_checks:=v_checks+1;
  v_rejected:=false;
  BEGIN PERFORM * FROM public.add_goal_contribution(v_goal_b,'1','IRT','2026-01-02',NULL,'cross-goal-key');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%GOAL_NOT_FOUND%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'A contributed to B goal or got an unexpected error'; END IF;
  v_checks:=v_checks+1;
  v_rejected:=false;
  BEGIN PERFORM public.void_goal_contribution(v_contribution_b,'cross-owner');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%CONTRIBUTION_NOT_FOUND%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'A voided B contribution or got an unexpected error'; END IF;
  v_checks:=v_checks+1;
  v_rejected:=false;
  BEGIN PERFORM public.archive_goal(v_goal_b,'cross-owner');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%GOAL_NOT_FOUND%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'A archived B goal or got an unexpected error'; END IF;
  v_checks:=v_checks+1;

  BEGIN INSERT INTO public.goals(user_id,title,target_amount_minor,start_date)
    VALUES(v_user_a,'direct insert',1,'2026-01-01');
    RAISE EXCEPTION 'authenticated direct goal insert succeeded';
  EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN UPDATE public.goals SET user_id=v_user_b WHERE id=v_goal_a;
    RAISE EXCEPTION 'authenticated direct goal user_id change succeeded';
  EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN DELETE FROM public.goals WHERE id=v_goal_a;
    RAISE EXCEPTION 'authenticated direct goal delete succeeded';
  EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN INSERT INTO public.goal_contributions(user_id,goal_id,amount_minor,contributed_on,idempotency_key)
    VALUES(v_user_a,v_goal_a,1,'2026-01-02','direct-insert');
    RAISE EXCEPTION 'authenticated direct contribution insert succeeded';
  EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN UPDATE public.goal_contributions SET user_id=v_user_b WHERE id=v_contribution_a;
    RAISE EXCEPTION 'authenticated direct contribution owner change succeeded';
  EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  BEGIN DELETE FROM public.goal_contributions WHERE goal_id=v_goal_a;
    RAISE EXCEPTION 'authenticated direct contribution delete succeeded';
  EXCEPTION WHEN insufficient_privilege THEN v_checks:=v_checks+1; END;
  IF v_checks<>13 THEN RAISE EXCEPTION 'expected 13 owner/security checks; got %',v_checks; END IF;
END;
$$;
RESET ROLE;
SELECT 13 AS checks,13 AS passed,0 AS failed;
ROLLBACK;
