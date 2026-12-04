import React, { useState, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, StatusBar, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ScreenBackground from '../components/ScreenBackground';
import AvatarPicker from '../components/AvatarPicker';
import AvatarCharacter from '../components/AvatarCharacter';
import useProgress from '../hooks/useProgress';
import AVATARS from '../config/avatarConfig';
import { LEVEL_QUOTES } from '../data/emotionalContent';
import { CHARACTER_PARTS, isCharacterPartUnlocked } from '../data/characters';
import { DEEP_NAVY, SLATE_TEAL, WARM_ORANGE, CARD_WHITE } from '../constants/colors';
import { DEV_UNLOCK_ALL } from '../config/devFlags';

// One colour per course, picked from its background painting: the cobalt sky
// of Pinyin's church, the oleander leaves of Characters 1, the poppies of
// Characters 2.
const COURSE_COLORS = {
  pinyin:      '#2B4596',
  characters1: '#4F7A2A',
  characters2: '#B8402A',
};

const FoundationsScreen = ({
  currentLevelId,
  onPinyinPress,
  onCharactersPress,            // (partId) => void
  charLessonsPassed = [],       // which character lessons are done, for the Part 2 gate
}) => {
  const [avatarId, setAvatarId] = useState('eileen');
  const [favouriteSet, setFavouriteSet] = useState(false);
  const [showFavouritePrompt, setShowFavouritePrompt] = useState(false);
  const { xp, streak } = useProgress();

  // Same favourite-guide flow as Home: the picker only browses; the guide
  // becomes the favourite — and its voice the app's voice — once confirmed.
  useEffect(() => {
    AsyncStorage.getItem('avatarId').then(val => { if (val) { setAvatarId(val); setFavouriteSet(true); } }).catch(() => {});
  }, []);

  const handleSelectAvatar = (id) => {
    setAvatarId(id);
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
            <TouchableOpacity activeOpacity={0.85} onPress={() => setShowFavouritePrompt(p => !p)}>
              <AvatarCharacter avatarId={avatarId} expression="idle" size={160} />
            </TouchableOpacity>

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

          {/* Favourite Guide prompt — appears when user taps the avatar */}
          {showFavouritePrompt && (() => {
            const currentAvatar = AVATARS.find(a => a.id === avatarId);
            if (!currentAvatar) return null;
            return (
              <View style={styles.guidePromptCard}>
                <View style={styles.guidePromptHeader}>
                  <Image source={currentAvatar.images.neutral} style={styles.guidePromptImg} resizeMode="cover" />
                  <View style={styles.guidePromptInfo}>
                    <Text style={styles.guidePromptChinese}>{currentAvatar.chineseName}</Text>
                    <Text style={styles.guidePromptEnglish}>{currentAvatar.englishName}</Text>
                    <Text style={styles.guidePromptHint}>Your guide's voice will be used across all lesson screens.</Text>
                  </View>
                  <TouchableOpacity onPress={() => setShowFavouritePrompt(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Text style={styles.guidePromptClose}>✕</Text>
                  </TouchableOpacity>
                </View>
                <TouchableOpacity
                  style={styles.guidePromptBtn}
                  onPress={() => {
                    AsyncStorage.setItem('avatarId', avatarId).catch(() => {});
                    setFavouriteSet(true);
                    setShowFavouritePrompt(false);
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={styles.guidePromptBtnText}>🎙️ Choose {currentAvatar.englishName} as my Favourite Guide</Text>
                </TouchableOpacity>
                {favouriteSet && (
                  <TouchableOpacity
                    style={styles.guidePromptClearBtn}
                    onPress={() => {
                      AsyncStorage.removeItem('avatarId').catch(() => {});
                      setFavouriteSet(false);
                      setShowFavouritePrompt(false);
                    }}
                  >
                    <Text style={styles.guidePromptClearText}>Use the standard voice instead</Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          })()}

          {/* Three compact cards on a dotted path, like the Chinese Journey.
              Each course has its own colour, taken from its background
              painting, for the dot and the card's text. */}
          <View>
            {[
              { id: 'pinyin', icon: '🔊', title: 'Pinyin 拼音', sub: 'Chinese Phonetic Alphabet', unlocked: true, onPress: onPinyinPress },
              // The characters course is two halves, each its own card. The
              // second opens only once the last lesson of the first is passed.
              ...CHARACTER_PARTS.map(part => {
                const unlocked = DEV_UNLOCK_ALL || isCharacterPartUnlocked(part.id, charLessonsPassed);
                return {
                  id: `characters${part.id}`,
                  icon: unlocked ? part.icon : '🔒',
                  title: `${part.short} 汉字`,
                  sub: unlocked ? part.subtitle : `Finish Lesson ${part.unlockedBy} to unlock`,
                  unlocked,
                  onPress: () => onCharactersPress?.(part.id),
                };
              }),
            ].map((course, index, all) => {
              const color = COURSE_COLORS[course.id];
              return (
                <View key={course.id} style={styles.pathRow}>
                  <View style={styles.pathConnectorCol}>
                    <View style={[styles.pathDot, { backgroundColor: color, borderColor: color }]} />
                    {index < all.length - 1 && <View style={styles.pathLine} />}
                  </View>
                  <TouchableOpacity
                    style={[styles.card, !course.unlocked && styles.cardLocked]}
                    onPress={() => course.unlocked && course.onPress()}
                    activeOpacity={course.unlocked ? 0.85 : 1}
                  >
                    <Text style={styles.cardIcon}>{course.icon}</Text>
                    <View style={styles.cardText}>
                      <Text style={[styles.cardTitle, { color }]}>{course.title}</Text>
                      <Text style={[styles.cardSub, { color }]}>{course.sub}</Text>
                    </View>
                  </TouchableOpacity>
                </View>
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
  // Dotted path, same shape as the Chinese Journey on Home
  pathRow:          { flexDirection: 'row', alignItems: 'flex-start' },
  pathConnectorCol: { alignItems: 'center', width: 32, marginRight: 10, marginTop: 23 },
  pathDot:          { width: 18, height: 18, borderRadius: 9, borderWidth: 2 },
  pathLine:         { width: 2, flex: 1, minHeight: 20, marginVertical: 2, backgroundColor: SLATE_TEAL },
  card: {
    flex: 1, marginBottom: 10,
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 16, paddingVertical: 13, paddingHorizontal: 18,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15, shadowRadius: 6, elevation: 4,
  },
  cardLocked:     { opacity: 0.55 },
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

  // Favourite Guide prompt — same as HomeScreen's
  guidePromptCard:    { backgroundColor: CARD_WHITE, borderRadius: 18, padding: 16, marginBottom: 20, borderWidth: 1.5, borderColor: 'rgba(232,82,42,0.28)' },
  guidePromptHeader:  { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  guidePromptImg:     { width: 56, height: 56, borderRadius: 28 },
  guidePromptInfo:    { flex: 1 },
  guidePromptChinese: { fontSize: 15, fontWeight: '800', color: DEEP_NAVY },
  guidePromptEnglish: { fontSize: 12, color: SLATE_TEAL, fontWeight: '600', marginTop: 1 },
  guidePromptHint:    { fontSize: 11, color: SLATE_TEAL, marginTop: 4, lineHeight: 15 },
  guidePromptClose:   { fontSize: 18, color: SLATE_TEAL, padding: 4 },
  guidePromptBtn:     { backgroundColor: WARM_ORANGE, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  guidePromptBtnText: { fontSize: 14, fontWeight: '800', color: CARD_WHITE },
  guidePromptClearBtn:{ paddingVertical: 10, alignItems: 'center' },
  guidePromptClearText:{ fontSize: 12, color: SLATE_TEAL, fontWeight: '600' },
});

export default FoundationsScreen;
