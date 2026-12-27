import { type DayStripView, STRIP } from "@/trip/days/day-strip.helpers";
import {
  StripBar,
  StripBlank,
  StripBlock,
  StripCaption,
  StripDrawing,
  StripFrame,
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
  watching,
}: {
  strip: DayStripView | null;
  missing: string | null;
  loading: boolean;
  /** Whether any weather is ticked to watch for, so every strip makes room for its icons. */
  watching: boolean;
}) {
  if (strip) {
    return (
      <StripBlock>
        <StripFrame watching={watching}>
          {strip.marks.map((mark) => (
            <StripMark
              key={mark.id}
              left={mark.left}
              width={mark.width}
              kinds={mark.kinds}
              fromRight={mark.fromRight}
            />
          ))}
          <StripDrawing>
            {strip.bars.map((bar) => (
              <StripBar
                key={bar.id}
                left={bar.left}
                width={bar.width}
                top={bar.top}
                height={bar.height}
                snow={bar.snow}
              />
            ))}
            <StripLine width={STRIP.width} height={STRIP.height} path={strip.path} />
          </StripDrawing>
        </StripFrame>
        <StripCaption>{strip.summary}</StripCaption>
      </StripBlock>
    );
  }
  if (missing) {
    return (
      <StripBlock>
        <StripBlank watching={watching} />
        <StripCaption>{missing}</StripCaption>
      </StripBlock>
    );
  }
  return loading ? <StripPlaceholder watching={watching} /> : null;
}
