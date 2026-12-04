import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, StatusBar } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ScreenBackground from '../components/ScreenBackground';
import {
  getCharacterPart, previewsForPart, lessonCountForPart, hasCharacterLesson,
} from '../data/characters';
import { DEEP_NAVY, WARM_ORANGE, SLATE_TEAL, WARM_BROWN, CARD_WHITE } from '../constants/colors';
import { DEV_UNLOCK_ALL } from '../config/devFlags';

const LESSON_COLORS = [
  '#25306B', '#1467a3', '#37CAE5', '#84A22F', '#F5DB37',
  '#F9C127', '#B63E2C', '#3B2F21', '#de692f', '#296614',
];

export default function CharactersSystemScreen({
  onBack,
  onSelectLesson,
  part = 1,                 // which half of the course this screen is showing
  quizPassedLessons = [],   // [1, 2, ...] completed lesson ids
  learnDone = {},           // { "char_1": true }
  onContinue,               // after the last lesson: Part 1 → Part 2, Part 2 → Chinese Journey
}) {
  const partInfo = getCharacterPart(part);
  const lessons  = previewsForPart(part);
  const total    = lessonCountForPart(part);
  const [firstId] = partInfo.range;

  // Same rule as Pinyin: the first lesson of the half is open once the half
  // itself is, and every later lesson needs the one before it.
  const isLessonUnlocked = (id) => (DEV_UNLOCK_ALL || id === firstId ? true : quizPassedLessons.includes(id - 1));
  const isLessonCompleted = (id) => quizPassedLessons.includes(id);
  const doneInPart = quizPassedLessons.filter(id => id >= partInfo.range[0] && id <= partInfo.range[1]).length;
  const partComplete = total > 0 && doneInPart >= total;
  const nextLabel = part === 1 ? 'Characters 2' : 'Chinese Journey';

  return (
    <ScreenBackground levelId={`characters${part}`}>
      <SafeAreaView style={styles.safe}>
        <StatusBar barStyle="dark-content" />

        <View style={styles.header}>
          <TouchableOpacity onPress={onBack} style={styles.backBtn}>
            <Text style={styles.backBtnText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{partInfo.title}</Text>
          <View style={{ width: 60 }} />
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.heroCard}>
            <Text style={styles.heroEmoji}>{partInfo.icon}</Text>
            <Text style={styles.heroTitle}>{partInfo.subtitle}</Text>
            <Text style={styles.heroDesc}>
              {total} lessons. Each one teaches strokes, writing rules,
              character construction and real words — then checks what stuck.
            </Text>
            <View style={styles.heroStats}>
              <View style={styles.heroStat}>
                <Text style={styles.heroStatNum}>{doneInPart}/{total}</Text>
                <Text style={styles.heroStatLabel}>Completed</Text>
              </View>
              <View style={styles.heroStatDivider} />
              <View style={styles.heroStat}>
                <Text style={styles.heroStatNum}>5</Text>
                <Text style={styles.heroStatLabel}>Parts / Lesson</Text>
              </View>
              <View style={styles.heroStatDivider} />
              <View style={styles.heroStat}>
                <Text style={styles.heroStatNum}>60%</Text>
                <Text style={styles.heroStatLabel}>Pass to unlock</Text>
              </View>
            </View>
          </View>

          <Text style={styles.sectionLabel}>LESSONS</Text>

          {/* A half with nothing authored yet gets one honest placeholder,
              rather than ten identical "Coming soon" rows. */}
          {lessons.length === 0 && (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyEmoji}>{partInfo.icon}</Text>
              <Text style={styles.emptyTitle}>Being written now</Text>
              <Text style={styles.emptyDesc}>
                Lessons {partInfo.range[0]}–{partInfo.range[1]} will cover {partInfo.subtitle.toLowerCase()}.
                They will appear here as soon as they are ready.
              </Text>
            </View>
          )}

          {lessons.map(lesson => {
            const authored  = hasCharacterLesson(lesson.id);
            const unlocked  = authored && isLessonUnlocked(lesson.id);
            const completed = isLessonCompleted(lesson.id);
            const started   = Boolean(learnDone[`char_${lesson.id}`]);
            const dotColor  = LESSON_COLORS[(lesson.id - 1) % LESSON_COLORS.length];

            return (
              <TouchableOpacity
                key={lesson.id}
                style={[
                  styles.lessonCard,
                  { borderLeftColor: dotColor, borderLeftWidth: 4 },
                  !unlocked && styles.lessonLocked,
                ]}
                onPress={() => unlocked && onSelectLesson(lesson.id)}
                activeOpacity={unlocked ? 0.8 : 1}
              >
                <View style={styles.lessonLeft}>
                  <View style={[styles.lessonDot, { backgroundColor: unlocked ? dotColor : 'rgba(55,73,80,0.2)' }]}>
                    {completed ? <Text style={styles.lessonDotCheck}>✓</Text>
                      : unlocked ? <Text style={styles.lessonDotNum}>{lesson.id}</Text>
                      : <Text style={styles.lessonDotLock}>🔒</Text>}
                  </View>
                  <View style={styles.lessonInfo}>
                    <Text style={[styles.lessonTitle, !unlocked && styles.lockedText]}>{lesson.title}</Text>
                    <Text style={[styles.lessonSubtitle, !unlocked && styles.lockedText]}>{lesson.subtitle}</Text>
                    {!authored && (
                      <Text style={styles.lockHint}>Content not available yet</Text>
                    )}
                    {authored && !unlocked && (
                      <Text style={styles.lockHint}>Finish Lesson {lesson.id - 1} to unlock</Text>
                    )}
                    {unlocked && !completed && started && (
                      <Text style={[styles.lessonProgress, { color: dotColor }]}>Learn done — Recall left</Text>
                    )}
                  </View>
                </View>
                {unlocked && (
                  <Text style={[styles.lessonArrow, { color: dotColor }]}>{completed ? '✓' : '→'}</Text>
                )}
              </TouchableOpacity>
            );
          })}

          {partComplete && (
            <View style={styles.doneCard}>
              <Text style={styles.doneEmoji}>🎉</Text>
              <Text style={styles.doneTitle}>Congratulations!</Text>
              <Text style={styles.doneDesc}>
                You have finished all {total} lessons of {partInfo.title}.
                {part === 1
                  ? ' Next up: radicals and how characters are built.'
                  : ' Now put your characters to work in the Chinese Journey.'}
              </Text>
              <TouchableOpacity style={styles.doneBtn} onPress={onContinue} activeOpacity={0.85}>
                <Text style={styles.doneBtnText}>Continue to {nextLabel} →</Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={{ height: 40 }} />
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: 'transparent' },

  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 12,
    backgroundColor: CARD_WHITE,
    borderBottomWidth: 1, borderBottomColor: 'rgba(155,104,70,0.15)',
  },
  backBtn:     { paddingVertical: 8, paddingRight: 12 },
  backBtnText: { fontSize: 16, fontWeight: '600', color: WARM_BROWN },
  headerTitle: { fontSize: 15, fontWeight: '700', color: DEEP_NAVY },

  content: { padding: 20 },

  // Shown when a half of the course has no lessons written yet.
  emptyCard: {
    backgroundColor: CARD_WHITE, borderRadius: 16, padding: 24, alignItems: 'center', gap: 8,
    borderWidth: 1.5, borderColor: 'rgba(155,104,70,0.2)', borderStyle: 'dashed',
  },
  emptyEmoji: { fontSize: 40 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: DEEP_NAVY },
  emptyDesc:  { fontSize: 14, color: SLATE_TEAL, textAlign: 'center', lineHeight: 20 },

  heroCard: {
    backgroundColor: CARD_WHITE, borderRadius: 8, padding: 24, alignItems: 'center',
    marginBottom: 28, borderWidth: 1, borderColor: 'rgba(155,104,70,0.20)',
  },
  heroEmoji: { fontSize: 44, marginBottom: 8 },
  heroTitle: { fontSize: 22, fontWeight: '900', color: DEEP_NAVY, marginBottom: 8, textAlign: 'center' },
  heroDesc:  { fontSize: 14, color: SLATE_TEAL, lineHeight: 20, textAlign: 'center', marginBottom: 16 },
  heroStats: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  heroStat:  { alignItems: 'center' },
  heroStatNum:   { fontSize: 20, fontWeight: '900', color: SLATE_TEAL },
  heroStatLabel: { fontSize: 11, color: SLATE_TEAL, marginTop: 2 },
  heroStatDivider: { width: 1, height: 32, backgroundColor: 'rgba(155,104,70,0.20)' },

  sectionLabel: {
    fontSize: 11, fontWeight: '800', color: SLATE_TEAL,
    letterSpacing: 1.5, marginBottom: 12,
    backgroundColor: CARD_WHITE, paddingHorizontal: 12, paddingVertical: 5,
    borderRadius: 8, alignSelf: 'flex-start',
  },

  lessonCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: CARD_WHITE, borderRadius: 8, padding: 16,
    marginBottom: 10, borderWidth: 1.5, borderColor: 'rgba(155,104,70,0.15)',
    borderLeftWidth: 4, gap: 12, overflow: 'hidden',
  },
  lessonLocked: { borderColor: 'rgba(155,104,70,0.10)', opacity: 0.6 },
  lessonLeft:   { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  lessonDot: {
    width: 40, height: 40, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  lessonDotCheck: { fontSize: 16, fontWeight: '900', color: CARD_WHITE },
  lessonDotNum:   { fontSize: 14, fontWeight: '900', color: CARD_WHITE },
  lessonDotLock:  { fontSize: 14 },
  lessonInfo:     { flex: 1, gap: 2 },
  lessonTitle:    { fontSize: 15, fontWeight: '800', color: DEEP_NAVY },
  lessonSubtitle: { fontSize: 12, color: SLATE_TEAL },
  lessonProgress: { fontSize: 11, marginTop: 2 },
  lockHint:       { fontSize: 11, color: SLATE_TEAL, marginTop: 2 },
  lockedText:     { color: 'rgba(55,73,80,0.45)' },
  lessonArrow:    { fontSize: 18, fontWeight: '700' },

  // Shown under the list once every lesson of this half is passed.
  doneCard: {
    backgroundColor: CARD_WHITE, borderRadius: 12, padding: 24, alignItems: 'center', gap: 8,
    marginTop: 16, borderWidth: 2, borderColor: 'rgba(155,104,70,0.35)',
  },
  doneEmoji:   { fontSize: 40 },
  doneTitle:   { fontSize: 20, fontWeight: '900', color: DEEP_NAVY },
  doneDesc:    { fontSize: 14, color: SLATE_TEAL, textAlign: 'center', lineHeight: 20 },
  doneBtn: {
    marginTop: 8, backgroundColor: WARM_ORANGE, borderRadius: 10,
    paddingVertical: 12, paddingHorizontal: 20,
  },
  doneBtnText: { fontSize: 15, fontWeight: '800', color: CARD_WHITE },
});
