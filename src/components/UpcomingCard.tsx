import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { fonts, radii } from '../theme/tokens';
import { GymClass } from '../types/models';

const treadmillPerson = require('../../assets/figma/treadmill-person.svg');
const treadmillMachine = require('../../assets/figma/treadmill-machine.svg');
const pushupsWoman = require('../../assets/figma/pushups-woman.svg');

interface UpcomingCardProps {
  item: GymClass;
  onPress: () => void;
  isBooked?: boolean;
}

export const UpcomingCard: React.FC<UpcomingCardProps> = ({
  item,
  onPress,
  isBooked,
}) => {
  const { colors } = useTheme();
  const isLavender = item.cardTheme === 'lavender';

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: isLavender ? colors.pastelLavender : colors.pastelCream },
        pressed && { opacity: 0.92, transform: [{ scale: 0.985 }] },
      ]}
    >
      <View style={styles.topBlock}>
        <View style={styles.titleRow}>
          <Text numberOfLines={1} style={[styles.title, { color: colors.inkStrong }]}>
            {item.title}
          </Text>
          <View style={[styles.chip, { backgroundColor: colors.card }]}>
            <Text
              style={[
                styles.chipText,
                {
                  color: isLavender
                    ? colors.pastelLavenderText
                    : colors.pastelCreamText,
                },
              ]}
            >
              {item.chipLabel}
            </Text>
          </View>
        </View>
        <Text style={[styles.timeText, { color: colors.inkHeading }]}>
          {item.timeLabel}
        </Text>
      </View>

      <View style={styles.bottomRow}>
        <Ionicons name="location" size={15} color={colors.inkSecondary} />
        <Text
          numberOfLines={1}
          style={[styles.locationText, { color: colors.inkSecondary }]}
        >
          {item.centerName}
        </Text>
      </View>

      {isBooked && (
        <View style={[styles.bookedTag, { backgroundColor: colors.card }]}>
          <Ionicons name="checkmark-circle" size={12} color={colors.greenDark} />
          <Text style={[styles.bookedText, { color: colors.greenDark }]}>Booked</Text>
        </View>
      )}

      {item.illustration === 'treadmill' ? (
        <View pointerEvents="none" style={styles.treadmillWrap}>
          <Image
            source={treadmillMachine}
            style={styles.treadmillMachine}
            contentFit="contain"
          />
          <Image
            source={treadmillPerson}
            style={styles.treadmillPerson}
            contentFit="contain"
          />
        </View>
      ) : (
        <View pointerEvents="none" style={styles.pushupsWrap}>
          <Image
            source={pushupsWoman}
            style={styles.pushupsImage}
            contentFit="contain"
          />
        </View>
      )}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: {
    width: 292,
    height: 171,
    borderRadius: radii.card,
    paddingHorizontal: 24,
    paddingVertical: 20,
    justifyContent: 'space-between',
    overflow: 'visible',
  },
  topBlock: { zIndex: 2, gap: 4 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: { flex: 1, fontFamily: fonts.bold, fontSize: 18, lineHeight: 24 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radii.pill },
  chipText: {
    fontFamily: fonts.bold,
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  timeText: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
  bottomRow: {
    zIndex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: 165,
  },
  locationText: {
    fontFamily: fonts.medium,
    fontSize: 12,
    lineHeight: 14,
    flexShrink: 1,
  },
  bookedTag: {
    position: 'absolute',
    left: 24,
    bottom: 42,
    zIndex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  bookedText: { fontFamily: fonts.bold, fontSize: 10 },
  treadmillWrap: {
    position: 'absolute',
    right: -4,
    bottom: -10,
    width: 170,
    height: 165,
  },
  treadmillMachine: {
    position: 'absolute',
    right: 6,
    bottom: 0,
    width: 140,
    height: 84,
  },
  treadmillPerson: {
    position: 'absolute',
    right: 48,
    bottom: 14,
    width: 84,
    height: 118,
  },
  pushupsWrap: {
    position: 'absolute',
    right: 16,
    bottom: -12,
    width: 88,
    height: 142,
  },
  pushupsImage: { width: 88, height: 142 },
});
