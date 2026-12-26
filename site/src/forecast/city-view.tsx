"use client";

import { useTranslations } from "next-intl";
import type { HourMark } from "@/forecast/city-view.helpers";
import {
  CenteredNote,
  DayGrid,
  DayGridScroll,
  LoadingGrid,
  NoCityIcon,
  NoteText,
} from "@/forecast/city-view.style";
import { DayCard } from "@/forecast/day-card";
import { DayDetail } from "@/forecast/day-detail";
import { useCityView } from "@/forecast/use-city-view";
import { Skeleton } from "@/layout/page-frame.style";
import { Button } from "@/shared/ui/button";
import type { City } from "@/weather/types";
import type { ForecastState } from "@/weather/use-forecast";

/** One city's coming days as cards; a card opens that day's hours. `marks` pick out hours,
 * and `forecast`, when given, is used instead of fetching its own. */
export function CityView({
  city,
  days,
  date,
  onSelectDate,
  marks,
  forecast,
}: {
  city: City | null;
  days: number;
  date: string | null;
  onSelectDate: (date: string | null) => void;
  marks?: HourMark[];
  forecast?: ForecastState & { retry: () => void };
}) {
  const t = useTranslations();
  const view = useCityView(city, days, date, onSelectDate, t, { marks, forecast });
  if (!city) {
    return (
      <CenteredNote>
        <NoCityIcon />
        <NoteText>{t("forecast.noCity")}</NoteText>
      </CenteredNote>
    );
  }
  if (view.detail) {
    return (
      <DayDetail
        key={view.detail.date}
        day={view.detail}
        marks={view.detailMarks}
        onBack={view.back}
        backRef={view.backRef}
      />
    );
  }
  return (
    <>
      {view.loading && (
        <DayGridScroll>
          <LoadingGrid label={t("forecast.loadingCity", { name: city.name })}>
            {view.placeholders.map((key) => (
              <Skeleton key={key} size="md" />
            ))}
          </LoadingGrid>
        </DayGridScroll>
      )}
      {view.failed && (
        <CenteredNote>
          <NoteText failed>{t("forecast.loadFailed")}</NoteText>
          <Button variant="outline" onClick={view.retry}>
            {t("forecast.retry")}
          </Button>
        </CenteredNote>
      )}
      {view.empty && (
        <CenteredNote>
          <NoteText>{t("forecast.noForecast")}</NoteText>
        </CenteredNote>
      )}
      {view.cards && (
        <DayGridScroll>
          <DayGrid>
            {view.cards.map((card) => (
              <DayCard
                key={card.day.date}
                ref={view.cardRef(card.day.date)}
                day={card.day}
                marks={card.marks}
                openLabel={card.label}
                onOpen={() => view.open(card.day.date)}
              />
            ))}
          </DayGrid>
        </DayGridScroll>
      )}
    </>
  );
}
