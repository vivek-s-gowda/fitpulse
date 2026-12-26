import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { gymConfig } from '../config/gymConfig';
import { ThemePreference } from '../types/models';

export interface ThemeColors {
  bg: string;
  card: string;
  surfaceSoft: string;
  surfaceMuted: string;
  border: string;
  borderSubtle: string;
  borderInput: string;

  inkStrong: string;
  inkPrimary: string;
  inkHeading: string;
  inkSecondary: string;
  inkMuted: string;
  inkSubtle: string;

  primary: string;
  primaryDark: string;
  primarySoft: string;
  primaryPill: string;
  primaryBarLight: string;
  primaryTrack: string;

  pastelLavender: string;
  pastelLavenderText: string;
  pastelCream: string;
  pastelCreamText: string;

  greenActive: string;
  greenSoft: string;
  greenDark: string;
  amberStar: string;

  ringSleep: string;
  ringSleepTrack: string;
  ringCalories: string;
  ringCaloriesTrack: string;
  ringSteps: string;
  ringStepsTrack: string;

  activePillBg: string;
  activePillText: string;
  navBg: string;
  chartGrid: string;
  overlayBg: string;
  danger: string;
  dangerSoft: string;
  white: string;
}

export const lightPalette: ThemeColors = {
  bg: '#FFFFFF',
  card: '#FFFFFF',
  surfaceSoft: '#F7F9FA',
  surfaceMuted: '#F2F4F5',
  border: '#E3E5E5',
  borderSubtle: '#F0F2F5',
  borderInput: '#979C9E',

  inkStrong: '#202325',
  inkPrimary: gymConfig.brandColors.inkDark,
  inkHeading: '#404446',
  inkSecondary: '#6C7072',
  inkMuted: '#72777A',
  inkSubtle: '#979C9E',

  primary: gymConfig.brandColors.primary,
  primaryDark: gymConfig.brandColors.primaryDark,
  primarySoft: gymConfig.brandColors.primarySoft,
  primaryPill: gymConfig.brandColors.primaryPill,
  primaryBarLight: '#80BBFF',
  primaryTrack: 'rgba(0, 119, 255, 0.10)',

  pastelLavender: '#F0F0FF',
  pastelLavenderText: '#5555CB',
  pastelCream: '#FFF9F0',
  pastelCreamText: '#A05E03',

  greenActive: '#4CD471',
  greenSoft: '#ECFDF3',
  greenDark: '#16A34A',
  amberStar: '#FBBF24',

  ringSleep: '#7CD4FD',
  ringSleepTrack: '#E3F6FF',
  ringCalories: '#FF8A8A',
  ringCaloriesTrack: '#FFE9E9',
  ringSteps: '#FFD080',
  ringStepsTrack: '#FFF4DE',

  activePillBg: '#303437',
  activePillText: '#F2F4F5',
  navBg: '#FFFFFF',
  chartGrid: '#EDF0F2',
  overlayBg: 'rgba(15, 23, 42, 0.52)',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
  white: '#FFFFFF',
};

export const darkPalette: ThemeColors = {
  bg: '#0C1014',
  card: '#161C23',
  surfaceSoft: '#131920',
  surfaceMuted: '#1E2630',
  border: '#28323E',
  borderSubtle: '#202934',
  borderInput: '#3E4C5C',

  inkStrong: '#F8FAFC',
  inkPrimary: '#EEF2F6',
  inkHeading: '#E2E8F0',
  inkSecondary: '#B2BECB',
  inkMuted: '#94A3B8',
  inkSubtle: '#6E7E91',

  primary: '#3B95FF',
  primaryDark: '#60A5FA',
  primarySoft: '#14263B',
  primaryPill: '#172E49',
  primaryBarLight: '#5FA8FF',
  primaryTrack: 'rgba(59, 149, 255, 0.16)',

  pastelLavender: '#1E1F3A',
  pastelLavenderText: '#B4B4FF',
  pastelCream: '#2B2214',
  pastelCreamText: '#FCD34D',

  greenActive: '#4CD471',
  greenSoft: '#122E1E',
  greenDark: '#4ADE80',
  amberStar: '#FBBF24',

  ringSleep: '#5AC8FA',
  ringSleepTrack: '#152A36',
  ringCalories: '#FF7D7D',
  ringCaloriesTrack: '#331D1F',
  ringSteps: '#FFC96B',
  ringStepsTrack: '#312614',

  activePillBg: '#3B95FF',
  activePillText: '#FFFFFF',
  navBg: '#161C23',
  chartGrid: '#222B36',
  overlayBg: 'rgba(0, 0, 0, 0.72)',
  danger: '#F87171',
  dangerSoft: '#3A1919',
  white: '#FFFFFF',
};

interface ThemeContextValue {
  isDark: boolean;
  preference: ThemePreference;
  colors: ThemeColors;
}

const ThemeContext = createContext<ThemeContextValue>({
  isDark: false,
  preference: 'system',
  colors: lightPalette,
});

export const ThemeProvider: React.FC<{
  preference: ThemePreference;
  children: React.ReactNode;
}> = ({ preference, children }) => {
  const systemScheme = useColorScheme();
  const isDark =
    preference === 'system'
      ? systemScheme === 'dark'
      : preference === 'dark';

  const value = useMemo<ThemeContextValue>(
    () => ({
      isDark,
      preference,
      colors: isDark ? darkPalette : lightPalette,
    }),
    [isDark, preference],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
