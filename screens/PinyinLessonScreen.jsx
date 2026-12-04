import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, StatusBar, Modal, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { speakPinyin, speakChinese } from '../utils/tts';
import { SOUND_PICTURES } from '../data/pinyin/soundPictures';
import { SOUND_IMAGES, WORD_IMAGES } from '../data/pinyin/pinyinImages';
import PinyinTypeExercise from '../components/exercises/PinyinTypeExercise';
import { wordQuestion } from '../utils/pinyinLessonGenerator';
import ScreenBackground from '../components/ScreenBackground';
import { DEEP_NAVY, WARM_ORANGE, SLATE_TEAL, WARM_BROWN, CARD_WHITE } from '../constants/colors';
import { DEV_UNLOCK_ALL } from '../config/devFlags';

// A word's or sound's picture where one exists, else its emoji — the picture
// takes the emoji's place at the emoji's size.
function Pic({ word, sound, emoji, size, style }) {
  const src = (sound && SOUND_IMAGES[sound]) || (word && WORD_IMAGES[word]);
  if (src) {
    return <Image source={src} style={[{ width: size, height: size, borderRadius: size / 5 }, style]} resizeMode="cover" />;
  }
  return emoji ? <Text style={[{ fontSize: Math.round(size * 0.84), lineHeight: size }, style]}>{emoji}</Text> : null;
}

const TONE_COLORS = ['#FF6B6B', '#FF9F43', '#1DD1A1', '#54A0FF'];
const TONE_NAMES  = ['1st Tone', '2nd Tone', '3rd Tone', '4th Tone'];

// Diacritic tone marks for each final — used in the tones popup
const FINAL_TONES = {
  'a':  ['ā','á','ǎ','à'],   'o':  ['ō','ó','ǒ','ò'],   'e':  ['ē','é','ě','è'],
  'i':  ['ī','í','ǐ','ì'],   'u':  ['ū','ú','ǔ','ù'],   'ü':  ['ǖ','ǘ','ǚ','ǜ'],
  'ai': ['āi','ái','ǎi','ài'],  'ei': ['ēi','éi','ěi','èi'],
  'ui': ['uī','uí','uǐ','uì'],  'ao': ['āo','áo','ǎo','ào'],
  'ou': ['ōu','óu','ǒu','òu'],  'iu': ['iū','iú','iǔ','iù'],
  'ie': ['iē','ié','iě','iè'],  'üe': ['üē','üé','üě','üè'],
  'er': ['ēr','ér','ěr','èr'],
  'an': ['ān','án','ǎn','àn'],  'en': ['ēn','én','ěn','èn'],
  'in': ['īn','ín','ǐn','ìn'],  'un': ['ūn','ún','ǔn','ùn'],
  'ün': ['ǖn','ǘn','ǚn','ǜn'],
  'ang': ['āng','áng','ǎng','àng'],  'eng': ['ēng','éng','ěng','èng'],
  'ing': ['īng','íng','ǐng','ìng'],  'ong': ['ōng','óng','ǒng','òng'],
  'ia':  ['iā','iá','iǎ','ià'],   'iao': ['iāo','iáo','iǎo','iào'],
  'ian': ['iān','ián','iǎn','iàn'], 'iang':['iāng','iáng','iǎng','iàng'],
  'ua':  ['uā','uá','uǎ','uà'],   'uai': ['uāi','uái','uǎi','uài'],
  'uo':  ['uō','uó','uǒ','uò'],   'uan': ['uān','uán','uǎn','uàn'],
  'uang':['uāng','uáng','uǎng','uàng'], 'üan':['üān','üán','üǎn','üàn'],
};

export default function PinyinLessonScreen({
  lessonData,
  stageProgress = [],     // e.g. [0,1,2] = stages 0,1,2 done
  quizPassed = false,
  learnDone = false,
  initialTab = 'learn',
  hskLessonTopic = '',    // topic of the linked HSK lesson
  onBack,
  onStartStage,           // (stageIndex: 0|1|2|3) => void
  onLearnComplete,        // called when user taps "Start Practice" to unlock Practice
  onTakeQuiz,
  onOpenHSKLesson,        // () => void — navigates to the corresponding HSK lesson
}) {
  const [tab,           setTab]           = useState(initialTab); // 'learn' | 'practice'
  const [selectedFinal, setSelectedFinal] = useState(null);  // opens tone popup
  const [learnStep,     setLearnStep]     = useState(0);     // which Learn screen
  const [tryIndex,      setTryIndex]      = useState(null);  // Key Rules typing question on screen, or null

  const isStageUnlocked = (index) => {
    if (DEV_UNLOCK_ALL) return true;
    if (!learnDone) return false;
    if (index === 0) return true;
    return stageProgress.includes(index - 1);
  };

  if (!lessonData) return null;

  const STAGE_COLORS = ['#296614', '#f99e27', '#943012', '#03396c', '#6B4FA0'];

  const stages = [
    { index: 0, title: 'Stage 1 · Listen & Identify', desc: 'Hear audio → pick tone, initial, or final',            icon: '🔊' },
    { index: 1, title: 'Stage 2 · Listen & Speak',    desc: 'Listen to the syllable, then record yourself saying it', icon: '🎙️' },
    { index: 2, title: 'Stage 3 · Visual Spelling',   desc: 'See written syllable → identify tone/parts',            icon: '✏️' },
    { index: 3, title: 'Stage 4 · Listen & Type',     desc: 'Hear a sound or word → type its pinyin',                icon: '⌨️' },
    { index: 4, title: 'Stage 5 · Comprehensive',     desc: 'Every question type, plus earlier lessons',             icon: '🏆' },
  ];

  const allStagesDone = stages.every(st => stageProgress.includes(st.index));

  const renderLearnTab = () => {
    const content = lessonData.learn_content || {};
    const tones = content.tones || [];
    const rules = content.rules || [];
    const newFinals      = lessonData.new_finals      || [];
    const newInitials    = lessonData.new_initials    || [];
    const reviewInitials = lessonData.review_initials || [];
    const reviewFinals   = lessonData.review_finals   || [];
    const singleFinals = new Set(lessonData.single_finals || []);
    const wholeSyl    = lessonData.whole_syllables || {};

    const soundGroups = [
      { label: 'NEW INITIALS (声母)',        items: newInitials,    kind: 'initial' },
      { label: 'NEW FINALS (韵母)',          items: newFinals,      kind: 'final' },
      { label: 'REVIEW INITIALS (复习声母)', items: reviewInitials, kind: 'initial', review: true },
      { label: 'REVIEW FINALS (复习韵母)',   items: reviewFinals,   kind: 'final',   review: true },
    ].filter(g => g.items.length > 0);

    // The Learn session runs as up to three screens; a screen with nothing to
    // show for this lesson (Lessons 8 and 9 teach no new sounds) is skipped.
    const steps = [
      {
        id: 'sounds', label: 'Sounds',
        has: soundGroups.length > 0 || tones.length > 0 || Object.keys(wholeSyl).length > 0,
        render: () => (
          <>
            {/* Every initial and final of the lesson in one frame, each with a
                picture word that carries the sound (b → 播 bō 📻). */}
            {soundGroups.length > 0 && (
              <View style={styles.soundFrame}>
                <Text style={styles.soundFrameHint}>Tap a sound to hear it · tap the word under it to hear the word</Text>
                {soundGroups.map((group, gi) => (
                  <React.Fragment key={group.label}>
                    <Text style={[styles.soundGroupLabel, group.review && styles.soundGroupLabelReview, gi > 0 && { marginTop: 14 }]}>
                      {group.label}
                    </Text>
                    <View style={styles.soundGrid}>
                      {group.items.map(sound => {
                        const pic = SOUND_PICTURES[sound];
                        const opensTones = group.kind === 'final' && !group.review && !singleFinals.has(sound);
                        return (
                          <TouchableOpacity
                            key={sound}
                            style={styles.soundTile}
                            onPress={() => (opensTones ? setSelectedFinal(sound) : speakPinyin(sound))}
                            activeOpacity={0.7}
                          >
                            {pic ? <Pic sound={sound} emoji={pic.emoji} size={36} /> : null}
                            <Text style={[
                              styles.soundLetter,
                              group.kind === 'final' ? styles.soundLetterFinal : styles.soundLetterInitial,
                              group.review && styles.soundLetterReview,
                            ]}>
                              {sound}{opensTones ? <Text style={styles.soundArrow}> ↗</Text> : null}
                            </Text>
                            {/* The picture word has its own tap: it reads the word, not the letter */}
                            {pic ? (
                              <TouchableOpacity
                                onPress={() => speakChinese(pic.word, 'female', pic.pinyin)}
                                hitSlop={{ top: 6, bottom: 8, left: 6, right: 6 }}
                                activeOpacity={0.6}
                              >
                                <Text style={styles.soundWord}>{pic.word} {pic.pinyin}</Text>
                              </TouchableOpacity>
                            ) : null}
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </React.Fragment>
                ))}
              </View>
            )}

            {/* Tones reference */}
            {tones.length > 0 && (
              <>
                <Text style={[styles.sectionLabel, { marginTop: (newInitials.length > 0 || newFinals.length > 0 || reviewInitials.length > 0 || reviewFinals.length > 0) ? 24 : 0 }]}>THE FOUR TONES</Text>
                {tones.map((t, i) => (
                  <TouchableOpacity
                    key={i}
                    style={[styles.toneRow, { borderColor: TONE_COLORS[t.tone - 1] + '88' }]}
                    onPress={() => speakPinyin(t.example_syllable)}
                    activeOpacity={0.75}
                  >
                    <View style={[styles.toneBadge, { backgroundColor: TONE_COLORS[t.tone - 1] }]}>
                      <Text style={styles.toneBadgeText}>{t.tone}</Text>
                    </View>
                    <View style={styles.toneInfo}>
                      <Text style={[styles.toneMark, { color: TONE_COLORS[t.tone - 1] }]}>{t.mark ?? ''}</Text>
                      <Text style={styles.toneName}>{t.name}</Text>
                      <Text style={styles.toneDesc}>{t.desc}</Text>
                      <Text style={styles.toneExample}>{t.example_syllable} · "{t.example_meaning}"</Text>
                    </View>
                    <Text style={styles.audioBtn}>🔊</Text>
                  </TouchableOpacity>
                ))}
              </>
            )}

            {/* Whole syllables */}
            {Object.entries(wholeSyl).map(([group, items]) => (
              <React.Fragment key={group}>
                <Text style={[styles.sectionLabel, { marginTop: 24 }]}>
                  {group.replace(/_/g, ' ').toUpperCase()}
                </Text>
                <View style={styles.chipsRow}>
                  {items.map((syl, i) => (
                    <TouchableOpacity key={i} style={styles.chipWhole} onPress={() => speakPinyin(syl)} activeOpacity={0.75}>
                      <Text style={styles.chipWholeText}>{syl}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </React.Fragment>
            ))}
          </>
        ),
      },
      {
        id: 'rules', label: 'Key Rules',
        has: true, // every lesson shows the Listen & Type rules
        render: () => (
          <>
            {/* Rules */}
            {rules.length > 0 && (
              <>
                <Text style={[styles.sectionLabel, { marginTop: 24 }]}>KEY RULES</Text>
                <View style={styles.rulesBox}>
                  {/* A rule is plain text, or { text, examples } with words that show it */}
                  {rules.map((rule, i) => (
                    <View key={i}>
                      <Text style={styles.ruleText}>• {rule.text ?? rule}</Text>
                      {(rule.examples || []).map((ex, j) => (
                        <TouchableOpacity
                          key={j}
                          style={styles.ruleExample}
                          onPress={() => speakPinyin(ex.audio_key || ex.pinyin)}
                          activeOpacity={0.75}
                        >
                          <Pic word={ex.chinese} emoji={ex.emoji} size={26} />
                          <Text style={styles.ruleExamplePinyin}>{ex.pinyin}</Text>
                          <Text style={styles.ruleExampleChinese}>{ex.chinese}</Text>
                          <Text style={styles.ruleExampleMeaning}>{ex.meaning}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  ))}
                </View>
              </>
            )}

            {/* Try it: this lesson's two Listen & Type questions, one per screen */}
            {(lessonData.learn_content?.type_exercises || []).length > 0 && (
              <TouchableOpacity style={styles.tryItBtn} onPress={() => setTryIndex(0)} activeOpacity={0.85}>
                <Text style={styles.tryItBtnText}>⌨️ Try it — Listen & Type</Text>
                <Text style={styles.tryItBtnArrow}>→</Text>
              </TouchableOpacity>
            )}

            {/* Sandhi rules */}
            {lessonData.sandhi_rules && (
              <>
                <Text style={[styles.sectionLabel, { marginTop: 24 }]}>TONE SANDHI RULES</Text>
                {['yi','bu'].map(key => {
                  const s = lessonData.sandhi_rules[key];
                  if (!s) return null;
                  return (
                    <View key={key} style={styles.sandhiBox}>
                      <Text style={styles.sandhiTitle}>{key === 'yi' ? '一 (yī)' : '不 (bù)'}</Text>
                      {s.rules.map((r, i) => (
                        <View key={i} style={styles.sandhiRow}>
                          <Text style={styles.sandhiArrow}>→</Text>
                          <Text style={styles.sandhiRule}>{r.example_pinyin} — {r.meaning}</Text>
                        </View>
                      ))}
                    </View>
                  );
                })}
              </>
            )}

            {/* Neutral tone words */}
            {lessonData.neutral_tone_words && (
              <>
                <Text style={[styles.sectionLabel, { marginTop: 24 }]}>NEUTRAL TONE WORDS (轻声)</Text>
                <View style={styles.wordGrid}>
                  {lessonData.neutral_tone_words.map((w, i) => (
                    <TouchableOpacity key={i} style={styles.wordCard} onPress={() => speakPinyin(w.audio_key || w.pinyin)} activeOpacity={0.75}>
                      <Pic word={w.word} emoji={w.emoji} size={24} style={styles.wordPic} />
                      <Text style={styles.wordChinese}>{w.word}</Text>
                      <Text style={styles.wordPinyin}>{w.pinyin}</Text>
                      <Text style={styles.wordMeaning}>{w.meaning}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}

            {/* Erhua words */}
            {lessonData.erhua_words && (
              <>
                <Text style={[styles.sectionLabel, { marginTop: 24 }]}>ERHUA WORDS (儿化)</Text>
                <View style={styles.wordGrid}>
                  {lessonData.erhua_words.map((w, i) => (
                    <TouchableOpacity key={i} style={styles.wordCard} onPress={() => speakPinyin(w.audio_key || w.pinyin)} activeOpacity={0.75}>
                      <Pic word={w.word} emoji={w.emoji} size={24} style={styles.wordPic} />
                      <Text style={styles.wordChinese}>{w.word}</Text>
                      <Text style={styles.wordPinyin}>{w.pinyin}</Text>
                      <Text style={styles.wordMeaning}>{w.meaning}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}
          </>
        ),
      },
      {
        id: 'spelling', label: 'Spelling',
        has: (content.spelling_rules || []).length > 0,
        render: () => (
          <>
            {/* Spelling rules — always visible */}
            {(lessonData.learn_content?.spelling_rules || []).length > 0 && (
              <>
                <Text style={[styles.sectionLabel, { marginTop: 24 }]}>✏️ SPELLING RULES</Text>
                {(lessonData.learn_content.spelling_rules).map((rule, i) => (
                  <View key={i} style={styles.spellingRule}>
                    <Text style={styles.spellingRuleTitle}>{rule.title}</Text>
                    <Text style={styles.spellingRuleText}>{rule.rule}</Text>
                    {(rule.examples || []).map((ex, j) => (
                      <React.Fragment key={j}>
                        <TouchableOpacity
                          style={styles.spellingExample}
                          onPress={() => speakPinyin(ex.audio_key || ex.pinyin)}
                          activeOpacity={0.75}
                        >
                          <Text style={styles.spellingExPinyin}>{ex.pinyin}</Text>
                          {ex.note ? <Text style={styles.spellingExNote}>{ex.note}</Text> : null}
                          <Text style={styles.spellingExAudio}>🔊</Text>
                        </TouchableOpacity>
                        {ex.word ? (
                          <TouchableOpacity
                            style={styles.spellingWordPill}
                            // A one-character word sounds the same as its syllable, so it uses
                            // that recording (呢 → ne0); a longer word uses its own recording
                            // (word_audio_key) where there is one, else is read from the characters.
                            onPress={() => (ex.word_audio_key
                              ? speakPinyin(ex.word_audio_key)
                              : ex.word.length === 1 && ex.audio_key
                                ? speakPinyin(ex.audio_key)
                                : speakChinese(ex.word, 'female', ex.word_pinyin || ex.pinyin))}
                            activeOpacity={0.75}
                          >
                            <Pic word={ex.word} emoji={ex.emoji} size={19} style={styles.spellingWordEmoji} />
                            <Text style={styles.spellingWordChar}>{ex.word}</Text>
                            {ex.word_pinyin ? <Text style={styles.spellingWordPinyin}>{ex.word_pinyin}</Text> : null}
                            <Text style={styles.spellingWordDot}> · </Text>
                            <Text style={styles.spellingWordMeaning}>{ex.meaning}</Text>
                          </TouchableOpacity>
                        ) : null}
                      </React.Fragment>
                    ))}
                  </View>
                ))}
              </>
            )}
          </>
        ),
      },
    ].filter(st => st.has);

    const stepIndex = Math.min(learnStep, Math.max(steps.length - 1, 0));
    const step = steps[stepIndex];
    const isLastStep = stepIndex >= steps.length - 1;
    const goToStep = (i) => setLearnStep(i);

    return (
      <ScrollView
        key={`learn-${stepIndex}`}
        contentContainerStyle={styles.tabContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"     // Check works with the keyboard up
        automaticallyAdjustKeyboardInsets       // keep the typing box above the keyboard (iOS)
      >

        {/* Step indicator: 1 Sounds · 2 Key Rules · 3 Spelling — tap to jump */}
        {steps.length > 1 && (
          <View style={styles.stepRow}>
            {steps.map((st, i) => (
              <TouchableOpacity
                key={st.id}
                style={[styles.stepPill, i === stepIndex && styles.stepPillActive, i < stepIndex && styles.stepPillDone]}
                onPress={() => goToStep(i)}
                disabled={i === stepIndex}
                activeOpacity={0.75}
              >
                <Text style={[styles.stepPillText, i === stepIndex && styles.stepPillTextActive]}>
                  {i < stepIndex ? '✓' : i + 1} {st.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {step?.render()}

        {/* Back / Next between screens; the last screen ends in Start Practice */}
        <View style={styles.stepNav}>
          {stepIndex > 0 && (
            <TouchableOpacity style={styles.stepBackBtn} onPress={() => goToStep(stepIndex - 1)} activeOpacity={0.8}>
              <Text style={styles.stepBackText}>← Back</Text>
            </TouchableOpacity>
          )}
          {!isLastStep && (
            <TouchableOpacity style={styles.stepNextBtn} onPress={() => goToStep(stepIndex + 1)} activeOpacity={0.85}>
              <Text style={styles.stepNextText}>Next: {steps[stepIndex + 1].label} →</Text>
            </TouchableOpacity>
          )}
        </View>

        {isLastStep && (
          <TouchableOpacity
            style={styles.startPracticeBtn}
            onPress={() => onLearnComplete ? onLearnComplete() : setTab('practice')}
            activeOpacity={0.85}
          >
            <Text style={styles.startPracticeBtnText}>🎯 Start Practice</Text>
            <Text style={styles.startPracticeBtnSub}>{stages.length} stages</Text>
          </TouchableOpacity>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    );
  };

  const renderPracticeTab = () => (
    <ScrollView contentContainerStyle={styles.tabContent} showsVerticalScrollIndicator={false}>
      {!learnDone ? (
        <View style={styles.practiceLockedBanner}>
          <Text style={styles.practiceLockedEmoji}>🔒</Text>
          <Text style={styles.practiceLockedTitle}>Complete Learn First</Text>
          <Text style={styles.practiceLockedSub}>
            Go through the Learn session and tap "Start Practice" to unlock these stages.
          </Text>
        </View>
      ) : (
        <Text style={styles.practiceIntro}>
          Complete all 5 stages, then take the Lesson Quiz to unlock the next lesson.
        </Text>
      )}

      {stages.map(stage => {
        const done = stageProgress.includes(stage.index);
        const unlocked = isStageUnlocked(stage.index);
        return (
          <TouchableOpacity
            key={stage.index}
            style={[styles.stageCard, done && styles.stageCardDone, !unlocked && styles.stageCardLocked]}
            onPress={() => unlocked && onStartStage(stage.index)}
            activeOpacity={unlocked ? 0.85 : 1}
          >
            <View style={styles.stageLeft}>
              <View style={[styles.stageDot, { backgroundColor: unlocked ? STAGE_COLORS[stage.index] : 'rgba(55,73,80,0.18)' }]}>
                {done
                  ? <Text style={styles.stageDotCheck}>✓</Text>
                  : unlocked
                    ? <Text style={styles.stageDotNum}>{stage.index + 1}</Text>
                    : <Text style={styles.stageDotLock}>🔒</Text>
                }
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.stageTitle, !unlocked && styles.stageTitleLocked]}>{stage.title}</Text>
                <Text style={styles.stageDesc}>{stage.desc}</Text>
              </View>
            </View>
            {unlocked && <Text style={styles.stageArrow}>{done ? '↩' : '→'}</Text>}
          </TouchableOpacity>
        );
      })}

      {/* Lesson Quiz */}
      <TouchableOpacity
        style={[styles.quizBtn, !allStagesDone && styles.quizBtnLocked]}
        onPress={() => allStagesDone && onTakeQuiz()}
        activeOpacity={allStagesDone ? 0.85 : 1}
      >
        <Text style={styles.quizBtnEmoji}>{quizPassed ? '🏆' : allStagesDone ? '🎯' : '🔒'}</Text>
        <View style={{ flex: 1 }}>
          <Text style={[styles.quizBtnTitle, !allStagesDone && styles.lockedText]}>
            Lesson Quiz
          </Text>
          <Text style={[styles.quizBtnSub, !allStagesDone && styles.lockedText]}>
            {quizPassed
              ? 'Passed! 🎉'
              : allStagesDone
                ? '15 questions · Need 60% to pass'
                : 'Complete all 5 stages first'}
          </Text>
        </View>
        {allStagesDone && !quizPassed && <Text style={styles.stageArrow}>→</Text>}
      </TouchableOpacity>

      <View style={{ height: 40 }} />
    </ScrollView>
  );

  return (
    <ScreenBackground levelId="pinyin">
      <SafeAreaView style={styles.safe}>
        <StatusBar barStyle="dark-content" />

        <View style={styles.header}>
          <TouchableOpacity onPress={onBack} style={styles.backBtn}>
            <Text style={styles.backBtnText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {lessonData.emoji} Lesson {lessonData.id}
          </Text>
          <View style={{ width: 60 }} />
        </View>

        {/* Lesson title card */}
        <View style={styles.lessonBanner}>
          <Text style={styles.bannerTitle}>{lessonData.title}</Text>
          <Text style={styles.bannerSub}>{lessonData.subtitle}</Text>
          <Text style={styles.bannerDesc}>{lessonData.description}</Text>
        </View>

        {/* HSK lesson context banner */}
        <TouchableOpacity
          style={styles.hskBanner}
          onPress={() => onOpenHSKLesson && onOpenHSKLesson()}
          activeOpacity={0.8}
        >
          <Text style={styles.hskBannerEmoji}>📖</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.hskBannerTitle}>
              {`HSK 1 · Lesson ${lessonData?.id}${hskLessonTopic ? ` — ${hskLessonTopic}` : ''}`}
            </Text>
            <Text style={styles.hskBannerSub}>Practice this pinyin in context →</Text>
          </View>
          <Text style={styles.hskBannerArrow}>→</Text>
        </TouchableOpacity>

        {/* Tabs */}
        <View style={styles.tabs}>
          {['learn','practice'].map(t => (
            <TouchableOpacity
              key={t}
              style={[styles.tab, tab === t && styles.tabActive]}
              onPress={() => setTab(t)}
            >
              <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
                {t === 'learn' ? '📖 Learn' : '🎯 Practice'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {tab === 'learn' ? renderLearnTab() : renderPracticeTab()}

        {/* Key Rules "Try it": the lesson's own typing questions, each on its
            own screen laid out like a practice stage. */}
        <Modal visible={tryIndex !== null} animationType="slide" onRequestClose={() => setTryIndex(null)}>
          {tryIndex !== null && (() => {
            const tries = lessonData.learn_content?.type_exercises || [];
            const exercise = wordQuestion(tries[tryIndex]);
            const next = () => setTryIndex(i => (i + 1 < tries.length ? i + 1 : null));
            return (
              <ScreenBackground levelId="pinyin">
                <SafeAreaView style={{ flex: 1 }}>
                  <View style={styles.tryHeader}>
                    <TouchableOpacity onPress={() => setTryIndex(null)} style={styles.tryExitBtn}>
                      <Text style={styles.tryExitText}>✕</Text>
                    </TouchableOpacity>
                    <Text style={styles.tryHeaderTitle}>Try it</Text>
                    <Text style={styles.tryCounter}>{tryIndex + 1}/{tries.length}</Text>
                  </View>
                  <View style={styles.tryBanner}>
                    <Text style={styles.tryBannerText}>⌨️ Listen & Type</Text>
                  </View>
                  <ScrollView
                    style={{ flex: 1 }}
                    contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
                    keyboardShouldPersistTaps="handled"
                    automaticallyAdjustKeyboardInsets
                    showsVerticalScrollIndicator={false}
                  >
                    {exercise && (
                      <PinyinTypeExercise key={tryIndex} exercise={exercise} onCorrect={next} onWrong={next} />
                    )}
                  </ScrollView>
                </SafeAreaView>
              </ScreenBackground>
            );
          })()}
        </Modal>

        {/* Final Tones Popup */}
        <Modal
          visible={!!selectedFinal}
          transparent
          animationType="slide"
          onRequestClose={() => setSelectedFinal(null)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  Tones for: <Text style={styles.modalFinal}>{selectedFinal}</Text>
                </Text>
                <TouchableOpacity onPress={() => setSelectedFinal(null)} style={styles.modalCloseBtn}>
                  <Text style={styles.modalCloseText}>✕</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.modalSub}>Tap each card to hear the tone</Text>

              {(FINAL_TONES[selectedFinal] || []).map((mark, i) => (
                <TouchableOpacity
                  key={i}
                  style={[styles.modalToneCard, { borderColor: TONE_COLORS[i] + '99', backgroundColor: TONE_COLORS[i] + '15' }]}
                  onPress={() => speakPinyin(mark)}
                  activeOpacity={0.75}
                >
                  <View style={[styles.modalToneBadge, { backgroundColor: TONE_COLORS[i] }]}>
                    <Text style={styles.modalToneBadgeNum}>{i + 1}</Text>
                  </View>
                  <Text style={[styles.modalToneMark, { color: TONE_COLORS[i] }]}>{mark}</Text>
                  <Text style={styles.modalToneName}>{TONE_NAMES[i]}</Text>
                  <Text style={styles.modalAudioIcon}>🔊</Text>
                </TouchableOpacity>
              ))}

              {!FINAL_TONES[selectedFinal] && (
                <Text style={styles.modalNoTones}>Tone variants not available for this final.</Text>
              )}
            </View>
          </View>
        </Modal>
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
  headerTitle: { fontSize: 15, fontWeight: '700', color: DEEP_NAVY, flex: 1, textAlign: 'center' },

  lessonBanner: {
    paddingHorizontal: 20, paddingVertical: 16,
    borderBottomWidth: 1, borderBottomColor: 'rgba(155,104,70,0.15)',
    backgroundColor: CARD_WHITE,
  },
  bannerTitle: { fontSize: 18, fontWeight: '900', color: DEEP_NAVY, marginBottom: 2 },
  bannerSub:   { fontSize: 13, color: SLATE_TEAL, marginBottom: 4 },
  bannerDesc:  { fontSize: 13, color: SLATE_TEAL, lineHeight: 18 },

  // HSK lesson link banner
  hskBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: CARD_WHITE,
    paddingHorizontal: 20, paddingVertical: 13,
    borderBottomWidth: 1.5, borderBottomColor: 'rgba(155,104,70,0.25)',
    borderTopWidth: 1, borderTopColor: 'rgba(155,104,70,0.10)',
  },
  hskBannerEmoji:  { fontSize: 24 },
  hskBannerTitle:  { fontSize: 13, fontWeight: '700', color: SLATE_TEAL, marginBottom: 2 },
  hskBannerSub:    { fontSize: 12, color: WARM_BROWN },
  hskBannerArrow:  { fontSize: 18, color: WARM_BROWN, fontWeight: '700' },

  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: 'rgba(155,104,70,0.15)', backgroundColor: CARD_WHITE },
  tab:          { flex: 1, paddingVertical: 14, alignItems: 'center' },
  tabActive:    { borderBottomWidth: 2, borderBottomColor: WARM_ORANGE },
  tabText:      { fontSize: 14, fontWeight: '700', color: SLATE_TEAL },
  tabTextActive:{ color: WARM_ORANGE },

  tabContent: { padding: 20 },

  // Learn steps
  stepRow:            { flexDirection: 'row', gap: 6, marginBottom: 16, flexWrap: 'wrap' },
  stepPill:           { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, backgroundColor: CARD_WHITE, borderWidth: 1, borderColor: 'rgba(155,104,70,0.20)' },
  stepPillActive:     { backgroundColor: WARM_BROWN, borderColor: WARM_BROWN },
  stepPillDone:       { borderColor: 'rgba(55,73,80,0.35)' },
  stepPillText:       { fontSize: 12, fontWeight: '700', color: SLATE_TEAL },
  stepPillTextActive: { color: CARD_WHITE },
  stepNav:            { flexDirection: 'row', gap: 10, marginTop: 24 },
  stepBackBtn:        { paddingVertical: 14, paddingHorizontal: 18, borderRadius: 14, backgroundColor: CARD_WHITE, borderWidth: 1.5, borderColor: 'rgba(155,104,70,0.30)', alignItems: 'center' },
  stepBackText:       { fontSize: 15, fontWeight: '700', color: WARM_BROWN },
  stepNextBtn:        { flex: 1, paddingVertical: 14, borderRadius: 14, backgroundColor: SLATE_TEAL, alignItems: 'center' },
  stepNextText:       { fontSize: 15, fontWeight: '800', color: CARD_WHITE },

  // Sounds frame — all initials and finals in one card, with picture words
  soundFrame:            { backgroundColor: CARD_WHITE, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: 'rgba(155,104,70,0.20)' },
  soundFrameHint:        { fontSize: 12, color: SLATE_TEAL, fontStyle: 'italic', marginBottom: 8 },
  soundGroupLabel:       { fontSize: 11, fontWeight: '800', color: WARM_BROWN, letterSpacing: 1.2, marginBottom: 6 },
  soundGroupLabelReview: { color: SLATE_TEAL },
  soundGrid:             { flexDirection: 'row', flexWrap: 'wrap' },
  soundTile:             { width: '25%', alignItems: 'center', paddingVertical: 8 },
  soundLetter:           { fontSize: 22, fontWeight: '800', marginTop: 2 },
  soundLetterInitial:    { color: WARM_BROWN },
  soundLetterFinal:      { color: '#2B4596' },
  soundLetterReview:     { fontWeight: '600', opacity: 0.8 },
  soundArrow:            { fontSize: 13, fontWeight: '700' },
  soundWord:             { fontSize: 12, color: SLATE_TEAL, marginTop: 1 },

  sectionLabel: {
    fontSize: 13, fontWeight: '800', color: SLATE_TEAL,
    letterSpacing: 1.5, marginBottom: 10,
    backgroundColor: CARD_WHITE, paddingHorizontal: 12, paddingVertical: 5,
    borderRadius: 8, alignSelf: 'flex-start',
  },

  // Tone rows
  toneRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: CARD_WHITE, borderRadius: 8, padding: 14,
    marginBottom: 10, borderWidth: 1.5,
  },
  toneBadge:     { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  toneBadgeText: { fontSize: 18, fontWeight: '900', color: CARD_WHITE },
  toneInfo:      { flex: 1, gap: 2 },
  toneMark:      { fontSize: 22, fontWeight: '900' },
  toneName:      { fontSize: 14, fontWeight: '700', color: DEEP_NAVY },
  toneDesc:      { fontSize: 12, color: SLATE_TEAL },
  toneExample:   { fontSize: 12, color: SLATE_TEAL },
  audioBtn:      { fontSize: 20 },

  // Chips
  chipsRow:           { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // Review chips — muted style to distinguish from new content
  chipWhole:          { backgroundColor: CARD_WHITE, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1.5, borderColor: 'rgba(28,42,68,0.20)' },
  chipWholeText:      { fontSize: 18, fontWeight: '700', color: DEEP_NAVY },

  // Rules
  rulesBox: {
    backgroundColor: CARD_WHITE, borderRadius: 8, padding: 16,
    borderWidth: 1, borderColor: 'rgba(155,104,70,0.20)', gap: 8,
  },
  ruleText: { fontSize: 16, color: SLATE_TEAL, lineHeight: 23 },
  ruleExample:        { flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 14, marginTop: 6, backgroundColor: '#FFF3E0', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, alignSelf: 'flex-start' },
  ruleExamplePinyin:  { fontSize: 17, fontWeight: '900', color: WARM_BROWN },
  ruleExampleChinese: { fontSize: 15, fontWeight: '700', color: DEEP_NAVY },
  ruleExampleMeaning: { fontSize: 13, color: SLATE_TEAL },
  tryItBtn:           { flexDirection: 'row', alignItems: 'center', marginTop: 12, backgroundColor: SLATE_TEAL, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 18 },
  tryItBtnText:       { flex: 1, fontSize: 15, fontWeight: '800', color: CARD_WHITE },
  tryItBtnArrow:      { fontSize: 18, fontWeight: '800', color: CARD_WHITE },
  tryHeader:          { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: CARD_WHITE, borderBottomWidth: 1, borderBottomColor: 'rgba(155,104,70,0.15)' },
  tryExitBtn:         { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  tryExitText:        { fontSize: 18, color: SLATE_TEAL, fontWeight: '700' },
  tryHeaderTitle:     { fontSize: 15, fontWeight: '700', color: DEEP_NAVY },
  tryCounter:         { fontSize: 13, color: SLATE_TEAL, fontWeight: '600', width: 32, textAlign: 'right' },
  tryBanner:          { paddingHorizontal: 20, paddingVertical: 8, backgroundColor: CARD_WHITE, borderBottomWidth: 1, borderColor: 'rgba(155,104,70,0.18)' },
  tryBannerText:      { fontSize: 13, fontWeight: '700', color: '#03396c' },

  // Sandhi
  sandhiBox:  { backgroundColor: CARD_WHITE, borderRadius: 8, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: 'rgba(155,104,70,0.20)' },
  sandhiTitle:{ fontSize: 18, fontWeight: '800', color: SLATE_TEAL, marginBottom: 8 },
  sandhiRow:  { flexDirection: 'row', gap: 8, marginBottom: 4 },
  sandhiArrow:{ color: WARM_ORANGE, fontWeight: '700' },
  sandhiRule: { fontSize: 15, color: SLATE_TEAL, flex: 1 },

  // Word grid
  // Three cards a row, all the same width; cards in a row share the tallest height
  wordGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'stretch' },
  wordCard: {
    backgroundColor: CARD_WHITE, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 4,
    borderWidth: 1, borderColor: 'rgba(155,104,70,0.20)', alignItems: 'center', justifyContent: 'center',
    width: '32%',
  },
  wordPic:     { marginBottom: 3 },
  wordChinese: { fontSize: 20, fontWeight: '900', color: DEEP_NAVY, marginBottom: 1 },
  wordPinyin:  { fontSize: 13, color: SLATE_TEAL, marginBottom: 1 },
  wordMeaning: { fontSize: 11, color: SLATE_TEAL, textAlign: 'center' },

  // Practice tab
  practiceIntro: {
    fontSize: 13, color: SLATE_TEAL, lineHeight: 20, marginBottom: 20,
    backgroundColor: CARD_WHITE, borderRadius: 6, padding: 14,
    borderWidth: 1, borderColor: 'rgba(155,104,70,0.15)',
  },
  practiceLockedBanner: {
    alignItems: 'center', backgroundColor: CARD_WHITE, borderRadius: 8, padding: 24,
    marginBottom: 20, borderWidth: 1, borderColor: 'rgba(155,104,70,0.18)', gap: 8,
  },
  practiceLockedEmoji: { fontSize: 36 },
  practiceLockedTitle: { fontSize: 16, fontWeight: '800', color: DEEP_NAVY },
  practiceLockedSub:   { fontSize: 13, color: SLATE_TEAL, textAlign: 'center', lineHeight: 20 },

  stageCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: CARD_WHITE, borderRadius: 8, padding: 16,
    marginBottom: 12, borderWidth: 1.5, borderColor: 'rgba(155,104,70,0.20)', gap: 12,
  },
  stageCardDone:   { borderColor: 'rgba(41,102,20,0.45)' },
  stageCardLocked: { opacity: 0.55 },
  stageLeft:       { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  stageDot:        { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  stageDotCheck:   { fontSize: 17, fontWeight: '900', color: '#FFFFFF' },
  stageDotNum:     { fontSize: 15, fontWeight: '900', color: '#FFFFFF' },
  stageDotLock:    { fontSize: 14 },
  stageTitle:      { fontSize: 15, fontWeight: '800', color: DEEP_NAVY, marginBottom: 2 },
  stageTitleLocked:{ color: SLATE_TEAL },
  stageDesc:       { fontSize: 12, color: SLATE_TEAL },
  stageArrow:      { fontSize: 18, color: WARM_BROWN, fontWeight: '700' },

  quizBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: SLATE_TEAL, borderRadius: 18, padding: 20, marginTop: 8,
  },
  quizBtnLocked: { backgroundColor: CARD_WHITE, borderWidth: 1.5, borderColor: 'rgba(155,104,70,0.20)' },
  quizBtnEmoji:  { fontSize: 28 },
  quizBtnTitle:  { fontSize: 16, fontWeight: '800', color: CARD_WHITE, marginBottom: 2 },
  quizBtnSub:    { fontSize: 12, color: 'rgba(255,255,255,0.75)' },
  lockedText:    { color: 'rgba(55,73,80,0.45)' },

  // Finals hint

  // Tone popup modal
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.50)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: CARD_WHITE, borderTopLeftRadius: 28, borderTopRightRadius: 28,
    padding: 24, paddingBottom: 40, gap: 12,
    borderTopWidth: 1, borderColor: 'rgba(155,104,70,0.25)',
  },
  modalHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4,
  },
  modalTitle:    { fontSize: 19, fontWeight: '800', color: DEEP_NAVY },
  modalFinal:    { color: SLATE_TEAL, fontSize: 22 },
  modalCloseBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  modalCloseText:{ fontSize: 20, color: SLATE_TEAL, fontWeight: '700' },
  modalSub:      { fontSize: 14, color: SLATE_TEAL, marginBottom: 4 },
  modalToneCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    borderRadius: 14, padding: 14, borderWidth: 1.5,
  },
  modalToneBadge: {
    width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
  },
  modalToneBadgeNum: { fontSize: 18, fontWeight: '900', color: CARD_WHITE },
  modalToneMark:     { fontSize: 34, fontWeight: '900', flex: 1 },
  modalToneName:     { fontSize: 14, color: SLATE_TEAL, flex: 2 },
  modalAudioIcon:    { fontSize: 22 },
  modalNoTones:      { fontSize: 16, color: SLATE_TEAL, textAlign: 'center', padding: 20 },

  // Spelling section
  spellingRule:       { backgroundColor: CARD_WHITE, borderRadius: 6, padding: 16, marginTop: 10, borderWidth: 1, borderColor: 'rgba(155,104,70,0.20)' },
  spellingRuleTitle:  { fontSize: 17, fontWeight: '800', color: DEEP_NAVY, marginBottom: 4 },
  spellingRuleText:   { fontSize: 15, color: SLATE_TEAL, lineHeight: 21, marginBottom: 10 },
  spellingExample:    { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: CARD_WHITE, borderRadius: 4, padding: 10, marginBottom: 6, borderWidth: 1, borderColor: 'rgba(155,104,70,0.15)' },
  spellingExPinyin:   { fontSize: 17, fontWeight: '700', color: WARM_BROWN, flex: 1 },
  spellingExNote:     { fontSize: 14, color: SLATE_TEAL, flex: 2 },
  spellingExAudio:    { fontSize: 20 },
  spellingWordPill:    { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', backgroundColor: '#FFF3E0', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4, marginLeft: 10, marginTop: -2, marginBottom: 6 },
  spellingWordEmoji:   { marginRight: 5 },
  spellingWordChar:    { fontSize: 15, fontWeight: '700', color: WARM_BROWN },
  spellingWordPinyin:  { fontSize: 13, color: 'rgba(155,104,70,0.65)', fontStyle: 'italic', marginLeft: 3 },
  spellingWordDot:     { fontSize: 14, color: 'rgba(155,104,70,0.40)' },
  spellingWordMeaning: { fontSize: 14, color: SLATE_TEAL },

  startPracticeBtn:     { backgroundColor: SLATE_TEAL, borderRadius: 18, padding: 20, alignItems: 'center', marginTop: 28 },
  startPracticeBtnText: { fontSize: 19, fontWeight: '800', color: CARD_WHITE },
  startPracticeBtnSub:  { fontSize: 15, color: 'rgba(255,255,255,0.75)', marginTop: 4 },
});
