import { useTranslations } from "next-intl";
import type { ChangeEvent, ComponentProps } from "react";
import { DriveDays } from "@/trip/drive-days";
import { PlaceField } from "@/trip/place-field";
import {
  DepartureInput,
  DepartureToggle,
  FindButton,
  SettingLabel,
  SettingRow,
  SettingsActions,
  SettingsDrive,
  SettingsOptions,
  SettingsPanel,
  SettingsPlaces,
  SpacingSlider,
  SpacingValue,
  StartOverButton,
  SwapButton,
} from "@/trip/trip-settings.style";
import { SPACING_KM } from "@/trip/trip-url";
import type { City } from "@/weather/types";

const DEPARTURE_ID = "trip-departure";
const SPACING_LABEL = "trip-spacing-label";

interface Field {
  place: string | null;
  clearLabel: string;
  pick: (city: City) => void;
  clear: () => void;
}

/** The trip's places, its departure (or none), the hours driven each day and how far apart its
 * towns are. */
export function TripSettingsForm({
  from,
  via,
  to,
  swap,
  timed,
  changeTimed,
  depart,
  changeDepart,
  endDepart,
  drive,
  spacing,
  spacingText,
  changeSpacing,
  commitSpacing,
  canFind,
  find,
  canStartOver,
  startOver,
}: {
  from: Field;
  via: Field;
  to: Field;
  swap: () => void;
  timed: boolean;
  changeTimed: (checked: boolean) => void;
  depart: string;
  changeDepart: (event: ChangeEvent<HTMLInputElement>) => void;
  endDepart: () => void;
  drive: ComponentProps<typeof DriveDays>;
  spacing: number;
  spacingText: string;
  changeSpacing: (value: number | readonly number[]) => void;
  commitSpacing: (value: number | readonly number[]) => void;
  canFind: boolean;
  find: () => void;
  canStartOver: boolean;
  startOver: () => void;
}) {
  const t = useTranslations("trip");
  return (
    <SettingsPanel label={t("settings")}>
      <SettingsPlaces>
        <PlaceField label={t("start")} searchLabel={t("startSearch")} {...from} />
        <SwapButton label={t("swap")} onClick={swap} />
        <PlaceField label={t("end")} searchLabel={t("endSearch")} {...to} />
        <PlaceField label={t("via")} searchLabel={t("viaSearch")} {...via} />
      </SettingsPlaces>
      <SettingsOptions>
        <SettingRow>
          <SettingLabel htmlFor={timed ? DEPARTURE_ID : undefined}>{t("departure")}</SettingLabel>
          <DepartureToggle checked={timed} onChange={changeTimed}>
            {t("timed")}
          </DepartureToggle>
          {timed && (
            <DepartureInput
              id={DEPARTURE_ID}
              value={depart}
              onChange={changeDepart}
              onBlur={endDepart}
            />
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
        </SettingsDrive>
        <SettingsActions>
          <FindButton disabled={!canFind} onClick={find}>
            {t("find")}
          </FindButton>
          {canStartOver && <StartOverButton onClick={startOver}>{t("newTrip")}</StartOverButton>}
        </SettingsActions>
      </SettingsOptions>
    </SettingsPanel>
  );
}
