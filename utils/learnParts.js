// Journey lessons split into Learn parts.
//
// A lesson with `learn_parts` teaches its words in three parts instead of one
// long New Words list. Each part holds 3–5 words, 2–3 phrases, one grammar
// point and sentences that use them:
//   { words: [vocab ids], phrases: [vocab ids], grammar: <grammar number>,
//     sentences: [{ chinese, pinyin, english }] }
// Finishing part N is recorded as section `partN` and unlocks Round 1 Practice
// stage N. Lessons without `learn_parts` keep the old New Words / Grammar /
// Sentences sections and unlocking.

export const hasLearnParts = (lesson) =>
  Array.isArray(lesson?.learn_parts) && lesson.learn_parts.length > 0;

export const partKey = (index) => `part${index + 1}`;

// Round 1: stage i opens after part i+1; the stages past the last part open
// with it. Old lessons: stages 1–2 after New Words, 3–5 after Grammar + Sentences.
export function round1StageUnlocked(lesson, sectionDone, stageIndex) {
  if (hasLearnParts(lesson)) {
    const last = lesson.learn_parts.length - 1;
    return !!sectionDone?.[partKey(Math.min(stageIndex, last))];
  }
  if (stageIndex === 0 || stageIndex === 1) return !!sectionDone?.newwords;
  return !!(sectionDone?.sentences && sectionDone?.grammar);
}

// The Learn sections that must be done before Round 2.
export function requiredLearnSections(lesson) {
  return hasLearnParts(lesson)
    ? [...lesson.learn_parts.map((_, i) => partKey(i)), 'dialogue']
    : ['newwords', 'sentences', 'grammar', 'dialogue'];
}

// A part's words, phrases and grammar looked up from the lesson.
export function resolvePart(lesson, part) {
  const byId = Object.fromEntries((lesson.vocabulary || []).map(v => [v.id, v]));
  return {
    words:     (part.words || []).map(id => byId[id]).filter(Boolean),
    phrases:   (part.phrases || []).map(id => byId[id]).filter(Boolean),
    grammar:   (lesson.grammar_points || []).find(g => g.number === part.grammar) || null,
    sentences: part.sentences || [],
  };
}
