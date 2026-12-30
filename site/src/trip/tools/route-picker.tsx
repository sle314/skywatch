import { useTranslations } from "next-intl";
import type { Ref } from "react";
import { Button } from "@/shared/ui/button";
import {
  CardCountries,
  CardDetails,
  CardFacts,
  CardHead,
  CardName,
  CardRoads,
  EmptyNote,
  ErrorNote,
  PickerSection,
  PickerSkeleton,
  PickerTitle,
  RouteCard,
  RouteCards,
} from "@/trip/tools/route-picker.style";
import type { routeCards } from "@/trip/trip-workspace.helpers";

const TITLE_ID = "route-picker-title";

/** The routes found, as chips to pick one from; or why there are none. */
export function RoutePicker({
  ref,
  idleNote,
  loading,
  error,
  retryable,
  retry,
  found,
  cards,
  select,
}: {
  ref: Ref<HTMLElement>;
  idleNote: string | null;
  loading: boolean;
  error: string | null;
  retryable: boolean;
  retry: () => void;
  found: boolean;
  cards: ReturnType<typeof routeCards>;
  select: (index: number) => void;
}) {
  const t = useTranslations("trip");
  return (
    <PickerSection ref={ref} labelledBy={TITLE_ID}>
      <PickerTitle id={TITLE_ID}>{t("routes")}</PickerTitle>
      {idleNote && <EmptyNote>{idleNote}</EmptyNote>}
      {loading && <PickerSkeleton label={t("findingRoutes")} />}
      {error && (
        <ErrorNote message={error}>
          {retryable && (
            <Button size="sm" variant="outline" onClick={retry}>
              {t("retry")}
            </Button>
          )}
        </ErrorNote>
      )}
      {found && (
        <RouteCards label={t("routes")}>
          {cards.map((card) => (
            <RouteCard key={card.id} selected={card.selected} onClick={() => select(card.index)}>
              <CardHead>
                <CardName>{card.name}</CardName>
                <CardFacts distance={card.distance} duration={card.duration} />
              </CardHead>
              <CardDetails>
                <CardRoads>{card.roads}</CardRoads>
                <CardCountries>{card.countries}</CardCountries>
              </CardDetails>
            </RouteCard>
          ))}
        </RouteCards>
      )}
    </PickerSection>
  );
}
