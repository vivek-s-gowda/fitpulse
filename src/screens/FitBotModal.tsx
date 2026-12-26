import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton } from '../components/IconButton';
import { AmenityType, gymConfig } from '../config/gymConfig';
import { useApp } from '../state/AppContext';
import { useTheme } from '../theme/ThemeContext';
import { fonts, radii } from '../theme/tokens';
import { ChatMessage } from '../types/models';

const fitbotAvatar = require('../../assets/figma/fitbot-avatar.svg');
const fitbotAvatarSm = require('../../assets/figma/fitbot-avatar-sm.svg');
const iconDumbbell = require('../../assets/figma/icon-dumbbell.svg');
const iconSpa = require('../../assets/figma/icon-spa.svg');
const iconPool = require('../../assets/figma/icon-pool.svg');

interface FitBotModalProps {
  visible: boolean;
  onClose: () => void;
  onOpenScanner: () => void;
  onOpenClasses: () => void;
  onOpenMeals: () => void;
  onOpenStats: () => void;
}

function getAmenityIcon(amenity: AmenityType) {
  if (amenity === 'SPA') return iconSpa;
  if (amenity === 'Pool') return iconPool;
  return iconDumbbell;
}

export const FitBotModal: React.FC<FitBotModalProps> = ({
  visible,
  onClose,
  onOpenScanner,
  onOpenClasses,
  onOpenMeals,
  onOpenStats,
}) => {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { messages, isBotTyping, sendChatMessage, resetChat } =
    useApp();
  const [draft, setDraft] = useState('');
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    if (visible) {
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
    }
  }, [visible, messages.length, isBotTyping]);

  const handleSend = (textToSend?: string) => {
    const val = (textToSend ?? draft).trim();
    if (!val || isBotTyping) return;
    setDraft('');
    sendChatMessage(val);
  };

  const handleAction = (msg: ChatMessage) => {
    onClose();
    if (msg.actionType === 'open_scanner') onOpenScanner();
    else if (msg.actionType === 'open_classes') onOpenClasses();
    else if (msg.actionType === 'open_meals') onOpenMeals();
    else if (msg.actionType === 'open_stats') onOpenStats();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View
          style={[
            styles.container,
            { backgroundColor: colors.bg, paddingTop: Math.max(insets.top, 16) + 6 },
          ]}
        >
          {/* Top Nav Bar */}
          <View style={[styles.topBar, { borderBottomColor: colors.borderSubtle }]}>
            <View style={styles.topLeft}>
              <IconButton onPress={onClose} accessibilityLabel="Back">
                <Ionicons name="arrow-back" size={20} color={colors.inkPrimary} />
              </IconButton>

              <View style={styles.botIdentity}>
                <Image
                  source={fitbotAvatar}
                  style={styles.botAvatar}
                  contentFit="contain"
                />
                <View>
                  <Text style={[styles.botName, { color: colors.inkStrong }]}>
                    {gymConfig.botName}
                  </Text>
                  <View style={styles.activeRow}>
                    <View
                      style={[
                        styles.activeDot,
                        { backgroundColor: colors.greenActive },
                      ]}
                    />
                    <Text style={[styles.activeText, { color: colors.inkMuted }]}>
                      Always active · Smart Coach
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            <IconButton onPress={resetChat} accessibilityLabel="Reset chat">
              <Ionicons name="refresh-outline" size={19} color={colors.inkPrimary} />
            </IconButton>
          </View>

          {/* Messages */}
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={styles.messagesContent}
            showsVerticalScrollIndicator={false}
          >
            {messages.map((msg, idx) => {
              const showTime = idx === 0;
              if (msg.sender === 'user') {
                return (
                  <View key={msg.id} style={styles.userMsgWrap}>
                    <View style={[styles.userBubble, { backgroundColor: colors.primary }]}>
                      <Text style={styles.userText}>{msg.text}</Text>
                    </View>
                  </View>
                );
              }

              return (
                <View key={msg.id} style={styles.botGroup}>
                  {showTime && (
                    <Text style={[styles.timestamp, { color: colors.inkMuted }]}>
                      {msg.timestamp}
                    </Text>
                  )}

                  <View style={styles.botRow}>
                    <Image
                      source={fitbotAvatarSm}
                      style={styles.botAvatarSm}
                      contentFit="contain"
                    />
                    <View
                      style={[
                        styles.botBubble,
                        { backgroundColor: colors.surfaceMuted },
                      ]}
                    >
                      <Text style={[styles.botText, { color: colors.inkPrimary }]}>
                        {msg.text}
                      </Text>
                      {msg.source === 'gemini' && (
                        <Text style={[styles.aiTag, { color: colors.primary }]}>
                          ✦ Gemini AI
                        </Text>
                      )}
                    </View>
                  </View>

                  {msg.facilityCard && (
                    <Pressable
                      onPress={() => {
                        onClose();
                        onOpenScanner();
                      }}
                      style={[
                        styles.facilityCard,
                        { backgroundColor: colors.primarySoft },
                      ]}
                    >
                      <Text
                        style={[
                          styles.facilityTitle,
                          { color: colors.primaryDark },
                        ]}
                      >
                        {msg.facilityCard.title}
                      </Text>
                      <View style={styles.facilityMetaRow}>
                        <Text style={[styles.facilityMeta, { color: colors.inkPrimary }]}>
                          {msg.facilityCard.distance}
                        </Text>
                        <View style={[styles.metaDot, { backgroundColor: colors.inkMuted }]} />
                        <Text style={[styles.facilityMeta, { color: colors.inkPrimary }]}>
                          {msg.facilityCard.priceText}
                        </Text>
                      </View>
                      <View style={styles.amenityRow}>
                        {msg.facilityCard.amenities.map((am) => (
                          <View
                            key={am}
                            style={[styles.amenityChip, { backgroundColor: colors.card }]}
                          >
                            <Text style={[styles.amenityText, { color: colors.inkMuted }]}>
                              {am}
                            </Text>
                            <Image
                              source={getAmenityIcon(am)}
                              style={styles.amenityIcon}
                              contentFit="contain"
                            />
                          </View>
                        ))}
                      </View>
                    </Pressable>
                  )}

                  {msg.actionType && msg.actionLabel && (
                    <Pressable
                      onPress={() => handleAction(msg)}
                      style={[
                        styles.actionPill,
                        { backgroundColor: colors.activePillBg },
                      ]}
                    >
                      <Ionicons
                        name={
                          msg.actionType === 'open_scanner'
                            ? 'qr-code-outline'
                            : msg.actionType === 'open_meals'
                              ? 'restaurant-outline'
                              : msg.actionType === 'open_classes'
                                ? 'calendar-outline'
                                : 'stats-chart-outline'
                        }
                        size={16}
                        color={colors.white}
                      />
                      <Text style={styles.actionPillText}>{msg.actionLabel}</Text>
                    </Pressable>
                  )}

                  {msg.quickReplies && msg.quickReplies.length > 0 && (
                    <View style={styles.quickReplyStack}>
                      {msg.quickReplies.map((reply) => (
                        <Pressable
                          key={reply}
                          onPress={() => handleSend(reply)}
                          style={({ pressed }) => [
                            styles.quickReplyPill,
                            { backgroundColor: colors.primarySoft },
                            pressed && { opacity: 0.78 },
                          ]}
                        >
                          <Text
                            style={[
                              styles.quickReplyText,
                              { color: colors.primaryDark },
                            ]}
                          >
                            {reply}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>
              );
            })}

            {isBotTyping && (
              <View style={styles.botRow}>
                <Image
                  source={fitbotAvatarSm}
                  style={styles.botAvatarSm}
                  contentFit="contain"
                />
                <View
                  style={[
                    styles.botBubble,
                    styles.typingBubble,
                    { backgroundColor: colors.surfaceMuted },
                  ]}
                >
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={[styles.typingText, { color: colors.inkMuted }]}>
                    {gymConfig.botName} is thinking...
                  </Text>
                </View>
              </View>
            )}
          </ScrollView>

          {/* Bottom Composer */}
          <View
            style={[
              styles.composerBar,
              {
                backgroundColor: colors.bg,
                borderTopColor: colors.borderSubtle,
                paddingBottom: Math.max(insets.bottom, 16) + 8,
              },
            ]}
          >
            <View style={[styles.inputPill, { borderColor: colors.borderInput }]}>
              <TextInput
                style={[styles.input, { color: colors.inkPrimary }]}
                value={draft}
                onChangeText={setDraft}
                placeholder="Ask about workouts, meals, calories..."
                placeholderTextColor={colors.inkMuted}
                returnKeyType="send"
                onSubmitEditing={() => handleSend()}
              />
              <Ionicons name="mic-outline" size={22} color={colors.inkMuted} />
            </View>
            <Pressable
              onPress={() => handleSend()}
              disabled={isBotTyping}
              style={({ pressed }) => [
                styles.sendCircle,
                { backgroundColor: colors.activePillBg },
                (pressed || isBotTyping) && { opacity: 0.7 },
              ]}
              accessibilityLabel="Send message"
            >
              <Ionicons name="paper-plane-outline" size={20} color={colors.white} />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  topLeft: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  botIdentity: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  botAvatar: { width: 44, height: 44 },
  botAvatarSm: { width: 32, height: 32 },
  botName: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20 },
  activeRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  activeDot: { width: 8, height: 8, borderRadius: 4 },
  activeText: { fontFamily: fonts.medium, fontSize: 12 },
  messagesContent: { paddingHorizontal: 24, paddingVertical: 20, gap: 18 },
  botGroup: { gap: 12 },
  timestamp: {
    textAlign: 'center',
    fontFamily: fonts.medium,
    fontSize: 12,
    marginBottom: 4,
  },
  botRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  botBubble: {
    flex: 1,
    padding: 16,
    borderTopRightRadius: 24,
    borderBottomRightRadius: 24,
    borderBottomLeftRadius: 24,
    gap: 6,
  },
  botText: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 23 },
  aiTag: { fontFamily: fonts.bold, fontSize: 10, letterSpacing: 0.4 },
  typingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 0,
    paddingVertical: 12,
  },
  typingText: { fontFamily: fonts.medium, fontSize: 13 },
  userMsgWrap: { alignItems: 'flex-end' },
  userBubble: {
    maxWidth: '82%',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderBottomLeftRadius: 24,
  },
  userText: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: '#FFFFFF' },
  quickReplyStack: { alignItems: 'flex-end', gap: 10 },
  quickReplyPill: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 24 },
  quickReplyText: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22 },
  facilityCard: {
    alignSelf: 'flex-end',
    width: '94%',
    borderRadius: 24,
    padding: 16,
    gap: 8,
    alignItems: 'flex-end',
  },
  facilityTitle: {
    fontFamily: fonts.medium,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'right',
  },
  facilityMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
  },
  facilityMeta: { fontFamily: fonts.medium, fontSize: 13 },
  metaDot: { width: 4, height: 4, borderRadius: 2 },
  amenityRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
  },
  amenityChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  amenityText: { fontFamily: fonts.medium, fontSize: 13 },
  amenityIcon: { width: 18, height: 18 },
  actionPill: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: radii.pill,
  },
  actionPillText: { fontFamily: fonts.medium, fontSize: 14, color: '#FFFFFF' },
  composerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 24,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  inputPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: radii.pill,
    paddingHorizontal: 18,
    height: 48,
    gap: 8,
  },
  input: { flex: 1, fontFamily: fonts.regular, fontSize: 15 },
  sendCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
