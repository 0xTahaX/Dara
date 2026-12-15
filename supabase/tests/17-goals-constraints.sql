BEGIN;
INSERT INTO auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
VALUES ('ffffffff-ffff-4fff-8fff-ffffffffffff','authenticated','authenticated','goal-constraints@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb),
       ('11111111-ffff-4fff-8fff-111111111111','authenticated','authenticated','goal-constraints-b@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb);
INSERT INTO public.goals(id,user_id,title,target_amount_minor,currency_code,start_date)
VALUES ('11111111-cccc-4ddd-8eee-111111111111','ffffffff-ffff-4fff-8fff-ffffffffffff','Constraint fixture',100,'IRT',CURRENT_DATE),
       ('22222222-cccc-4ddd-8eee-222222222222','11111111-ffff-4fff-8fff-111111111111','Other owner fixture',100,'IRT',CURRENT_DATE);
SET CONSTRAINTS ALL IMMEDIATE;
DO $$
DECLARE v_checks integer:=0; v_user uuid:='ffffffff-ffff-4fff-8fff-ffffffffffff'; v_goal uuid:='11111111-cccc-4ddd-8eee-111111111111'; v_other_goal uuid:='22222222-cccc-4ddd-8eee-222222222222';
BEGIN
  BEGIN INSERT INTO public.goals(user_id,title,target_amount_minor,start_date) VALUES(v_user,'zero target',0,CURRENT_DATE); RAISE EXCEPTION 'zero goal target accepted';
  EXCEPTION WHEN check_violation THEN v_checks:=v_checks+1; END;
  BEGIN INSERT INTO public.goals(user_id,title,target_amount_minor,start_date) VALUES(v_user,'negative target',-1,CURRENT_DATE); RAISE EXCEPTION 'negative goal target accepted';
  EXCEPTION WHEN check_violation THEN v_checks:=v_checks+1; END;
  BEGIN INSERT INTO public.goals(user_id,title,target_amount_minor,start_date) VALUES(v_user,'fractional target',1.5,CURRENT_DATE); RAISE EXCEPTION 'fractional goal target accepted';
  EXCEPTION WHEN check_violation THEN v_checks:=v_checks+1; END;
  BEGIN INSERT INTO public.goals(user_id,title,target_amount_minor,start_date,due_date) VALUES(v_user,'bad due',10,CURRENT_DATE,CURRENT_DATE); RAISE EXCEPTION 'due date not after start accepted';
  EXCEPTION WHEN check_violation THEN v_checks:=v_checks+1; END;
  BEGIN INSERT INTO public.goals(user_id,title,target_amount_minor,currency_code,start_date) VALUES(v_user,'unknown currency',10,'XYZ',CURRENT_DATE); RAISE EXCEPTION 'unknown goal currency accepted';
  EXCEPTION WHEN check_violation THEN v_checks:=v_checks+1; END;
  BEGIN INSERT INTO public.goals(user_id,title,target_amount_minor,currency_code,start_date) VALUES(v_user,'unsupported currency',10,'USD',CURRENT_DATE); RAISE EXCEPTION 'non-IRT goal currency accepted';
  EXCEPTION WHEN check_violation THEN v_checks:=v_checks+1; END;

  BEGIN INSERT INTO public.goal_contributions(user_id,goal_id,amount_minor,contributed_on,idempotency_key) VALUES(v_user,v_goal,0,CURRENT_DATE,'zero'); RAISE EXCEPTION 'zero contribution accepted';
  EXCEPTION WHEN check_violation THEN v_checks:=v_checks+1; END;
  BEGIN INSERT INTO public.goal_contributions(user_id,goal_id,amount_minor,contributed_on,idempotency_key) VALUES(v_user,v_goal,-1,CURRENT_DATE,'negative'); RAISE EXCEPTION 'negative contribution accepted';
  EXCEPTION WHEN check_violation THEN v_checks:=v_checks+1; END;
  BEGIN INSERT INTO public.goal_contributions(user_id,goal_id,amount_minor,contributed_on,idempotency_key) VALUES(v_user,v_goal,1.5,CURRENT_DATE,'fractional'); RAISE EXCEPTION 'fractional contribution accepted';
  EXCEPTION WHEN check_violation THEN v_checks:=v_checks+1; END;
  BEGIN INSERT INTO public.goal_contributions(user_id,goal_id,amount_minor,currency_code,contributed_on,idempotency_key) VALUES(v_user,v_goal,1,'XYZ',CURRENT_DATE,'unknown-currency'); RAISE EXCEPTION 'unknown contribution currency accepted';
  EXCEPTION WHEN check_violation THEN v_checks:=v_checks+1; END;
  BEGIN INSERT INTO public.goal_contributions(user_id,goal_id,amount_minor,currency_code,contributed_on,idempotency_key) VALUES(v_user,v_goal,1,'USD',CURRENT_DATE,'unsupported-currency'); RAISE EXCEPTION 'non-IRT contribution currency accepted';
  EXCEPTION WHEN check_violation THEN v_checks:=v_checks+1; END;
  BEGIN INSERT INTO public.goal_contributions(user_id,goal_id,amount_minor,contributed_on,idempotency_key) VALUES(v_user,v_other_goal,1,CURRENT_DATE,'cross-user-goal'); RAISE EXCEPTION 'cross-user goal reference accepted';
  EXCEPTION WHEN foreign_key_violation THEN v_checks:=v_checks+1; END;
  BEGIN INSERT INTO public.goal_contributions(user_id,goal_id,amount_minor,contributed_on,idempotency_key,status,voided_at) VALUES(v_user,v_goal,1,CURRENT_DATE,'bad-active-void','active',pg_catalog.now()); RAISE EXCEPTION 'active contribution with void timestamp accepted';
  EXCEPTION WHEN check_violation THEN v_checks:=v_checks+1; END;
  BEGIN INSERT INTO public.goal_contributions(user_id,goal_id,amount_minor,contributed_on,idempotency_key,status) VALUES(v_user,v_goal,1,CURRENT_DATE,'bad-void-null','void'); RAISE EXCEPTION 'void contribution without timestamp accepted';
  EXCEPTION WHEN check_violation THEN v_checks:=v_checks+1; END;
  IF v_checks<>14 THEN RAISE EXCEPTION 'expected 14 direct constraint checks; got %',v_checks; END IF;
END;
$$;
SET LOCAL ROLE authenticated;
SELECT pg_catalog.set_config('request.jwt.claims','{"sub":"ffffffff-ffff-4fff-8fff-ffffffffffff","role":"authenticated","aud":"authenticated"}',true);
DO $$
DECLARE v_checks integer:=0; v_goal uuid:='11111111-cccc-4ddd-8eee-111111111111'; v_rejected boolean;
BEGIN
  v_rejected:=false;
  BEGIN PERFORM public.create_goal('zero','0','IRT',CURRENT_DATE); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%ZERO_AMOUNT%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'zero goal target did not return ZERO_AMOUNT'; END IF; v_checks:=v_checks+1;
  v_rejected:=false;
  BEGIN PERFORM public.create_goal('negative','-1','IRT',CURRENT_DATE); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%INVALID_AMOUNT%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'negative goal target did not return INVALID_AMOUNT'; END IF; v_checks:=v_checks+1;
  v_rejected:=false;
  BEGIN PERFORM public.create_goal('fractional','1.5','IRT',CURRENT_DATE); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%INVALID_AMOUNT%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'fractional goal target did not return INVALID_AMOUNT'; END IF; v_checks:=v_checks+1;
  v_rejected:=false;
  BEGIN PERFORM public.create_goal('bad due','10','IRT',CURRENT_DATE,CURRENT_DATE); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%DUE_DATE_BEFORE_START%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'invalid due date error mismatch'; END IF; v_checks:=v_checks+1;
  v_rejected:=false;
  BEGIN PERFORM public.create_goal('unknown','10','XYZ',CURRENT_DATE); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%UNKNOWN_CURRENCY%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'unknown currency error mismatch'; END IF; v_checks:=v_checks+1;
  v_rejected:=false;
  BEGIN PERFORM public.create_goal('unsupported','10','USD',CURRENT_DATE); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%CURRENCY_UNSUPPORTED%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'unsupported currency error mismatch'; END IF; v_checks:=v_checks+1;
  v_rejected:=false;
  BEGIN PERFORM * FROM public.add_goal_contribution(v_goal,'0','IRT',CURRENT_DATE,NULL,'zero-c'); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%ZERO_AMOUNT%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'zero contribution error mismatch'; END IF; v_checks:=v_checks+1;
  v_rejected:=false;
  BEGIN PERFORM * FROM public.add_goal_contribution(v_goal,'-1','IRT',CURRENT_DATE,NULL,'negative-c'); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%INVALID_AMOUNT%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'negative contribution error mismatch'; END IF; v_checks:=v_checks+1;
  v_rejected:=false;
  BEGIN PERFORM * FROM public.add_goal_contribution(v_goal,'1.5','IRT',CURRENT_DATE,NULL,'fractional-c'); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%INVALID_AMOUNT%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'fractional contribution error mismatch'; END IF; v_checks:=v_checks+1;
  v_rejected:=false;
  BEGIN PERFORM * FROM public.add_goal_contribution(v_goal,'1','XYZ',CURRENT_DATE,NULL,'unknown-c'); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%UNKNOWN_CURRENCY%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'unknown contribution currency error mismatch'; END IF; v_checks:=v_checks+1;
  v_rejected:=false;
  BEGIN PERFORM * FROM public.add_goal_contribution(v_goal,'1','USD',CURRENT_DATE,NULL,'mismatch-c'); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%CURRENCY_MISMATCH%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'contribution currency mismatch error mismatch'; END IF; v_checks:=v_checks+1;
  v_rejected:=false;
  BEGIN PERFORM * FROM public.add_goal_contribution(v_goal,'1','IRT',CURRENT_DATE-1,NULL,'before-start'); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%CONTRIBUTION_BEFORE_START%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'pre-start contribution accepted'; END IF; v_checks:=v_checks+1;
  v_rejected:=false;
  BEGIN PERFORM * FROM public.add_goal_contribution(v_goal,'1','IRT',CURRENT_DATE+31,NULL,'too-future'); EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%FUTURE_CONTRIBUTION_DATE%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'far-future contribution accepted'; END IF; v_checks:=v_checks+1;
  IF v_checks<>13 THEN RAISE EXCEPTION 'expected 13 RPC validation checks; got %',v_checks; END IF;
END;
$$;
RESET ROLE;
SELECT 27 AS checks,27 AS passed,0 AS failed;
ROLLBACK;
