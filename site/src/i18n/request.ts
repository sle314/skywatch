import { getRequestConfig } from "next-intl/server";
import { locale } from ".";

// One language, so nothing is read from the request and every page can be built ahead.
export default getRequestConfig(async () => ({
  locale,
  messages: (await import(`../../messages/${locale}.json`)).default,
  timeZone: "UTC",
}));
