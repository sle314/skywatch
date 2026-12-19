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

interface Card {
  id: string;
  index: number;
  selected: boolean;
  name: string;
  distance: string;
  duration: string;
  roads: string;
  countries: string;
}

/** The routes found, as cards to pick one from; or why there are none. */
export function RoutePicker({
  idle,
  loading,
  error,
  retryable,
  retry,
  found,
  cards,
  select,
}: {
  idle: boolean;
  loading: boolean;
  error: string | null;
  retryable: boolean;
  retry: () => void;
  found: boolean;
  cards: Card[];
  select: (index: number) => void;
}) {
  const t = useTranslations("trip");
  return (
    <PickerSection>
      <PickerTitle>{t("routes")}</PickerTitle>
      {idle && <EmptyNote>{t("needPlaces")}</EmptyNote>}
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
