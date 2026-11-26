import React, { useState, useMemo, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, StatusBar, ActivityIndicator, Animated } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { speakPinyin, speakChinese } from '../utils/tts';
import PinyinLessonExercise from '../components/exercises/PinyinLessonExercise';
import PinyinRecordExercise from '../components/exercises/PinyinRecordExercise';
import PinyinTypeExercise from '../components/exercises/PinyinTypeExercise';
import { buildStage1, buildStage2, buildStage3, buildListenType, buildComprehensive } from '../utils/pinyinLessonGenerator';
import { startRecording, stopAndTranscribe, calculateAccuracy, watchSilence, SPEECH_PASS } from '../utils/speechRecognition';
import ScreenBackground from '../components/ScreenBackground';
import AvatarCharacter from '../components/AvatarCharacter';
import { getAvatar } from '../config/avatarConfig';
import { getPinyinStageMessage } from '../data/emotionalContent';
import { DEEP_NAVY, WARM_ORANGE, SLATE_TEAL, WARM_BROWN, CARD_WHITE, SUCCESS, ERROR } from '../constants/colors';

const STAGE_META = [
  { title: 'Stage 1 · Listen & Identify', icon: '🔊', color: '#FF9F43' },
  { title: 'Stage 2 · Listen & Speak',    icon: '🎙️', color: '#1DD1A1' },
  { title: 'Stage 3 · Visual Spelling',   icon: '✏️',  color: WARM_BROWN },
  { title: 'Stage 4 · Listen & Type',     icon: '⌨️',  color: '#03396c' },
  { title: 'Stage 5 · Comprehensive',     icon: '🏆',  color: '#6B4FA0' },
];
const LAST_STAGE = STAGE_META.length - 1;

export default function PinyinStageScreen({ lessonData, allLessons = [], stageIndex, onComplete, onBack }) {
  const exercises = useMemo(() => {
    if (!lessonData) return [];
    if (stageIndex === 0) return buildStage1(lessonData);
    if (stageIndex === 1) return buildStage2(lessonData);
    if (stageIndex === 2) return buildStage3(lessonData);
    if (stageIndex === 3) return buildListenType(lessonData);
    return buildComprehensive(lessonData, allLessons);
  }, [lessonData, stageIndex]);

  const [current, setCurrent] = useState(0);
  const [score,   setScore]   = useState(0);
  const [done,    setDone]    = useState(false);

  const [guideAvatarId, setGuideAvatarId] = useState('eileen');
  const avatarOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    AsyncStorage.getItem('avatarId').then(id => { if (id) setGuideAvatarId(id); }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => {
      Animated.timing(avatarOpacity, { toValue: 1, duration: 600, useNativeDriver: true }).start();
    }, 400);
    return () => clearTimeout(t);
  }, [done]);

  // Stage 2 recording state
  const [speakRec,          setSpeakRec]          = useState(null);
  const [speakIsRecording,  setSpeakIsRecording]  = useState(false);
  const [speakIsProcessing, setSpeakIsProcessing] = useState(false);
  const [speakResult,       setSpeakResult]       = useState(null);
  const [speakAttempts,     setSpeakAttempts]     = useState(0);

  const meta = STAGE_META[stageIndex] ?? STAGE_META[0];
  const exercise = exercises[current];

  // Stage 2 cards with a recording play it; a whole word without one (爬山,
  // 头发…) is read out from its characters instead.
  const playSpeakItem = (item) => {
    if (item.audio_key) speakPinyin(item.audio_key);
    else if (item.chinese) speakChinese(item.chinese, 'female', item.syllable);
    else speakPinyin(item.syllable);
  };

  // Auto-play audio when Stage 2 card changes; reset recording state
  useEffect(() => {
    if (stageIndex === 1) {
      setSpeakRec(null);
      setSpeakIsRecording(false);
      setSpeakIsProcessing(false);
      setSpeakResult(null);
      setSpeakAttempts(0);
      if (exercise) playSpeakItem(exercise);
    }
  }, [current, stageIndex]);

  const advance = (wasCorrect) => {
    if (wasCorrect) setScore(s => s + 1);
    const next = current + 1;
    if (next >= exercises.length) setDone(true);
    else setCurrent(next);
  };

  // Cancels the auto-stop watcher, and lets it reach the current handler.
  const silenceRef = useRef(null);
  const handleSpeakRecordRef = useRef(null);

  const handleSpeakRecord = async () => {
    if (speakIsRecording) {
      silenceRef.current?.(); silenceRef.current = null;
      setSpeakIsRecording(false);
      setSpeakIsProcessing(true);
      try {
        const item        = exercises[current];
        const hint        = item?.chinese || item?.syllable || '';
        const transcribed = await stopAndTranscribe(speakRec, hint);
        const accuracy    = calculateAccuracy(transcribed, hint);
        setSpeakAttempts(n => n + 1);
        setSpeakResult({ accuracy, transcribed, passed: accuracy >= SPEECH_PASS });
      } catch {
        setSpeakAttempts(n => n + 1);
        setSpeakResult({ accuracy: 0, transcribed: '', passed: false });
      } finally {
        setSpeakIsProcessing(false);
      }
    } else {
      try {
        const rec = await startRecording();
        setSpeakRec(rec);
        setSpeakIsRecording(true);
        // Five seconds of nothing and it stops itself; Stop still works.
        silenceRef.current = watchSilence(rec, () => handleSpeakRecordRef.current?.());
      } catch (e) {
        console.warn('Microphone error:', e);
      }
    }
  };

  handleSpeakRecordRef.current = handleSpeakRecord;

  const handleSpeakTryAgain = () => {
    setSpeakResult(null);
  };

  // Stage 2 speak cards — listen, then record yourself repeating
  const renderSpeakCard = () => {
    const item = exercises[current];
    if (!item) return null;
    return (
      <View style={styles.speakCard}>
        <Text style={styles.speakCardInstr}>🎧 Listen, then record yourself repeating</Text>
        {item.chinese ? (
          <Text style={styles.speakCardChinese}>{item.chinese}</Text>
        ) : null}
        <Text style={styles.speakCardSyllable}>{item.syllable}</Text>
        <Text style={styles.speakCardMeaning}>{item.meaning}</Text>

        <TouchableOpacity
          style={styles.playBtn}
          onPress={() => playSpeakItem(item)}
          activeOpacity={0.75}
        >
          <Text style={styles.playBtnText}>🔊  Play Audio</Text>
        </TouchableOpacity>

        {/* Record button */}
        {!speakResult && (
          <TouchableOpacity
            style={[styles.recordBtn, speakIsRecording && styles.recordBtnActive]}
            onPress={handleSpeakRecord}
            disabled={speakIsProcessing}
            activeOpacity={0.85}
          >
            {speakIsProcessing ? (
              <ActivityIndicator color={CARD_WHITE} size="small" />
            ) : (
              <Text style={styles.recordBtnText}>
                {speakIsRecording ? '⏹  Stop & Check' : '🎙️  Record'}
              </Text>
            )}
          </TouchableOpacity>
        )}

        {/* Recording result */}
        {speakResult && (
          <View style={[styles.speakResultCard, speakResult.passed ? styles.resultPass : styles.resultFail]}>
            <Text style={[styles.speakResultAccuracy, { color: speakResult.passed ? SUCCESS : ERROR }]}>
              {speakResult.passed ? '✓ ' : '✗ '}{speakResult.accuracy}%
              {!speakResult.passed && (
                <Text style={{ fontSize: 13, fontWeight: '600' }}>  {speakAttempts}/5</Text>
              )}
            </Text>
            <Text style={styles.speakResultMsg}>
              {speakResult.passed ? 'Great pronunciation!' : 'Keep practicing!'}
            </Text>
            {!speakResult.passed && speakAttempts < 5 && (
              <TouchableOpacity style={styles.tryAgainBtn} onPress={handleSpeakTryAgain} activeOpacity={0.85}>
                <Text style={styles.tryAgainBtnText}>Try Again · {5 - speakAttempts} left</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.gotItBtn} onPress={() => advance(true)} activeOpacity={0.85}>
              <Text style={styles.gotItText}>{speakResult.passed ? '✓  Next' : 'Continue →'}</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  // Done screen
  if (done) {
    const pct = exercises.length > 0 ? Math.round((score / exercises.length) * 100) : 100;
    const isSpeakStage = stageIndex === 1;
    const av  = getAvatar(guideAvatarId);
    const msg = getPinyinStageMessage(guideAvatarId);
    return (
      <ScreenBackground levelId="pinyin">
        <SafeAreaView style={styles.safe}>
          <View style={styles.doneHeader}>
            <TouchableOpacity onPress={() => onComplete(score, exercises.length, false)} style={styles.doneBackBtn}>
              <Text style={styles.doneBackText}>← Back</Text>
            </TouchableOpacity>
          </View>
          <ScrollView
            contentContainerStyle={styles.doneContainer}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.doneEmoji}>{pct >= 70 ? '🎉' : '💪'}</Text>
            <View style={styles.doneCard}>
              <Text style={styles.doneTitle}>{meta.title}</Text>
              <Text style={styles.doneTitle}>Complete!</Text>
              {!isSpeakStage && (
                <Text style={styles.doneScore}>{score}/{exercises.length} correct · {pct}%</Text>
              )}
              <TouchableOpacity style={styles.doneBtn} onPress={() => onComplete(score, exercises.length, true)} activeOpacity={0.85}>
                <Text style={styles.doneBtnText}>
                  {stageIndex < LAST_STAGE ? `Continue to Stage ${stageIndex + 2} →` : 'Continue to Lesson Quiz →'}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Guide avatar message */}
            <Animated.View style={[styles.avatarMsgCard, { opacity: avatarOpacity }]}>
              <AvatarCharacter avatarId={guideAvatarId} expression="happy" size={68} />
              <Text style={styles.avatarMsgName}>{av?.englishName}</Text>
              <Text style={styles.avatarMsgText}>"{msg}"</Text>
            </Animated.View>
          </ScrollView>
        </SafeAreaView>
      </ScreenBackground>
    );
  }

  const progress      = exercises.length > 0 ? (current / exercises.length) * 100 : 0;
  const isSpeakStage  = stageIndex === 1;
  // Stage 5 mixes every kind, so each question picks its own exercise.
  const isRecord = exercise && (exercise.type === 'listen_record' || exercise.type === 'speak_record');
  const isType   = exercise && exercise.type === 'listen_type';

  return (
    <ScreenBackground levelId="pinyin">
      <SafeAreaView style={styles.safe}>
        <StatusBar barStyle="dark-content" />

        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onBack} style={styles.exitBtn}>
            <Text style={styles.exitText}>✕</Text>
          </TouchableOpacity>
          <View style={styles.progressBg}>
            <View style={[styles.progressFill, { width: `${progress}%`, backgroundColor: meta.color }]} />
          </View>
          <Text style={styles.counter}>{current + 1}/{exercises.length}</Text>
        </View>

        {/* Stage label */}
        <View style={[styles.stageBanner, { borderColor: meta.color + '44' }]}>
          <Text style={[styles.stageBannerText, { color: meta.color }]}>{meta.icon} {meta.title}</Text>
        </View>

        {/* Exercise */}
        {isSpeakStage ? (
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.speakWrapper}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {renderSpeakCard()}
          </ScrollView>
        ) : isRecord ? (
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: 16, flexGrow: 1 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {exercise && (
              <PinyinRecordExercise
                key={current}
                exercise={exercise}
                onCorrect={() => advance(true)}
                onWrong={() => advance(false)}
              />
            )}
          </ScrollView>
        ) : (
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {exercise && (isType ? (
              <PinyinTypeExercise
                key={current}
                exercise={exercise}
                onCorrect={() => advance(true)}
                onWrong={() => advance(false)}
              />
            ) : (
              <PinyinLessonExercise
                key={current}
                exercise={exercise}
                tallChoices                      // same answer size in every stage
                playSyllable={stageIndex >= 2}   // Visual Spelling, and visual questions in Stage 5
                onCorrect={() => advance(true)}
                onWrong={() => advance(false)}
              />
            ))}
          </ScrollView>
        )}
      </SafeAreaView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: 'transparent' },

  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 12, gap: 12,
    backgroundColor: CARD_WHITE,
    borderBottomWidth: 1, borderBottomColor: 'rgba(155,104,70,0.15)',
  },
  exitBtn:      { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  exitText:     { fontSize: 18, color: SLATE_TEAL, fontWeight: '700' },
  progressBg:   { flex: 1, height: 8, backgroundColor: 'rgba(55,73,80,0.22)', borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4 },
  counter:      { fontSize: 13, color: SLATE_TEAL, fontWeight: '600', minWidth: 36, textAlign: 'right' },

  stageBanner: {
    paddingHorizontal: 20, paddingVertical: 8,
    borderBottomWidth: 1, borderTopWidth: 1,
    backgroundColor: CARD_WHITE,
    borderColor: 'rgba(155,104,70,0.18)',
  },
  stageBannerText: { fontSize: 13, fontWeight: '700' },

  // Speak card
  speakWrapper: { flex: 1, justifyContent: 'center', padding: 20 },
  speakCard: {
    backgroundColor: CARD_WHITE, borderRadius: 24, padding: 28, alignItems: 'center', gap: 12,
    borderWidth: 1.5, borderColor: 'rgba(155,104,70,0.25)',
  },
  speakCardInstr:   { fontSize: 14, color: SLATE_TEAL },
  speakCardChinese: { fontSize: 48, fontWeight: '900', color: DEEP_NAVY },
  speakCardSyllable:{ fontSize: 32, fontWeight: '800', color: '#1DD1A1', letterSpacing: 2 },
  speakCardMeaning: { fontSize: 15, color: SLATE_TEAL, fontStyle: 'italic' },
  playBtn: {
    marginTop: 8, backgroundColor: 'rgba(29,209,161,0.12)', borderRadius: 14,
    paddingHorizontal: 24, paddingVertical: 14, borderWidth: 1.5, borderColor: '#1DD1A1',
  },
  playBtnText: { fontSize: 16, fontWeight: '700', color: '#1DD1A1' },
  recordBtn: {
    width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#03396c', borderRadius: 16, paddingVertical: 14, marginTop: 4,
  },
  recordBtnActive: { backgroundColor: ERROR },
  recordBtnText:   { fontSize: 16, fontWeight: '800', color: CARD_WHITE },
  speakResultCard: { width: '100%', borderRadius: 14, padding: 14, alignItems: 'center', borderWidth: 2, gap: 4 },
  resultPass:      { backgroundColor: '#e8f5e9', borderColor: SUCCESS },
  resultFail:      { backgroundColor: '#fde8e8', borderColor: ERROR },
  speakResultAccuracy: { fontSize: 22, fontWeight: '900' },
  speakResultMsg:      { fontSize: 13, color: DEEP_NAVY },
  tryAgainBtn: {
    width: '100%', backgroundColor: WARM_ORANGE, borderRadius: 16,
    paddingVertical: 14, alignItems: 'center', marginTop: 4,
  },
  tryAgainBtnText: { fontSize: 15, fontWeight: '800', color: CARD_WHITE },
  gotItBtn: {
    width: '100%', backgroundColor: '#1DD1A1', borderRadius: 16,
    paddingVertical: 16, alignItems: 'center', marginTop: 4,
  },
  gotItText: { fontSize: 16, fontWeight: '800', color: CARD_WHITE },

  // Avatar guide message card (on done screen)
  avatarMsgCard: {
    backgroundColor: CARD_WHITE, borderRadius: 8, padding: 20,
    alignItems: 'center', width: '100%', gap: 8,
    borderWidth: 1, borderColor: 'rgba(155,104,70,0.18)',
  },
  avatarMsgName: { fontSize: 12, fontWeight: '700', color: WARM_BROWN, letterSpacing: 0.5 },
  avatarMsgText: { fontSize: 14, fontStyle: 'italic', color: DEEP_NAVY, textAlign: 'center', lineHeight: 21 },

  // Done
  doneHeader: {
    paddingHorizontal: 20, paddingVertical: 12,
    backgroundColor: CARD_WHITE,
    borderBottomWidth: 1, borderBottomColor: 'rgba(155,104,70,0.15)',
  },
  doneBackBtn:   { paddingVertical: 8, paddingRight: 12, alignSelf: 'flex-start' },
  doneBackText:  { fontSize: 16, fontWeight: '600', color: WARM_BROWN },
  doneContainer: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 },
  doneEmoji:     { fontSize: 64, marginBottom: 16 },
  doneCard: {
    backgroundColor: CARD_WHITE, borderRadius: 24, padding: 28,
    alignItems: 'center', width: '100%', gap: 8,
    borderWidth: 1, borderColor: 'rgba(155,104,70,0.20)',
  },
  doneTitle:     { fontSize: 26, fontWeight: '900', color: DEEP_NAVY, textAlign: 'center' },
  doneScore:     { fontSize: 18, color: '#1DD1A1', fontWeight: '700', marginTop: 4 },
  doneBtn: {
    backgroundColor: SLATE_TEAL, borderRadius: 16,
    paddingHorizontal: 32, paddingVertical: 16, marginTop: 16, width: '100%', alignItems: 'center',
  },
  doneBtnText: { fontSize: 16, fontWeight: '800', color: CARD_WHITE },
});
