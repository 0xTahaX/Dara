BEGIN;
INSERT INTO auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
VALUES ('abababab-abab-4bab-8bab-abababababab','authenticated','authenticated','goal-contract@example.invalid','{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb);
SET LOCAL ROLE authenticated;
DO $$
DECLARE
  v_user uuid:='abababab-abab-4bab-8bab-abababababab';
  v_account uuid; v_goal uuid; v_empty_goal uuid; v_first uuid; v_second uuid;
  v_start date:=CURRENT_DATE-10;
  v_result record; v_summary record; v_balance_before numeric; v_balance_after numeric;
  v_tx_before integer; v_tx_after integer; v_count integer; v_rejected boolean; v_checks integer:=0;
BEGIN
  PERFORM pg_catalog.set_config('request.jwt.claims','{"sub":"abababab-abab-4bab-8bab-abababababab","role":"authenticated","aud":"authenticated"}',true);
  v_account:=public.create_account('Goal contract account','cash','IRT','100000',NULL);
  SELECT balance_minor::numeric INTO v_balance_before FROM public.get_account_balances() WHERE account_id=v_account;
  IF v_balance_before<>100000 THEN RAISE EXCEPTION 'opening account balance mismatch'; END IF; v_checks:=v_checks+1;
  SELECT count(*) INTO v_tx_before FROM public.get_transactions(NULL,NULL);
  IF v_tx_before<>0 THEN RAISE EXCEPTION 'unexpected fixture ledger rows'; END IF; v_checks:=v_checks+1;

  v_goal:=public.create_goal('Awkward target','10000001','IRT',v_start,CURRENT_DATE+30,'high','contract fixture');
  SELECT * INTO v_result FROM public.add_goal_contribution(v_goal,'3333001','IRT',v_start+1,'first','goal-contract-first');
  v_first:=v_result.contribution_id;
  IF v_result.idempotent IS DISTINCT FROM false THEN RAISE EXCEPTION 'first contribution marked retry'; END IF;
  SELECT * INTO v_result FROM public.add_goal_contribution(v_goal,'3333001','IRT',v_start+1,'first','goal-contract-first');
  IF v_result.contribution_id<>v_first OR v_result.idempotent IS DISTINCT FROM true THEN RAISE EXCEPTION 'same-key retry did not return original contribution'; END IF; v_checks:=v_checks+1;
  SELECT count(*) INTO v_count FROM public.goal_contributions WHERE goal_id=v_goal;
  IF v_count<>1 THEN RAISE EXCEPTION 'idempotent retry created duplicate row'; END IF; v_checks:=v_checks+1;
  SELECT * INTO v_summary FROM public.get_goals(CURRENT_DATE,v_start+1,CURRENT_DATE) WHERE goal_id=v_goal;
  IF v_summary.current_amount_minor<>'3333001' OR v_summary.remaining_amount_minor<>'6667000'
     OR v_summary.progress_bp<>3333 OR v_summary.completed OR v_summary.status<>'in_progress'
     OR v_summary.saved_this_month_minor<>'3333001' THEN
    RAISE EXCEPTION 'awkward 3333bp summary mismatch: %',row_to_json(v_summary);
  END IF; v_checks:=v_checks+1;
  IF jsonb_array_length(v_summary.contributions)<>1
     OR v_summary.contributions->0->>'amount_minor'<>'3333001'
     OR v_summary.contributions->0->>'status'<>'active' THEN RAISE EXCEPTION 'active contribution history shape mismatch'; END IF; v_checks:=v_checks+1;

  SELECT * INTO v_result FROM public.add_goal_contribution(v_goal,'7000000','IRT',v_start+2,'over target','goal-contract-second');
  v_second:=v_result.contribution_id;
  SELECT * INTO v_summary FROM public.get_goals(CURRENT_DATE,v_start,CURRENT_DATE) WHERE goal_id=v_goal;
  IF v_summary.current_amount_minor<>'10333001' OR v_summary.remaining_amount_minor<>'0'
     OR v_summary.progress_bp<>10000 OR NOT v_summary.completed OR v_summary.status<>'completed' THEN
    RAISE EXCEPTION 'over-contribution was not capped/completed: %',row_to_json(v_summary);
  END IF; v_checks:=v_checks+1;
  SELECT count(*) INTO v_tx_after FROM public.get_transactions(NULL,NULL);
  SELECT balance_minor::numeric INTO v_balance_after FROM public.get_account_balances() WHERE account_id=v_account;
  IF v_tx_after<>v_tx_before OR v_balance_after<>v_balance_before THEN
    RAISE EXCEPTION 'standalone goal contributions changed ledger/account: tx % -> %, balance % -> %',v_tx_before,v_tx_after,v_balance_before,v_balance_after;
  END IF; v_checks:=v_checks+1;

  PERFORM public.void_goal_contribution(v_second,'duplicate entry');
  SELECT * INTO v_summary FROM public.get_goals(CURRENT_DATE,v_start,CURRENT_DATE) WHERE goal_id=v_goal;
  IF v_summary.current_amount_minor<>'3333001' OR v_summary.remaining_amount_minor<>'6667000'
     OR v_summary.progress_bp<>3333 OR v_summary.completed THEN RAISE EXCEPTION 'voided contribution still counted'; END IF; v_checks:=v_checks+1;
  IF jsonb_array_length(v_summary.contributions)<>2
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(v_summary.contributions) AS c
       WHERE c->>'contribution_id'=v_second::text AND c->>'status'='void'
         AND c->>'void_reason'='duplicate entry') THEN RAISE EXCEPTION 'void history not retained'; END IF; v_checks:=v_checks+1;
  v_rejected:=false;
  BEGIN PERFORM public.void_goal_contribution(v_second,'again');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%ALREADY_VOID%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'double void did not return ALREADY_VOID'; END IF; v_checks:=v_checks+1;

  PERFORM public.archive_goal(v_goal,'goal complete for now');
  SELECT * INTO v_summary FROM public.get_goals(CURRENT_DATE) WHERE goal_id=v_goal;
  IF NOT v_summary.archived OR v_summary.archive_reason<>'goal complete for now'
     OR jsonb_array_length(v_summary.contributions)<>2 THEN RAISE EXCEPTION 'archived goal/history missing from read RPC'; END IF; v_checks:=v_checks+1;
  v_rejected:=false;
  BEGIN PERFORM * FROM public.add_goal_contribution(v_goal,'1','IRT',CURRENT_DATE,NULL,'archived-contribution');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN v_rejected:=SQLERRM LIKE '%GOAL_ARCHIVED%'; END;
  IF NOT v_rejected THEN RAISE EXCEPTION 'archived goal accepted new contribution'; END IF; v_checks:=v_checks+1;

  v_empty_goal:=public.create_goal('Empty goal','42','IRT',v_start,NULL,'low',NULL);
  SELECT * INTO v_summary FROM public.get_goals(CURRENT_DATE) WHERE goal_id=v_empty_goal;
  IF v_summary.current_amount_minor<>'0' OR v_summary.remaining_amount_minor<>'42'
     OR v_summary.progress_bp<>0 OR v_summary.completed OR v_summary.status<>'in_progress'
     OR jsonb_array_length(v_summary.contributions)<>0 THEN RAISE EXCEPTION 'empty goal computed incorrectly'; END IF; v_checks:=v_checks+1;
  PERFORM public.update_goal_details(v_empty_goal,'Retargeted empty goal',NULL,'medium',v_start+30,'50');
  SELECT * INTO v_summary FROM public.get_goals(CURRENT_DATE) WHERE goal_id=v_empty_goal;
  IF v_summary.target_amount_minor<>'50' OR v_summary.due_date IS DISTINCT FROM v_start+30 THEN RAISE EXCEPTION 'positive target/detail update failed'; END IF; v_checks:=v_checks+1;
  SELECT balance_minor::numeric INTO v_balance_after FROM public.get_account_balances() WHERE account_id=v_account;
  SELECT count(*) INTO v_tx_after FROM public.get_transactions(NULL,NULL);
  IF v_balance_after<>v_balance_before OR v_tx_after<>v_tx_before THEN RAISE EXCEPTION 'goal lifecycle changed the ledger/account'; END IF; v_checks:=v_checks+1;
  IF v_checks<>16 THEN RAISE EXCEPTION 'expected 16 RPC contract checks; got %',v_checks; END IF;
END;
$$;
RESET ROLE;
SELECT 16 AS checks,16 AS passed,0 AS failed;
ROLLBACK;
