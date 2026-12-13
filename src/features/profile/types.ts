export type Profile = {
  fullName: string;
  email: string;
  role: string;
  phone?: string;
  locale?: string;
  timezone?: string;
  baseCurrencyCode?: string;
};

export type ProfileFormValues = Pick<Profile, "fullName">;
