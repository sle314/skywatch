"use client";

import { useTranslations } from "next-intl";
import type { ListCity } from "@/cities/list-validation";
import type { CompareRoute } from "@/forecast/compare-view.helpers";
import {
  CityNameButton,
  CityRowCountry,
  CityRowDay,
  CityRowHeading,
  CityRows,
  CityRowTitle,
  CompactToggle,
  CompareActions,
  CompareNote,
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
  VisitDaySelect,
} from "@/forecast/compare-view.style";
import { CompactDayCard, DayCard } from "@/forecast/day-card";
import { TownDialog } from "@/forecast/town-dialog";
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
  route,
}: {
  cities: ListCity[];
  /** The days the stepper offers. */
  dates: string[];
  date: string | null;
  onSelectDate: (date: string) => void;
  onDayChange: (id: string, day: number) => void;
  onClearDays: () => void;
  /** Draws each place from a route's forecast the page already holds, rather than asking its own. */
  route?: CompareRoute;
}) {
  const t = useTranslations("forecast");
  const view = useCompareView(cities, dates, date, onSelectDate, onClearDays, route);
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
          <StepperWeekday short={view.shortWeekday}>{view.weekday}</StepperWeekday>
          <StepperDate>{view.date}</StepperDate>
        </StepperDay>
        <StepButton
          direction="next"
          label={t("nextDay")}
          disabled={!view.next}
          onClick={view.goNext}
        />
      </DayStepper>
      {route?.note && <CompareNote>{route.note}</CompareNote>}
      {view.empty ? (
        <NoCities>{t("noCities")}</NoCities>
      ) : (
        <>
          <CompareActions>
            <CompactToggle pressed={view.compact} onClick={view.toggleCompact}>
              {t("compactView")}
            </CompactToggle>
            {view.showDays ? (
              <Button size="sm" variant="outline" onClick={view.sameDay}>
                {t("sameDay")}
              </Button>
            ) : (
              view.canChooseDays && (
                <Button size="sm" variant="outline" onClick={view.chooseDays}>
                  {t("chooseDays")}
                </Button>
              )
            )}
          </CompareActions>
          <CityRows compact={view.compact}>
            {cities.map((city) => (
              <CityDay
                key={city.id}
                city={city}
                date={view.current}
                showDays={view.showDays}
                compact={view.compact}
                onDayChange={onDayChange}
                onOpenTown={view.openTown}
                onOpenDay={view.openDay}
                route={route}
              />
            ))}
          </CityRows>
        </>
      )}
      <TownDialog
        town={view.town.town}
        open={view.town.open}
        onClose={view.town.close}
        onClosed={view.town.closed}
      />
    </ComparePanel>
  );
}

function CityDay({
  city,
  date,
  showDays,
  compact,
  onDayChange,
  onOpenTown,
  onOpenDay,
  route,
}: {
  city: ListCity;
  date: string;
  showDays: boolean;
  compact: boolean;
  onDayChange: (id: string, day: number) => void;
  onOpenTown: (city: ListCity, day: string | null, opener: HTMLElement) => void;
  onOpenDay: (city: ListCity, day: string, opener: HTMLElement) => void;
  route?: CompareRoute;
}) {
  const t = useTranslations();
  const view = useCityDay(city, date, showDays, onDayChange, onOpenTown, onOpenDay, t, route);
  return (
    <li>
      <CityRowHeading compact={compact}>
        <CityRowTitle compact={compact}>
          <CityNameButton
            label={view.townLabel}
            title={view.fullName}
            compact={compact}
            onOpen={view.openTown}
          >
            {city.name}
          </CityNameButton>
          <CityRowCountry compact={compact}>{city.country}</CityRowCountry>
        </CityRowTitle>
        {view.heading && <CityRowDay compact={compact}>{view.heading}</CityRowDay>}
      </CityRowHeading>
      {showDays && (
        <VisitDaySelect
          label={t("forecast.visitDay")}
          compact={compact}
          value={view.visitDay}
          onChange={view.changeDay}
        >
          {view.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </VisitDaySelect>
      )}
      {view.loading && (
        <RowNote compact={compact}>
          <RowSpinner label={t("forecast.loadingCity", { name: city.name })} />
        </RowNote>
      )}
      {view.failed && (
        <RowNote compact={compact}>
          <RowText failed>{t("forecast.loadFailed")}</RowText>
          {view.retryable && (
            <Button size="sm" variant="outline" onClick={view.retry}>
              {t("forecast.retry")}
            </Button>
          )}
        </RowNote>
      )}
      {view.missing && (
        <RowNote compact={compact}>
          <RowText>{t("forecast.noDataForDate")}</RowText>
        </RowNote>
      )}
      {view.outside && (
        <RowNote compact={compact}>
          <RowText>{view.outside}</RowText>
        </RowNote>
      )}
      {view.beyond && (
        <RowNote compact={compact}>
          <RowText>{view.beyond}</RowText>
        </RowNote>
      )}
      {view.day &&
        (compact ? (
          <CompactDayCard day={view.day} openLabel={view.openLabel} onOpen={view.openDay} />
        ) : (
          <DayCard day={view.day} openLabel={view.openLabel} onOpen={view.openDay} />
        ))}
    </li>
  );
}
