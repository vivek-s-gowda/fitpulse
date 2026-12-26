import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '../theme/ThemeContext';
import { fonts } from '../theme/tokens';

interface RingData {
  label: string;
  valueText: string;
  goalText: string;
  progress: number;
  color: string;
  trackColor: string;
  radius: number;
}

interface ProgressRingsProps {
  sleepHoursText: string;
  sleepProgress: number;
  calories: number;
  caloriesGoal: number;
  steps: number;
  stepsGoal: number;
}

const SIZE = 196;
const CENTER = SIZE / 2;
const STROKE = 14;

export const ProgressRings: React.FC<ProgressRingsProps> = ({
  sleepHoursText,
  sleepProgress,
  calories,
  caloriesGoal,
  steps,
  stepsGoal,
}) => {
  const { colors } = useTheme();
  const rings: RingData[] = [
    {
      label: 'Sleep',
      valueText: sleepHoursText,
      goalText: '/8h',
      progress: Math.min(Math.max(sleepProgress, 0), 1),
      color: colors.ringSleep,
      trackColor: colors.ringSleepTrack,
      radius: 86,
    },
    {
      label: 'Intake',
      valueText: `${calories}`,
      goalText: `/${caloriesGoal}`,
      progress: Math.min(Math.max(calories / Math.max(caloriesGoal, 1), 0), 1),
      color: colors.ringCalories,
      trackColor: colors.ringCaloriesTrack,
      radius: 61,
    },
    {
      label: 'Steps',
      valueText: `${steps}`,
      goalText: `/${stepsGoal}`,
      progress: Math.min(Math.max(steps / Math.max(stepsGoal, 1), 0), 1),
      color: colors.ringSteps,
      trackColor: colors.ringStepsTrack,
      radius: 38,
    },
  ];

  return (
    <View style={styles.row}>
      <View style={styles.diagram}>
        <Svg width={SIZE} height={SIZE}>
          {rings.map((ring) => {
            const circumference = 2 * Math.PI * ring.radius;
            const dashOffset = circumference * (1 - ring.progress);
            return (
              <React.Fragment key={ring.label}>
                <Circle
                  cx={CENTER}
                  cy={CENTER}
                  r={ring.radius}
                  stroke={ring.trackColor}
                  strokeWidth={STROKE}
                  fill="none"
                />
                <Circle
                  cx={CENTER}
                  cy={CENTER}
                  r={ring.radius}
                  stroke={ring.color}
                  strokeWidth={STROKE}
                  strokeLinecap="round"
                  strokeDasharray={`${circumference} ${circumference}`}
                  strokeDashoffset={dashOffset}
                  fill="none"
                  rotation={-90}
                  origin={`${CENTER}, ${CENTER}`}
                />
                <Circle
                  cx={CENTER}
                  cy={CENTER - ring.radius}
                  r={3.5}
                  fill={colors.card}
                />
              </React.Fragment>
            );
          })}
        </Svg>
      </View>

      <View style={styles.legend}>
        {rings.map((ring) => (
          <View key={ring.label} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: ring.color }]} />
            <View>
              <Text style={[styles.legendLabel, { color: colors.inkPrimary }]}>
                {ring.label}
              </Text>
              <Text style={styles.legendValue}>
                <Text style={{ color: colors.inkPrimary }}>{ring.valueText}</Text>
                <Text style={{ color: colors.inkMuted }}>{ring.goalText}</Text>
              </Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  diagram: {
    width: SIZE,
    height: SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legend: { flex: 1, gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  dot: { width: 12, height: 12, borderRadius: 6, marginTop: 4 },
  legendLabel: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  legendValue: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
});
