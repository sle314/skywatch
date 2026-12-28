import { useTranslations } from "next-intl";
import type { ComponentProps, RefCallback, RefObject } from "react";
import { CitySearch } from "@/cities/city-search";
import type { TownsSource } from "@/routing/types";
import type { TripNight } from "@/trip/address/trip-url";
import { DayHours } from "@/trip/days/day-hours";
import { DayLeave } from "@/trip/days/day-leave";
import { DayStrip } from "@/trip/days/day-strip";
import type { DayStripView } from "@/trip/days/day-strip.helpers";
import type { setAsideNotes, TripDay } from "@/trip/days/trip-days.helpers";
import type { DayLeaveChange } from "@/trip/days/use-day-leave";
import type { SleepElsewhereActions } from "@/trip/nights/use-sleep-elsewhere";
import type { DayPicture } from "@/trip/share/day-picture.helpers";
import { ShareDayButton } from "@/trip/share/share-day";
import { DepartDate } from "@/trip/stops/depart-date";
import { RowFieldsMenu } from "@/trip/stops/row-fields-menu";
import type { ListedRow } from "@/trip/stops/stop-list.helpers";
import {
  DayFact,
  DayFacts,
  DayFactsEnd,
  DayFooter,
  DayHeader,
  DayHighlight,
  DayNight,
  DayRoute,
  DaySection,
  DayTitle,
  DayTitleActions,
  DayTitleRow,
  DayWarning,
  JoinDayButton,
  JoinDayRefused,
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
import type { OpenTown, TownAt } from "@/trip/stops/stop-rows.helpers";
import type { DepartDateField } from "@/trip/stops/use-depart-date";
import type { TOWNS_CREDITS } from "@/trip/trip-text";
import type { City } from "@/weather/types";

type JoinBack = NonNullable<TripDay["header"]["joinBack"]>;

/** A day of the trip, its foot's Remove ready to drop the night it ends at, and its header's
 * join ready to join it to the day before. */
type ListedDay = Omit<TripDay, "removeNight" | "rows" | "header"> & {
  header: Omit<TripDay["header"], "joinBack"> & {
    joinBack: (JoinBack & { join: () => void }) | null;
  };
  rows: ListedRow[];
  removeNight: (NonNullable<TripDay["removeNight"]> & { remove: () => void }) | null;
  /** The day's rain and temperature, null without one; `stripLoading` while its forecast loads,
   * `stripMissing` saying why the forecast in has none for it, `stripWatching` when weather is
   * ticked to watch for. */
  strip: DayStripView | null;
  stripMissing: string | null;
  stripLoading: boolean;
  stripWatching: boolean;
  /** What the day's Share button draws; null while it has no weather to show. */
  picture: DayPicture | null;
};

/** The places along the chosen route, a section per day of driving, each with its arrival time
 * and the weather then, or the places alone for a trip without a departure. */
export function StopList({
  summary,
  days,
  oneDay,
  timed,
  rowFields,
  drive,
  changeDrive,
  hoursRef,
  changeLeave,
  departDate,
  timesIn,
  drivingNote,
  setAside,
  toggleNight,
  moveBack,
  removeNight,
  moonRef,
  searchRef,
  canAddNight,
  addNight,
  sleepElsewhere,
  credit,
  townAt,
  openTown,
}: {
  summary: string;
  days: ListedDay[];
  oneDay: boolean;
  timed: boolean;
  /** Which parts of a row its line shows, chosen by the button by the list. */
  rowFields: ComponentProps<typeof RowFieldsMenu>;
  /** The hours driven each day, which each day's header sets. */
  drive: number[];
  changeDrive: (drive: number[]) => void;
  /** Registers a day's hours input, by its day, so focus can move to it. */
  hoursRef: (day: number) => RefCallback<HTMLInputElement>;
  /** Sets when a day leaves, answering why a time was refused, if it was. */
  changeLeave: DayLeaveChange;
  /** Null without a departure. */
  departDate: DepartDateField | null;
  timesIn: string;
  /** How the arrival times were worked out: without stops, or the hours driven each day. */
  drivingNote: string;
  /** Why a chosen night ends no day, one note each. */
  setAside: ReturnType<typeof setAsideNotes>;
  /** Chooses the night at the stop at an index, or drops the nights ending the day there. */
  toggleNight: (index: number) => void;
  /** Moves the stop at an index, and the stops before it in its day, into the day before. */
  moveBack: (index: number) => void;
  removeNight: (night: TripNight) => void;
  /** Registers a stop's moon, by its row's id, so focus can move to it. */
  moonRef: (stop: string) => RefCallback<HTMLButtonElement>;
  searchRef: RefObject<HTMLInputElement | null>;
  canAddNight: boolean;
  addNight: (city: City) => void;
  /** Spends a stop's night in a town off the route instead; null without a route. */
  sleepElsewhere: SleepElsewhereActions | null;
  credit: (typeof TOWNS_CREDITS)[TownsSource] | null;
  townAt: TownAt;
  openTown: OpenTown;
}) {
  const t = useTranslations("trip");
  return (
    <StopsSection label={t("stops")}>
      <StopsHeading>
        <StopsTitle>{t("stops")}</StopsTitle>
        <StopsSummary>{summary}</StopsSummary>
      </StopsHeading>
      <StopsTools>
        {departDate && <DepartDate field={departDate} />}
        <RowFieldsMenu {...rowFields} />
      </StopsTools>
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
              {day.header.title && (
                <DayTitleRow>
                  <DayTitle>{day.header.title}</DayTitle>
                  <DayTitleActions>
                    {day.header.joinBack && (
                      <JoinDayButton
                        label={day.header.joinBack.label}
                        refusedId={day.header.joinBack.refused?.id ?? null}
                        onClick={day.header.joinBack.join}
                      >
                        {day.header.joinBack.text}
                      </JoinDayButton>
                    )}
                    {day.picture && <ShareDayButton picture={day.picture} />}
                  </DayTitleActions>
                </DayTitleRow>
              )}
              {day.header.joinBack?.refused && (
                <JoinDayRefused id={day.header.joinBack.refused.id}>
                  {day.header.joinBack.refused.text}
                </JoinDayRefused>
              )}
              {day.header.route && <DayRoute>{day.header.route}</DayRoute>}
              <DayFacts>
                <DayHours
                  field={day.header.hours}
                  drive={drive}
                  change={changeDrive}
                  inputRef={hoursRef(day.header.hours.day)}
                />
                {day.header.leave && <DayLeave field={day.header.leave} change={changeLeave} />}
                {day.header.times && <DayFact>{day.header.times}</DayFact>}
                {day.header.slim && day.picture && (
                  <DayFactsEnd>
                    <ShareDayButton picture={day.picture} />
                  </DayFactsEnd>
                )}
              </DayFacts>
              <DayFact>{day.header.drive}</DayFact>
              {day.header.longDay && <DayWarning>{day.header.longDay}</DayWarning>}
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
                  townAt={townAt}
                  openTown={openTown}
                  toggleNight={toggleNight}
                  moveBack={moveBack}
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
