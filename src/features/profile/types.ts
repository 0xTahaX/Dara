export type Profile = {
  fullName: string;
  email: string;
  phone: string;
  role: string;
};

export type ProfileFormValues = Pick<Profile, "fullName" | "phone">;
