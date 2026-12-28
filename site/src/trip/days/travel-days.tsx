import { useTranslations } from "next-intl";
import {
  SpreadButton,
  TravelDaysError,
  TravelDaysInput,
  TravelDaysLead,
  TravelDaysRow,
  TravelDaysStatus,
} from "@/trip/days/travel-days.style";
import { type TravelDaysSpread, useTravelDays } from "@/trip/days/use-travel-days";

/** "Travel for X days": the same hours each day, as many as the trip needs to take that many
 * days, written to the hours below. */
export function TravelDays(props: TravelDaysSpread) {
  const t = useTranslations();
  const travel = useTravelDays(props, t);
  return (
    <TravelDaysRow>
      <TravelDaysLead>{t("trip.travelDays")}</TravelDaysLead>
      <TravelDaysInput
        label={t("trip.travelDaysInput")}
        value={travel.value}
        errorId={travel.errorId}
        onChange={travel.type}
        onKeyDown={travel.submitOnEnter}
      />
      <TravelDaysLead>{t("trip.travelDaysUnit")}</TravelDaysLead>
      <SpreadButton onClick={travel.submit}>{t("trip.travelDaysSpread")}</SpreadButton>
      {travel.error && <TravelDaysError id={travel.error.id}>{travel.error.text}</TravelDaysError>}
      <TravelDaysStatus>{travel.status}</TravelDaysStatus>
    </TravelDaysRow>
  );
}
