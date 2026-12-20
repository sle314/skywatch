"use client";

import { useTranslations } from "next-intl";
import {
  DismissNoticeButton,
  NoticeText,
  SignInNotice,
} from "@/accounts/sign-in-error-notice.style";
import { useSignInErrorNotice } from "@/accounts/use-sign-in-error-notice";

/** Says a sign-in just failed or was cancelled, when Auth.js sent the browser back with an error. */
export function SignInErrorNotice() {
  const t = useTranslations("account");
  const { shown, dismiss } = useSignInErrorNotice();
  if (!shown) return null;
  return (
    <SignInNotice>
      <NoticeText>{t("signInFailed")}</NoticeText>
      <DismissNoticeButton label={t("dismiss")} onClick={dismiss} />
    </SignInNotice>
  );
}
