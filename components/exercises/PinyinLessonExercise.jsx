import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { speakPinyin, speakChinese } from '../../utils/tts';
import { DEEP_NAVY, WARM_ORANGE, SLATE_TEAL, WARM_BROWN, CARD_WHITE, SUCCESS, ERROR } from '../../constants/colors';

// Handles all exercise types in the Pinyin Learning System:
//  listen_tone, listen_initial, listen_final, listen_syllable → audio first, pick answer
//  visual_tone, visual_initial, visual_final → see syllable, pick answer
//  sandhi_choice, neutral_choice → see text prompt, pick answer

// The tone marks themselves, as on the Listen & Type tone buttons; the neutral
// tone has none, so its box is left empty (a space keeps the box's height)
const TONE_MARK = { '1': 'ˉ', '2': 'ˊ', '3': 'ˇ', '4': 'ˋ', '0': ' ' };

const TYPE_META = {
  listen_tone:    { instruction: '🔊 Listen, then pick the tone', showAudio: true, hideLabel: true },
  listen_initial: { instruction: '🔊 Listen, then pick the initial (声母)', showAudio: true, hideLabel: true },
  listen_final:   { instruction: '🔊 Listen, then pick the final (韵母)', showAudio: true, hideLabel: true },
  listen_syllable:{ instruction: '🔊 Listen, then pick the correct syllable', showAudio: true, hideLabel: true },
  visual_tone:    { instruction: '🎵 What tone is this syllable?', showAudio: false, hideLabel: false },
  visual_initial: { instruction: '🔤 What is the initial (声母)?', showAudio: false, hideLabel: false },
  visual_final:   { instruction: '🔤 What is the final (韵母)?', showAudio: false, hideLabel: false },
  // Tone Sandhi plays the word; the instruction names the character (see asksInWord)
  sandhi_choice:  { instruction: '🔊 Listen, then choose the correct tone', showAudio: true, hideLabel: true },
  neutral_choice: { instruction: '💨 Neutral Tone & Erhua — choose the answer', showAudio: false, hideLabel: false },
};

const TONE_COLORS = { '1': ERROR, '2': WARM_ORANGE, '3': SUCCESS, '4': SLATE_TEAL, '0': WARM_BROWN };

// tallChoices  — bigger answers in taller boxes (all practice stages)
// playSyllable — a visual syllable is also read out, and tapping it replays (Stage 3)
export default function PinyinLessonExercise({ exercise, onCorrect, onWrong, tallChoices = false, playSyllable = false }) {
  const { type, syllable, audio_key, prompt, correct, choices, hint, pinyin_hint, word, focus, spoken_pinyin, word_pinyin } = exercise;
  const [selected,     setSelected]     = useState(null);
  const [answered,     setAnswered]     = useState(false);
  const [revealed,     setRevealed]     = useState(false);
  const [showNext,     setShowNext]     = useState(false);
  const [showContinue, setShowContinue] = useState(false);
  const [showPinyin,   setShowPinyin]   = useState(false);

  const isListen = (TYPE_META[type] ?? TYPE_META.visual_tone).showAudio;

  // An initial/final question plays either the sound on its own (init_b,
  // fin_ang) or a whole syllable to pick it out of. The answer reveal shows
  // whichever was played: the letter itself, or the syllable.
  const isSoundQuestion = type === 'listen_initial' || type === 'listen_final';
  const playsSoundOnly  = isSoundQuestion && /^(init|fin)_/.test(audio_key || '');
  // A tone question that plays a whole word (一个, 妈妈) names the character
  // whose tone is asked; the word is shown with that character highlighted.
  const asksInWord = (type === 'listen_tone' || type === 'sandhi_choice') && word && focus != null;
  const baseMeta = TYPE_META[type] ?? TYPE_META.visual_tone;
  const meta = asksInWord
    ? { ...baseMeta, instruction: `🔊 Listen to ${word}, then ${type === 'sandhi_choice' ? 'choose the correct tone' : 'pick the tone'} of ${[...word][focus]}` }
    : isSoundQuestion && !playsSoundOnly
      ? { ...baseMeta, instruction: `🔊 Listen to the syllable, then pick its ${type === 'listen_initial' ? 'initial (声母)' : 'final (韵母)'}` }
      : baseMeta;
  const revealLabel = playsSoundOnly ? (type === 'listen_initial' ? 'Initial' : 'Final') : 'Syllable';
  const revealText  = playsSoundOnly ? correct : syllable;

  // For initials/finals use the audio_key (isolated sound); for tones/syllables prefer audio_key
  // (audio_key may be a compound key like "yi2_ge4" that can't be derived from the display syllable)
  const getPlayTarget = () => {
    if (type === 'listen_initial' || type === 'listen_final') return audio_key;
    return audio_key || syllable;
  };

  const playsVisual = playSyllable && !isListen && !prompt && !!syllable;

  // A word with no recording of its own (一年) is read from its characters,
  // with its spoken pinyin so the tone change is said right.
  const play = () => {
    const target = getPlayTarget();
    if (target) speakPinyin(target);
    else if (word) speakChinese(word, 'female', spoken_pinyin);
  };

  useEffect(() => {
    if (isListen || playsVisual) play();
  }, []);

  const handleSelect = (choice) => {
    if (answered) return;
    setSelected(choice);
    setAnswered(true);
    setRevealed(true);
    if (choice === correct) {
      setShowNext(true);
    } else {
      setShowContinue(true);
    }
  };

  const getChoiceStyle = (choice) => {
    if (!answered) return styles.choice;
    if (choice === correct)  return styles.choiceCorrect;
    if (choice === selected) return styles.choiceWrong;
    return styles.choiceDimmed;
  };

  const getChoiceTextStyle = (choice) => {
    if (!answered) return styles.choiceText;
    if (choice === correct)  return [styles.choiceText, { color: DEEP_NAVY }];
    if (choice === selected) return [styles.choiceText, { color: DEEP_NAVY }];
    return [styles.choiceText, { color: DEEP_NAVY }];
  };

  const isToneChoice = type === 'visual_tone' || type === 'listen_tone' || type === 'sandhi_choice';
  const getToneMarkColor = (choice) => {
    if (!answered) return TONE_COLORS[choice];
    if (choice === correct)  return DEEP_NAVY;
    if (choice === selected) return DEEP_NAVY;
    return TONE_COLORS[choice];
  };

  return (
    <View style={styles.container}>
      {/* Instruction row */}
      <View style={styles.topRow}>
        <Text style={styles.instruction}>{meta.instruction}</Text>
      </View>

      {/* Main card */}
      {isListen ? (
        // Listen exercises: show play button, hide syllable until answered
        <TouchableOpacity
          style={styles.listenCard}
          onPress={play}
          activeOpacity={0.75}
        >
          <Text style={styles.listenIcon}>🔊</Text>
          <Text style={styles.listenTap}>Tap to play again</Text>
          {asksInWord && (
            <Text style={styles.focusWord}>
              {[...word].map((c, i) => (
                <Text key={i} style={i === focus ? styles.focusChar : null}>{c}</Text>
              ))}
            </Text>
          )}
          {/* The asked syllable is shown without its tone mark (yi wèi), then
              with it once answered (yí wèi) */}
          {asksInWord && word_pinyin && (
            <Text style={styles.focusPinyin}>
              {answered
                ? word_pinyin.split(' ').map((p, i) => (i === focus ? syllable || p : p)).join(' ')
                : word_pinyin}
            </Text>
          )}
          {answered && type === 'sandhi_choice' && hint && <Text style={styles.hintText}>💡 {hint}</Text>}
          {revealed && revealText && !(asksInWord && word_pinyin) && (
            <View style={styles.revealedBox}>
              <Text style={styles.revealedLabel}>{revealLabel}</Text>
              <Text style={styles.revealedSyllable}>{revealText}</Text>
            </View>
          )}
        </TouchableOpacity>
      ) : prompt ? (
        // Sandhi/neutral: show text prompt
        <View style={styles.promptCard}>
          <Text style={styles.promptText}>{prompt}</Text>
          {answered && hint && <Text style={styles.hintText}>💡 {hint}</Text>}
        </View>
      ) : (
        // Visual exercises: show the syllable
        <TouchableOpacity
          style={styles.syllableCard}
          onPress={() => speakPinyin(getPlayTarget())}
          disabled={!playsVisual}
          activeOpacity={0.75}
        >
          {syllable && (
            <Text style={styles.syllableText}>{syllable}</Text>
          )}
          {playsVisual && <Text style={styles.listenTap}>Tap to listen again</Text>}
        </TouchableOpacity>
      )}

      {/* Show Pinyin — only for exercises with Chinese characters (pinyin_hint field) */}
      {pinyin_hint && (
        <View style={styles.showPinyinRow}>
          <TouchableOpacity
            style={[styles.showPinyinBtn, showPinyin && styles.showPinyinBtnActive]}
            onPress={() => setShowPinyin(v => !v)}
            activeOpacity={0.75}
          >
            <Text style={[styles.showPinyinText, showPinyin && styles.showPinyinTextActive]}>
              👁  Show Pinyin
            </Text>
          </TouchableOpacity>
          {showPinyin && (
            <View style={styles.pinyinPill}>
              <Text style={styles.pinyinPillText}>{pinyin_hint}</Text>
            </View>
          )}
        </View>
      )}

      {/* Choices */}
      <View style={styles.choices}>
        {choices.map((choice, i) => (
          <TouchableOpacity
            key={i}
            style={[
              getChoiceStyle(choice),
              isToneChoice && { paddingVertical: 7 },
              tallChoices && { paddingVertical: (isToneChoice ? 7 : 11) + 1 },
            ]}
            onPress={() => handleSelect(choice)}
            disabled={answered}
            activeOpacity={0.75}
          >
            {isToneChoice && TONE_MARK[choice] ? (
              <Text style={[styles.toneMark, tallChoices && styles.toneMarkLarge, { color: getToneMarkColor(choice) }]}>
                {TONE_MARK[choice]}
              </Text>
            ) : (
              <Text style={[getChoiceTextStyle(choice), tallChoices && styles.choiceTextLarge]}>{choice}</Text>
            )}
          </TouchableOpacity>
        ))}
      </View>

      {showNext && (
        <TouchableOpacity style={styles.nextBtn} onPress={onCorrect} activeOpacity={0.85}>
          <Text style={styles.nextBtnText}>Next →</Text>
        </TouchableOpacity>
      )}

      {showContinue && (
        <TouchableOpacity style={styles.continueBtn} onPress={onWrong} activeOpacity={0.85}>
          <Text style={styles.continueBtnText}>Continue →</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingTop: 8, paddingHorizontal: 8 },

  topRow: { marginBottom: 12, backgroundColor: CARD_WHITE, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  instruction: { fontSize: 15, fontWeight: '700', color: DEEP_NAVY },

  // Listen card
  listenCard: {
    backgroundColor: CARD_WHITE, borderRadius: 20, padding: 20,
    alignItems: 'center', marginBottom: 16,
    borderWidth: 2, borderColor: SLATE_TEAL, gap: 6,
  },
  listenIcon: { fontSize: 36 },
  listenTap:  { fontSize: 13, color: SLATE_TEAL },
  revealedBox:     { marginTop: 6, alignItems: 'center', gap: 4 },
  focusWord:       { fontSize: 30, fontWeight: '800', color: 'rgba(28,42,68,0.45)', letterSpacing: 4, marginTop: 6 },
  focusChar:       { color: WARM_BROWN },
  focusPinyin:     { fontSize: 20, fontWeight: '700', color: DEEP_NAVY, letterSpacing: 1, marginTop: 2 },
  revealedLabel:   { fontSize: 11, color: SLATE_TEAL, textTransform: 'uppercase', letterSpacing: 1 },
  revealedSyllable:{ fontSize: 28, fontWeight: '900', color: SLATE_TEAL, letterSpacing: 2 },

  // Prompt card (sandhi / neutral)
  promptCard: {
    backgroundColor: CARD_WHITE, borderRadius: 20, padding: 24,
    marginBottom: 28, borderWidth: 1.5, borderColor: 'rgba(155,104,70,0.25)', gap: 10,
  },
  promptText: { fontSize: 18, fontWeight: '700', color: DEEP_NAVY, lineHeight: 26 },
  hintText:   { fontSize: 13, color: WARM_BROWN, lineHeight: 20 },

  // Visual syllable card
  syllableCard: {
    backgroundColor: CARD_WHITE, borderRadius: 20, padding: 28,
    alignItems: 'center', marginBottom: 28,
    borderWidth: 2, borderColor: SLATE_TEAL, gap: 6,
  },
  syllableText: { fontSize: 44, fontWeight: '900', color: WARM_BROWN, letterSpacing: 2 },

  // Choices
  choices:      { gap: 8 },
  choice:       { backgroundColor: CARD_WHITE, borderRadius: 14, paddingVertical: 11, paddingHorizontal: 16, borderWidth: 2, borderColor: 'rgba(155,104,70,0.22)', alignItems: 'center' },
  choiceCorrect:{ backgroundColor: 'rgba(45,122,74,0.4)', borderRadius: 14, paddingVertical: 11, paddingHorizontal: 16, borderWidth: 2, borderColor: SUCCESS, alignItems: 'center' },
  choiceWrong:  { backgroundColor: 'rgba(196,80,58,0.4)', borderRadius: 14, paddingVertical: 11, paddingHorizontal: 16, borderWidth: 2, borderColor: ERROR, alignItems: 'center' },
  choiceDimmed: { backgroundColor: CARD_WHITE, borderRadius: 14, paddingVertical: 11, paddingHorizontal: 16, borderWidth: 2, borderColor: 'rgba(155,104,70,0.22)', alignItems: 'center' },
  choiceText:   { fontSize: 19, fontWeight: '700', color: DEEP_NAVY, textAlign: 'center' },
  toneMark:     { fontSize: 30, fontWeight: '900', textAlign: 'center' },
  // Listen & Identify: two sizes up, with a fixed line height so each box is
  // 2 + 12 + 26 + 12 + 2 = 54pt tall (tone marks 2 + 8 + 38 + 8 + 2 = 58pt)
  choiceTextLarge: { fontSize: 21, lineHeight: 26 },
  toneMarkLarge:   { fontSize: 32, lineHeight: 38 },


  // Show Pinyin
  showPinyinRow:      { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 },
  // Sits straight on the painting, so yellow with a dark edge to stay readable
  showPinyinBtn:      { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1.5, borderColor: '#FFD54F' },
  showPinyinBtnActive:{ borderColor: '#FFD54F', backgroundColor: 'rgba(28,42,68,0.35)' },
  showPinyinText:     { fontSize: 13, fontWeight: '800', color: '#FFD54F', textShadowColor: 'rgba(0,0,0,0.55)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  showPinyinTextActive:{ color: '#FFD54F' },
  pinyinPill:         { backgroundColor: '#eaf2f3', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 6, borderWidth: 1, borderColor: 'rgba(55,73,80,0.30)' },
  pinyinPillText:     { fontSize: 18, fontWeight: '800', color: SLATE_TEAL, letterSpacing: 1 },
  nextBtn: {
    marginTop: 10, backgroundColor: SUCCESS, borderRadius: 14,
    padding: 14, alignItems: 'center',
  },
  nextBtnText: { fontSize: 16, fontWeight: '800', color: CARD_WHITE },

  continueBtn: {
    marginTop: 10, backgroundColor: DEEP_NAVY, borderRadius: 14,
    padding: 14, alignItems: 'center',
  },
  continueBtnText: { fontSize: 16, fontWeight: '800', color: CARD_WHITE },
});
