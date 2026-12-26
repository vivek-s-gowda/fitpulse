import { gymConfig } from '../config/gymConfig';

export const colors = {
  bg: '#FFFFFF',
  surfaceSoft: '#F7F9FA',
  surfaceMuted: '#F2F4F5',
  border: '#E3E5E5',
  borderInput: '#979C9E',

  inkStrong: '#202325',
  inkPrimary: gymConfig.brandColors.inkDark, // #303437
  inkHeading: '#404446',
  inkSecondary: '#6C7072',
  inkMuted: '#72777A',
  inkSubtle: '#979C9E',

  primary: gymConfig.brandColors.primary, // #0070F0
  primaryDark: gymConfig.brandColors.primaryDark, // #006BE5
  primarySoft: gymConfig.brandColors.primarySoft, // #F2F8FF
  primaryPill: gymConfig.brandColors.primaryPill, // #EBF4FF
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

  white: '#FFFFFF',
  shadowColor: '#000000',
};

export const fonts = {
  regular: 'DMSans_400Regular',
  medium: 'DMSans_500Medium',
  bold: 'DMSans_700Bold',
};

export const radii = {
  card: 24,
  cardSm: 18,
  pill: 48,
  chip: 16,
  dayPill: 8,
};

export const shadows = {
  card: {
    shadowColor: '#000000',
    shadowOffset: { width: 4, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 3,
  },
  floatingNav: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 10,
  },
  softButton: {
    shadowColor: '#0070F0',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 4,
  },
};
