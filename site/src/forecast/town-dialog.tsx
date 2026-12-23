"use client";

import { useTranslations } from "next-intl";
import { CityView } from "@/forecast/city-view";
import type { HeldOpening } from "@/forecast/town-dialog.helpers";
import {
  TownDialogClose,
  TownDialogDescription,
  TownDialogHeader,
  TownDialogHeading,
  TownDialogLine,
  TownDialogNote,
  TownDialogPopup,
  TownDialogTitle,
} from "@/forecast/town-dialog.style";
import { useTownDialog, useTownDialogBody } from "@/forecast/use-town-dialog";
import { Dialog } from "@/shared/ui/dialog";

/** A town's own forecast, the Single city view, over the page. Always rendered, so opening
 * animates; `town` is the last opening, kept while it closes. */
export function TownDialog({
  town,
  open,
  onClose,
  onClosed,
}: {
  town: HeldOpening | null;
  open: boolean;
  onClose: () => void;
  onClosed: () => void;
}) {
  const dialog = useTownDialog(town, onClose, onClosed);
  return (
    <Dialog
      open={open}
      onOpenChange={dialog.changeOpen}
      onOpenChangeComplete={dialog.changeComplete}
    >
      <TownDialogPopup finalFocus={dialog.finalFocus}>
        {town && <TownDialogBody key={town.key} town={town} />}
      </TownDialogPopup>
    </Dialog>
  );
}

function TownDialogBody({ town }: { town: HeldOpening }) {
  const t = useTranslations();
  const view = useTownDialogBody(town, t);
  return (
    <>
      <TownDialogHeader>
        <TownDialogHeading>
          <TownDialogTitle>{view.title}</TownDialogTitle>
          <TownDialogDescription>
            {view.country && <TownDialogLine>{view.country}</TownDialogLine>}
            {view.lines.map((line) => (
              <TownDialogLine key={line}>{line}</TownDialogLine>
            ))}
            {view.hoursNote && <TownDialogNote>{view.hoursNote}</TownDialogNote>}
          </TownDialogDescription>
        </TownDialogHeading>
        <TownDialogClose label={t("town.close")} />
      </TownDialogHeader>
      <CityView
        city={town.place}
        days={view.days}
        date={view.date}
        onSelectDate={view.selectDate}
        marks={view.marks}
        forecast={view.forecast}
      />
    </>
  );
}
