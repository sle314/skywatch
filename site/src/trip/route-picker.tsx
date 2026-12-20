import { useTranslations } from "next-intl";
import { Button } from "@/shared/ui/button";
import {
  CardCountries,
  CardFacts,
  CardName,
  CardRoads,
  EmptyNote,
  ErrorNote,
  PickerSection,
  PickerSpinner,
  PickerTitle,
  RouteCard,
  RouteCards,
} from "@/trip/route-picker.style";
import type { routeCards } from "@/trip/trip-workspace.helpers";

/** The routes found, as cards to pick one from; or why there are none. */
export function RoutePicker({
  idleNote,
  loading,
  error,
  retryable,
  retry,
  found,
  cards,
  select,
}: {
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
    <PickerSection>
      <PickerTitle>{t("routes")}</PickerTitle>
      {idleNote && <EmptyNote>{idleNote}</EmptyNote>}
      {loading && <PickerSpinner label={t("findingRoutes")} />}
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
              <CardName>{card.name}</CardName>
              <CardFacts distance={card.distance} duration={card.duration} />
              <CardRoads>{card.roads}</CardRoads>
              <CardCountries>{card.countries}</CardCountries>
            </RouteCard>
          ))}
        </RouteCards>
      )}
    </PickerSection>
  );
}
