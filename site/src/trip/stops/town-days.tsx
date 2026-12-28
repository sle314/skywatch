import { useTranslations } from "next-intl";
import { CompactDayCard } from "@/forecast/day-card";
import { Skeleton } from "@/layout/page-frame.style";
import { Button } from "@/shared/ui/button";
import type { OpenTown, TownAt } from "@/trip/stops/stop-rows.helpers";
import {
  TownDay,
  TownDaysArrow,
  TownDaysFrame,
  TownDaysNote,
  TownDaysRow,
  TownDaysScroller,
  TownDaysStatus,
} from "@/trip/stops/town-days.style";
import { useTownDays } from "@/trip/stops/use-town-days";

/** A stop's coming days, side by side, opened on the day the trip gets there; a card opens that
 * day in the town's dialog. */
export function TownDays({
  index,
  townAt,
  openTown,
  focusAfterRetry,
}: {
  index: number;
  townAt: TownAt;
  openTown: OpenTown;
  focusAfterRetry: () => HTMLElement | null;
}) {
  const t = useTranslations();
  const view = useTownDays(index, townAt, openTown, focusAfterRetry, t);
  if (!view) return null;
  return (
    <TownDaysFrame>
      {view.lines.map((line) => (
        <TownDaysNote key={line}>{line}</TownDaysNote>
      ))}
      <TownDaysStatus failed={view.failed} text={view.status}>
        {view.failed && (
          <Button ref={view.retryRef} variant="outline" size="sm" onClick={view.retry}>
            {t("forecast.retry")}
          </Button>
        )}
      </TownDaysStatus>
      {view.strip && (
        <TownDaysRow>
          <TownDaysArrow
            direction="earlier"
            label={t("trip.townDaysEarlier")}
            disabled={!view.canEarlier}
            onClick={view.earlier}
          />
          <TownDaysScroller
            ref={view.scrollerRef}
            label={t("trip.townDaysFor", { place: view.name })}
            onScroll={view.readEnds}
          >
            {view.loading &&
              view.placeholders.map((key) => (
                <TownDay key={key}>
                  <Skeleton size="md" />
                </TownDay>
              ))}
            {view.cards?.map((card) => (
              <TownDay key={card.day.date}>
                <CompactDayCard
                  day={card.day}
                  marks={card.marks}
                  today={card.today}
                  dated
                  openLabel={card.label}
                  onOpen={(button) => view.openDay(card.day.date, button)}
                />
              </TownDay>
            ))}
          </TownDaysScroller>
          <TownDaysArrow
            direction="later"
            label={t("trip.townDaysLater")}
            disabled={!view.canLater}
            onClick={view.later}
          />
        </TownDaysRow>
      )}
    </TownDaysFrame>
  );
}
