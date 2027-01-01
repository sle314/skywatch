import { Fragment } from "react";
import { RefusedNote } from "@/shared/notes";
import { RefusedButton } from "@/shared/refused-button";
import { Button } from "@/shared/ui/button";
import { ColumnBody, EmptyColumn, OtherColumn } from "@/trip/comparison/trip-column";
import { ColumnsArea, ColumnsBar, ColumnsRow, Winners } from "@/trip/comparison/trip-columns.style";
import type { TripColumns as Columns } from "@/trip/comparison/use-trip-columns";

type Row = NonNullable<Columns["row"]>;

/** The compared trips side by side, under Find routes for every trip waiting, Stop comparing and
 * the line saying which trip is best and why. */
export function TripColumns({ label, stop, findAll, columns, winners }: Row) {
  return (
    <ColumnsArea>
      <ColumnsBar>
        {findAll && (
          <RefusedButton variant="default" refusedId={findAll.refusedId} onClick={findAll.run}>
            {findAll.text}
          </RefusedButton>
        )}
        <Button variant="outline" onClick={stop.run}>
          {stop.text}
        </Button>
      </ColumnsBar>
      {findAll?.refused && (
        <RefusedNote id={findAll.refused.id}>{findAll.refused.text}</RefusedNote>
      )}
      <Winners label={winners.label} starred={winners.starred}>
        {winners.text}
      </Winners>
      <ColumnsRow label={label}>
        {columns.map((column) => (
          <Fragment key={column.key}>
            {column.selected && <ColumnBody view={column.selected} headerId={column.headerId} />}
            {column.empty && <EmptyColumn headerId={column.headerId} {...column.empty} />}
            {column.other && <OtherColumn headerId={column.headerId} {...column.other} />}
          </Fragment>
        ))}
      </ColumnsRow>
    </ColumnsArea>
  );
}
