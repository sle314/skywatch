import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { accountMenuView } from "@/accounts/account-menu.helpers";
import {
  AccountBar,
  AccountName,
  Avatar,
  SignInArea,
  SignInButton,
  SignInForm,
} from "@/accounts/account-menu.style";
import { accountState } from "@/accounts/session";
import { signInWithGoogle } from "@/accounts/sign-in";
import { SignInErrorNotice } from "@/accounts/sign-in-error-notice";
import { SignOutButton } from "@/accounts/sign-out-button";

/** Sign-in, or who is signed in, in the header; nothing when accounts aren't set up. */
export async function AccountMenu() {
  // Read at request time, so a build never bakes its own account variables into the header.
  await connection();
  const t = await getTranslations("account");
  const view = accountMenuView(await accountState(), t);
  if (!view.shown) return null;
  if (!view.user) {
    return (
      <SignInArea>
        <SignInErrorNotice />
        <SignInForm action={signInWithGoogle}>
          <SignInButton>{t("signIn")}</SignInButton>
        </SignInForm>
      </SignInArea>
    );
  }
  return (
    <AccountBar>
      {view.user.image && <Avatar src={view.user.image} />}
      <AccountName>{view.user.name}</AccountName>
      <SignOutButton />
    </AccountBar>
  );
}
