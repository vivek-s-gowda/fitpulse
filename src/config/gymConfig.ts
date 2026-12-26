import rawConfig from '../../config/gymConfig.json';

export type AmenityType = 'Gym' | 'SPA' | 'Pool';

export interface GymCenterConfig {
  id: string;
  name: string;
  address: string;
  hours: string;
  distance: string;
  rating: string;
  dayPassPrice: string;
  amenities: AmenityType[];
}

export interface GymConfig {
  appName: string;
  appSlug: string;
  gymName: string;
  botName: string;
  tagline: string;
  primaryBranch: string;
  city: string;
  supportPhone: string;
  supportEmail: string;
  qrPrefix: string;
  defaultMembership: {
    planName: string;
    tier: string;
    memberName: string;
    memberId: string;
    validTill: string;
  };
  defaultGoals: {
    dailyCalorieIntake: number;
    dailyCalorieBurn: number;
    dailyProteinGrams: number;
    dailySteps: number;
  };
  ai: {
    provider: 'gemini';
    model: string;
  };
  brandColors: {
    primary: string;
    primaryDark: string;
    primarySoft: string;
    primaryPill: string;
    inkDark: string;
  };
  centers: GymCenterConfig[];
}

/**
 * Dynamic app & gym branding loaded from the single config file:
 * /config/gymConfig.json
 */
export const gymConfig: GymConfig = rawConfig as GymConfig;

export function buildCenterQrPayload(center: GymCenterConfig): string {
  return JSON.stringify({
    type: gymConfig.qrPrefix,
    gym: gymConfig.gymName,
    centerId: center.id,
    centerName: center.name,
  });
}
