-- Provision one profile and a private copy of the app's nine Persian categories.
CREATE OR REPLACE FUNCTION public._provision_user_rows(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (user_id)
  VALUES (p_user_id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.categories (user_id,name,category_type,icon_key,color_token,default_key)
  VALUES
    (p_user_id,'حقوق و دستمزد','income','briefcase','--chart-1','salary'),
    (p_user_id,'درآمد پروژه‌ای','income','sparkles','--chart-2','freelance'),
    (p_user_id,'سایر درآمدها','income','coins','--chart-3','investment-income'),
    (p_user_id,'خرید روزانه','expense','shopping-bag','--chart-4','groceries'),
    (p_user_id,'مسکن و اجاره','expense','home','--chart-5','housing'),
    (p_user_id,'حمل‌ونقل','expense','car','--chart-6','transport'),
    (p_user_id,'سلامت','expense','heart','--chart-2','health'),
    (p_user_id,'تفریح و کافه','expense','coffee','--chart-3','leisure'),
    (p_user_id,'خرید قسطی','expense','credit-card','--chart-5','installment')
  ON CONFLICT (user_id,default_key) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION public.provision_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM public._provision_user_rows(NEW.id);
  RETURN NEW;
END;
$$;

CREATE TRIGGER dara_provision_auth_user
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.provision_new_auth_user();
REVOKE ALL ON FUNCTION public._provision_user_rows(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.provision_new_auth_user() FROM PUBLIC, anon, authenticated;
