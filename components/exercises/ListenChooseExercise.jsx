// Listen to the question, then choose the answer.
//
// The question is played (你叫什么名字？) and the learner picks the reply from
// two (我叫李明。 / 我很好，谢谢！). The question's text stays hidden until
// the answer is in, so it is understood by ear. Every word in the replies is
// underlined, and tapping one shows its English without choosing the reply.
import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { speakAsAvatar } from '../../utils/tts';
import { GlossSentence } from '../characters/Gloss';
import { DEEP_NAVY, WARM_ORANGE, SLATE_TEAL, WARM_BROWN, CARD_WHITE, SUCCESS, ERROR } from '../../constants/colors';

export default function ListenChooseExercise({ exercise, onCorrect, onWrong, avatarId, lookup = null }) {
  const { question, options } = exercise;
  const [picked, setPicked] = useState(null);
  const [showPinyin, setShowPinyin] = useState(false);
  const answered = picked !== null;
  const right = answered && options[picked]?.isCorrect;

  const play = () => speakAsAvatar(question.chinese, avatarId, question.pinyin);
  useEffect(() => { play(); }, []);

  const pick = (i) => {
    if (answered) return;
    setPicked(i);
    speakAsAvatar(options[i].chinese, avatarId, options[i].pinyin);
  };

  const optionStyle = (opt, i) => {
    if (!answered) return styles.option;
    if (opt.isCorrect) return [styles.option, styles.optionRight];
    if (i === picked) return [styles.option, styles.optionWrong];
    return [styles.option, styles.optionDim];
  };

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <Text style={styles.instruction}>🎧 Listen, then choose the answer</Text>
        <TouchableOpacity
          style={[styles.pinyinToggle, showPinyin && styles.pinyinToggleOn]}
          onPress={() => setShowPinyin(v => !v)}
        >
          <Text style={[styles.pinyinToggleText, showPinyin && styles.pinyinToggleTextOn]}>拼 Pinyin</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.questionCard}>
        <TouchableOpacity style={styles.playBtn} onPress={play} activeOpacity={0.8}>
          <Text style={styles.playIcon}>🔊</Text>
        </TouchableOpacity>
        {answered ? (
          <>
            <Text style={styles.questionChinese}>{question.chinese}</Text>
            {showPinyin && question.pinyin ? <Text style={styles.pinyin}>{question.pinyin}</Text> : null}
            {question.english ? <Text style={styles.english}>{question.english}</Text> : null}
          </>
        ) : (
          <Text style={styles.tapHint}>Tap to hear the question again</Text>
        )}
      </View>

      <View style={styles.options}>
        {options.map((opt, i) => (
          <TouchableOpacity key={i} style={optionStyle(opt, i)} onPress={() => pick(i)} disabled={answered} activeOpacity={0.75}>
            {lookup ? (
              <GlossSentence text={opt.chinese} style={styles.optionChinese} lookup={lookup} center />
            ) : (
              <Text style={styles.optionChinese}>{opt.chinese}</Text>
            )}
            {showPinyin && opt.pinyin ? <Text style={styles.pinyin}>{opt.pinyin}</Text> : null}
            {answered && opt.english ? <Text style={styles.english}>{opt.english}</Text> : null}
          </TouchableOpacity>
        ))}
      </View>

      {answered && (
        <>
          <View style={[styles.feedbackBox, right ? styles.feedbackRight : styles.feedbackWrong]}>
            <Text style={[styles.feedback, { color: right ? SUCCESS : ERROR }]}>
              {right ? '✅ Correct!' : '❌ Not quite'}
            </Text>
          </View>
          <TouchableOpacity style={styles.continueBtn} onPress={right ? onCorrect : onWrong} activeOpacity={0.85}>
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
  questionCard: {
    backgroundColor: CARD_WHITE, borderRadius: 20, padding: 20, alignItems: 'center', marginBottom: 20,
    borderWidth: 1, borderColor: 'rgba(217,140,43,0.25)',
  },
  playBtn: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#FFF8ED', borderWidth: 2, borderColor: WARM_ORANGE, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  playIcon: { fontSize: 32 },
  tapHint: { fontSize: 14, color: SLATE_TEAL },
  questionChinese: { fontSize: 24, fontWeight: '800', color: DEEP_NAVY, textAlign: 'center' },
  pinyin: { fontSize: 14, color: WARM_ORANGE, fontStyle: 'italic', marginTop: 4, textAlign: 'center' },
  english: { fontSize: 14, color: SLATE_TEAL, marginTop: 4, textAlign: 'center' },
  options: { gap: 12 },
  option: { backgroundColor: CARD_WHITE, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 16, borderWidth: 1.5, borderColor: BORDER, alignItems: 'center' },
  optionRight: { backgroundColor: 'rgba(45,122,74,0.4)', borderWidth: 2, borderColor: SUCCESS },
  optionWrong: { backgroundColor: 'rgba(196,80,58,0.4)', borderWidth: 2, borderColor: ERROR },
  optionDim: { opacity: 0.6 },
  optionChinese: { fontSize: 22, fontWeight: '800', color: DEEP_NAVY, textAlign: 'center' },
  feedback: { fontSize: 18, fontWeight: '800', textAlign: 'center' },
  feedbackBox: { alignSelf: 'center', marginTop: 16, paddingHorizontal: 22, paddingVertical: 10, borderRadius: 14, borderWidth: 2 },
  feedbackRight: { backgroundColor: '#E7F4EC', borderColor: SUCCESS },
  feedbackWrong: { backgroundColor: '#FBEAE6', borderColor: ERROR },
  continueBtn: { marginTop: 16, backgroundColor: DEEP_NAVY, borderRadius: 14, padding: 16, alignItems: 'center' },
  continueBtnText: { fontSize: 16, fontWeight: '800', color: CARD_WHITE },
});
