import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { fonts, radii, shadows } from '../theme/tokens';
import { TabKey } from '../types/models';

interface FloatingTabBarProps {
  activeTab: TabKey;
  onSelect: (tab: TabKey) => void;
}

interface TabItem {
  key: TabKey;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
}

const TABS: TabItem[] = [
  { key: 'home', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
  { key: 'classes', label: 'Classes', icon: 'search-outline', activeIcon: 'search' },
  { key: 'meals', label: 'Meals', icon: 'restaurant-outline', activeIcon: 'restaurant' },
  {
    key: 'stats',
    label: 'Stats',
    icon: 'pie-chart-outline',
    activeIcon: 'pie-chart',
  },
  { key: 'profile', label: 'Profile', icon: 'person-outline', activeIcon: 'person' },
];

export const FloatingTabBar: React.FC<FloatingTabBarProps> = ({
  activeTab,
  onSelect,
}) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const bottomOffset = Math.max(insets.bottom, 12);

  return (
    <View pointerEvents="box-none" style={[styles.wrapper, { bottom: bottomOffset }]}>
      <View
        style={[
          styles.pillBar,
          {
            backgroundColor: colors.navBg,
            borderColor: isDark ? colors.border : 'rgba(227, 229, 229, 0.5)',
          },
          !isDark && shadows.floatingNav,
        ]}
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => onSelect(tab.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={tab.label}
              style={({ pressed }) => [
                styles.tabButton,
                isActive && {
                  backgroundColor: colors.activePillBg,
                  paddingLeft: 12,
                  paddingRight: 16,
                },
                pressed && { opacity: 0.85 },
              ]}
            >
              <Ionicons
                name={isActive ? tab.activeIcon : tab.icon}
                size={20}
                color={isActive ? colors.activePillText : colors.inkMuted}
              />
              {isActive && (
                <Text
                  style={[styles.activeLabel, { color: colors.activePillText }]}
                >
                  {tab.label}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
  },
  pillBar: {
    width: '100%',
    maxWidth: 380,
    borderRadius: radii.card,
    paddingHorizontal: 8,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
  },
  tabButton: {
    height: 42,
    paddingHorizontal: 10,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  activeLabel: {
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 18,
  },
});
