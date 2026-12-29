import { layoutIcons } from "@/trip/share/icon-pictures";
import type { Measure, PictureLayout } from "@/trip/share/picture-layout.helpers";

/** The page's font family, once its weights the picture uses are loaded, so names are measured
 * in it rather than in the fallback. A weight that fails to load is drawn in the fallback rather
 * than failing the picture. */
export async function pictureFont() {
  const family = getComputedStyle(document.body).fontFamily;
  await Promise.allSettled([
    document.fonts.load(`400 32px ${family}`),
    document.fonts.load(`500 32px ${family}`),
    document.fonts.load(`600 32px ${family}`),
  ]);
  return family;
}

export function pictureCanvas() {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas_unavailable");
  return { canvas, context };
}

export const measureWith =
  (context: CanvasRenderingContext2D, family: string): Measure =>
  (text, { size, weight }) => {
    context.font = `${weight} ${size}px ${family}`;
    return context.measureText(text).width;
  };

/** Draws a laid-out picture and encodes it as a PNG. */
export async function drawDayPicture(
  { canvas, context }: ReturnType<typeof pictureCanvas>,
  layout: PictureLayout,
  family: string,
) {
  const icons = await layoutIcons(layout);
  canvas.width = layout.width;
  canvas.height = layout.height;
  context.textBaseline = "alphabetic";
  context.lineJoin = "round";
  context.lineCap = "round";
  for (const item of layout.items) {
    if (item.type === "rect") {
      context.fillStyle = item.colour;
      context.beginPath();
      // Safari before 16 has no `roundRect`: square corners there rather than no picture.
      if (typeof context.roundRect === "function") {
        context.roundRect(item.x, item.y, item.width, item.height, item.radius);
      } else {
        context.rect(item.x, item.y, item.width, item.height);
      }
      context.fill();
    } else if (item.type === "text") {
      context.font = `${item.weight} ${item.size}px ${family}`;
      context.fillStyle = item.colour;
      context.textAlign = item.align;
      context.fillText(item.text, item.x, item.y);
    } else if (item.type === "icon") {
      const image = icons.get(item);
      if (image) context.drawImage(image, item.x, item.y, item.size, item.size);
    } else {
      // Scaled through the path, not the context, so the line keeps its width both ways.
      const path = new Path2D();
      path.addPath(
        new Path2D(item.path),
        new DOMMatrix().translate(item.x, item.y).scale(item.scaleX, item.scaleY),
      );
      context.strokeStyle = item.colour;
      context.lineWidth = item.lineWidth;
      context.stroke(path);
    }
  }
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("picture_encoding_failed"))),
      "image/png",
    );
  });
}
