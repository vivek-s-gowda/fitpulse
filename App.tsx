import React, { useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_700Bold,
  useFonts,
} from '@expo-google-fonts/dm-sans';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { FloatingTabBar } from './src/components/FloatingTabBar';
import { ForcePasswordChangeModal } from './src/components/ForcePasswordChangeModal';
import { WorkoutTimerModal } from './src/components/WorkoutTimerModal';
import { AuthScreen } from './src/screens/AuthScreen';
import { ClassesScreen } from './src/screens/ClassesScreen';
import { FitBotModal } from './src/screens/FitBotModal';
import { HealthConnectModal } from './src/screens/HealthConnectModal';
import { HomeScreen } from './src/screens/HomeScreen';
import { MealsScreen } from './src/screens/MealsScreen';
import { NotificationsModal } from './src/screens/NotificationsModal';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { ScannerModal } from './src/screens/ScannerModal';
import { StatsScreen } from './src/screens/StatsScreen';
import { AppProvider, useApp } from './src/state/AppContext';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { TabKey } from './src/types/models';

const AppShell: React.FC = () => {
  const { colors, isDark } = useTheme();
  const { user, mustChangePassword, clearMustChangePassword, setAuthenticatedUser } =
    useApp();
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [botOpen, setBotOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [timerOpen, setTimerOpen] = useState(false);
  const [healthOpen, setHealthOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  const openScannerGuarded = () => {
    if (!user) {
      setAuthOpen(true);
      return;
    }
    setScannerOpen(true);
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      {activeTab === 'home' && (
        <HomeScreen
          onOpenBot={() => setBotOpen(true)}
          onOpenScanner={openScannerGuarded}
          onOpenClasses={() => setActiveTab('classes')}
          onOpenMeals={() => setActiveTab('meals')}
          onOpenWorkoutTimer={() => setTimerOpen(true)}
          onOpenHealth={() => setHealthOpen(true)}
          onOpenNotifications={() => setNotificationsOpen(true)}
        />
      )}

      {activeTab === 'classes' && (
        <ClassesScreen
          onOpenWorkoutTimer={() => setTimerOpen(true)}
          onOpenScanner={openScannerGuarded}
        />
      )}

      {activeTab === 'meals' && (
        <MealsScreen onOpenBot={() => setBotOpen(true)} />
      )}

      {activeTab === 'stats' && (
        <StatsScreen
          onOpenScanner={openScannerGuarded}
          onOpenHealth={() => setHealthOpen(true)}
        />
      )}

      {activeTab === 'profile' && (
        <ProfileScreen
          onOpenScanner={openScannerGuarded}
          onOpenBot={() => setBotOpen(true)}
          onOpenWorkoutTimer={() => setTimerOpen(true)}
          onOpenHealth={() => setHealthOpen(true)}
          onOpenNotifications={() => setNotificationsOpen(true)}
          onOpenAuth={() => setAuthOpen(true)}
        />
      )}

      <FloatingTabBar activeTab={activeTab} onSelect={setActiveTab} />

      <FitBotModal
        visible={botOpen}
        onClose={() => setBotOpen(false)}
        onOpenScanner={openScannerGuarded}
        onOpenClasses={() => setActiveTab('classes')}
        onOpenMeals={() => setActiveTab('meals')}
        onOpenStats={() => setActiveTab('stats')}
      />

      <ScannerModal
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onRequireAuth={() => setAuthOpen(true)}
      />

      {user && (
        <ForcePasswordChangeModal
          visible={mustChangePassword}
          userId={user.id}
          onCompleted={clearMustChangePassword}
        />
      )}

      <WorkoutTimerModal
        visible={timerOpen}
        onClose={() => setTimerOpen(false)}
      />

      <HealthConnectModal
        visible={healthOpen}
        onClose={() => setHealthOpen(false)}
      />

      <NotificationsModal
        visible={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
      />

      <Modal
        visible={authOpen}
        animationType="slide"
        onRequestClose={() => setAuthOpen(false)}
      >
        <AuthScreen
          onDismiss={() => setAuthOpen(false)}
          onAuthenticated={(user) => {
            setAuthenticatedUser(user);
            setAuthOpen(false);
          }}
        />
      </Modal>
    </View>
  );
};

const ThemedRoot: React.FC = () => {
  const { themePreference } = useApp();
  return (
    <ThemeProvider preference={themePreference}>
      <AppShell />
    </ThemeProvider>
  );
};

export default function App() {
  const [fontsLoaded] = useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_700Bold,
  });

  if (!fontsLoaded) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#0070F0" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <AppProvider>
        <ThemedRoot />
      </AppProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
