import { useTranslations } from "next-intl";
import type { ComponentProps, RefCallback, RefObject } from "react";
import { CitySearch } from "@/cities/city-search";
import type { TownsSource } from "@/routing/types";
import { Button } from "@/shared/ui/button";
import { DayHours } from "@/trip/days/day-hours";
import { DayLeave } from "@/trip/days/day-leave";
import { DayStrip } from "@/trip/days/day-strip";
import type { DayStripView } from "@/trip/days/day-strip.helpers";
import type { setAsideNotes, TripDay } from "@/trip/days/trip-days.helpers";
import type { DayLeaveChange } from "@/trip/days/use-day-leave";
import type { SleepElsewhereActions } from "@/trip/nights/use-sleep-elsewhere";
import { HighlightPicker } from "@/trip/stops/highlight-picker";
import type { highlightOptions } from "@/trip/stops/highlight-view.helpers";
import { RowFieldsMenu } from "@/trip/stops/row-fields-menu";
import type { ListedRow } from "@/trip/stops/stop-list.helpers";
import {
  DayFact,
  DayFacts,
  DayFooter,
  DayHeader,
  DayHighlight,
  DayNight,
  DayRoute,
  DaySection,
  DayTitle,
  DayWarning,
  ListError,
  ListSpinner,
  NightNote,
  NightNotes,
  NightNoteText,
  NightSearch,
  RemoveNightButton,
  SleepLead,
  SleepLink,
  SleepLinks,
  SleepStay,
  Stops,
  StopsDays,
  StopsHeading,
  StopsNote,
  StopsSection,
  StopsSummary,
  StopsTitle,
  StopsTools,
  TownsCredit,
  TownsSourceLink,
} from "@/trip/stops/stop-list.style";
import { StopRow } from "@/trip/stops/stop-row";
import type { TOWNS_CREDITS } from "@/trip/trip-text";
import type { TripNight } from "@/trip/trip-url";
import type { Highlight } from "@/weather/highlights";
import type { City } from "@/weather/types";

/** A day of the trip, its foot's Remove ready to drop the night it ends at. */
type ListedDay = Omit<TripDay, "removeNight" | "rows"> & {
  rows: ListedRow[];
  removeNight: (NonNullable<TripDay["removeNight"]> & { remove: () => void }) | null;
  /** The day's rain and temperature, null without one; `stripLoading` while its forecast loads,
   * `stripMissing` saying why the forecast in has none for it, `stripWatching` when weather is
   * ticked to watch for. */
  strip: DayStripView | null;
  stripMissing: string | null;
  stripLoading: boolean;
  stripWatching: boolean;
};

/** The places along the chosen route, a section per day of driving, each with its arrival time
 * and the weather then, or the places alone for a trip without a departure. */
export function StopList({
  shown,
  loading,
  failed,
  retryable,
  retry,
  summary,
  days,
  oneDay,
  timed,
  rowFields,
  highlights,
  drive,
  changeDrive,
  changeLeave,
  timesIn,
  drivingNote,
  setAside,
  toggleNight,
  removeNight,
  moonRef,
  searchRef,
  canAddNight,
  addNight,
  sleepElsewhere,
  credit,
  forecastLoading,
  forecastFailed,
  retryForecast,
  heightsLoading,
  heightsFailed,
  retryHeights,
  openTown,
}: {
  shown: boolean;
  loading: boolean;
  failed: boolean;
  retryable: boolean;
  retry: () => void;
  summary: string;
  days: ListedDay[];
  oneDay: boolean;
  timed: boolean;
  /** Which parts of a row its line shows, chosen by the button by the list. */
  rowFields: ComponentProps<typeof RowFieldsMenu>;
  /** The Highlight checkboxes, null when the rows show no weather to colour. */
  highlights: {
    options: ReturnType<typeof highlightOptions>;
    toggle: (type: Highlight) => void;
  } | null;
  /** The hours driven each day, which each day's header sets. */
  drive: number[];
  changeDrive: (drive: number[]) => void;
  /** Sets when a day leaves, answering why a time was refused, if it was. */
  changeLeave: DayLeaveChange;
  timesIn: string;
  /** How the arrival times were worked out: without stops, or the hours driven each day. */
  drivingNote: string;
  /** Why a chosen night ends no day, one note each. */
  setAside: ReturnType<typeof setAsideNotes>;
  /** Chooses the night at the stop at an index, or drops the nights ending the day there. */
  toggleNight: (index: number) => void;
  removeNight: (night: TripNight) => void;
  /** Registers a stop's moon, by its row's id, so focus can move to it. */
  moonRef: (stop: string) => RefCallback<HTMLButtonElement>;
  searchRef: RefObject<HTMLInputElement | null>;
  canAddNight: boolean;
  addNight: (city: City) => void;
  /** Spends a stop's night in a town off the route instead; null without a route. */
  sleepElsewhere: SleepElsewhereActions | null;
  credit: (typeof TOWNS_CREDITS)[TownsSource] | null;
  forecastLoading: boolean;
  forecastFailed: boolean;
  retryForecast: () => void;
  /** The route's heights, for each stop's altitude and each day's highest point. */
  heightsLoading: boolean;
  heightsFailed: boolean;
  retryHeights: () => void;
  /** Opens the forecast of the stop at an index, focus going back to `opener` on close. */
  openTown: (index: number, opener: HTMLElement) => void;
}) {
  const t = useTranslations("trip");
  if (!shown) return null;
  return (
    <StopsSection label={t("stops")}>
      <StopsHeading>
        <StopsTitle>{t("stops")}</StopsTitle>
        <StopsSummary>{summary}</StopsSummary>
      </StopsHeading>
      <StopsTools>
        <RowFieldsMenu {...rowFields} />
        {highlights && <HighlightPicker options={highlights.options} toggle={highlights.toggle} />}
      </StopsTools>
      {loading && <ListSpinner label={t("findingTowns")} />}
      {failed && (
        <ListError message={t("townsFailed")}>
          {retryable && (
            <Button size="sm" variant="outline" onClick={retry}>
              {t("retry")}
            </Button>
          )}
        </ListError>
      )}
      {forecastLoading && <ListSpinner label={t("loadingForecast")} />}
      {forecastFailed && (
        <ListError message={t("forecastFailed")}>
          <Button size="sm" variant="outline" onClick={retryForecast}>
            {t("retry")}
          </Button>
        </ListError>
      )}
      {heightsLoading && <ListSpinner label={t("loadingHeights")} />}
      {heightsFailed && (
        <ListError message={t("heightsFailed")}>
          <Button size="sm" variant="outline" onClick={retryHeights}>
            {t("retry")}
          </Button>
        </ListError>
      )}
      {setAside[0] && (
        <NightNotes>
          {setAside.map((note) => (
            <NightNote key={note.key}>
              <NightNoteText>{note.text}</NightNoteText>
              <RemoveNightButton label={note.removeLabel} onClick={() => removeNight(note.night)}>
                {t("removeNightText")}
              </RemoveNightButton>
            </NightNote>
          ))}
        </NightNotes>
      )}
      <StopsDays single={oneDay}>
        {/* Day 1 keeps its key and place whether or not the trip has others, so its hours input
            keeps focus and what is typed as a write splits or joins the days. */}
        {days.map((day) => (
          <DaySection key={day.key} label={day.header.title}>
            <DayHeader slim={day.header.slim}>
              {day.header.title && <DayTitle>{day.header.title}</DayTitle>}
              {day.header.route && <DayRoute>{day.header.route}</DayRoute>}
              <DayFacts>
                <DayFact>{day.header.drive}</DayFact>
                {day.header.leave && <DayLeave field={day.header.leave} change={changeLeave} />}
                {day.header.times && <DayFact>{day.header.times}</DayFact>}
                {day.header.highest && <DayFact>{day.header.highest}</DayFact>}
                {day.header.longDay && <DayWarning>{day.header.longDay}</DayWarning>}
                <DayHours field={day.header.hours} drive={drive} change={changeDrive} />
              </DayFacts>
              {day.header.highlights && (
                <DayHighlight
                  label={day.header.highlights.text}
                  kinds={day.header.highlights.kinds}
                  until={day.header.highlights.until}
                />
              )}
            </DayHeader>
            <DayStrip
              strip={day.strip}
              missing={day.stripMissing}
              loading={day.stripLoading}
              watching={day.stripWatching}
            />
            <Stops label={day.label}>
              {day.rows.map((row) => (
                <StopRow
                  key={row.id}
                  row={row}
                  timed={timed}
                  openTown={openTown}
                  toggleNight={toggleNight}
                  moonRef={moonRef}
                  sleepElsewhere={sleepElsewhere}
                />
              ))}
            </Stops>
            {(day.night || day.removeNight) && (
              <DayFooter>
                {day.night && <DayNight>{day.night}</DayNight>}
                {day.removeNight && (
                  <RemoveNightButton label={day.removeNight.label} onClick={day.removeNight.remove}>
                    {t("removeNightText")}
                  </RemoveNightButton>
                )}
                {day.sleep && (
                  <SleepStay>
                    <SleepLead>{t("sleepLead")}</SleepLead>
                    <SleepLinks label={day.sleep.label}>
                      {day.sleep.links.map((link) => (
                        <SleepLink key={link.site} href={link.href} label={link.label}>
                          {link.text}
                        </SleepLink>
                      ))}
                    </SleepLinks>
                  </SleepStay>
                )}
              </DayFooter>
            )}
          </DaySection>
        ))}
      </StopsDays>
      {canAddNight && (
        <NightSearch>
          <CitySearch onPick={addNight} label={t("nightSearch")} choose inputRef={searchRef} />
        </NightSearch>
      )}
      {timed && <StopsNote>{timesIn}</StopsNote>}
      {timed && <StopsNote>{drivingNote}</StopsNote>}
      {credit && (
        <TownsCredit>
          {t.rich(credit.message, {
            link: (chunks) => <TownsSourceLink href={credit.href}>{chunks}</TownsSourceLink>,
          })}
        </TownsCredit>
      )}
    </StopsSection>
  );
}
