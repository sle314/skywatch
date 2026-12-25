"use client";

import { useTranslations } from "next-intl";
import { SignInPress } from "@/accounts/sign-in-button.style";
import { useSignInButton } from "@/accounts/use-sign-in-button";

export function SignInButton() {
  const t = useTranslations("account");
  const { signIn } = useSignInButton();
  return <SignInPress onClick={signIn}>{t("signIn")}</SignInPress>;
}
