// One Learn part of a Journey lesson ("New Words 1 · Use"), one screen at a
// time, the way the Characters and Pinyin lessons teach:
//
//   each word      — the word card and one quick check
//   word review    — the rest of those words' checks, one per screen
//   each phrase    — the phrase card and one quick check
//   phrase review  — the rest of the phrases' checks, one per screen
//   grammar        — the grammar point and one quick check
//   grammar review — the rest of its checks, one per screen
//   use            — sentences built from this part's words and grammar
//
// A check has to be answered right before Next opens; a wrong pick flashes red
// and can be tried again.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { speakAsAvatar } from '../../utils/tts';
import { GlossSentence, GLOSS_GAP } from '../characters/Gloss';
import { generateWordMiniExercises, generateGrammarMiniExercises } from '../../utils/exerciseGenerator';
import { DEEP_NAVY, SLATE_TEAL, WARM_BROWN, WARM_ORANGE, CARD_WHITE, SUCCESS } from '../../constants/colors';

const PART_COLORS = ['#5E789F', '#38529D', '#25523D'];

function buildSteps({ words, phrases, grammar, sentences }, allWords) {
  const steps = [];
  const withChecks = (item) => (item.mini_exercises?.length ? item.mini_exercises : generateWordMiniExercises(item, allWords));
  const addReview = (checks, title) => checks.forEach((ex, i) => (
    steps.push({ kind: 'review', checks: [ex], title, label: `${title} ${i + 1} of ${checks.length}` })
  ));
  const addGroup = (items, kind, label) => {
    const rest = [];
    items.forEach((item, i) => {
      const [first, ...others] = withChecks(item);
      steps.push({ kind, item, checks: first ? [first] : [], label: `${label} ${i + 1} of ${items.length}` });
      rest.push(...others);
    });
    addReview(rest, `${label} review`);
  };
  addGroup(words, 'word', 'New word');
  addGroup(phrases, 'phrase', 'Phrase');
  if (grammar) {
    const [first, ...others] = grammar.mini_exercises?.length ? grammar.mini_exercises : generateGrammarMiniExercises(grammar);
    steps.push({ kind: 'grammar', item: grammar, checks: first ? [first] : [], label: 'Grammar' });
    addReview(others, 'Grammar review');
  }
  if (sentences.length) steps.push({ kind: 'use', label: 'Use it' });
  return steps;
}

// A translation question shows only the text to translate: "Which pronoun
// means 'you'?" → You, "What does 你 mean?" → 你. Other questions are kept.
// Only the Learn parts shorten them; Practice shows the questions as written.
export function shortQuestion(q) {
  const en = /^(?:Which (?:\w+ )*(?:means|says|is correct for)|How do you (?:say|ask)) '(.+)'(?: in Chinese)?\??$/.exec(q);
  if (en) return en[1].charAt(0).toUpperCase() + en[1].slice(1);
  const zh = /^What does (.+?) mean\?$/.exec(q);
  if (zh) return zh[1].replace(/[？?]$/, '');
  return q;
}

// Answers in Chinese only are 20, English only 16, a mix of both 18.
function answerSize(opt) {
  const chinese = /[\u4e00-\u9fff]/.test(opt);
  const latin = /[A-Za-z]/.test(opt);
  if (chinese && !latin) return s.optionTextChinese;
  if (!chinese) return s.optionTextEnglish;
  return null;
}

const HAS_HAN = /[\u4e00-\u9fff]/;

// ── A quick check: multiple choice, or a sentence with a blank to fill ──────
// As in the Characters course, a word the lesson can explain is underlined:
// tapping it plays it and shows its English, without answering the question.
function QuickCheck({ ex, solved, onSolved, lookup, avatarId }) {
  const [right, setRight] = useState(solved);
  const [flash, setFlash] = useState(null);
  const [showPinyin, setShowPinyin] = useState(false);
  const options = useMemo(() => {
    const pairs = (ex.options || []).map((opt, i) => ({ opt, pin: ex.option_pinyin?.[i] ?? null }));
    return pairs.sort(() => Math.random() - 0.5);
  }, [ex]);
  const hasPinyin = options.some(o => o.pin) || !!ex.question_pinyin;
  const isBlank = ex.type === 'fill_blank' && ex.question_chinese;
  const [before, after = ''] = (ex.question_chinese || '').split(/_{2,}/);

  const pick = (opt) => {
    if (right || flash) return;
    if (opt === ex.correct) { setRight(true); onSolved(); }
    else { setFlash(opt); setTimeout(() => setFlash(null), 400); }
  };

  return (
    <View style={s.check}>
      <View style={s.checkHead}>
        <Text style={s.checkLabel}>⚡ {isBlank ? 'Fill in the blank' : 'Quick check'}</Text>
        {hasPinyin && (
          <TouchableOpacity onPress={() => setShowPinyin(v => !v)} activeOpacity={0.7}>
            <Text style={s.pinyinToggle}>{showPinyin ? 'Hide Pinyin' : 'Show Pinyin'}</Text>
          </TouchableOpacity>
        )}
      </View>

      {isBlank ? (
        <View style={s.blankBox}>
          <View style={s.blankRow}>
            {before ? <GlossSentence text={before} style={s.blankText} lookup={lookup} center /> : null}
            <Text style={[s.blankText, s.blank, s.blankSlot, right && { color: SUCCESS }]}>{right ? ex.correct : '___'}</Text>
            {after ? <GlossSentence text={after} style={s.blankText} lookup={lookup} center /> : null}
          </View>
          {showPinyin && ex.question_pinyin ? <Text style={s.blankPinyin}>{ex.question_pinyin}</Text> : null}
          {ex.question_english ? <Text style={s.blankEnglish}>{ex.question_english}</Text> : null}
        </View>
      ) : (
        <Text style={s.question}>{shortQuestion(ex.question)}</Text>
      )}

      <View style={s.options}>
        {options.map(({ opt, pin }) => (
          <TouchableOpacity
            key={opt}
            style={[s.option, right && opt === ex.correct && s.optionRight, flash === opt && s.optionWrong]}
            onPress={() => pick(opt)}
            activeOpacity={0.75}
          >
            {HAS_HAN.test(opt) ? (
              // Every word in a Chinese answer is underlined, the wrong answers'
              // too, so each can be read. The words are their own buttons:
              // looking one up doesn't pick the answer.
              <GlossSentence text={opt} style={[s.optionText, answerSize(opt)]} glossStyle={s.optionGloss} lookup={lookup} />
            ) : (
              <Text style={[s.optionText, answerSize(opt)]}>{opt}</Text>
            )}
            {showPinyin && pin ? <Text style={s.optionPinyin}>{pin}</Text> : null}
          </TouchableOpacity>
        ))}
      </View>
      {right && <Text style={s.correct}>✓ Correct!</Text>}
    </View>
  );
}

// ── Cards ────────────────────────────────────────────────────────────────────
function ItemCard({ item, isPhrase, showPinyin, avatarId }) {
  // A new word or phrase is read out as soon as its screen appears.
  useEffect(() => {
    speakAsAvatar(item.chinese, avatarId, item.pinyin);
  }, []);
  return (
    <View style={s.card}>
      <Text style={s.kindTag}>{isPhrase ? 'PHRASE' : (item.part_of_speech || 'WORD').toUpperCase()}</Text>
      <TouchableOpacity onPress={() => speakAsAvatar(item.chinese, avatarId, item.pinyin)} activeOpacity={0.8} style={s.itemCenter}>
        <Text style={s.itemChinese}>{item.chinese}</Text>
        {showPinyin && item.pinyin ? <Text style={s.itemPinyin}>{item.pinyin}</Text> : null}
        <Text style={s.itemEnglish}>{item.english}</Text>
        <Text style={s.tapHint}>🔊 Tap to hear</Text>
      </TouchableOpacity>
      {item.examples?.length ? (
        // Several short examples (的: 我的 · 你的 · 他的), each tappable
        <View style={s.exampleRow}>
          {item.examples.map((e, i) => (
            <TouchableOpacity key={i} style={[s.example, s.exampleSmall]} onPress={() => speakAsAvatar(e.chinese, avatarId, e.pinyin)} activeOpacity={0.8}>
              <Text style={s.exampleChinese}>{e.chinese}</Text>
              {showPinyin && e.pinyin ? <Text style={s.examplePinyin}>{e.pinyin}</Text> : null}
              <Text style={s.exampleEnglish}>{e.english}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : item.example ? (
        <TouchableOpacity style={s.example} onPress={() => speakAsAvatar(item.example, avatarId)} activeOpacity={0.8}>
          <Text style={s.exampleChinese}>{item.example}  🔊</Text>
          {showPinyin && item.example_pinyin ? <Text style={s.examplePinyin}>{item.example_pinyin}</Text> : null}
          {item.translation ? <Text style={s.exampleEnglish}>{item.translation}</Text> : null}
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function GrammarCard({ point, avatarId }) {
  return (
    <View style={s.card}>
      <Text style={s.kindTag}>GRAMMAR</Text>
      <Text style={s.grammarTitle}>{point.title}</Text>
      <Text style={s.grammarText}>{point.explanation}</Text>
      {(point.examples || []).map((e, i) => (
        <TouchableOpacity key={i} style={s.example} onPress={() => speakAsAvatar(e.chinese, avatarId, e.pinyin)} activeOpacity={0.8}>
          <Text style={s.exampleChinese}>{e.chinese}  🔊</Text>
          {e.pinyin ? <Text style={s.examplePinyin}>{e.pinyin}</Text> : null}
          <Text style={s.exampleEnglish}>{e.english}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

// The part's own words are picked out in each sentence.
function Highlighted({ text, words }) {
  const sorted = [...words].sort((a, b) => b.length - a.length);
  const out = [];
  let i = 0;
  while (i < text.length) {
    const w = sorted.find(x => x && text.startsWith(x, i));
    if (w) { out.push(<Text key={i} style={s.useWord}>{w}</Text>); i += w.length; }
    else { out.push(text[i]); i += 1; }
  }
  return <Text style={s.useChinese}>{out}</Text>;
}

function UseCard({ sentences, words, showPinyin, avatarId }) {
  return (
    <View style={s.card}>
      <Text style={s.kindTag}>USE IT</Text>
      <Text style={s.useIntro}>This part's words and grammar, put together. Tap a sentence to hear it.</Text>
      {sentences.map((sen, i) => (
        <TouchableOpacity key={i} style={s.useRow} onPress={() => speakAsAvatar(sen.chinese, avatarId, sen.pinyin)} activeOpacity={0.8}>
          <Highlighted text={sen.chinese} words={words} />
          {showPinyin && sen.pinyin ? <Text style={s.examplePinyin}>{sen.pinyin}</Text> : null}
          <Text style={s.exampleEnglish}>{sen.english}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

// ── The flow ─────────────────────────────────────────────────────────────────
// lookup — English for any Chinese word (utils/glossary.js), for the underlines
export default function LearnPartFlow({ partIndex, part, allWords, lookup, showPinyin = true, avatarId, onExit, onDone, isLastPart }) {
  const steps = useMemo(() => buildSteps(part, allWords), [part]);
  const [stepIdx, setStepIdx] = useState(0);
  const [solved, setSolved] = useState({}); // step → number of checks answered right
  const scrollRef = useRef(null);
  const step = steps[stepIdx];
  const color = PART_COLORS[partIndex % PART_COLORS.length];
  const needed = step.checks?.length || 0;
  const done = (solved[stepIdx] || 0) >= needed;
  const isLast = stepIdx === steps.length - 1;
  const partWords = [...part.words, ...part.phrases].flatMap(w => w.chinese.split('/'));

  const solveOne = () => setSolved(prev => ({ ...prev, [stepIdx]: (prev[stepIdx] || 0) + 1 }));
  const go = (to) => { setStepIdx(to); scrollRef.current?.scrollTo({ y: 0, animated: false }); };

  return (
    <View style={s.flow}>
      <View style={s.head}>
        <View style={[s.partNum, { backgroundColor: color }]}><Text style={s.partNumText}>{partIndex + 1}</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={s.partTitle}>New Words {partIndex + 1} · Use</Text>
          <Text style={s.stepLabel}>{step.label}</Text>
        </View>
        <Text style={s.counter}>{stepIdx + 1}/{steps.length}</Text>
      </View>
      <View style={s.track}><View style={[s.fill, { width: `${((stepIdx + 1) / steps.length) * 100}%`, backgroundColor: color }]} /></View>

      <ScrollView ref={scrollRef} key={stepIdx} contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
        {(step.kind === 'word' || step.kind === 'phrase') && (
          <ItemCard item={step.item} isPhrase={step.kind === 'phrase'} showPinyin={showPinyin} avatarId={avatarId} />
        )}
        {step.kind === 'grammar' && <GrammarCard point={step.item} avatarId={avatarId} />}
        {step.kind === 'review' && <Text style={s.reviewTitle}>🔁 {step.label}</Text>}
        {step.kind === 'use' && <UseCard sentences={part.sentences} words={partWords} showPinyin={showPinyin} avatarId={avatarId} />}

        {(step.checks || []).map((ex, i) => (
          <QuickCheck key={`${stepIdx}-${i}`} ex={ex} solved={i < (solved[stepIdx] || 0)} onSolved={solveOne} lookup={lookup} avatarId={avatarId} />
        ))}
        <View style={{ height: 24 }} />
      </ScrollView>

      <View style={s.nav}>
        <TouchableOpacity style={s.navBtn} onPress={() => (stepIdx === 0 ? onExit() : go(stepIdx - 1))} activeOpacity={0.8}>
          <Text style={s.navBtnText}>← Back</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[s.navPrimary, { backgroundColor: color }, !done && s.navOff]}
          onPress={() => (isLast ? onDone() : go(stepIdx + 1))}
          disabled={!done}
          activeOpacity={0.85}
        >
          <Text style={s.navPrimaryText}>{isLast ? (isLastPart ? 'Finish ✓' : 'Done ✓') : 'Next →'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const BORDER = 'rgba(155,104,70,0.20)';
const s = StyleSheet.create({
  flow: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, backgroundColor: CARD_WHITE },
  partNum: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  partNumText: { color: CARD_WHITE, fontSize: 16, fontWeight: '900' },
  partTitle: { fontSize: 16, fontWeight: '800', color: DEEP_NAVY },
  stepLabel: { fontSize: 12, color: SLATE_TEAL, marginTop: 1 },
  counter: { fontSize: 13, fontWeight: '700', color: SLATE_TEAL },
  track: { height: 4, backgroundColor: 'rgba(55,73,80,0.12)' },
  fill: { height: 4 },

  body: { padding: 16, gap: 12 },
  card: { backgroundColor: CARD_WHITE, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: BORDER, gap: 8 },
  kindTag: { fontSize: 11, fontWeight: '800', color: WARM_BROWN, letterSpacing: 1 },
  itemCenter: { alignItems: 'center', paddingVertical: 6 },
  itemChinese: { fontSize: 46, fontWeight: '800', color: DEEP_NAVY },
  itemPinyin: { fontSize: 20, fontWeight: '600', color: WARM_ORANGE, marginTop: 2 },
  itemEnglish: { fontSize: 17, fontWeight: '600', color: DEEP_NAVY, marginTop: 4, textAlign: 'center' },
  tapHint: { fontSize: 12, color: SLATE_TEAL, marginTop: 6 },
  example: { backgroundColor: 'rgba(94,120,159,0.08)', borderRadius: 10, padding: 10 },
  exampleChinese: { fontSize: 18, fontWeight: '700', color: DEEP_NAVY },
  exampleRow: { flexDirection: 'row', gap: 8 },
  exampleSmall: { flex: 1, alignItems: 'center' },
  examplePinyin: { fontSize: 14, color: WARM_ORANGE, marginTop: 2 },
  exampleEnglish: { fontSize: 14, color: SLATE_TEAL, marginTop: 2 },
  grammarTitle: { fontSize: 18, fontWeight: '800', color: DEEP_NAVY },
  grammarText: { fontSize: 15, color: DEEP_NAVY, lineHeight: 22 },
  reviewTitle: { fontSize: 16, fontWeight: '800', color: CARD_WHITE, textShadowColor: 'rgba(0,0,0,0.45)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  useIntro: { fontSize: 14, color: SLATE_TEAL },
  useRow: { borderTopWidth: 1, borderTopColor: BORDER, paddingTop: 10 },
  useChinese: { fontSize: 21, fontWeight: '700', color: DEEP_NAVY },
  useWord: { color: WARM_BROWN, fontWeight: '900' },

  check: { backgroundColor: CARD_WHITE, borderRadius: 14, padding: 14, borderWidth: 1.5, borderColor: 'rgba(55,73,80,0.22)', gap: 10 },
  checkHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  checkLabel: { fontSize: 12, fontWeight: '800', color: SLATE_TEAL, letterSpacing: 0.6 },
  pinyinToggle: { fontSize: 12, fontWeight: '700', color: WARM_ORANGE },
  question: { fontSize: 20, fontWeight: '700', color: DEEP_NAVY, lineHeight: 27 },
  blankBox: { alignItems: 'center', gap: 2 },
  blankText: { fontSize: 26, fontWeight: '700', color: DEEP_NAVY },
  blank: { color: WARM_ORANGE, fontWeight: '900' },
  blankRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'flex-start' },
  blankSlot: { marginBottom: GLOSS_GAP + 2, marginHorizontal: 2 },
  optionGloss: { fontSize: 14, fontWeight: '700', color: WARM_ORANGE, marginTop: 4 },
  blankPinyin: { fontSize: 16, color: WARM_ORANGE },
  blankEnglish: { fontSize: 16, color: SLATE_TEAL },
  options: { gap: 8 },
  option: { backgroundColor: CARD_WHITE, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 11, borderWidth: 1.5, borderColor: 'rgba(55,73,80,0.18)' },
  optionRight: { backgroundColor: 'rgba(45,122,74,0.4)', borderColor: SUCCESS },
  optionWrong: { backgroundColor: 'rgba(196,80,58,0.4)', borderColor: '#C4503A' },
  optionText: { fontSize: 18, fontWeight: '700', color: DEEP_NAVY },
  optionTextChinese: { fontSize: 20 },
  optionTextEnglish: { fontSize: 16 },
  optionPinyin: { fontSize: 12, color: SLATE_TEAL, fontStyle: 'italic', marginTop: 1 },
  correct: { fontSize: 14, fontWeight: '800', color: SUCCESS },

  nav: { flexDirection: 'row', gap: 10, padding: 12, backgroundColor: CARD_WHITE, borderTopWidth: 1, borderTopColor: BORDER },
  navBtn: { paddingHorizontal: 18, paddingVertical: 13, borderRadius: 12, borderWidth: 1.5, borderColor: BORDER },
  navBtnText: { fontSize: 15, fontWeight: '700', color: WARM_BROWN },
  navPrimary: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 12, paddingVertical: 13 },
  navOff: { opacity: 0.4 },
  navPrimaryText: { fontSize: 16, fontWeight: '800', color: CARD_WHITE },
});
