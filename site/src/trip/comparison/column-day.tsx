import { useTranslations } from "next-intl";
import {
  CompactCondition,
  CompactNote,
  CompactPlace,
  CompactRain,
  CompactRow,
  CompactTime,
  CompactWeather,
  DayBlock,
  DayCell,
  StopsDisclosure,
} from "@/trip/comparison/column-day.style";
import type { ColumnEdits } from "@/trip/comparison/column-edits.helpers";
import type { ColumnDay as Day } from "@/trip/comparison/trip-column.helpers";
import { DayHeading } from "@/trip/days/day-heading";
import { DayStrip } from "@/trip/days/day-strip";
import { NightButton } from "@/trip/nights/night-button";
import { ConditionIcon, FoundHighlight, Temperature } from "@/weather/weather-marks";

/** A row of the grid the columns share, holding one day, or in the last row every day left. */
export function ColumnDayCell({ days, edits }: { days: Day[]; edits: ColumnEdits | null }) {
  return (
    <DayCell>
      {days.map((day) => (
        <ColumnDay key={day.key} day={day} edits={edits} />
      ))}
    </DayCell>
  );
}

/** A day of a compared trip: its heading under the column's, with its hours and leaving time,
 * its strip, and its stops in a disclosure, one short line each with its night button. Read only
 * without `edits`. */
function ColumnDay({ day, edits }: { day: Day; edits: ColumnEdits | null }) {
  return (
    <DayBlock>
      <DayHeading
        header={day.header}
        hours={edits?.hours}
        changeLeave={edits?.changeLeave}
        join={null}
        level={4}
      />
      <DayStrip
        strip={day.strip}
        missing={day.stripMissing}
        loading={day.stripLoading}
        watching={day.stripWatching}
      />
      <StopsDisclosure summary={day.label}>
        {day.rows.map((row) => (
          <CompactStopRow key={row.id} row={row} toggleNight={edits?.toggleNight ?? null} />
        ))}
      </StopsDisclosure>
    </DayBlock>
  );
}

/** A stop in a compared day: its time and town, and the weather then at a glance. */
function CompactStopRow({
  row,
  toggleNight,
}: {
  row: Day["rows"][number];
  toggleNight: ((index: number) => void) | null;
}) {
  const t = useTranslations("trip");
  return (
    <CompactRow>
      {row.time && <CompactTime>{row.time}</CompactTime>}
      <CompactPlace>{row.name}</CompactPlace>
      {row.night && toggleNight && (
        <NightButton
          label={row.night.label}
          pressed={row.night.pressed}
          disabled={row.night.disabled}
          onClick={() => toggleNight(row.index)}
        >
          {row.night.text}
        </NightButton>
      )}
      {row.weather && (
        <CompactWeather>
          <ConditionIcon kind={row.weather.kind} />
          <CompactCondition>{row.weather.condition}</CompactCondition>
          <Temperature band={row.weather.temperature.band} size="sm">
            {row.weather.temperature.text}
          </Temperature>
          {row.weather.rain && <CompactRain>{row.weather.rain}</CompactRain>}
        </CompactWeather>
      )}
      {row.highlight && (
        <FoundHighlight lead={t("highlightLead")} types={row.highlight.types} iconsOnly>
          {row.highlight.text}
        </FoundHighlight>
      )}
      {row.note && <CompactNote>{row.note}</CompactNote>}
    </CompactRow>
  );
}
