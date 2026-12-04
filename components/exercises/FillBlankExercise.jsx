import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { speakAsAvatar } from '../../utils/tts';
import { GlossSentence } from '../characters/Gloss';
import { DEEP_NAVY, WARM_ORANGE, SLATE_TEAL, WARM_BROWN, CARD_WHITE, SUCCESS, ERROR } from '../../constants/colors';

const HAS_CHINESE = /[\u4e00-\u9fff]/;

// readAloud (Practice stages): a tapped answer is read out. Once the right one
// is in, the full sentence can be heard with 🔊 Listen, and Continue moves on.
// English answers and questions with no sentence to fill are not read.
//
// lookup (Practice stages; utils/glossary.js): every Chinese word in the
// sentence and the answers is underlined, and tapping it shows its English.
// The quiz passes none, so it shows no meanings.
export default function FillBlankExercise({ exercise, onCorrect, onWrong, avatarId, readAloud = false, lookup = null }) {
  const { displayText, sentence_pinyin, correct, choices, choices_pinyin, hint } = exercise;
  const [selected, setSelected] = useState(null);
  const [answered, setAnswered] = useState(false);
  const [showContinue, setShowContinue] = useState(false);
  const [showPinyin, setShowPinyin] = useState(false);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);

  // Waits for the audio to end, but never more than 6 s, so a stuck sound
  // can't hold up the question.
  const say = async (text) => {
    if (!readAloud || !text || !HAS_CHINESE.test(text)) return;
    const limit = new Promise(resolve => setTimeout(resolve, 6000));
    try { await Promise.race([speakAsAvatar(text, avatarId), limit]); } catch {}
  };

  const handleSelect = async (choice) => {
    if (answered) return;
    setSelected(choice);
    setAnswered(true);
    if (choice !== correct) {
      setShowContinue(true);
      say(choice);
      return;
    }
    say(choice);
    if (readAloud) setShowContinue(true);
    else setTimeout(() => mounted.current && onCorrect(), 1200);
  };

  const displayFilled   = answered ? displayText.replace('____', selected) : displayText;
  const hasBlank        = displayText.includes('____');
  const canListen       = readAloud && answered && selected === correct && hasBlank && HAS_CHINESE.test(displayText);
  const longChoices     = (choices || []).some(c => c.length > 6);
  const veryLongChoices = (choices || []).some(c => c.length > 20);
  const choiceTextStyle = veryLongChoices
    ? styles.choiceTextVeryLong
    : longChoices
    ? styles.choiceTextLong
    : styles.choiceText;

  const getStyle = (choice) => {
    if (!answered) return styles.choice;
    if (choice === correct) return styles.choiceCorrect;
    if (choice === selected) return styles.choiceWrong;
    return styles.choiceDimmed;
  };

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <Text style={styles.instruction}>Fill in the blank</Text>
        <TouchableOpacity
          style={[styles.pinyinToggle, showPinyin && styles.pinyinToggleOn]}
          onPress={() => setShowPinyin(v => !v)}
        >
          <Text style={[styles.pinyinToggleText, showPinyin && styles.pinyinToggleTextOn]}>
            拼 Pinyin
          </Text>
        </TouchableOpacity>
      </View>

      {hint && <Text style={styles.hint}>"{hint}"</Text>}

      <View style={styles.sentenceBox}>
        {lookup && HAS_CHINESE.test(displayFilled) ? (
          <GlossSentence text={displayFilled} style={[styles.sentence, !hasBlank && styles.sentencePrompt]} lookup={lookup} center />
        ) : (
          <Text style={[styles.sentence, !hasBlank && styles.sentencePrompt]}>{displayFilled}</Text>
        )}
        {showPinyin && sentence_pinyin ? (
          <Text style={styles.sentencePinyin}>{sentence_pinyin}</Text>
        ) : null}
        {answered && (
          <Text style={[styles.feedback, selected === correct ? styles.feedbackCorrect : styles.feedbackWrong]}>
            {selected === correct ? '✅ Correct!' : `❌  Answer: ${correct}`}
          </Text>
        )}
        {canListen && (
          <TouchableOpacity style={styles.listenBtn} onPress={() => say(displayFilled)} activeOpacity={0.8}>
            <Text style={styles.listenBtnText}>🔊 Listen</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.choices}>
        {(choices || []).map((choice, i) => (
          <TouchableOpacity
            key={i}
            style={getStyle(choice)}
            onPress={() => handleSelect(choice)}
            disabled={answered}
            activeOpacity={0.75}
          >
            {lookup && HAS_CHINESE.test(choice) ? (
              // The words are their own buttons: looking one up doesn't pick it.
              <GlossSentence text={choice} style={choiceTextStyle} lookup={lookup} center />
            ) : (
              <Text style={choiceTextStyle}>{choice}</Text>
            )}
            {showPinyin && choices_pinyin?.[i] ? (
              <Text style={styles.choicePinyin}>{choices_pinyin[i]}</Text>
            ) : null}
          </TouchableOpacity>
        ))}
      </View>

      {showContinue && (
        <TouchableOpacity style={styles.continueBtn} onPress={selected === correct ? onCorrect : onWrong} activeOpacity={0.85}>
          <Text style={styles.continueBtnText}>Continue →</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const VG = {
  bg: 'transparent', card: CARD_WHITE, cardDark: CARD_WHITE,
  onCard: DEEP_NAVY, onCardMuted: WARM_BROWN,
  gold: WARM_BROWN, orange: WARM_ORANGE,
  cream: DEEP_NAVY, creamMuted: SLATE_TEAL,
  success: SUCCESS, error: ERROR,
  border: 'rgba(155,104,70,0.22)', shadow: 'rgba(28,42,68,0.18)',
};

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 8, paddingHorizontal: 8 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, backgroundColor: CARD_WHITE, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  instruction: { fontSize: 17, fontWeight: '700', color: VG.cream },
  pinyinToggle: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, borderWidth: 1.5, borderColor: VG.border, backgroundColor: VG.cardDark },
  pinyinToggleOn: { borderColor: VG.gold, backgroundColor: '#FFF8ED' },
  pinyinToggleText: { fontSize: 13, fontWeight: '600', color: VG.creamMuted },
  pinyinToggleTextOn: { color: VG.gold },
  hint: { fontSize: 13, color: DEEP_NAVY, fontStyle: 'italic', fontWeight: '600', marginBottom: 16, backgroundColor: CARD_WHITE, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8, alignSelf: 'flex-start' },
  sentenceBox: {
    backgroundColor: VG.card, borderRadius: 20, padding: 24,
    alignItems: 'center', marginBottom: 24, borderWidth: 1, borderColor: 'rgba(217,140,43,0.25)',
    shadowColor: VG.shadow, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18, shadowRadius: 12, elevation: 5,
  },
  sentence: { fontSize: 24, fontWeight: '800', color: VG.onCard, textAlign: 'center', lineHeight: 34 },
  sentencePrompt: { fontSize: 18, lineHeight: 26 },
  sentencePinyin: { fontSize: 14, color: VG.orange, fontStyle: 'italic', marginTop: 8, textAlign: 'center' },
  feedback: { fontSize: 14, marginTop: 10, fontWeight: '600' },
  listenBtn: { marginTop: 12, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 12, borderWidth: 1.5, borderColor: VG.border, backgroundColor: '#FFF8ED' },
  listenBtnText: { fontSize: 15, fontWeight: '700', color: VG.gold },
  feedbackCorrect: { color: VG.success },
  feedbackWrong:   { color: VG.error },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'center' },
  choice:       { backgroundColor: VG.cardDark, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 14, borderWidth: 1.5, borderColor: VG.border, width: '46%', alignItems: 'center', justifyContent: 'center' },
  choiceCorrect:{ backgroundColor: 'rgba(45,122,74,0.4)', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 14, borderWidth: 2, borderColor: VG.success, width: '46%', alignItems: 'center', justifyContent: 'center' },
  choiceWrong:  { backgroundColor: 'rgba(196,80,58,0.4)', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 14, borderWidth: 2, borderColor: VG.error, width: '46%', alignItems: 'center', justifyContent: 'center' },
  choiceDimmed: { backgroundColor: CARD_WHITE, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 14, borderWidth: 1.5, borderColor: 'rgba(155,104,70,0.22)', width: '46%', alignItems: 'center', justifyContent: 'center' },
  choiceText:        { fontSize: 22, fontWeight: '800', color: VG.cream, textAlign: 'center' },
  choiceTextLong:    { fontSize: 17, fontWeight: '600', color: VG.cream, textAlign: 'center' },
  choiceTextVeryLong:{ fontSize: 13, fontWeight: '600', color: VG.cream, textAlign: 'center' },
  choicePinyin: { fontSize: 12, color: VG.gold, fontStyle: 'italic', marginTop: 4 },
  continueBtn: {
    marginTop: 16, backgroundColor: DEEP_NAVY, borderRadius: 14,
    padding: 16, alignItems: 'center',
    shadowColor: VG.shadow, shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.22, shadowRadius: 8, elevation: 4,
  },
  continueBtnText: { fontSize: 16, fontWeight: '800', color: CARD_WHITE },
});
