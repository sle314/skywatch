import { type DayStripView, STRIP } from "@/trip/days/day-strip.helpers";
import {
  StripBar,
  StripBlank,
  StripBlock,
  StripCaption,
  StripDrawing,
  StripLine,
  StripMark,
  StripPlaceholder,
} from "@/trip/days/day-strip.style";

/** A day's rain and temperature at a glance under its heading, on the same scale as the other
 * days', with its figures in a line beneath; a placeholder while the forecast loads, and an empty
 * strip saying why (`missing`) for a day the forecast has nothing for. */
export function DayStrip({
  strip,
  missing,
  loading,
}: {
  strip: DayStripView | null;
  missing: string | null;
  loading: boolean;
}) {
  if (strip) {
    return (
      <StripBlock>
        <StripDrawing>
          {strip.marks.map((mark) => (
            <StripMark key={mark.id} left={mark.left} width={mark.width} />
          ))}
          {strip.bars.map((bar) => (
            <StripBar
              key={bar.id}
              left={bar.left}
              width={bar.width}
              top={bar.top}
              height={bar.height}
              snow={bar.snow}
              highlighted={bar.highlighted}
            />
          ))}
          <StripLine width={STRIP.width} height={STRIP.height} path={strip.path} />
        </StripDrawing>
        <StripCaption>{strip.summary}</StripCaption>
      </StripBlock>
    );
  }
  if (missing) {
    return (
      <StripBlock>
        <StripBlank />
        <StripCaption>{missing}</StripCaption>
      </StripBlock>
    );
  }
  return loading ? <StripPlaceholder /> : null;
}
