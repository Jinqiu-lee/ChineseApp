import React, { useState, useEffect, useMemo, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Keyboard } from 'react-native';
import { speakPinyin, speakChinese } from '../../utils/tts';
import { choicesFor } from '../../utils/pinyinSyllables';
import { DEEP_NAVY, SLATE_TEAL, WARM_BROWN, WARM_ORANGE, CARD_WHITE, SUCCESS, ERROR } from '../../constants/colors';

// listen_type — the sound plays, the learner types what they heard.
//   target 'syllable'          — a one-character word, typed in full
//   target 'initial' | 'final' — a lesson sound on its own, or, with `blank`,
//                                the missing part of one syllable in a word
//   tone                       — 1–4 when the tone is not on screen; the
//                                learner picks it with the tone buttons
// Marking ignores capitals, spaces, apostrophes, tone marks and tone numbers,
// and treats v and ü as the same letter. "Show 4 choices" offers look-alike
// answers to tap for anyone who cannot place the sound.

const PLAIN = {
  'ā':'a','á':'a','ǎ':'a','à':'a',
  'ē':'e','é':'e','ě':'e','è':'e',
  'ī':'i','í':'i','ǐ':'i','ì':'i',
  'ō':'o','ó':'o','ǒ':'o','ò':'o',
  'ū':'u','ú':'u','ǔ':'u','ù':'u',
  'ü':'v','ǖ':'v','ǘ':'v','ǚ':'v','ǜ':'v',
};

export function normalizeTyped(text) {
  return [...(text || '').toLowerCase()]
    .map(ch => PLAIN[ch] ?? ch)
    .join('')
    .replace(/[\s'’\-0-9]/g, '');
}

// Puts a tone mark on typed letters (kan + 4 → kàn, nv + 3 → nǚ): on a or e,
// on the o of ou, otherwise on the last vowel.
const MARKS = { a:'āáǎà', e:'ēéěè', i:'īíǐì', o:'ōóǒò', u:'ūúǔù', 'ü':'ǖǘǚǜ' };
export function withToneMark(letters, tone) {
  const plain = normalizeTyped(letters).replace(/v/g, 'ü');
  if (!tone) return plain;
  const at = ['a', 'e'].map(v => plain.indexOf(v)).find(i => i >= 0)
    ?? (plain.includes('ou') ? plain.indexOf('o') : Math.max(...[...plain].map((c, i) => (MARKS[c] ? i : -1))));
  if (at == null || at < 0) return plain;
  return plain.slice(0, at) + MARKS[plain[at]][tone - 1] + plain.slice(at + 1);
}

const TONES = [
  { tone: 1, mark: 'ˉ', color: ERROR },
  { tone: 2, mark: 'ˊ', color: WARM_ORANGE },
  { tone: 3, mark: 'ˇ', color: SUCCESS },
  { tone: 4, mark: 'ˋ', color: SLATE_TEAL },
];

function instructionFor({ target, blank, tone }) {
  const pickTone = tone ? ' and pick its tone' : '';
  if (target === 'syllable') return `⌨️ Listen, then type the pinyin${pickTone}`;
  const part = target === 'initial' ? 'initial (声母)' : 'final (韵母)';
  return blank ? `⌨️ Listen, then type the missing ${part}${pickTone}` : `⌨️ Listen, then type the ${part}`;
}

// autoPlay — off where the question sits on a page the learner is reading (Key Rules)
export default function PinyinTypeExercise({ exercise, onCorrect, onWrong, autoPlay = true }) {
  const { target = 'syllable', answer, audio_key, chinese, syllable, tone, blank } = exercise;
  const [typed,       setTyped]       = useState('');
  const [pickedTone,  setPickedTone]  = useState(null);
  const [showChoices, setShowChoices] = useState(false);
  const [checked,     setChecked]     = useState(null); // null | true | false
  const [focused,     setFocused]     = useState(false); // keyboard up for the slot
  const inputRef = useRef(null);
  const choices = useMemo(() => choicesFor(target, answer), [target, answer]);

  // Sounds play their recording; a word without one is read from its characters.
  const play = () => {
    if (audio_key) speakPinyin(audio_key);
    else if (chinese && (target === 'syllable' || blank)) speakChinese(chinese, 'female', syllable);
    else speakPinyin(answer);
  };

  useEffect(() => { if (autoPlay) play(); }, []);

  // A typed tone number (ma3) counts as picking that tone.
  const typedTone = Number((typed.match(/[1-4]/) || [])[0]) || null;
  const toneChoice = pickedTone ?? typedTone;
  const ready = typed.trim().length > 0 && (!tone || toneChoice);

  const check = () => {
    if (!ready || checked !== null) return;
    const lettersRight = normalizeTyped(typed) === normalizeTyped(answer);
    Keyboard.dismiss();
    setChecked(lettersRight && (!tone || toneChoice === tone));
  };

  // The slot: typed letters on an underline, tapped to type. Once a tone is
  // picked it is marked on the letters themselves (kan → kàn).
  const shownTyped = tone ? withToneMark(typed, toneChoice) : typed;
  const slot = (
    <TouchableOpacity
      onPress={() => inputRef.current?.focus()}
      disabled={checked !== null}
      activeOpacity={0.7}
      hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
      style={[
        styles.slot,
        focused && styles.slotFocused,
        checked === true && styles.slotRight,
        checked === false && styles.slotWrong,
      ]}
    >
      <Text style={[styles.slotText, checked === true && { color: SUCCESS }, checked === false && { color: ERROR }]}>
        {shownTyped}{focused && checked === null ? <Text style={styles.caret}>|</Text> : null}
      </Text>
    </TouchableOpacity>
  );

  // The answer with its tone on it: kàn, or the missing final àn (kàn).
  const shownAnswer = (() => {
    if (!blank) return answer;
    const { text } = blank.syllables[blank.index];
    return `${tone ? withToneMark(answer, tone) : answer}  (${text})`;
  })();

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <Text style={styles.instruction}>{instructionFor({ target, blank, tone })}</Text>
      </View>

      <TouchableOpacity style={styles.listenCard} onPress={play} activeOpacity={0.75}>
        <Text style={styles.listenIcon}>🔊</Text>
        <Text style={styles.listenTap}>Tap to play again</Text>
      </TouchableOpacity>

      {/* The answer card. The blank is a slot: tap it to bring up the keyboard,
          and what is typed fills the slot in place (Duolingo style). A word
          shows its characters, the one asked about highlighted, and its pinyin
          with that initial or final as the slot; a single character or sound
          is just the slot. After checking, the word's pinyin is shown whole. */}
      <View style={styles.wordCard}>
        {blank && (
          <Text style={styles.wordChars}>
            {[...(chinese || '')].map((c, i) => (
              <Text key={i} style={i === blank.index ? styles.wordCharTarget : null}>{c}</Text>
            ))}
          </Text>
        )}
        {blank ? (
          <View style={styles.pinyinRow}>
            {blank.syllables.map((syl, i) => {
              if (i !== blank.index || checked !== null) {
                return (
                  <Text key={i} style={[styles.wordPinyin, i === blank.index && styles.wordPinyinTarget]}>{syl.text}</Text>
                );
              }
              const head = syl.text.slice(0, syl.initialLength);
              const tail = syl.text.slice(syl.initialLength);
              return (
                <View key={i} style={styles.sylWithSlot}>
                  {target === 'initial' ? slot : <Text style={styles.wordPinyin}>{head}</Text>}
                  {target === 'initial' ? <Text style={styles.wordPinyin}>{tail}</Text> : slot}
                </View>
              );
            })}
          </View>
        ) : (
          <View style={styles.pinyinRow}>{slot}</View>
        )}
        {checked === null && !focused && (
          <Text style={styles.slotHint}>Tap the line to type · v for ü{tone ? ' · then pick the tone' : ''}</Text>
        )}
      </View>

      {/* Off-screen input behind the slot: it only brings up the keyboard */}
      <TextInput
        ref={inputRef}
        style={styles.hiddenInput}
        value={typed}
        onChangeText={t => setTyped(t.replace(/\s+/g, ''))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onSubmitEditing={check}
        editable={checked === null}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        returnKeyType="done"
        caretHidden
      />

      {/* Can't tell? Four look-alike answers to tap instead of typing. */}
      {checked === null && !showChoices && (
        <TouchableOpacity onPress={() => setShowChoices(true)} style={styles.choicesToggle} activeOpacity={0.75}>
          <Text style={styles.choicesToggleText}>Not sure? Show 4 choices</Text>
        </TouchableOpacity>
      )}
      {showChoices && (
        <View style={styles.choiceRow}>
          {choices.map(c => {
            const on = normalizeTyped(typed) === normalizeTyped(c);
            return (
              <TouchableOpacity
                key={c}
                style={[styles.choice, on && styles.choiceOn]}
                onPress={() => { if (checked === null) { setTyped(c); Keyboard.dismiss(); } }}
                disabled={checked !== null}
                activeOpacity={0.75}
              >
                <Text style={[styles.choiceText, on && styles.choiceTextOn]}>{c}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {/* The four tones, wherever the tone is not already on screen */}
      {tone ? (
        <View style={styles.toneRow}>
          <Text style={styles.toneLabel}>Tone</Text>
          {TONES.map(t => {
            const on = toneChoice === t.tone;
            const right = checked !== null && t.tone === tone;
            return (
              <TouchableOpacity
                key={t.tone}
                style={[styles.toneBtn, on && { borderColor: t.color, backgroundColor: t.color + '22' }, right && styles.toneBtnRight]}
                onPress={() => { if (checked === null) { setPickedTone(t.tone); Keyboard.dismiss(); } }}
                disabled={checked !== null}
                activeOpacity={0.75}
              >
                <Text style={[styles.toneMark, { color: t.color }]}>{t.mark}</Text>
                <Text style={styles.toneNum}>{t.tone}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : null}

      {checked === null && (
        <TouchableOpacity
          style={[styles.checkBtn, !ready && styles.checkBtnOff]}
          onPress={check}
          disabled={!ready}
          activeOpacity={0.85}
        >
          <Text style={styles.checkBtnText}>Check</Text>
        </TouchableOpacity>
      )}

      {checked !== null && (
        <View style={styles.result}>
          <Text style={[styles.resultTitle, { color: checked ? SUCCESS : ERROR }]}>
            {checked ? '✓ Correct!' : '✗ Not quite'}
          </Text>
          <Text style={styles.resultAnswer}>
            Answer: <Text style={styles.resultAnswerText}>{shownAnswer}</Text>
            {chinese && !blank ? `  ${chinese}` : ''}
          </Text>
        </View>
      )}

      {checked === true && (
        <TouchableOpacity style={styles.nextBtn} onPress={onCorrect} activeOpacity={0.85}>
          <Text style={styles.nextBtnText}>Next →</Text>
        </TouchableOpacity>
      )}
      {checked === false && (
        <TouchableOpacity style={styles.continueBtn} onPress={onWrong} activeOpacity={0.85}>
          <Text style={styles.nextBtnText}>Continue →</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingTop: 8, paddingHorizontal: 8 },

  topRow: { marginBottom: 12, backgroundColor: CARD_WHITE, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  instruction: { fontSize: 15, fontWeight: '700', color: DEEP_NAVY },

  listenCard: {
    backgroundColor: CARD_WHITE, borderRadius: 20, padding: 20,
    alignItems: 'center', marginBottom: 16,
    borderWidth: 2, borderColor: SLATE_TEAL, gap: 6,
  },
  listenIcon: { fontSize: 36 },
  listenTap:  { fontSize: 13, color: SLATE_TEAL },

  wordCard:         { backgroundColor: CARD_WHITE, borderRadius: 16, paddingVertical: 12, alignItems: 'center', marginBottom: 14, gap: 4 },
  wordChars:        { fontSize: 34, fontWeight: '800', color: 'rgba(28,42,68,0.45)', letterSpacing: 4 },
  wordCharTarget:   { color: WARM_BROWN },
  wordPinyin:       { fontSize: 26, fontWeight: '700', color: SLATE_TEAL },
  wordPinyinTarget: { color: WARM_BROWN, fontWeight: '900' },
  pinyinRow:        { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'center', columnGap: 8, minHeight: 44 },
  sylWithSlot:      { flexDirection: 'row', alignItems: 'flex-end' },
  slot:             { minWidth: 64, paddingHorizontal: 6, borderBottomWidth: 3, borderBottomColor: WARM_BROWN, alignItems: 'center', justifyContent: 'flex-end', minHeight: 40 },
  slotFocused:      { borderBottomColor: WARM_ORANGE, backgroundColor: 'rgba(224,122,50,0.10)', borderTopLeftRadius: 8, borderTopRightRadius: 8 },
  slotRight:        { borderBottomColor: SUCCESS },
  slotWrong:        { borderBottomColor: ERROR },
  slotText:         { fontSize: 30, fontWeight: '900', color: WARM_BROWN, lineHeight: 36 },
  caret:            { color: WARM_ORANGE, fontWeight: '400' },
  slotHint:         { fontSize: 12, color: SLATE_TEAL, marginTop: 8, fontStyle: 'italic' },
  hiddenInput:      { position: 'absolute', width: 1, height: 1, opacity: 0, left: -100 },

  choicesToggle:     { alignSelf: 'center', marginTop: 10, paddingVertical: 6, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1.5, borderColor: 'rgba(55,73,80,0.30)', backgroundColor: CARD_WHITE },
  choicesToggleText: { fontSize: 13, fontWeight: '700', color: SLATE_TEAL },
  choiceRow:         { flexDirection: 'row', gap: 8, marginTop: 12 },
  choice:            { flex: 1, backgroundColor: CARD_WHITE, borderRadius: 12, paddingVertical: 10, alignItems: 'center', borderWidth: 2, borderColor: 'rgba(155,104,70,0.22)' },
  choiceOn:          { borderColor: WARM_BROWN, backgroundColor: '#FFF3E0' },
  choiceText:        { fontSize: 19, fontWeight: '700', color: DEEP_NAVY },
  choiceTextOn:      { color: WARM_BROWN },

  toneRow:      { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  toneLabel:    { fontSize: 13, fontWeight: '800', color: DEEP_NAVY, backgroundColor: CARD_WHITE, borderRadius: 10, paddingHorizontal: 6, paddingVertical: 8, overflow: 'hidden', textAlign: 'center', width: 48 },
  toneBtn:      { flex: 1, backgroundColor: CARD_WHITE, borderRadius: 12, paddingVertical: 4, alignItems: 'center', borderWidth: 2, borderColor: 'rgba(155,104,70,0.22)' },
  toneBtnRight: { borderColor: SUCCESS },
  toneMark:     { fontSize: 28, fontWeight: '900', lineHeight: 32 },
  toneNum:      { fontSize: 11, color: SLATE_TEAL, fontWeight: '700' },

  checkBtn:     { marginTop: 14, backgroundColor: WARM_BROWN, borderRadius: 14, padding: 14, alignItems: 'center' },
  checkBtnOff:  { opacity: 0.45 },
  checkBtnText: { fontSize: 16, fontWeight: '800', color: CARD_WHITE },

  result:           { marginTop: 14, alignItems: 'center', gap: 4, backgroundColor: CARD_WHITE, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12 },
  resultTitle:      { fontSize: 18, fontWeight: '900' },
  resultAnswer:     { fontSize: 15, color: SLATE_TEAL, textAlign: 'center' },
  resultAnswerText: { fontSize: 18, fontWeight: '900', color: DEEP_NAVY },

  nextBtn:     { marginTop: 14, backgroundColor: SUCCESS, borderRadius: 14, padding: 14, alignItems: 'center' },
  continueBtn: { marginTop: 14, backgroundColor: DEEP_NAVY, borderRadius: 14, padding: 14, alignItems: 'center' },
  nextBtnText: { fontSize: 16, fontWeight: '800', color: CARD_WHITE },
});
