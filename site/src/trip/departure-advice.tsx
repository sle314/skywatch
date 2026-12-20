import { useTranslations } from "next-intl";
import {
  AdviceError,
  AdviceHeading,
  AdviceOption,
  AdviceOptions,
  AdviceSection,
  AdviceSentence,
  AdviceSpinner,
  AdviceTitle,
  AdviseButton,
  LeaveButton,
  OptionText,
  OptionVerdict,
  OptionWhen,
  RetryButton,
  YoursTag,
} from "@/trip/departure-advice.style";
import { type DepartureAdviceTrip, useDepartureAdvice } from "@/trip/use-departure-advice";

/** When to leave for the weather on the way: asked for with a button, then a sentence and a
 * few departures to choose from. */
export function DepartureAdvice({ trip }: { trip: DepartureAdviceTrip | null }) {
  const t = useTranslations();
  const advice = useDepartureAdvice(trip, t);
  if (!advice.shown) return null;
  return (
    <AdviceSection label={t("trip.advice")}>
      <AdviceHeading>
        <AdviceTitle>{t("trip.advice")}</AdviceTitle>
        {!advice.asked && (
          <AdviseButton onClick={advice.ask}>{t("trip.adviseButton")}</AdviseButton>
        )}
      </AdviceHeading>
      {advice.loading && <AdviceSpinner label={t("trip.adviceLoading")} />}
      {advice.failed && (
        <AdviceError message={t("trip.adviceFailed")}>
          <RetryButton onClick={advice.retry}>{t("trip.retry")}</RetryButton>
        </AdviceError>
      )}
      {advice.view && <AdviceSentence>{advice.view.sentence}</AdviceSentence>}
      {advice.view && (
        <AdviceOptions label={t("trip.adviceOptions")}>
          {advice.view.options.map((option) => (
            <AdviceOption key={option.id}>
              <OptionText>
                <OptionWhen>{option.when}</OptionWhen>
                <OptionVerdict>{option.verdict}</OptionVerdict>
              </OptionText>
              {option.current ? (
                <YoursTag>{t("trip.adviceYours")}</YoursTag>
              ) : (
                <LeaveButton label={option.leaveLabel} onClick={() => advice.leave(option.at)}>
                  {t("trip.leaveThen")}
                </LeaveButton>
              )}
            </AdviceOption>
          ))}
        </AdviceOptions>
      )}
    </AdviceSection>
  );
}
