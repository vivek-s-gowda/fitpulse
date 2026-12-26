import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import { fonts } from '../theme/tokens';

interface CalorieBarItem {
  day: string;
  kcal: number;
  tone: 'blueLight' | 'primary' | 'green';
}

interface CalorieBarChartProps {
  data: CalorieBarItem[];
  activeDay?: string;
}

const MAX_BAR_H = 112;
const MAX_KCAL = 800;

export const CalorieBarChart: React.FC<CalorieBarChartProps> = ({
  data,
  activeDay = 'Wed',
}) => {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      {data.map((item) => {
        const isActive = item.day === activeDay;
        const barH = Math.max(
          18,
          Math.min(MAX_BAR_H, (item.kcal / MAX_KCAL) * MAX_BAR_H),
        );
        const barColor =
          item.tone === 'primary'
            ? colors.primary
            : item.tone === 'green'
              ? colors.greenActive
              : colors.primaryBarLight;

        return (
          <View key={item.day} style={styles.col}>
            <View style={styles.tooltipSlot}>
              {isActive && (
                <View
                  style={[
                    styles.tooltip,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.borderSubtle,
                    },
                  ]}
                >
                  <Text style={[styles.tooltipText, { color: colors.inkPrimary }]}>
                    {item.kcal}
                  </Text>
                </View>
              )}
            </View>
            <View style={[styles.track, { backgroundColor: colors.primaryTrack }]}>
              <View style={[styles.fill, { height: barH, backgroundColor: barColor }]} />
            </View>
            <Text
              style={[
                styles.dayLabel,
                { color: isActive ? colors.primary : colors.inkMuted },
                isActive && { fontFamily: fonts.bold },
              ]}
            >
              {item.day}
            </Text>
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingHorizontal: 4,
  },
  col: { alignItems: 'center', width: 36 },
  tooltipSlot: { height: 28, justifyContent: 'center', marginBottom: 4 },
  tooltip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
    elevation: 3,
  },
  tooltipText: { fontFamily: fonts.medium, fontSize: 11 },
  track: {
    width: 9,
    height: MAX_BAR_H,
    borderRadius: 8,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  fill: { width: 9, borderRadius: 8 },
  dayLabel: { marginTop: 10, fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
});
