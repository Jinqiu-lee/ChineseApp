import React, { useState, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ScreenBackground from '../components/ScreenBackground';
import AvatarPicker from '../components/AvatarPicker';
import AvatarCharacter from '../components/AvatarCharacter';
import useProgress from '../hooks/useProgress';
import { LEVEL_QUOTES } from '../data/emotionalContent';
import { CHARACTER_PARTS, isCharacterPartUnlocked } from '../data/characters';
import { DEEP_NAVY, SLATE_TEAL, CARD_WHITE } from '../constants/colors';

const FoundationsScreen = ({
  currentLevelId,
  onPinyinPress,
  onCharactersPress,            // (partId) => void
  charLessonsPassed = [],       // which character lessons are done, for the Part 2 gate
}) => {
  const [avatarId, setAvatarId] = useState('eileen');
  const { xp, streak } = useProgress();

  useEffect(() => {
    AsyncStorage.getItem('avatarId').then(val => { if (val) setAvatarId(val); }).catch(() => {});
  }, []);

  const handleSelectAvatar = (id) => {
    setAvatarId(id);
    AsyncStorage.setItem('avatarId', id).catch(() => {});
  };

  const todayQuote = (() => {
    const day = new Date().getDay();
    const levelPool = LEVEL_QUOTES[currentLevelId] || LEVEL_QUOTES.hsk1;
    const msgs = levelPool[avatarId] || levelPool.eileen;
    return msgs?.[day] ?? '';
  })();

  return (
    <ScreenBackground levelId={currentLevelId || 'hsk1'}>
      <SafeAreaView style={{ flex: 1 }}>
        <StatusBar barStyle="dark-content" />
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

          <Text style={styles.title}>📖 Chinese Foundations</Text>

          {/* Guide, today's note, streak + XP and the picker — same layout as Home */}
          <View style={styles.avatarSection}>
            <AvatarCharacter avatarId={avatarId} expression="idle" size={160} />

            <View style={styles.avatarMessageBubble}>
              <Text style={styles.avatarMessageText}>{todayQuote}</Text>
            </View>

            <View style={styles.statsRow}>
              <View style={styles.statBadge}>
                <Text style={styles.statBadgeIcon}>🔥</Text>
                <Text style={styles.statBadgeValue}>{streak}</Text>
                <Text style={styles.statBadgeLabel}>day streak</Text>
              </View>
              <View style={styles.statBadge}>
                <Text style={styles.statBadgeIcon}>⭐</Text>
                <Text style={styles.statBadgeValue}>{xp}</Text>
                <Text style={styles.statBadgeLabel}>XP</Text>
              </View>
            </View>

            <AvatarPicker selectedId={avatarId} onSelect={handleSelectAvatar} />
          </View>

          {/* Three compact cards stacked, each about the height of an avatar card */}
          <View style={styles.cardList}>
            {/* Pinyin card */}
            <TouchableOpacity style={styles.card} onPress={onPinyinPress} activeOpacity={0.85}>
              <Text style={styles.cardIcon}>🔊</Text>
              <View style={styles.cardText}>
                <Text style={styles.cardTitle}>Pinyin 拼音</Text>
                <Text style={styles.cardSub}>Chinese Phonetic Alphabet</Text>
              </View>
            </TouchableOpacity>

            {/* The characters course is two halves, each its own card. The
                second opens only once the last lesson of the first is passed. */}
            {CHARACTER_PARTS.map(part => {
              const unlocked = isCharacterPartUnlocked(part.id, charLessonsPassed);
              return (
                <TouchableOpacity
                  key={part.id}
                  style={[styles.card, !unlocked && styles.cardLocked]}
                  onPress={() => unlocked && onCharactersPress?.(part.id)}
                  activeOpacity={unlocked ? 0.85 : 1}
                >
                  <Text style={styles.cardIcon}>{unlocked ? part.icon : '🔒'}</Text>
                  <View style={styles.cardText}>
                    <Text style={[styles.cardTitle, !unlocked && styles.cardLockedText]}>{part.short} 汉字</Text>
                    <Text style={[styles.cardSub, !unlocked && styles.cardLockedText]}>
                      {unlocked ? part.subtitle : `Finish Lesson ${part.unlockedBy} to unlock`}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={{ height: 32 }} />
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
};

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 32, paddingBottom: 20 },

  title: {
    fontSize: 22, fontWeight: '800', color: '#fff', marginBottom: 24, textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.4)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4,
  },

  // Pinyin / Characters 1 / Characters 2 tiles
  cardList: { gap: 10 },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 16, paddingVertical: 13, paddingHorizontal: 18,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15, shadowRadius: 6, elevation: 4,
  },
  cardLocked:     { opacity: 0.55 },
  cardLockedText: { color: SLATE_TEAL },
  cardIcon:    { fontSize: 26 },
  cardText:    { flex: 1 },
  cardTitle:   { fontSize: 16, fontWeight: '700', color: '#1a1a2e', marginBottom: 2 },
  cardSub:     { fontSize: 12, color: '#555' },

  // Guide section — mirrors HomeScreen's avatarSection
  avatarSection: { alignItems: 'center', marginBottom: 24, gap: 12 },
  avatarMessageBubble: {
    backgroundColor: CARD_WHITE, borderRadius: 16,
    borderWidth: 1, borderColor: 'rgba(155,104,70,0.32)',
    paddingHorizontal: 18, paddingVertical: 10, maxWidth: 300,
  },
  avatarMessageText: { color: SLATE_TEAL, fontSize: 13, fontStyle: 'italic', textAlign: 'center', lineHeight: 20 },
  statsRow:  { flexDirection: 'row', gap: 12 },
  statBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: CARD_WHITE, borderRadius: 20, borderWidth: 1,
    borderColor: 'rgba(80,50,0,0.20)', paddingHorizontal: 14, paddingVertical: 7,
  },
  statBadgeIcon:  { fontSize: 16 },
  statBadgeValue: { fontSize: 17, fontWeight: '800', color: DEEP_NAVY },
  statBadgeLabel: { fontSize: 11, color: SLATE_TEAL, fontWeight: '600' },
});

export default FoundationsScreen;
