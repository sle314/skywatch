import { getRequestConfig } from "next-intl/server";
import { locale } from ".";
import { messages } from "./messages";

// One language, so nothing is read from the request and every page can be built ahead.
export default getRequestConfig(async () => ({
  locale,
  messages,
  timeZone: "UTC",
}));
