const gymConfig = require('./config/gymConfig.json');

const safeSlug = gymConfig.appSlug.replace(/[^a-z0-9]/gi, '').toLowerCase();

module.exports = {
  expo: {
    name: gymConfig.appName,
    slug: gymConfig.appSlug,
    scheme: gymConfig.appSlug,
    version: '1.0.0',
    orientation: 'portrait',
    icon: './assets/icon.png',
    userInterfaceStyle: 'automatic',
    splash: {
      image: './assets/splash-icon.png',
      resizeMode: 'contain',
      backgroundColor: gymConfig.brandColors.primary,
    },
    ios: {
      bundleIdentifier: `com.${safeSlug}.app`,
      buildNumber: '1',
      supportsTablet: true,
      usesAppleSignIn: true,
      infoPlist: {
        NSCameraUsageDescription: `${gymConfig.appName} needs camera access to scan the gym QR code for attendance and capture meal photos for nutrition analysis.`,
        NSPhotoLibraryUsageDescription: `${gymConfig.appName} needs photo library access to analyze meal photos for calorie and macro tracking.`,
        NSHealthShareUsageDescription: `${gymConfig.appName} reads steps, active energy, workouts, sleep, and heart rate from Apple Health to deliver personalized fitness insights.`,
        NSHealthUpdateUsageDescription: `${gymConfig.appName} writes completed workouts to Apple Health.`,
      },
    },
    android: {
      package: `com.${safeSlug}.app`,
      versionCode: 1,
      adaptiveIcon: {
        backgroundColor: gymConfig.brandColors.primary,
        foregroundImage: './assets/android-icon-foreground.png',
        backgroundImage: './assets/android-icon-background.png',
        monochromeImage: './assets/android-icon-monochrome.png',
      },
      permissions: [
        'android.permission.CAMERA',
        'android.permission.POST_NOTIFICATIONS',
        'android.permission.health.READ_STEPS',
        'android.permission.health.READ_ACTIVE_CALORIES_BURNED',
        'android.permission.health.READ_HEART_RATE',
        'android.permission.health.READ_SLEEP',
        'android.permission.health.READ_DISTANCE',
      ],
      predictiveBackGestureEnabled: false,
    },
    web: {
      favicon: './assets/favicon.png',
    },
    plugins: [
      [
        'expo-camera',
        {
          cameraPermission: `Allow ${gymConfig.appName} to scan QR codes for attendance check-in.`,
        },
      ],
      [
        'expo-image-picker',
        {
          photosPermission: `Allow ${gymConfig.appName} to pick meal photos for calorie analysis.`,
          cameraPermission: `Allow ${gymConfig.appName} to photograph meals for calorie analysis.`,
        },
      ],
      [
        'expo-notifications',
        {
          color: gymConfig.brandColors.primary,
          sounds: [],
        },
      ],
      'expo-apple-authentication',
      'expo-secure-store',
      'expo-web-browser',
      'expo-font',
      'expo-image',
    ],
    owner: 'sgowdavivek',
    extra: {
      eas: {
        projectId: 'bf660929-9bd9-4050-b96f-0feddf8c7b52',
      },
    },
  },
};
