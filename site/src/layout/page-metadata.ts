import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { Messages } from "@/i18n/messages";

/** A page's `generateMetadata`, titling it with its name under `pages` in the messages. */
export const pageMetadata = (page: keyof Messages["pages"]) => async (): Promise<Metadata> => {
  const t = await getTranslations("pages");
  return { title: t(page) };
};
