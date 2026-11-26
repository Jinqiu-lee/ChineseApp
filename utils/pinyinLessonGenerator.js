// ──────────────────────────────────────────────────────────────────────────────
// Pinyin Lesson Stage Generator
// Generates exercise arrays for the five practice stages and the Lesson Quiz
// from a pinyin lesson JSON data object.
//   Stage 1 Listen & Identify · 2 Listen & Speak · 3 Visual Spelling
//   Stage 4 Listen & Type     · 5 Comprehensive (every type, plus review)
// ──────────────────────────────────────────────────────────────────────────────

import { splitSyllables } from './pinyinSyllables';

export const STAGE_LENGTH = 10;
export const COMPREHENSIVE_LENGTH = 15;
export const QUIZ_LENGTH = 15;
// Same split as the Characters course: roughly half this lesson, the rest
// revisits every lesson before it. Lesson 1 has nothing earlier, so it is all
// its own.
const COMPREHENSIVE_FROM_CURRENT = 8;

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pickN(arr, n) {
  return shuffle(arr).slice(0, n);
}

// ── Stage 1: Listen exercises ──────────────────────────────────────────────
// Items with listen_* type are audio-first exercises
function identifyPool(lessonData) {
  return (lessonData.stage1_pool || []).filter(item =>
    item.type && item.type.startsWith('listen'),
  );
}

export function buildStage1(lessonData, count = STAGE_LENGTH) {
  return pickN(identifyPool(lessonData), count);
}

// ── Stage 2: Listen & Speak cards ─────────────────────────────────────────
// Items from stage2_pool — every word of the lesson — shown as "repeat after
// audio" cards, a random draw each time.
export function buildStage2(lessonData, count = STAGE_LENGTH) {
  return pickN(lessonData.stage2_pool || [], count).map(item => ({
    ...item,
    type: 'speak_card', // mark as speak type for the stage runner
  }));
}

// ── Stage 3: Visual / Spelling exercises ──────────────────────────────────
// Items with visual_* or sandhi_choice or neutral_choice type
function visualPool(lessonData) {
  return (lessonData.stage3_pool || []).filter(item =>
    item.type && (
      item.type.startsWith('visual') ||
      item.type === 'sandhi_choice' ||
      item.type === 'neutral_choice'
    ),
  );
}

export function buildStage3(lessonData, count = STAGE_LENGTH) {
  return pickN(visualPool(lessonData), count);
}

// ── Stage 4: Listen & Type ────────────────────────────────────────────────
// Built from the lesson itself: half its sounds (type the initial or final
// heard), half its words. A one-character word is typed in full (nǚ → nv); a
// longer word shows its pinyin with one initial or final blanked out, and only
// that part is typed (xī＿uā → g). Wherever the tone is not on screen the
// learner also picks it. A lesson that teaches no new sounds uses the ones it
// reviews; one with none at all (Lessons 8 and 9) types words only.
// `item.blank` ({ index, part }) fixes which syllable and part a longer word
// asks for, as the Key Rules questions do; otherwise it is chosen at random.
export function wordQuestion(item) {
  const chars = [...(item.chinese || '')];
  const base = { type: 'listen_type', syllable: item.syllable, audio_key: item.audio_key, chinese: item.chinese };
  if (chars.length <= 1) {
    const [syl] = splitSyllables(item.syllable) || [];
    return { ...base, target: 'syllable', answer: item.syllable, tone: syl && syl.tone > 0 ? syl.tone : null };
  }
  const syllables = splitSyllables(item.syllable);
  if (!syllables || syllables.length !== chars.length) return null; // erhua words: 2 characters, 1 syllable
  // y and w only spell a vowel, so a syllable with a real initial makes the
  // better question; fall back to any syllable when there is none.
  const real = syllables.map((x, i) => i).filter(i => !['y', 'w'].includes(syllables[i].initial));
  const candidates = real.length ? real : syllables.map((x, i) => i);
  const index = item.blank?.index ?? candidates[Math.floor(Math.random() * candidates.length)];
  const syl = syllables[index];
  // The final is asked only where it is written as heard: not after y/w, and
  // not the u that stands for ü after j/q/x.
  const finalOk = !['y', 'w'].includes(syl.initial) && !(['j', 'q', 'x'].includes(syl.initial) && syl.final.startsWith('u'));
  const part = item.blank?.part ?? (!syl.initial || (finalOk && Math.random() < 0.5) ? 'final' : 'initial');
  return {
    ...base,
    target: part,
    answer: part === 'initial' ? syl.initial : syl.final,
    tone: part === 'final' && syl.tone > 0 ? syl.tone : null, // the blank hides the tone mark
    blank: { index, syllables: syllables.map(x => ({ text: x.text, initialLength: x.initial.length })) },
  };
}

function typePool(lessonData) {
  const newInitials = lessonData.new_initials || [];
  const newFinals   = lessonData.new_finals || [];
  const useReview   = newInitials.length + newFinals.length === 0;
  const initials = useReview ? (lessonData.review_initials || []) : newInitials;
  const finals   = useReview ? (lessonData.review_finals || []) : newFinals;
  const sounds = [
    ...initials.map(s => ({ type: 'listen_type', target: 'initial', answer: s })),
    ...finals.map(s => ({ type: 'listen_type', target: 'final', answer: s })),
  ];
  const words = (lessonData.stage2_pool || [])
    .filter(item => item.syllable)
    .map(wordQuestion)
    .filter(Boolean);
  return { sounds, words };
}

export function buildListenType(lessonData, count = STAGE_LENGTH) {
  const { sounds, words } = typePool(lessonData);
  const fromSounds = pickN(sounds, Math.min(Math.ceil(count / 2), sounds.length));
  const fromWords  = pickN(words, count - fromSounds.length);
  return shuffle([...fromSounds, ...fromWords]);
}

// ── Mixing question types ─────────────────────────────────────────────────
// The four kinds a mixed stage draws from. Speaking uses the recording
// exercise, so every word of the lesson can be said aloud.
function kindsFor(lessonData, { quiz = false } = {}) {
  const { sounds, words } = typePool(lessonData);
  const choice = quiz ? (lessonData.quiz_pool || []) : [];
  return {
    identify: quiz ? choice.filter(q => q.type?.startsWith('listen')) : identifyPool(lessonData),
    visual:   quiz ? choice.filter(q => !q.type?.startsWith('listen')) : visualPool(lessonData),
    speak:    (lessonData.stage2_pool || []).map(item => ({ ...item, type: 'listen_record' })),
    type:     [...sounds, ...words],
  };
}

function mergeKinds(list) {
  const merged = { identify: [], visual: [], speak: [], type: [] };
  list.forEach(k => Object.keys(merged).forEach(name => merged[name].push(...k[name])));
  return merged;
}

// Takes `count` questions spread evenly across the kinds, in turn, so no kind
// crowds out the others; a kind that runs dry simply drops out.
function spreadAcross(kinds, count) {
  const queues = Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, shuffle(v)]));
  const picked = [];
  let order = shuffle(Object.keys(queues));
  while (picked.length < count) {
    order = order.filter(k => queues[k].length > 0);
    if (order.length === 0) break;
    for (const k of order) {
      if (picked.length >= count) break;
      picked.push(queues[k].shift());
    }
  }
  return picked;
}

// ── Stage 5: Comprehensive ────────────────────────────────────────────────
// Every question type mixed. From Lesson 2 on, 8 questions come from this
// lesson and the other 7 revisit all the lessons before it.
export function buildComprehensive(lessonData, allLessons = [], length = COMPREHENSIVE_LENGTH) {
  const earlierLessons = allLessons.filter(l => l && l.id < lessonData.id);
  if (earlierLessons.length === 0) return shuffle(spreadAcross(kindsFor(lessonData), length));

  const current = spreadAcross(kindsFor(lessonData), COMPREHENSIVE_FROM_CURRENT);
  const earlier = spreadAcross(mergeKinds(earlierLessons.map(l => kindsFor(l))), length - current.length);
  return shuffle([...current, ...earlier]);
}

// ── Lesson Quiz ────────────────────────────────────────────────────────────
// Every question type, like Stage 5, but only this lesson: the curated
// quiz_pool for the choice questions, plus speaking and typing.
export function buildLessonQuiz(lessonData, count = QUIZ_LENGTH) {
  return shuffle(spreadAcross(kindsFor(lessonData, { quiz: true }), count));
}

// ── Final Review Quiz ──────────────────────────────────────────────────────
// Takes all 10 lessons, picks from all quiz_pools, 20 questions
export function buildFinalQuiz(allLessons, count = 20) {
  const all = allLessons.flatMap(lesson => lesson.quiz_pool || []);
  return pickN(all, Math.min(count, all.length));
}
