import {
  CloudFog,
  CloudRain,
  type LucideIcon,
  Snowflake,
  ThermometerSnowflake,
  ThermometerSun,
  Wind,
} from "lucide-react";
import type { ReactNode } from "react";
import { Checkbox } from "@/shared/ui/checkbox";
import { cn } from "@/shared/utils";
import type { Highlight } from "@/weather/highlights";
import { LOOKS } from "@/weather/weather-looks";

// The weather's own colours where a condition has one: the warning colour is kept for what was
// found along the way, not for the controls.
const ICONS: Record<Highlight, { icon: LucideIcon; color: string }> = {
  rain: { icon: CloudRain, color: LOOKS.rain.color },
  snow: { icon: Snowflake, color: LOOKS.snow.color },
  ice: { icon: ThermometerSnowflake, color: LOOKS.snow.color },
  wind: { icon: Wind, color: "text-muted-foreground" },
  fog: { icon: CloudFog, color: LOOKS.fog.color },
  heat: { icon: ThermometerSun, color: "text-orange-500" },
};

/** The checkboxes as one group, named by `legend`, wrapping on a narrow screen. Kept at least
 * 6rem wide, so where that won't fit beside the legend, as at a large font, they go under it. */
export function HighlightGroup({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 px-1">
      <legend className="float-left mr-3 py-0.5 text-xs font-medium text-muted-foreground">
        {legend}
      </legend>
      <div className="flex min-w-[min(6rem,100%)] flex-wrap items-center gap-x-4 gap-y-1.5">
        {children}
      </div>
    </fieldset>
  );
}

export function HighlightOption({
  type,
  checked,
  onChange,
  children,
}: {
  type: Highlight;
  checked: boolean;
  onChange: () => void;
  children: string;
}) {
  const { icon: Icon, color } = ICONS[type];
  return (
    <label className="flex items-center gap-1.5 text-xs">
      <Checkbox checked={checked} onCheckedChange={onChange} />
      <Icon aria-hidden="true" className={cn("size-3.5", color)} />
      {children}
    </label>
  );
}
