"use client";

import { useTranslations } from "next-intl";
import { SignOutAction } from "@/accounts/sign-out-button.style";
import { useSignOutButton } from "@/accounts/use-sign-out-button";

export function SignOutButton() {
  const t = useTranslations("account");
  const { signOut } = useSignOutButton();
  return <SignOutAction onClick={signOut}>{t("signOut")}</SignOutAction>;
}
