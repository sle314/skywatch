import { type DayStripView, STRIP } from "@/trip/days/day-strip.helpers";
import {
  StripBar,
  StripBlock,
  StripCaption,
  StripDrawing,
  StripFrame,
  StripLine,
  StripMark,
  StripPanel,
  StripPlaceholder,
  StripTick,
  StripTimes,
  StripToggle,
} from "@/trip/days/day-strip.style";
import { useDayStrip } from "@/trip/days/use-day-strip";

/** A day's rain and temperature under its heading: its figures in a line that opens the drawing,
 * on the same scale as the other days'; a placeholder while the forecast loads, and why
 * (`missing`) for a day the forecast has nothing for. */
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
  const { open, toggle, panelId } = useDayStrip();
  if (strip) {
    return (
      <StripBlock>
        <StripToggle open={open} controls={panelId} onClick={toggle}>
          {strip.summary}
        </StripToggle>
        <StripPanel id={panelId} open={open}>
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
              {strip.axes?.ticks.map((tick) => (
                <StripTick key={tick.id} side={tick.side} top={tick.top}>
                  {tick.text}
                </StripTick>
              ))}
            </StripDrawing>
          </StripFrame>
          {strip.axes && <StripTimes from={strip.axes.from} to={strip.axes.to} />}
        </StripPanel>
      </StripBlock>
    );
  }
  if (missing) {
    return (
      <StripBlock>
        <StripCaption>{missing}</StripCaption>
      </StripBlock>
    );
  }
  return loading ? <StripPlaceholder /> : null;
}
