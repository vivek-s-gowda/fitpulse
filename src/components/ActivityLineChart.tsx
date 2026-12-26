import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Stop,
} from 'react-native-svg';
import { useTheme } from '../theme/ThemeContext';
import { fonts } from '../theme/tokens';

interface ActivityPoint {
  day: string;
  hours: number;
}

interface ActivityLineChartProps {
  data: ActivityPoint[];
  highlightDay?: string;
}

const CHART_WIDTH = 292;
const CHART_HEIGHT = 132;
const PADDING_TOP = 16;
const PADDING_BOTTOM = 10;
const MAX_H = 5;

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const midX = (prev.x + curr.x) / 2;
    d += ` C ${midX} ${prev.y}, ${midX} ${curr.y}, ${curr.x} ${curr.y}`;
  }
  return d;
}

export const ActivityLineChart: React.FC<ActivityLineChartProps> = ({
  data,
  highlightDay = 'Wed',
}) => {
  const { colors } = useTheme();
  const usableH = CHART_HEIGHT - PADDING_TOP - PADDING_BOTTOM;
  const pts = data.map((d, idx) => {
    const x = (idx / Math.max(data.length - 1, 1)) * CHART_WIDTH;
    const clamped = Math.min(Math.max(d.hours, 0.5), MAX_H);
    const y = PADDING_TOP + (1 - clamped / MAX_H) * usableH;
    return { ...d, x, y };
  });

  const linePath = buildSmoothPath(pts);
  const areaPath = `${linePath} L ${CHART_WIDTH} ${CHART_HEIGHT} L 0 ${CHART_HEIGHT} Z`;
  const activePt = pts.find((p) => p.day === highlightDay) ?? pts[2] ?? pts[0];
  const hrs = Math.floor(activePt.hours);
  const mins = Math.round((activePt.hours - hrs) * 60);
  const tooltipLabel = `${hrs}h ${mins}min`;

  return (
    <View style={styles.container}>
      <View style={styles.yAxis}>
        {['5h', '4h', '3h', '2h', '1h'].map((tick) => (
          <Text key={tick} style={[styles.axisText, { color: colors.inkMuted }]}>
            {tick}
          </Text>
        ))}
      </View>

      <View style={styles.chartColumn}>
        <View style={styles.svgWrap}>
          <Svg
            width="100%"
            height={CHART_HEIGHT}
            viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          >
            <Defs>
              <LinearGradient id="actFill" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor={colors.primary} stopOpacity="0.24" />
                <Stop offset="100%" stopColor={colors.primary} stopOpacity="0.01" />
              </LinearGradient>
            </Defs>

            {[0, 0.25, 0.5, 0.75, 1].map((pct) => {
              const y = PADDING_TOP + pct * usableH;
              return (
                <Line
                  key={pct}
                  x1={0}
                  y1={y}
                  x2={CHART_WIDTH}
                  y2={y}
                  stroke={colors.chartGrid}
                  strokeWidth={1}
                />
              );
            })}

            <Path d={areaPath} fill="url(#actFill)" />
            <Path
              d={linePath}
              fill="none"
              stroke={colors.primary}
              strokeWidth={2.5}
              strokeLinecap="round"
            />

            {activePt && (
              <>
                <Line
                  x1={activePt.x}
                  y1={activePt.y}
                  x2={activePt.x}
                  y2={CHART_HEIGHT}
                  stroke={colors.primary}
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  opacity={0.5}
                />
                <Circle
                  cx={activePt.x}
                  cy={activePt.y}
                  r={7}
                  fill={colors.card}
                  stroke={colors.primary}
                  strokeWidth={2.5}
                />
              </>
            )}
          </Svg>

          {activePt && (
            <View
              style={[
                styles.tooltip,
                {
                  left: `${(activePt.x / CHART_WIDTH) * 100}%`,
                  top: Math.max(activePt.y - 38, 0),
                  backgroundColor: colors.card,
                  borderColor: colors.borderSubtle,
                },
              ]}
            >
              <Text style={[styles.tooltipText, { color: colors.inkPrimary }]}>
                {tooltipLabel}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.xAxis}>
          {data.map((d) => {
            const isActive = d.day === highlightDay;
            return (
              <Text
                key={d.day}
                style={[
                  styles.axisText,
                  { color: isActive ? colors.primary : colors.inkMuted },
                  isActive && { fontFamily: fonts.bold },
                ]}
              >
                {d.day}
              </Text>
            );
          })}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  yAxis: {
    height: CHART_HEIGHT,
    justifyContent: 'space-between',
    paddingTop: 8,
    paddingBottom: 4,
    width: 24,
  },
  chartColumn: { flex: 1 },
  svgWrap: { position: 'relative', height: CHART_HEIGHT },
  xAxis: { marginTop: 8, flexDirection: 'row', justifyContent: 'space-between' },
  axisText: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
  tooltip: {
    position: 'absolute',
    marginLeft: -32,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
    elevation: 3,
  },
  tooltipText: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
});
