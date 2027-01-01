import { useTranslations } from "next-intl";
import type { ComponentProps, RefCallback, RefObject } from "react";
import { RefusedNote } from "@/shared/notes";
import { SPACING_KM } from "@/trip/address/trip-url";
import { BreaksSetting, DriveDays } from "@/trip/days/drive-days";
import type { DepartureFieldView } from "@/trip/departure/use-departure-field";
import { PlaceField } from "@/trip/places/place-field";
import { ViaList } from "@/trip/places/via-list";
import { LoadRoute } from "@/trip/save-list/load-route";
import {
  DepartureHint,
  DepartureInput,
  DepartureToggle,
  EditButton,
  FindButton,
  FindPrompt,
  SettingLabel,
  SettingRow,
  SettingsActions,
  SettingsArea,
  SettingsDrive,
  SettingsOptions,
  SettingsPanel,
  SettingsPlaces,
  SettingsSummary,
  SettingsVias,
  SpacingSlider,
  SpacingValue,
  StartOverButton,
  SwapButton,
  TripSummaryLine,
} from "@/trip/settings/trip-settings.style";
import type { City } from "@/weather/types";

const FORM_ID = "trip-settings";
const DEPARTURE_ID = "trip-departure";
const DEPARTURE_HINT_ID = "trip-departure-hint";
const SPACING_LABEL = "trip-spacing-label";
const START_OVER_REFUSED_ID = "trip-start-over-refused";

interface Field {
  place: string | null;
  changeLabel: string;
  clearLabel: string;
  pick: (city: City) => void;
  clear: () => void;
}

/** The trip's places, its departure (or none), the hours driven each day and how far apart its
 * towns are; once its routes are found, folded into a line telling the trip (`summary`), which
 * Edit opens. */
export function TripSettingsForm({
  summary,
  summaryRef,
  open,
  toggle,
  toggleRef,
  formRef,
  onFormFocus,
  startRef,
  startClearRef,
  from,
  vias,
  to,
  swap,
  timed,
  changeTimed,
  depart,
  drive,
  spacing,
  spacingText,
  changeSpacing,
  commitSpacing,
  canFind,
  unsearched,
  find,
  canStartOver,
  startOverRefused,
  startOver,
}: {
  summary: string | null;
  summaryRef: RefCallback<HTMLElement>;
  open: boolean;
  toggle: () => void;
  toggleRef: RefObject<HTMLButtonElement | null>;
  formRef: RefObject<HTMLElement | null>;
  onFormFocus: () => void;
  startRef: RefObject<HTMLInputElement | null>;
  startClearRef: RefObject<HTMLButtonElement | null>;
  from: Field;
  vias: ComponentProps<typeof ViaList>;
  to: Field;
  swap: () => void;
  timed: boolean;
  changeTimed: (checked: boolean) => void;
  depart: DepartureFieldView;
  drive: ComponentProps<typeof DriveDays>;
  spacing: number;
  spacingText: string;
  changeSpacing: (value: number | readonly number[]) => void;
  commitSpacing: (value: number | readonly number[]) => void;
  canFind: boolean;
  /** The places differ from the route shown: search to see them. */
  unsearched: boolean;
  find: () => void;
  canStartOver: boolean;
  /** Why New trip is off, or null. */
  startOverRefused: string | null;
  startOver: () => void;
}) {
  const t = useTranslations("trip");
  return (
    <SettingsArea>
      {summary && (
        <SettingsSummary ref={summaryRef}>
          <TripSummaryLine>{summary}</TripSummaryLine>
          <EditButton ref={toggleRef} expanded={open} controls={FORM_ID} onClick={toggle}>
            {t("editTrip")}
          </EditButton>
        </SettingsSummary>
      )}
      <SettingsPanel
        ref={formRef}
        id={FORM_ID}
        label={t("settings")}
        hidden={!open}
        onFocus={onFormFocus}
      >
        <SettingsPlaces>
          <PlaceField
            label={t("start")}
            searchLabel={t("startSearch")}
            inputRef={startRef}
            clearRef={startClearRef}
            {...from}
          />
          <SwapButton label={t("swap")} onClick={swap} />
          <PlaceField label={t("end")} searchLabel={t("endSearch")} {...to} />
          <SettingsVias>
            <ViaList {...vias} />
          </SettingsVias>
        </SettingsPlaces>
        <FindPrompt
          message={unsearched ? t("findPrompt") : null}
          label={t("findPromptButton")}
          onFind={find}
        />
        <SettingsOptions>
          <SettingRow>
            <SettingLabel htmlFor={timed ? DEPARTURE_ID : undefined}>{t("departure")}</SettingLabel>
            <DepartureToggle checked={timed} onChange={changeTimed}>
              {t("timed")}
            </DepartureToggle>
            {timed && (
              <>
                <DepartureInput
                  id={DEPARTURE_ID}
                  value={depart.value}
                  min={depart.min}
                  max={depart.max}
                  hintId={DEPARTURE_HINT_ID}
                  onChange={depart.change}
                  onBlur={depart.leave}
                  {...depart.picker}
                />
                <DepartureHint id={DEPARTURE_HINT_ID}>{depart.hint}</DepartureHint>
              </>
            )}
          </SettingRow>
          <SettingRow>
            <SettingLabel id={SPACING_LABEL}>{t("spacing")}</SettingLabel>
            <SpacingSlider
              value={spacing}
              min={SPACING_KM.min}
              max={SPACING_KM.max}
              step={SPACING_KM.step}
              labelledBy={SPACING_LABEL}
              onChange={changeSpacing}
              onCommit={commitSpacing}
            />
            <SpacingValue>{spacingText}</SpacingValue>
          </SettingRow>
          <SettingsDrive>
            <DriveDays {...drive} />
            <BreaksSetting />
          </SettingsDrive>
          <SettingsActions>
            <FindButton disabled={!canFind} onClick={find}>
              {t("find")}
            </FindButton>
            <LoadRoute />
            {canStartOver && (
              <StartOverButton
                onClick={startOver}
                refusedId={startOverRefused && START_OVER_REFUSED_ID}
              >
                {t("newTrip")}
              </StartOverButton>
            )}
            {canStartOver && startOverRefused && (
              <RefusedNote id={START_OVER_REFUSED_ID}>{startOverRefused}</RefusedNote>
            )}
          </SettingsActions>
        </SettingsOptions>
      </SettingsPanel>
    </SettingsArea>
  );
}
