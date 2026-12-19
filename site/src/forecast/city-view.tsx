"use client";

import { useTranslations } from "next-intl";
import {
  CenteredNote,
  DayGrid,
  DayGridScroll,
  DayPlaceholder,
  LoadingGrid,
  NoCityIcon,
  NoteText,
} from "@/forecast/city-view.style";
import { DayCard } from "@/forecast/day-card";
import { DayDetail } from "@/forecast/day-detail";
import { useCityView } from "@/forecast/use-city-view";
import { Button } from "@/shared/ui/button";
import type { City } from "@/weather/types";

/** One city's coming days as cards; a card opens that day's hours. */
export function CityView({
  city,
  days,
  date,
  onSelectDate,
}: {
  city: City | null;
  days: number;
  date: string | null;
  onSelectDate: (date: string | null) => void;
}) {
  const t = useTranslations();
  const view = useCityView(city, days, date, t);
  if (!city) {
    return (
      <CenteredNote>
        <NoCityIcon />
        <NoteText>{t("forecast.noCity")}</NoteText>
      </CenteredNote>
    );
  }
  if (view.detail) return <DayDetail day={view.detail} onBack={() => onSelectDate(null)} />;
  return (
    <>
      {view.loading && (
        <DayGridScroll>
          <LoadingGrid label={t("forecast.loadingCity", { name: city.name })}>
            {view.placeholders.map((key) => (
              <DayPlaceholder key={key} />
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
                day={card.day}
                openLabel={card.label}
                onOpen={() => onSelectDate(card.day.date)}
              />
            ))}
          </DayGrid>
        </DayGridScroll>
      )}
    </>
  );
}
