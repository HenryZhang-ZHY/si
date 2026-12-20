import { Canvas, Text, View } from "nsh";
import { niceTicks, type ChartModel } from "../../domain/chart";
import { fmtPercent, fmtPrice } from "../format";
import { AXIS_TEXT, DOWN, GRID, maColor, marketColor, UP } from "../palette";
import { colors } from "@/lib/ui/theme";

const LAST_LINE = "#5c6672";

const PAD_LEFT = 6;
const PAD_TOP = 8;
const PAD_BOTTOM = 18;

/** Where a chart point sits, kept from the last drawing for the press handler. */
interface Geometry {
  left: number;
  slot: number;
  count: number;
}

/**
 * A candlestick chart of the shown window: the candles, every configured MA, a
 * dashed line at each arm day's low, and a marker where a setup armed or
 * confirmed. Press or drag on it to read one day.
 */
export function KLineChart(props: {
  model: () => ChartModel;
  cursor: () => number | null;
  onCursor: (index: number | null) => void;
  height: number;
  compact: () => boolean;
}) {
  const geometry: Geometry = { left: PAD_LEFT, slot: 0, count: 0 };

  /** The bar index at a press position, clamped to the window. */
  const indexAt = (locationX: number): number => {
    if (geometry.slot <= 0 || geometry.count === 0) return 0;
    const raw = Math.floor((locationX - geometry.left) / geometry.slot);
    return Math.max(0, Math.min(geometry.count - 1, raw));
  };

  return (
    <Canvas
      style={{ height: props.height, backgroundColor: colors.card, borderRadius: 8 }}
      onStartShouldSetResponder={() => true}
      onResponderTerminationRequest={() => true}
      onResponderGrant={(event) => {
        props.onCursor(indexAt(event.locationX));
        return true;
      }}
      onResponderMove={(event) => {
        props.onCursor(indexAt(event.locationX));
      }}
      draw={(cx, size) => {
        const width = size.width;
        const height = size.height;
        const padRight = props.compact() ? 46 : 54;
        const model = props.model();
        const bars = model.bars;
        const n = bars.length;
        if (n === 0) {
          cx.fillStyle = AXIS_TEXT;
          cx.font = "12px system-ui";
          cx.textAlign = "center";
          cx.textBaseline = "middle";
          cx.fillText("没有可画的行情", width / 2, height / 2);
          return;
        }

        const plotWidth = Math.max(1, width - PAD_LEFT - padRight);
        const plotHeight = Math.max(1, height - PAD_TOP - PAD_BOTTOM);
        const slot = plotWidth / n;
        const bodyWidth = Math.max(1, Math.min(slot * 0.64, 9));
        const span = model.max - model.min || 1;
        const x = (index: number) => PAD_LEFT + slot * (index + 0.5);
        const y = (price: number) => PAD_TOP + ((model.max - price) / span) * plotHeight;
        geometry.left = PAD_LEFT;
        geometry.slot = slot;
        geometry.count = n;

        // grid and price labels
        cx.font = "10px system-ui";
        cx.lineWidth = 1;
        cx.strokeStyle = GRID;
        cx.fillStyle = AXIS_TEXT;
        cx.textAlign = "left";
        cx.textBaseline = "middle";
        const lastClose = bars[n - 1]?.close ?? 0;
        for (const tick of niceTicks(model.min, model.max, 4)) {
          const tickY = Math.round(y(tick)) + 0.5;
          cx.beginPath();
          cx.moveTo(PAD_LEFT, tickY);
          cx.lineTo(PAD_LEFT + plotWidth, tickY);
          cx.stroke();
          // 末价的价签会画在同一个位置，近的刻度就让开
          if (Math.abs(y(tick) - y(lastClose)) > 12) cx.fillText(tick.toFixed(2), PAD_LEFT + plotWidth + 5, tickY);
        }

        // date labels
        cx.textAlign = "center";
        cx.textBaseline = "top";
        const labelEvery = Math.max(1, Math.ceil(n / (props.compact() ? 4 : 6)));
        for (let index = 0; index < n; index += labelEvery) {
          cx.fillText(bars[index].date.slice(5), Math.max(18, x(index)), PAD_TOP + plotHeight + 5);
        }

        // the arm day's low, from the day it armed to the day it broke
        for (const arm of model.arms) {
          cx.save();
          cx.globalAlpha = arm.confirmed ? 0.85 : 0.5;
          cx.strokeStyle = maColor(arm.ma);
          cx.lineWidth = 1;
          cx.setLineDash([3, 3]);
          cx.beginPath();
          cx.moveTo(x(arm.from), y(arm.low));
          cx.lineTo(x(arm.to), y(arm.low));
          cx.stroke();
          cx.restore();
        }

        // candles
        for (let index = 0; index < n; index++) {
          const bar = bars[index];
          const color = bar.close >= bar.open ? UP : DOWN;
          const centerX = x(index);
          cx.strokeStyle = color;
          cx.fillStyle = color;
          cx.lineWidth = 1;
          cx.beginPath();
          cx.moveTo(centerX, y(bar.high));
          cx.lineTo(centerX, y(bar.low));
          cx.stroke();
          const top = y(Math.max(bar.open, bar.close));
          const bottom = y(Math.min(bar.open, bar.close));
          cx.fillRect(centerX - bodyWidth / 2, top, bodyWidth, Math.max(1, bottom - top));
        }

        // the MA lines
        for (const line of model.series) {
          cx.strokeStyle = maColor(line.ma);
          cx.lineWidth = 1.4;
          cx.lineJoin = "round";
          cx.lineCap = "round";
          cx.beginPath();
          let started = false;
          for (let index = 0; index < n; index++) {
            const value = line.values[index];
            if (value === null || value === undefined) {
              started = false;
              continue;
            }
            if (started) {
              cx.lineTo(x(index), y(value));
            } else {
              cx.moveTo(x(index), y(value));
              started = true;
            }
          }
          cx.stroke();
        }

        // arm points and confirmed triggers
        for (const marker of model.markers) {
          const markerX = x(marker.index);
          const markerY = y(marker.price);
          if (marker.kind === "arm") {
            cx.beginPath();
            cx.arc(markerX, markerY, 2.8, 0, Math.PI * 2);
            cx.fillStyle = "#ffffff";
            cx.fill();
            cx.strokeStyle = maColor(marker.ma);
            cx.lineWidth = 1.3;
            cx.stroke();
          } else {
            cx.beginPath();
            cx.moveTo(markerX, markerY - 3.6);
            cx.lineTo(markerX + 3.4, markerY);
            cx.lineTo(markerX, markerY + 3.6);
            cx.lineTo(markerX - 3.4, markerY);
            cx.closePath();
            cx.fillStyle = UP;
            cx.fill();
          }
        }

        // the last close, as a dashed level
        const last = bars[n - 1];
        cx.save();
        cx.setLineDash([5, 4]);
        cx.strokeStyle = LAST_LINE;
        cx.lineWidth = 1;
        cx.beginPath();
        cx.moveTo(PAD_LEFT, y(last.close));
        cx.lineTo(PAD_LEFT + plotWidth, y(last.close));
        cx.stroke();
        cx.restore();
        cx.fillStyle = LAST_LINE;
        cx.textAlign = "left";
        cx.textBaseline = "middle";
        cx.font = "10px system-ui";
        cx.fillText(fmtPrice(last.close), PAD_LEFT + plotWidth + 5, y(last.close));

        // 读数位置：没按的时候停在最后一根日线，按着拖的时候跟着手指走。
        // 竖虚线 + 轴上圆手柄就是「这里能拖」的提示，屏幕上不再写说明句。
        const selected = props.cursor();
        const pointer = selected !== null && selected >= 0 && selected < n ? selected : n - 1;
        const cursorX = x(pointer);
        cx.save();
        cx.strokeStyle = "#14161a";
        cx.globalAlpha = 0.45;
        cx.lineWidth = 1;
        cx.setLineDash([3, 3]);
        cx.beginPath();
        cx.moveTo(cursorX, PAD_TOP);
        cx.lineTo(cursorX, PAD_TOP + plotHeight);
        cx.stroke();
        cx.restore();
        const handleY = PAD_TOP + plotHeight + 9;
        cx.beginPath();
        cx.arc(cursorX, handleY, 9.5, 0, Math.PI * 2);
        cx.fillStyle = colors.card;
        cx.fill();
        cx.beginPath();
        cx.arc(cursorX, handleY, 7.5, 0, Math.PI * 2);
        cx.fillStyle = "#14161a";
        cx.fill();
        cx.save();
        cx.strokeStyle = "#ffffff";
        cx.lineWidth = 1.5;
        cx.lineCap = "round";
        cx.lineJoin = "round";
        cx.beginPath();
        cx.moveTo(cursorX - 3, handleY);
        cx.lineTo(cursorX, handleY - 3);
        cx.lineTo(cursorX + 3, handleY);
        cx.stroke();
        cx.restore();
      }}
    />
  );
}

/** The numbers under the chart for the selected day (or the last one shown). */
export function ChartReadout(props: {
  model: () => ChartModel;
  cursor: () => number | null;
  compact: () => boolean;
}) {
  const index = () => {
    const bars = props.model().bars;
    if (bars.length === 0) return -1;
    const selected = props.cursor();
    return selected !== null && selected >= 0 && selected < bars.length ? selected : bars.length - 1;
  };
  const selected = () => props.model().bars[index()] ?? null;
  const change = () => {
    const model = props.model();
    const bar = selected();
    if (bar === null) return null;
    const before = index() > 0 ? model.bars[index() - 1].close : model.firstPrevClose;
    if (before === null || before === 0) return null;
    return ((bar.close - before) / before) * 100;
  };
  const ohlc = () =>
    selected() === null
      ? "—"
      : `开 ${fmtPrice(selected()!.open)} 高 ${fmtPrice(selected()!.high)} 低 ${fmtPrice(selected()!.low)}`;

  return (
    <If
      when={props.compact()}
      else={
        <View class="flex-row items-center gap-3">
          <Text class="text-xs font-medium text-foreground">{selected()?.date ?? "—"}</Text>
          <Text class="text-xs text-muted-foreground">{ohlc()}</Text>
          <Text class="text-xs font-medium text-foreground">{`收 ${fmtPrice(selected()?.close ?? null)}`}</Text>
          <Text class="text-xs font-medium" style={{ color: marketColor(change()) }}>
            {fmtPercent(change())}
          </Text>
          <View class="flex-1" />
          <Each of={props.model().series} key={(line: ChartModel["series"][number]) => line.ma}>
            {(line) => (
              <Text class="text-xs" style={{ color: maColor(line().ma) }}>
                {`MA${line().ma} ${fmtPrice(line().values[index()] ?? null)}`}
              </Text>
            )}
          </Each>
        </View>
      }
    >
      <View class="gap-1">
        <View class="flex-row items-center gap-2">
          <Text class="text-xs font-medium text-foreground">{selected()?.date ?? "—"}</Text>
          <Text class="text-xs font-medium text-foreground">{`收 ${fmtPrice(selected()?.close ?? null)}`}</Text>
          <Text class="text-xs font-medium" style={{ color: marketColor(change()) }}>
            {fmtPercent(change())}
          </Text>
          <View class="flex-1" />
          <Text class="text-xs text-muted-foreground">{ohlc()}</Text>
        </View>
        <View class="flex-row flex-wrap items-center gap-2">
          <Each of={props.model().series} key={(line: ChartModel["series"][number]) => line.ma}>
            {(line) => (
              <Text class="text-xs" style={{ color: maColor(line().ma) }}>
                {`MA${line().ma} ${fmtPrice(line().values[index()] ?? null)}`}
              </Text>
            )}
          </Each>
        </View>
      </View>
    </If>
  );
}
