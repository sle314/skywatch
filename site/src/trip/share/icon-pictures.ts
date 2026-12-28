import type { LucideIcon } from "lucide-react";
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import type { PictureIcon, PictureItem, PictureLayout } from "@/trip/share/picture-layout.helpers";
import { HIGHLIGHT_LOOKS } from "@/weather/highlight-looks";
import { LOOKS } from "@/weather/weather-looks";

const pictures = new Map<LucideIcon, Map<string, Promise<HTMLImageElement>>>();

/** An icon's svg as the page draws it, rendered once off the page. */
function iconMarkup(icon: LucideIcon, colour: string, size: number) {
  const holder = document.createElement("div");
  const root = createRoot(holder);
  // An image has no colour for `currentColor` to inherit, so the colour goes in as is.
  flushSync(() => root.render(createElement(icon, { color: colour, size })));
  const svg = holder.querySelector("svg");
  // Unlike `outerHTML`, always writes the `xmlns` an svg loaded as an image needs.
  const markup = svg ? new XMLSerializer().serializeToString(svg) : "";
  root.unmount();
  return markup;
}

async function loadImage(markup: string) {
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
  await image.decode();
  return image;
}

/** An icon as an image a canvas can draw, in a colour and size; made once for each. */
export function iconPicture(icon: LucideIcon, colour: string, size: number) {
  const made = pictures.get(icon) ?? new Map<string, Promise<HTMLImageElement>>();
  pictures.set(icon, made);
  const key = `${colour}@${size}`;
  const known = made.get(key);
  if (known) return known;
  const picture = loadImage(iconMarkup(icon, colour, size));
  // A failed load is tried again next time rather than kept.
  picture.catch(() => made.delete(key));
  made.set(key, picture);
  return picture;
}

const lucideOf = (icon: PictureIcon) =>
  icon.set === "condition" ? LOOKS[icon.name].icon : HIGHLIGHT_LOOKS[icon.name].icon;

type IconItem = Extract<PictureItem, { type: "icon" }>;

/** Each icon a picture's layout draws, as an image, by its item. */
export async function layoutIcons(layout: PictureLayout) {
  const items = layout.items.filter((item): item is IconItem => item.type === "icon");
  const images = await Promise.all(
    items.map((item) => iconPicture(lucideOf(item.icon), item.colour, item.size)),
  );
  return new Map(items.map((item, index) => [item, images[index]] as const));
}
