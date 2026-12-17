-- Clients may inspect safe goal metadata; all writes and raw money reads use owner RPCs.
CREATE POLICY goals_select_owner ON public.goals
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY goal_contributions_select_owner ON public.goal_contributions
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

REVOKE ALL ON TABLE public.goals,public.goal_contributions FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT (id,user_id,title,currency_code,start_date,due_date,priority,note,
  archived_at,archive_reason,created_at,updated_at)
  ON TABLE public.goals TO authenticated;
GRANT SELECT (id,user_id,goal_id,currency_code,contributed_on,note,status,
  voided_at,void_reason,created_at)
  ON TABLE public.goal_contributions TO authenticated;
REVOKE INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER
  ON TABLE public.goals,public.goal_contributions FROM PUBLIC,anon,authenticated,service_role;
