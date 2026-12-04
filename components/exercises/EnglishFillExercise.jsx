// English, then the missing word.
//
// The English is shown ("My name is Li Ming.") and the full Chinese sentence
// is played. The learner fills the one blank in 我___名字是李明。 by typing it —
// in characters, or in pinyin with or without tones — or, as the easier way,
// by picking it from two. Round 1 starts with the two choices showing.
import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { speakAsAvatar } from '../../utils/tts';
import { GlossSentence } from '../characters/Gloss';
import { DEEP_NAVY, WARM_ORANGE, SLATE_TEAL, WARM_BROWN, CARD_WHITE, SUCCESS, ERROR } from '../../constants/colors';

const BLANK = /_{2,}/;

// "míng zi", "ming2 zi", "mingzi" and "Míngzi" all read as "mingzi".
function plainPinyin(text) {
  return (text || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/ü|v/g, 'u').replace(/[^a-z]/g, '');
}

function matches(typed, answer, answerPinyin) {
  const t = (typed || '').trim().replace(/\s+/g, '');
  if (!t) return false;
  if (t === answer) return true;
  return !!answerPinyin && plainPinyin(t) === plainPinyin(answerPinyin);
}

export default function EnglishFillExercise({ exercise, onCorrect, onWrong, avatarId, lookup = null }) {
  const { english, chinese, pinyin, answer, answerPinyin, choices, startWithChoices } = exercise;
  const [typed, setTyped] = useState('');
  const [showChoices, setShowChoices] = useState(!!startWithChoices);
  const [result, setResult] = useState(null); // { right, given }
  const [showPinyin, setShowPinyin] = useState(false);

  const full = chinese.replace(BLANK, answer);
  const [before, after = ''] = chinese.split(BLANK);
  const play = () => speakAsAvatar(full, avatarId, pinyin);
  useEffect(() => { play(); }, []);

  const finish = (given, right) => setResult({ given, right });
  const check = () => { if (!result && typed.trim()) finish(typed.trim(), matches(typed, answer, answerPinyin)); };
  const pick = (c) => { if (!result) finish(c.chinese, c.chinese === answer); };

  const part = (text) => (text
    ? (lookup
        ? <GlossSentence text={text} style={styles.sentence} lookup={lookup} center />
        : <Text style={styles.sentence}>{text}</Text>)
    : null);

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <Text style={styles.instruction}>✍️ Fill in the missing word</Text>
        <TouchableOpacity
          style={[styles.pinyinToggle, showPinyin && styles.pinyinToggleOn]}
          onPress={() => setShowPinyin(v => !v)}
        >
          <Text style={[styles.pinyinToggleText, showPinyin && styles.pinyinToggleTextOn]}>拼 Pinyin</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <View style={styles.englishRow}>
          <Text style={styles.english}>{english}</Text>
          <TouchableOpacity onPress={play} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={styles.speaker}>🔊</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.sentenceRow}>
          {part(before)}
          <Text style={[styles.sentence, styles.blank, result && { color: result.right ? SUCCESS : ERROR }]}>
            {result ? (result.right ? answer : result.given) : '___'}
          </Text>
          {part(after)}
        </View>
        {showPinyin && pinyin ? <Text style={styles.pinyin}>{pinyin}</Text> : null}
        {result && !result.right ? (
          <Text style={styles.correction}>Answer: {answer}{answerPinyin ? `  (${answerPinyin})` : ''}</Text>
        ) : null}
      </View>

      {!result && !showChoices && (
        <>
          <TextInput
            style={styles.input}
            value={typed}
            onChangeText={setTyped}
            placeholder="Type the missing word"
            placeholderTextColor="rgba(28,42,68,0.35)"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={check}
          />
          <TouchableOpacity style={[styles.checkBtn, !typed.trim() && styles.checkBtnOff]} onPress={check} disabled={!typed.trim()} activeOpacity={0.85}>
            <Text style={styles.checkBtnText}>Check</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setShowChoices(true)} style={styles.easierBtn} activeOpacity={0.8}>
            <Text style={styles.easierText}>💡 Show 2 choices</Text>
          </TouchableOpacity>
        </>
      )}

      {!result && showChoices && (
        <View style={styles.choices}>
          {choices.map((c, i) => (
            <TouchableOpacity key={i} style={styles.choice} onPress={() => pick(c)} activeOpacity={0.75}>
              {lookup
                ? <GlossSentence text={c.chinese} style={styles.choiceText} lookup={lookup} center />
                : <Text style={styles.choiceText}>{c.chinese}</Text>}
              {showPinyin && c.pinyin ? <Text style={styles.pinyin}>{c.pinyin}</Text> : null}
            </TouchableOpacity>
          ))}
        </View>
      )}

      {result && (
        <>
          <View style={[styles.feedbackBox, result.right ? styles.feedbackRight : styles.feedbackWrong]}>
            <Text style={[styles.feedback, { color: result.right ? SUCCESS : ERROR }]}>
              {result.right ? '✅ Correct!' : '❌ Not quite'}
            </Text>
          </View>
          <TouchableOpacity style={styles.listenBtn} onPress={play} activeOpacity={0.8}>
            <Text style={styles.listenBtnText}>🔊 Listen</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.continueBtn} onPress={result.right ? onCorrect : onWrong} activeOpacity={0.85}>
            <Text style={styles.continueBtnText}>Continue →</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}

const BORDER = 'rgba(155,104,70,0.22)';

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 8, paddingHorizontal: 8 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, backgroundColor: CARD_WHITE, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  instruction: { fontSize: 17, fontWeight: '700', color: DEEP_NAVY, flexShrink: 1 },
  pinyinToggle: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, borderWidth: 1.5, borderColor: BORDER, backgroundColor: CARD_WHITE, marginLeft: 8 },
  pinyinToggleOn: { borderColor: WARM_BROWN, backgroundColor: '#FFF8ED' },
  pinyinToggleText: { fontSize: 13, fontWeight: '600', color: SLATE_TEAL },
  pinyinToggleTextOn: { color: WARM_BROWN },
  card: {
    backgroundColor: CARD_WHITE, borderRadius: 20, padding: 22, alignItems: 'center', marginBottom: 20,
    borderWidth: 1, borderColor: 'rgba(217,140,43,0.25)',
  },
  englishRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  english: { fontSize: 20, fontWeight: '700', color: DEEP_NAVY, textAlign: 'center', flexShrink: 1 },
  speaker: { fontSize: 22 },
  sentenceRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'flex-start' },
  sentence: { fontSize: 24, fontWeight: '800', color: DEEP_NAVY },
  blank: { color: WARM_ORANGE, marginHorizontal: 2, marginBottom: 6 },
  pinyin: { fontSize: 14, color: WARM_ORANGE, fontStyle: 'italic', marginTop: 6, textAlign: 'center' },
  correction: { fontSize: 15, fontWeight: '700', color: SUCCESS, marginTop: 10 },
  input: {
    backgroundColor: CARD_WHITE, borderRadius: 14, borderWidth: 1.5, borderColor: BORDER,
    paddingHorizontal: 16, paddingVertical: 14, fontSize: 20, color: DEEP_NAVY, textAlign: 'center',
  },
  checkBtn: { marginTop: 12, backgroundColor: DEEP_NAVY, borderRadius: 14, padding: 14, alignItems: 'center' },
  checkBtnOff: { opacity: 0.4 },
  checkBtnText: { fontSize: 16, fontWeight: '800', color: CARD_WHITE },
  easierBtn: {
    marginTop: 12, alignItems: 'center', paddingVertical: 12, borderRadius: 14,
    borderWidth: 2, borderColor: WARM_ORANGE, backgroundColor: '#FFF8ED',
  },
  easierText: { fontSize: 16, fontWeight: '800', color: WARM_BROWN },
  choices: { flexDirection: 'row', gap: 12, justifyContent: 'center' },
  choice: { flex: 1, backgroundColor: CARD_WHITE, borderRadius: 14, paddingVertical: 16, paddingHorizontal: 10, borderWidth: 1.5, borderColor: BORDER, alignItems: 'center' },
  choiceText: { fontSize: 22, fontWeight: '800', color: DEEP_NAVY, textAlign: 'center' },
  feedback: { fontSize: 18, fontWeight: '800', textAlign: 'center' },
  feedbackBox: { alignSelf: 'center', marginTop: 16, paddingHorizontal: 22, paddingVertical: 10, borderRadius: 14, borderWidth: 2 },
  feedbackRight: { backgroundColor: '#E7F4EC', borderColor: SUCCESS },
  feedbackWrong: { backgroundColor: '#FBEAE6', borderColor: ERROR },
  listenBtn: { marginTop: 12, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 12, borderWidth: 1.5, borderColor: BORDER, backgroundColor: '#FFF8ED' },
  listenBtnText: { fontSize: 15, fontWeight: '700', color: WARM_BROWN },
  continueBtn: { marginTop: 16, backgroundColor: DEEP_NAVY, borderRadius: 14, padding: 16, alignItems: 'center' },
  continueBtnText: { fontSize: 16, fontWeight: '800', color: CARD_WHITE },
});
