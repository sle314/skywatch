"use client";

import { useTranslations } from "next-intl";
import { DialogCloseButton } from "@/shared/dialog-close-button";
import { Note, StatusMessage } from "@/shared/notes";
import { Dialog, DialogDescription, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import {
  AllSavedLink,
  LoadingRoutes,
  LoadRouteDialog,
  LoadRouteTrigger,
  RouteChoice,
  RouteChoiceName,
  RouteChoiceSummary,
  RouteChoices,
} from "@/trip/save-list/load-route.style";
import { useLoadRoute } from "@/trip/save-list/use-load-route";

/** Opens a saved route in the route view, in place of the trip being planned; `small` among the
 * tools beside the routes. */
export function LoadRoute({ small = false }: { small?: boolean }) {
  const t = useTranslations();
  const load = useLoadRoute(t);
  return (
    <Dialog open={load.open} onOpenChange={load.openChange}>
      <LoadRouteTrigger small={small}>{t("trip.loadRoute")}</LoadRouteTrigger>
      <LoadRouteDialog>
        <DialogHeader>
          <DialogTitle>{t("trip.loadRouteTitle")}</DialogTitle>
          <DialogDescription>{t("trip.loadRouteDescription")}</DialogDescription>
        </DialogHeader>
        <DialogCloseButton label={t("savedLists.close")} />
        {load.loading && <LoadingRoutes label={t("savedLists.loading")} />}
        {load.failure && <StatusMessage failed>{load.failure}</StatusMessage>}
        {load.empty && <Note>{t("trip.loadRouteEmpty")}</Note>}
        {load.hasRoutes && (
          <RouteChoices>
            {load.routes.map((route) => (
              <RouteChoice
                key={route.list.id}
                label={route.label}
                onClick={() => load.load(route.list)}
              >
                <RouteChoiceName>{route.list.name}</RouteChoiceName>
                <RouteChoiceSummary>{route.summary}</RouteChoiceSummary>
              </RouteChoice>
            ))}
          </RouteChoices>
        )}
        <AllSavedLink onClick={() => load.openChange(false)}>{t("trip.loadRouteAll")}</AllSavedLink>
      </LoadRouteDialog>
    </Dialog>
  );
}
