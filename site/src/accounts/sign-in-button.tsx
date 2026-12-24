"use client";

import { useTranslations } from "next-intl";
import { SignInSubmit } from "@/accounts/sign-in-button.style";
import { useSignInButton } from "@/accounts/use-sign-in-button";

export function SignInButton() {
  const t = useTranslations("account");
  const { markTab } = useSignInButton();
  return <SignInSubmit onClick={markTab}>{t("signIn")}</SignInSubmit>;
}
