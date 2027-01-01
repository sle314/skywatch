import { useTranslations } from "next-intl";
import { RefusedNote } from "@/shared/notes";
import { RefusedButton } from "@/shared/refused-button";
import { ColumnDayCell } from "@/trip/comparison/column-day";
import type { ColumnView } from "@/trip/comparison/trip-column.helpers";
import {
  BestOverall,
  ColumnActions,
  ColumnFrame,
  ColumnHeader,
  ColumnLabel,
  ColumnNote,
  ColumnNotes,
  ColumnVariant,
  NoteButton,
  NoteText,
  ShownAbove,
  SummaryBlank,
  SummaryCell,
} from "@/trip/comparison/trip-column.style";
import { useOtherColumn } from "@/trip/comparison/use-trip-column";

/** A compared trip: its header (Use this trip, Edit places & dates on every column but the one shown,
 * and Remove), what stands in for its summary while it has none, its notes, its summary lines
 * and its days. */
export function ColumnBody({ view, headerId }: { view: ColumnView; headerId: string }) {
  return (
    <ColumnFrame label={view.regionLabel} selected={view.selected} best={view.best}>
      <ColumnHeader id={headerId}>
        <ColumnLabel>{view.label}</ColumnLabel>
        {view.star && <BestOverall>{view.star}</BestOverall>}
        {view.shownAbove && <ShownAbove>{view.shownAbove}</ShownAbove>}
        {view.variant && <ColumnVariant>{view.variant}</ColumnVariant>}
        <ColumnActions>
          <RefusedButton variant="default" refusedId={view.use.refusedId} onClick={view.use.run}>
            {view.use.text}
          </RefusedButton>
          {view.select && (
            <RefusedButton refusedId={view.select.refusedId} onClick={view.select.run}>
              {view.select.text}
            </RefusedButton>
          )}
          <RefusedButton refusedId={view.remove.refusedId} onClick={view.remove.run}>
            {view.remove.text}
          </RefusedButton>
        </ColumnActions>
      </ColumnHeader>
      <ColumnNotes>
        {view.select?.refused && (
          <RefusedNote id={view.select.refused.id}>{view.select.refused.text}</RefusedNote>
        )}
        {view.remove.refused && (
          <RefusedNote id={view.remove.refused.id}>{view.remove.refused.text}</RefusedNote>
        )}
        {view.notes.map((note) => (
          <ColumnNote key={note.id} loading={note.loading}>
            <NoteText>{note.text}</NoteText>
            {note.action && <NoteButton onClick={note.action.run}>{note.action.text}</NoteButton>}
          </ColumnNote>
        ))}
      </ColumnNotes>
      {view.lines?.map((line) =>
        line.value ? (
          <SummaryCell key={line.key} label={line.label} value={line.value} best={line.best} />
        ) : (
          <SummaryBlank key={line.key} />
        ),
      )}
      {view.dayCells.map((cell) => (
        <ColumnDayCell key={cell.key} days={cell.days} edits={view.edits} />
      ))}
    </ColumnFrame>
  );
}

/** A compared trip other than the one shown, running its own plan. */
export function OtherColumn({
  headerId,
  ...column
}: Parameters<typeof useOtherColumn>[0] & { headerId: string }) {
  const t = useTranslations();
  const view = useOtherColumn(column, t);
  return <ColumnBody view={view} headerId={headerId} />;
}

/** The new trip's column, until places are chosen above. */
export function EmptyColumn({
  headerId,
  label,
  text,
  cancel,
}: {
  headerId: string;
  label: string;
  text: string;
  cancel: NonNullable<ColumnView["select"]>;
}) {
  return (
    <ColumnFrame label={label} selected best={false}>
      <ColumnHeader id={headerId}>
        <ColumnLabel>{label}</ColumnLabel>
        <RefusedButton refusedId={cancel.refusedId} onClick={cancel.run}>
          {cancel.text}
        </RefusedButton>
      </ColumnHeader>
      <ColumnNotes>
        <ColumnNote loading={false}>
          <NoteText>{text}</NoteText>
        </ColumnNote>
        {cancel.refused && (
          <ColumnNote loading={false}>
            <RefusedNote id={cancel.refused.id}>{cancel.refused.text}</RefusedNote>
          </ColumnNote>
        )}
      </ColumnNotes>
    </ColumnFrame>
  );
}
