import { useTranslations } from "next-intl";
import { CheckGroup, CheckOption } from "@/shared/check-group";
import type { GraphDraw } from "@/trip/graph/route-graph.helpers";
import {
  AltitudeArea,
  AltitudeLine,
  AltitudePeak,
  Axis,
  AxisLabel,
  DayBreak,
  DayLabel,
  GraphCanvas,
  GraphCaption,
  GraphCell,
  GraphDetails,
  GraphDetailsToggle,
  GraphFigure,
  GraphFrame,
  GraphHeadCell,
  GraphMark,
  GraphPlaceCell,
  GraphRow,
  GraphScroll,
  GraphSummary,
  GraphTable,
  GraphTableScroll,
  GraphTitle,
  GridLine,
  NightBand,
  NightLabel,
  PanelTitle,
  RainBar,
  SnowKey,
  SnowKeyLabel,
  SnowPattern,
  TempDot,
  TempLine,
  TownLabel,
  TownTick,
} from "@/trip/graph/route-graph.style";
import { useRouteGraph } from "@/trip/graph/use-route-graph";

/** The weather and the road along the trip, on one time axis with the nights squeezed (or by
 * km, with the weather now, without a departure): the panels ticked (temperature, rain, the road's
 * altitude) one under another, summed up in the caption and listed in a table for those who can't
 * see them, the table always whole. */
export function RouteGraph({ draw }: { draw: GraphDraw }) {
  const t = useTranslations("trip");
  const tr = useTranslations();
  const { graph, measure, drawn, options, toggle } = useRouteGraph(draw, tr);
  if (!graph) return null;
  const { frame } = graph;
  return (
    <GraphFigure>
      <GraphCaption>
        <GraphTitle>{t("graph")}</GraphTitle>
        <GraphSummary>{graph.summary}</GraphSummary>
      </GraphCaption>
      <CheckGroup legend={t("graphPanels")}>
        {options.map((option) => (
          <CheckOption
            key={option.panel}
            checked={option.checked}
            onChange={() => toggle(option.panel)}
          >
            {option.label}
          </CheckOption>
        ))}
      </CheckGroup>
      {drawn && (
        <GraphScroll ref={measure} label={t("graph")}>
          <GraphCanvas>
            <GraphFrame width={frame.width} height={frame.height} label={graph.label}>
              <SnowPattern />
              {graph.nights.map((night) => (
                <NightBand
                  key={night.id}
                  x={night.x}
                  y={frame.bandY}
                  width={night.width}
                  height={frame.bandHeight}
                />
              ))}
              {graph.breaks.map((x) => (
                <DayBreak key={x} x={x} y1={frame.bandY} y2={frame.town.tickFrom} />
              ))}
              {graph.days.map((day) => (
                <DayLabel key={day.id} x={day.textX} y={frame.dayY}>
                  {day.label}
                </DayLabel>
              ))}
              {graph.nightLabels.map((label) => (
                <NightLabel key={label.id} x={label.textX} y={label.y} transform={label.transform}>
                  {label.name}
                </NightLabel>
              ))}
              {graph.temperature && (
                <>
                  <PanelTitle x={frame.left} y={graph.temperature.titleY}>
                    {t("graphTemperature")}
                  </PanelTitle>
                  {graph.temperature.ticks.map((tick) => (
                    <GridLine key={tick.value} x1={frame.left} x2={frame.right} y={tick.y} />
                  ))}
                  {graph.temperature.ticks.map((tick) => (
                    <AxisLabel key={tick.value} x={frame.tickX} y={tick.y}>
                      {tick.label}
                    </AxisLabel>
                  ))}
                  <Axis x1={frame.left} x2={frame.right} y={graph.temperature.bottom} />
                  <TempLine path={graph.temperature.path} />
                  {graph.temperature.dots.map((dot) => (
                    <TempDot key={dot.x} x={dot.x} y={dot.y} />
                  ))}
                </>
              )}
              {graph.rain && (
                <>
                  <PanelTitle x={frame.left} y={graph.rain.titleY}>
                    {t("graphRain")}
                  </PanelTitle>
                  {graph.rain.snow && graph.rain.snowKey && (
                    <>
                      <SnowKey x={graph.rain.snowKey.x} y={graph.rain.snowKey.y} />
                      <SnowKeyLabel x={graph.rain.snowKey.labelX} y={graph.rain.titleY}>
                        {t("graphSnow")}
                      </SnowKeyLabel>
                    </>
                  )}
                  {graph.rain.ticks.map((tick) => (
                    <GridLine key={tick.value} x1={frame.left} x2={frame.right} y={tick.y} />
                  ))}
                  {graph.rain.ticks.map((tick) => (
                    <AxisLabel key={tick.value} x={frame.tickX} y={tick.y}>
                      {tick.label}
                    </AxisLabel>
                  ))}
                  <Axis x1={frame.left} x2={frame.right} y={graph.rain.bottom} />
                  {graph.rain.bars.map((bar) => (
                    <RainBar
                      key={bar.id}
                      x={bar.x}
                      y={bar.y}
                      width={bar.width}
                      height={bar.height}
                      snow={bar.snow}
                    />
                  ))}
                </>
              )}
              {graph.altitude && (
                <>
                  <PanelTitle x={frame.left} y={graph.altitude.titleY}>
                    {t("graphAltitude")}
                  </PanelTitle>
                  {graph.altitude.ticks.map((tick) => (
                    <GridLine key={tick.value} x1={frame.left} x2={frame.right} y={tick.y} />
                  ))}
                  {graph.altitude.ticks.map((tick) => (
                    <AxisLabel key={tick.value} x={frame.tickX} y={tick.y}>
                      {tick.label}
                    </AxisLabel>
                  ))}
                  <AltitudeArea path={graph.altitude.area} />
                  <AltitudeLine path={graph.altitude.line} />
                  <Axis x1={frame.left} x2={frame.right} y={graph.altitude.bottom} />
                  {graph.altitude.peak && (
                    <AltitudePeak
                      x={graph.altitude.peak.x}
                      y={graph.altitude.peak.y}
                      labelX={graph.altitude.peak.labelX}
                      anchor={graph.altitude.peak.labelAnchor}
                    >
                      {graph.altitude.peak.label}
                    </AltitudePeak>
                  )}
                </>
              )}
              {graph.towns.map((town) => (
                <TownTick
                  key={town.id}
                  x={town.x}
                  y1={frame.town.tickFrom}
                  y2={frame.town.tickTo}
                />
              ))}
              {graph.towns.map((town) => (
                <TownLabel
                  key={town.id}
                  x={town.textX}
                  y={frame.town.nameY}
                  anchor={town.anchor}
                  strong
                >
                  {town.name}
                </TownLabel>
              ))}
              {graph.towns.map((town) => (
                <TownLabel key={town.id} x={town.textX} y={frame.town.timeY} anchor={town.anchor}>
                  {town.position}
                </TownLabel>
              ))}
            </GraphFrame>
            {graph.watched.map((mark) => (
              <GraphMark
                key={mark.id}
                left={mark.left}
                width={mark.width}
                top={mark.top}
                height={mark.height}
                kinds={mark.kinds}
                fromRight={mark.fromRight}
              />
            ))}
          </GraphCanvas>
        </GraphScroll>
      )}
      <GraphDetails>
        <GraphDetailsToggle>{t("graphTable")}</GraphDetailsToggle>
        <GraphTableScroll label={t("graphTableName")}>
          <GraphTable>
            <thead>
              <tr>
                <GraphHeadCell>{t("graphPlace")}</GraphHeadCell>
                <GraphHeadCell>{graph.positionHeading}</GraphHeadCell>
                <GraphHeadCell>{t("graphWeather")}</GraphHeadCell>
                <GraphHeadCell>{t("graphTemperature")}</GraphHeadCell>
                <GraphHeadCell>{t("graphRain")}</GraphHeadCell>
                <GraphHeadCell>{t("graphChance")}</GraphHeadCell>
              </tr>
            </thead>
            <tbody>
              {graph.rows.map((row) => (
                <GraphRow key={row.id}>
                  <GraphPlaceCell>{row.name}</GraphPlaceCell>
                  <GraphCell>{row.position}</GraphCell>
                  <GraphCell>{row.condition}</GraphCell>
                  <GraphCell>{row.temperature}</GraphCell>
                  <GraphCell>{row.rain}</GraphCell>
                  <GraphCell>{row.chance}</GraphCell>
                </GraphRow>
              ))}
            </tbody>
          </GraphTable>
        </GraphTableScroll>
      </GraphDetails>
    </GraphFigure>
  );
}
