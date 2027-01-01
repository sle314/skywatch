import { Fragment } from "react";
import { Button } from "@/shared/ui/button";
import { ColumnBody, EmptyColumn, OtherColumn } from "@/trip/comparison/trip-column";
import { ColumnsArea, ColumnsBar, ColumnsRow, Winners } from "@/trip/comparison/trip-columns.style";
import type { TripColumns as Columns } from "@/trip/comparison/use-trip-columns";

type Row = NonNullable<Columns["row"]>;

/** The compared trips side by side, under Find routes for every trip waiting, Stop comparing and
 * the line naming the best trip on each measure. */
export function TripColumns({ label, stop, findAll, columns, winners }: Row) {
  return (
    <ColumnsArea>
      <ColumnsBar>
        {findAll && <Button onClick={findAll.run}>{findAll.text}</Button>}
        <Button variant="outline" onClick={stop.run}>
          {stop.text}
        </Button>
      </ColumnsBar>
      {winners && <Winners label={winners.label}>{winners.text}</Winners>}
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
