-- Owner-only policies. Table grants remain narrower than these policies.
CREATE POLICY profiles_select_owner ON public.profiles
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY profiles_insert_owner ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY profiles_update_owner ON public.profiles
  FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY profiles_delete_owner ON public.profiles
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE POLICY accounts_select_owner ON public.accounts
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY accounts_insert_owner ON public.accounts
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY accounts_update_owner ON public.accounts
  FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY accounts_delete_owner ON public.accounts
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE POLICY categories_select_owner ON public.categories
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY categories_insert_owner ON public.categories
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY categories_update_owner ON public.categories
  FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY categories_delete_owner ON public.categories
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE POLICY transactions_select_owner ON public.transactions
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY transactions_insert_owner ON public.transactions
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY transactions_update_owner ON public.transactions
  FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
-- Intentionally no DELETE policy for financial history.

REVOKE ALL ON TABLE public.profiles,public.accounts,public.categories,public.transactions
  FROM PUBLIC, anon, authenticated;
GRANT SELECT (id,user_id,display_name,avatar_url,locale,timezone,base_currency_code,created_at,updated_at)
  ON TABLE public.profiles TO authenticated;
GRANT UPDATE (display_name,avatar_url,locale,timezone,base_currency_code)
  ON TABLE public.profiles TO authenticated;
GRANT SELECT (id,user_id,name,account_type,institution,currency_code,created_at,updated_at)
  ON TABLE public.accounts TO authenticated;
GRANT UPDATE (name,account_type,institution) ON TABLE public.accounts TO authenticated;
GRANT DELETE ON TABLE public.accounts TO authenticated;
GRANT SELECT (id,user_id,name,category_type,icon_key,color_token,created_at,updated_at)
  ON TABLE public.categories TO authenticated;
GRANT UPDATE (name,icon_key,color_token) ON TABLE public.categories TO authenticated;
GRANT DELETE ON TABLE public.categories TO authenticated;
GRANT SELECT (id,user_id,type,status,transaction_date,currency_code,description,
  account_id,category_id,from_account_id,to_account_id,voided_at,void_reason,created_at,updated_at)
  ON TABLE public.transactions TO authenticated;

REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_transaction_mutation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._provision_user_rows(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.provision_new_auth_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._account_balance_minor(uuid,uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_account(text,text,text,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_category(text,text,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_transaction(text,date,text,text,uuid,uuid,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_transfer(uuid,uuid,text,text,date,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.void_transaction(uuid,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_account_balances() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_transactions(date,date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_period_totals(date,date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_account(text,text,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_category(text,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_transaction(text,date,text,text,uuid,uuid,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_transfer(uuid,uuid,text,text,date,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.void_transaction(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_account_balances() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_transactions(date,date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_period_totals(date,date) TO authenticated;
