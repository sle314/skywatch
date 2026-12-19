"use client";

import { useTranslations } from "next-intl";
import {
  CityRowCountry,
  CityRowHeading,
  CityRowName,
  CityRows,
  ComparePanel,
  DayStepper,
  NoCities,
  RowNote,
  RowSpinner,
  RowText,
  StepButton,
  StepperDate,
  StepperDay,
  StepperWeekday,
} from "@/forecast/compare-view.style";
import { DayCard } from "@/forecast/day-card";
import { useCityDay, useCompareView } from "@/forecast/use-compare-view";
import { Button } from "@/shared/ui/button";
import type { City } from "@/weather/types";

/** Every city's forecast for the same day, one day at a time. */
export function CompareView({
  cities,
  days,
  date,
  onSelectDate,
}: {
  cities: City[];
  days: number;
  date: string | null;
  onSelectDate: (date: string) => void;
}) {
  const t = useTranslations("forecast");
  const view = useCompareView(cities, days, date, onSelectDate);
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
        <CityRows>
          {cities.map((city) => (
            <CityDay key={city.id} city={city} date={view.current} />
          ))}
        </CityRows>
      )}
    </ComparePanel>
  );
}

function CityDay({ city, date }: { city: City; date: string }) {
  const t = useTranslations("forecast");
  const { loading, failed, retry, day, missing } = useCityDay(city, date);
  return (
    <li>
      <CityRowHeading>
        <CityRowName>{city.name}</CityRowName>
        <CityRowCountry>{city.country}</CityRowCountry>
      </CityRowHeading>
      {loading && (
        <RowNote>
          <RowSpinner label={t("loadingCity", { name: city.name })} />
        </RowNote>
      )}
      {failed && (
        <RowNote>
          <RowText failed>{t("loadFailed")}</RowText>
          <Button size="sm" variant="outline" onClick={retry}>
            {t("retry")}
          </Button>
        </RowNote>
      )}
      {missing && (
        <RowNote>
          <RowText>{t("noDataForDate")}</RowText>
        </RowNote>
      )}
      {day && <DayCard day={day} />}
    </li>
  );
}
