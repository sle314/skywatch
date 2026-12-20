"use client";

import { useTranslations } from "next-intl";
import type { ListCity } from "@/cities/list-validation";
import {
  CityRowCountry,
  CityRowDay,
  CityRowHeading,
  CityRowName,
  CityRows,
  ComparePanel,
  DayChoice,
  DayStepper,
  NoCities,
  RowNote,
  RowSpinner,
  RowText,
  StepButton,
  StepperDate,
  StepperDay,
  StepperWeekday,
  VisitDaySelect,
} from "@/forecast/compare-view.style";
import { DayCard } from "@/forecast/day-card";
import { useCityDay, useCompareView } from "@/forecast/use-compare-view";
import { Button } from "@/shared/ui/button";

/** Every city's forecast for the same day, one day at a time, or each on its own day of a
 * trip counted from the stepper's day. */
export function CompareView({
  cities,
  dates,
  date,
  onSelectDate,
  onDayChange,
  onClearDays,
}: {
  cities: ListCity[];
  /** The days the stepper offers. */
  dates: string[];
  date: string | null;
  onSelectDate: (date: string) => void;
  onDayChange: (id: string, day: number) => void;
  onClearDays: () => void;
}) {
  const t = useTranslations("forecast");
  const view = useCompareView(cities, dates, date, onSelectDate, onClearDays);
  return (
    <ComparePanel>
      <DayStepper>
        <StepButton
          direction="previous"
          label={t("previousDay")}
          disabled={!view.previous}
          onClick={view.goPrevious}
        />
        <StepperDay>
          <StepperWeekday>{view.weekday}</StepperWeekday>
          <StepperDate>{view.date}</StepperDate>
        </StepperDay>
        <StepButton
          direction="next"
          label={t("nextDay")}
          disabled={!view.next}
          onClick={view.goNext}
        />
      </DayStepper>
      {view.empty ? (
        <NoCities>{t("noCities")}</NoCities>
      ) : (
        <>
          <DayChoice>
            {view.showDays ? (
              <Button size="sm" variant="outline" onClick={view.sameDay}>
                {t("sameDay")}
              </Button>
            ) : (
              <Button size="sm" variant="outline" onClick={view.chooseDays}>
                {t("chooseDays")}
              </Button>
            )}
          </DayChoice>
          <CityRows>
            {cities.map((city) => (
              <CityDay
                key={city.id}
                city={city}
                date={view.current}
                showDays={view.showDays}
                onDayChange={onDayChange}
              />
            ))}
          </CityRows>
        </>
      )}
    </ComparePanel>
  );
}

function CityDay({
  city,
  date,
  showDays,
  onDayChange,
}: {
  city: ListCity;
  date: string;
  showDays: boolean;
  onDayChange: (id: string, day: number) => void;
}) {
  const t = useTranslations();
  const { loading, failed, retry, day, missing, beyond, heading, visitDay, options, changeDay } =
    useCityDay(city, date, showDays, onDayChange, t);
  return (
    <li>
      <CityRowHeading>
        <CityRowName>{city.name}</CityRowName>
        <CityRowCountry>{city.country}</CityRowCountry>
        {heading && <CityRowDay>{heading}</CityRowDay>}
      </CityRowHeading>
      {showDays && (
        <VisitDaySelect label={t("forecast.visitDay")} value={visitDay} onChange={changeDay}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </VisitDaySelect>
      )}
      {loading && (
        <RowNote>
          <RowSpinner label={t("forecast.loadingCity", { name: city.name })} />
        </RowNote>
      )}
      {failed && (
        <RowNote>
          <RowText failed>{t("forecast.loadFailed")}</RowText>
          <Button size="sm" variant="outline" onClick={retry}>
            {t("forecast.retry")}
          </Button>
        </RowNote>
      )}
      {missing && (
        <RowNote>
          <RowText>{t("forecast.noDataForDate")}</RowText>
        </RowNote>
      )}
      {beyond && (
        <RowNote>
          <RowText>{beyond}</RowText>
        </RowNote>
      )}
      {day && <DayCard day={day} />}
    </li>
  );
}
