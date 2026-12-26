import { useTranslations } from "next-intl";
import type { Ref } from "react";
import {
  AdviceError,
  AdviceOption,
  AdviceOptions,
  AdviceSection,
  AdviceSentence,
  AdviceSpinner,
  LeaveButton,
  OptionText,
  OptionVerdict,
  OptionWhen,
  RetryButton,
  YoursTag,
} from "@/trip/departure/departure-advice.style";
import type { useDepartureAdvice } from "@/trip/departure/use-departure-advice";

/** When to leave for the weather on the way, once asked: a sentence and a few departures to
 * choose from. */
export function AdvicePanel({
  ref,
  id,
  advice,
}: {
  ref: Ref<HTMLElement>;
  id: string;
  advice: ReturnType<typeof useDepartureAdvice>;
}) {
  const t = useTranslations();
  return (
    <AdviceSection ref={ref} id={id} label={t("trip.advice")}>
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
