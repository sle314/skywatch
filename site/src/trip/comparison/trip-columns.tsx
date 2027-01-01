import { Fragment } from "react";
import { Button } from "@/shared/ui/button";
import { ColumnBody, EmptyColumn, OtherColumn } from "@/trip/comparison/trip-column";
import { ColumnsArea, ColumnsBar, ColumnsRow } from "@/trip/comparison/trip-columns.style";
import type { TripColumns as Columns } from "@/trip/comparison/use-trip-columns";

type Row = NonNullable<Columns["row"]>;

/** The compared trips side by side, under Find routes for every trip waiting and Stop comparing. */
export function TripColumns({ label, stop, findAll, columns }: Row) {
  return (
    <ColumnsArea>
      <ColumnsBar>
        {findAll && <Button onClick={findAll.run}>{findAll.text}</Button>}
        <Button variant="outline" onClick={stop.run}>
          {stop.text}
        </Button>
      </ColumnsBar>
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
