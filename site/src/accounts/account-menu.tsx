import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { accountMenuView } from "@/accounts/account-menu.helpers";
import {
  AccountBar,
  AccountName,
  Avatar,
  SignInArea,
  SignInForm,
} from "@/accounts/account-menu.style";
import { AccountState } from "@/accounts/account-state";
import { accountState } from "@/accounts/session";
import { signInWithGoogle } from "@/accounts/sign-in";
import { SignInButton } from "@/accounts/sign-in-button";
import { SignInErrorNotice } from "@/accounts/sign-in-error-notice";
import { SignOutButton } from "@/accounts/sign-out-button";

/** Sign-in, or who is signed in, in the header; nothing visible when accounts aren't set up.
 * Each case tells the browser whether someone is signed in, which the saved lists wait for. */
export async function AccountMenu() {
  // Read at request time, so a build never bakes its own account variables into the header.
  await connection();
  const t = await getTranslations("account");
  const view = accountMenuView(await accountState(), t);
  if (!view.shown) return <AccountState account={view.account} />;
  if (!view.user) {
    return (
      <SignInArea>
        <AccountState account={view.account} />
        <SignInErrorNotice />
        <SignInForm action={signInWithGoogle}>
          <SignInButton />
        </SignInForm>
      </SignInArea>
    );
  }
  return (
    <AccountBar>
      <AccountState account={view.account} />
      {view.user.image && <Avatar src={view.user.image} />}
      <AccountName>{view.user.name}</AccountName>
      <SignOutButton />
    </AccountBar>
  );
}
