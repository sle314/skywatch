import { useTranslations } from "next-intl";
import { GRAPH_LAYOUT as LAYOUT, type RouteGraphView } from "@/trip/graph/route-graph.helpers";
import {
  AltitudeArea,
  AltitudeLine,
  AltitudePeak,
  AltitudeToggle,
  Axis,
  AxisLabel,
  DayBreak,
  DayLabel,
  GraphCaption,
  GraphCell,
  GraphDetails,
  GraphDetailsToggle,
  GraphFigure,
  GraphFrame,
  GraphHeadCell,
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

/** The rain and temperature at each stop along the trip, on one time axis with the nights
 * squeezed (or by km, with the weather now, without a departure), summed up in its caption and
 * listed in a table for those who can't see it; the road's altitude below, on the same axis,
 * when its toggle is on. */
export function RouteGraph({ graph }: { graph: RouteGraphView | null }) {
  const t = useTranslations("trip");
  const { canShowAltitude, altitudeOn, toggleAltitude, altitude, height, label } =
    useRouteGraph(graph);
  if (!graph) return null;
  return (
    <GraphFigure>
      <GraphCaption>
        <GraphTitle>{t("graph")}</GraphTitle>
        <GraphSummary>{graph.summary}</GraphSummary>
      </GraphCaption>
      {canShowAltitude && (
        <AltitudeToggle pressed={altitudeOn} onClick={toggleAltitude}>
          {t("graphAltitude")}
        </AltitudeToggle>
      )}
      <GraphScroll label={t("graph")}>
        <GraphFrame width={LAYOUT.width} height={height} label={label}>
          <SnowPattern />
          {graph.nights.map((night) => (
            <NightBand
              key={night.id}
              x={night.x}
              y={LAYOUT.bandY}
              width={night.width}
              height={LAYOUT.bandHeight}
            />
          ))}
          {graph.temperature.ticks.map((tick) => (
            <GridLine key={tick.value} x1={LAYOUT.left} x2={LAYOUT.right} y={tick.y} />
          ))}
          {graph.rain.ticks.map((tick) => (
            <GridLine key={tick.value} x1={LAYOUT.left} x2={LAYOUT.right} y={tick.y} />
          ))}
          <Axis x1={LAYOUT.left} x2={LAYOUT.right} y={LAYOUT.temperature.bottom} />
          <Axis x1={LAYOUT.left} x2={LAYOUT.right} y={LAYOUT.rain.bottom} />
          {graph.breaks.map((x) => (
            <DayBreak key={x} x={x} y1={LAYOUT.bandY} y2={LAYOUT.rain.bottom} />
          ))}
          {graph.days.map((day) => (
            <DayLabel key={day.id} x={day.textX} y={LAYOUT.dayY}>
              {day.label}
            </DayLabel>
          ))}
          {graph.nightLabels.map((label) => (
            <NightLabel key={label.id} x={label.textX} y={label.y} transform={label.transform}>
              {label.name}
            </NightLabel>
          ))}
          <PanelTitle x={LAYOUT.left} y={LAYOUT.temperature.titleY}>
            {t("graphTemperature")}
          </PanelTitle>
          {graph.temperature.ticks.map((tick) => (
            <AxisLabel key={tick.value} x={LAYOUT.tickX} y={tick.y}>
              {tick.label}
            </AxisLabel>
          ))}
          <TempLine path={graph.temperature.path} />
          {graph.temperature.dots.map((dot) => (
            <TempDot key={dot.x} x={dot.x} y={dot.y} />
          ))}
          <PanelTitle x={LAYOUT.left} y={LAYOUT.rain.titleY}>
            {t("graphRain")}
          </PanelTitle>
          {graph.rain.snow && <SnowKey x={LAYOUT.snowKey.x} y={LAYOUT.snowKey.y} />}
          {graph.rain.snow && (
            <SnowKeyLabel x={LAYOUT.snowKey.labelX} y={LAYOUT.rain.titleY}>
              {t("graphSnow")}
            </SnowKeyLabel>
          )}
          {graph.rain.ticks.map((tick) => (
            <AxisLabel key={tick.value} x={LAYOUT.tickX} y={tick.y}>
              {tick.label}
            </AxisLabel>
          ))}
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
          {graph.towns.map((town) => (
            <TownTick key={town.id} x={town.x} y1={LAYOUT.town.tickFrom} y2={LAYOUT.town.tickTo} />
          ))}
          {graph.towns.map((town) => (
            <TownLabel
              key={town.id}
              x={town.textX}
              y={LAYOUT.town.nameY}
              anchor={town.anchor}
              strong
            >
              {town.name}
            </TownLabel>
          ))}
          {graph.towns.map((town) => (
            <TownLabel key={town.id} x={town.textX} y={LAYOUT.town.timeY} anchor={town.anchor}>
              {town.position}
            </TownLabel>
          ))}
          {altitude && (
            <>
              {graph.nights.map((night) => (
                <NightBand
                  key={night.id}
                  x={night.x}
                  y={LAYOUT.altitude.top}
                  width={night.width}
                  height={LAYOUT.altitude.bottom - LAYOUT.altitude.top}
                />
              ))}
              <PanelTitle x={LAYOUT.left} y={LAYOUT.altitude.titleY}>
                {t("graphAltitude")}
              </PanelTitle>
              {altitude.ticks.map((tick) => (
                <GridLine key={tick.value} x1={LAYOUT.left} x2={LAYOUT.right} y={tick.y} />
              ))}
              {altitude.ticks.map((tick) => (
                <AxisLabel key={tick.value} x={LAYOUT.tickX} y={tick.y}>
                  {tick.label}
                </AxisLabel>
              ))}
              <AltitudeArea path={altitude.area} />
              <AltitudeLine path={altitude.line} />
              <Axis x1={LAYOUT.left} x2={LAYOUT.right} y={LAYOUT.altitude.bottom} />
              {altitude.peak && (
                <AltitudePeak
                  x={altitude.peak.x}
                  y={altitude.peak.y}
                  labelX={altitude.peak.labelX}
                  anchor={altitude.peak.labelAnchor}
                >
                  {altitude.peak.label}
                </AltitudePeak>
              )}
            </>
          )}
        </GraphFrame>
      </GraphScroll>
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
