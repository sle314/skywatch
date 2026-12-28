import { STRIP } from "@/trip/days/day-strip.helpers";
import type { DayPicture } from "@/trip/share/day-picture.helpers";
import { BAND_HEX, KIND_HEX, PICTURE_HEX } from "@/trip/share/picture-colours";
import type { ConditionKind } from "@/weather/conditions";
import type { Highlight } from "@/weather/highlights";

export type PictureIcon =
  { set: "condition"; name: ConditionKind } | { set: "highlight"; name: Highlight };

type Weight = 400 | 500 | 600;

export type PictureItem =
  | {
      type: "rect";
      x: number;
      y: number;
      width: number;
      height: number;
      colour: string;
      radius: number;
    }
  | {
      type: "text";
      x: number;
      /** The baseline. */
      y: number;
      text: string;
      size: number;
      weight: Weight;
      colour: string;
      align: "left" | "right";
    }
  | { type: "icon"; x: number; y: number; size: number; icon: PictureIcon; colour: string }
  | {
      type: "path";
      x: number;
      y: number;
      scaleX: number;
      scaleY: number;
      path: string;
      colour: string;
      lineWidth: number;
    };

/** A text's width in canvas pixels, at a size and weight, in the picture's font. */
export type Measure = (text: string, font: { size: number; weight: Weight }) => number;

/** 540 CSS pixels drawn at twice that, whatever the screen, so the file is the same everywhere. */
const WIDTH = 1080;
const MARGIN = 32;
const PAD = 48;
const LEFT = MARGIN + PAD;
const RIGHT = WIDTH - MARGIN - PAD;
const STRIP_HEIGHT = 120;
const ROW_HEIGHT = 64;
const SUB_LINE = 40;
const ZONE_LINE = 32;
const TIME_SLOT = 96;
const ICON_SLOT = 52;
const TEMPERATURE_SLOT = 100;
const RAIN_SLOT = 130;
const GAP = 16;
/** Below this, a condition beside a long name is left out rather than cut to a stub. */
const LEAST_CONDITION = 60;
const ELLIPSIS = "…";
/** The gap between a row's name and its condition. */
const NAME_GAP = 14;
const ICON_SIZES = { condition: 36, dayHighlight: 28, rowHighlight: 24 } as const;

interface Font {
  size: number;
  weight: Weight;
  colour: string;
}

const FONTS = {
  title: { size: 28, weight: 600, colour: PICTURE_HEX.primary },
  route: { size: 44, weight: 600, colour: PICTURE_HEX.text },
  fact: { size: 26, weight: 400, colour: PICTURE_HEX.muted },
  dayHighlight: { size: 26, weight: 500, colour: PICTURE_HEX.highlight },
  heading: { size: 22, weight: 600, colour: PICTURE_HEX.muted },
  time: { size: 28, weight: 500, colour: PICTURE_HEX.text },
  name: { size: 30, weight: 500, colour: PICTURE_HEX.text },
  nightName: { size: 30, weight: 600, colour: PICTURE_HEX.text },
  condition: { size: 24, weight: 400, colour: PICTURE_HEX.muted },
  temperature: { size: 30, weight: 600, colour: PICTURE_HEX.text },
  rowHighlight: { size: 24, weight: 500, colour: PICTURE_HEX.highlight },
  small: { size: 22, weight: 400, colour: PICTURE_HEX.muted },
} as const satisfies Record<string, Font>;

/** Each box, text and drawing of a day's picture in canvas pixels, top to bottom, the picture as
 * tall as its rows need; `made` says when it was drawn. */
export function pictureLayout(picture: DayPicture, made: string, measure: Measure) {
  const items: PictureItem[] = [];
  let y = MARGIN + PAD;

  const fitted = (text: string, width: number, font: { size: number; weight: Weight }) => {
    if (measure(text, font) <= width) return text;
    // By code point, so an emoji or a rare character is never split into half a pair.
    const characters = Array.from(text);
    let count = characters.length;
    const cut = () => characters.slice(0, count).join("");
    while (count > 0 && measure(cut() + ELLIPSIS, font) > width) count--;
    return cut().trimEnd() + ELLIPSIS;
  };
  const baseline = (height: number, size: number) => y + height / 2 + size * 0.36;
  const text = (
    content: string,
    x: number,
    height: number,
    font: Font & { align?: "left" | "right" },
  ) => {
    items.push({
      type: "text",
      x,
      y: baseline(height, font.size),
      text: content,
      size: font.size,
      weight: font.weight,
      colour: font.colour,
      align: font.align ?? "left",
    });
  };
  const line = (content: string, height: number, font: Font) => {
    text(fitted(content, RIGHT - LEFT, font), LEFT, height, font);
    y += height;
  };
  const icons = (kinds: readonly Highlight[], height: number, size: number) => {
    let x = LEFT;
    for (const name of kinds) {
      const icon: PictureIcon = { set: "highlight", name };
      items.push({
        type: "icon",
        x,
        y: y + (height - size) / 2,
        size,
        icon,
        colour: PICTURE_HEX.highlight,
      });
      x += size + 8;
    }
    return x + (kinds.length > 0 ? 4 : 0);
  };
  const rule = () => {
    items.push({
      type: "rect",
      x: LEFT,
      y,
      width: RIGHT - LEFT,
      height: 2,
      colour: PICTURE_HEX.border,
      radius: 0,
    });
  };

  line(picture.title, 40, FONTS.title);
  line(picture.route, 60, FONTS.route);
  line(picture.facts, 40, FONTS.fact);
  if (picture.highlights) {
    const font = FONTS.dayHighlight;
    const x = icons(picture.highlights.kinds, 44, ICON_SIZES.dayHighlight);
    text(fitted(picture.highlights.text, RIGHT - x, font), x, 44, font);
    y += 44;
  }
  if (picture.strip) {
    y += GAP;
    line(picture.strip.summary, 40, FONTS.fact);
    const across = (RIGHT - LEFT) / 100;
    const down = STRIP_HEIGHT / 100;
    for (const mark of picture.strip.marks) {
      items.push({
        type: "rect",
        x: LEFT + mark.left * across,
        y,
        width: mark.width * across,
        height: STRIP_HEIGHT,
        colour: `${PICTURE_HEX.highlight}26`,
        radius: 6,
      });
    }
    for (const bar of picture.strip.bars) {
      items.push({
        type: "rect",
        x: LEFT + bar.left * across,
        y: y + bar.top * down,
        width: bar.width * across,
        height: bar.height * down,
        colour: bar.snow ? `${PICTURE_HEX.rain}80` : PICTURE_HEX.rain,
        radius: 0,
      });
    }
    items.push({
      type: "path",
      x: LEFT,
      y,
      scaleX: (RIGHT - LEFT) / STRIP.width,
      scaleY: STRIP_HEIGHT / STRIP.height,
      path: picture.strip.path,
      colour: PICTURE_HEX.temperature,
      lineWidth: 4,
    });
    y += STRIP_HEIGHT;
  }
  y += GAP;

  const nameX = LEFT + TIME_SLOT + ICON_SLOT;
  const nameRight = RIGHT - RAIN_SLOT - TEMPERATURE_SLOT - GAP;
  for (const row of picture.rows) {
    rule();
    if (row.heading) {
      y += 8;
      line(row.heading, SUB_LINE, FONTS.heading);
    }
    const top = y;
    text(row.time, LEFT, ROW_HEIGHT, FONTS.time);
    const nameFont = row.night ? FONTS.nightName : FONTS.name;
    const { weather } = row;
    if (weather) {
      const size = ICON_SIZES.condition;
      items.push({
        type: "icon",
        x: LEFT + TIME_SLOT,
        y: y + (ROW_HEIGHT - size) / 2,
        size,
        icon: { set: "condition", name: weather.kind },
        colour: KIND_HEX[weather.kind],
      });
      const name = fitted(row.name, nameRight - nameX, nameFont);
      text(name, nameX, ROW_HEIGHT, nameFont);
      const conditionX = nameX + measure(name, nameFont) + NAME_GAP;
      const conditionFont = FONTS.condition;
      if (nameRight - conditionX >= LEAST_CONDITION) {
        text(
          fitted(weather.condition, nameRight - conditionX, conditionFont),
          conditionX,
          ROW_HEIGHT,
          conditionFont,
        );
      }
      text(weather.temperature.text, RIGHT - RAIN_SLOT, ROW_HEIGHT, {
        ...FONTS.temperature,
        colour: BAND_HEX[weather.temperature.band] ?? FONTS.temperature.colour,
        align: "right",
      });
      if (weather.rain) {
        text(weather.rain, RIGHT, ROW_HEIGHT, {
          ...FONTS.fact,
          colour: weather.wet ? PICTURE_HEX.rain : FONTS.fact.colour,
          align: "right",
        });
      }
    } else {
      const noteFont = FONTS.condition;
      const note = row.note ?? "";
      const noteWidth = note ? measure(note, noteFont) + GAP : 0;
      text(fitted(row.name, RIGHT - noteWidth - nameX, nameFont), nameX, ROW_HEIGHT, nameFont);
      if (note) text(note, RIGHT, ROW_HEIGHT, { ...noteFont, align: "right" });
    }
    y += ROW_HEIGHT;
    if (row.zone) {
      line(row.zone, ZONE_LINE, FONTS.small);
    }
    if (row.highlight) {
      const font = FONTS.rowHighlight;
      const x = icons(row.highlight.types, SUB_LINE, ICON_SIZES.rowHighlight);
      text(fitted(row.highlight.text, RIGHT - x, font), x, SUB_LINE, font);
      y += SUB_LINE + 8;
      items.push({
        type: "rect",
        x: MARGIN,
        y: top,
        width: 8,
        height: y - top,
        colour: PICTURE_HEX.highlight,
        radius: 0,
      });
    }
  }
  if (picture.more) {
    rule();
    line(picture.more, 52, FONTS.fact);
  }
  y += GAP;
  rule();
  y += GAP;
  for (const credit of [...picture.credits, made]) {
    line(credit, 34, FONTS.small);
  }
  const height = y + PAD + MARGIN;
  const frame: PictureItem[] = [
    { type: "rect", x: 0, y: 0, width: WIDTH, height, colour: PICTURE_HEX.background, radius: 0 },
    {
      type: "rect",
      x: MARGIN,
      y: MARGIN,
      width: WIDTH - 2 * MARGIN,
      height: height - 2 * MARGIN,
      colour: PICTURE_HEX.card,
      radius: 32,
    },
  ];
  return { width: WIDTH, height, items: [...frame, ...items] };
}

export type PictureLayout = ReturnType<typeof pictureLayout>;
