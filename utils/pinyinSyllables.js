// Splits written pinyin into syllables, each with its initial, final and tone,
// and suggests look-alike answers for the Listen & Type questions.
//   splitSyllables('xīguā') → [{ text: 'xī', initial: 'x', final: 'i', tone: 1 },
//                              { text: 'guā', initial: 'g', final: 'ua', tone: 1 }]
// Joined pinyin is ambiguous (mǐngǎn could be ming+an or min+gan); the split
// that needs the fewest syllables starting with a vowel wins, as written
// pinyin would otherwise need an apostrophe there.

const TONE_OF = {
  'ā':1,'á':2,'ǎ':3,'à':4, 'ē':1,'é':2,'ě':3,'è':4, 'ī':1,'í':2,'ǐ':3,'ì':4,
  'ō':1,'ó':2,'ǒ':3,'ò':4, 'ū':1,'ú':2,'ǔ':3,'ù':4, 'ǖ':1,'ǘ':2,'ǚ':3,'ǜ':4,
};
const BARE = {
  'ā':'a','á':'a','ǎ':'a','à':'a', 'ē':'e','é':'e','ě':'e','è':'e', 'ī':'i','í':'i','ǐ':'i','ì':'i',
  'ō':'o','ó':'o','ǒ':'o','ò':'o', 'ū':'u','ú':'u','ǔ':'u','ù':'u', 'ǖ':'ü','ǘ':'ü','ǚ':'ü','ǜ':'ü', 'v':'ü',
};

export const INITIALS = ['zh','ch','sh','b','p','m','f','d','t','n','l','g','k','h','j','q','x','r','z','c','s','y','w'];
const FINALS = [
  'iang','iong','uang','ueng','ang','eng','ing','ong','uan','üan','ian','iao','uai',
  'ai','ei','ao','ou','an','en','in','un','ün','ia','ie','iu','ua','uo','ui','üe','ue','er',
  'a','o','e','i','u','ü',
];
// Finals that may stand with no initial at all (a syllable like 'ān' or 'ér').
const BARE_FINALS = new Set(['a','o','e','ai','ei','ao','ou','an','en','ang','eng','er']);

function parseChunk(plain, start) {
  if (start === plain.length) return [[]];
  const results = [];
  const initials = [...INITIALS.filter(i => plain.startsWith(i, start)), ''];
  for (const ini of initials) {
    const at = start + ini.length;
    for (const fin of FINALS) {
      if (!plain.startsWith(fin, at)) continue;
      if (!ini && !BARE_FINALS.has(fin)) continue;
      const end = at + fin.length;
      for (const rest of parseChunk(plain, end)) {
        results.push([{ start, end, initial: ini, final: fin }, ...rest]);
      }
    }
  }
  return results;
}

export function splitSyllables(written) {
  const out = [];
  for (const chunk of (written || '').trim().split(/[\s'’]+/).filter(Boolean)) {
    const chars = [...chunk.toLowerCase()];
    const plain = chars.map(c => BARE[c] ?? c).join('');
    const parses = parseChunk(plain, 0);
    if (parses.length === 0) return null;
    const vowelStarts = p => p.filter((s, i) => i > 0 && !s.initial).length;
    const best = parses.sort((a, b) => vowelStarts(a) - vowelStarts(b) || a.length - b.length)[0];
    for (const s of best) {
      const text = chars.slice(s.start, s.end).join('');
      const tone = chars.slice(s.start, s.end).map(c => TONE_OF[c]).find(Boolean) || 0;
      out.push({ text, initial: s.initial, final: s.final, tone });
    }
  }
  return out.length ? out : null;
}

// ── Look-alike choices ────────────────────────────────────────────────────
const INITIAL_GROUPS = [
  ['b','p','m','f'], ['d','t','n','l'], ['g','k','h'], ['j','q','x'],
  ['zh','ch','sh','r'], ['z','c','s'], ['y','w'],
];
const FINAL_GROUPS = [
  ['a','o','e','i','u','ü'], ['ai','ei','ui','ao','ou','iu'], ['ie','üe','ue','er'],
  ['an','en','in','un','ün'], ['ang','eng','ing','ong'],
  ['ia','iao','ian','iang','iong'], ['ua','uo','uai','uan','uang','üan'],
];
// The -n / -ng pairs are the easiest to mix up, so they come first.
const NASAL_PAIR = { an:'ang', ang:'an', en:'eng', eng:'en', in:'ing', ing:'in', ian:'iang', iang:'ian', uan:'uang', uang:'uan', un:'ong' };
const ALL_FINALS = FINAL_GROUPS.flat();

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function lookAlikes(answer, groups, everything, first = []) {
  const group = groups.find(g => g.includes(answer)) || [];
  const pool = [
    ...first,
    ...shuffle(group),
    ...shuffle(everything),
  ].filter((x, i, a) => x && x !== answer && a.indexOf(x) === i);
  return pool.slice(0, 3);
}

// Rough Mandarin spelling rules, so a look-alike option is never a syllable
// that cannot exist (like 'tü' or 'bua').
const U_FINALS   = new Set(['ü','üe','ün','üan']);
const I_FINALS   = new Set(['i','ia','iao','ian','iang','ie','in','ing','iu','iong']);
const UW_FINALS  = new Set(['ua','uo','uai','ui','uan','uang','un']);
function canSpell(ini, fin) {
  if (!ini) return BARE_FINALS.has(fin);
  if (fin === 'o') return ['b','p','m','f'].includes(ini);
  if (U_FINALS.has(fin)) return ini === 'n' || ini === 'l';
  if (['j','q','x'].includes(ini)) return I_FINALS.has(fin) || ['u','ue','un','uan'].includes(fin);
  if (['b','p','m','f'].includes(ini)) return !UW_FINALS.has(fin) && !['ong','iong','ue','er'].includes(fin) && !(ini === 'f' && I_FINALS.has(fin) && fin !== 'i');
  if (['g','k','h','zh','ch','sh','r','z','c','s'].includes(ini)) {
    if (fin === 'i') return !['g','k','h'].includes(ini);
    return !I_FINALS.has(fin) && !['ue','er'].includes(fin);
  }
  if (['d','t','n','l'].includes(ini)) return !['ua','uai','uang','ue','er','iong'].includes(fin);
  return false; // y / w spellings are irregular; never invent them
}

// Four options, one of them right, for a sound ('initial' / 'final') or a
// whole toneless syllable ('syllable').
export function choicesFor(kind, answer) {
  if (kind === 'initial') return shuffle([answer, ...lookAlikes(answer, INITIAL_GROUPS, INITIALS)]);
  if (kind === 'final') {
    return shuffle([answer, ...lookAlikes(answer, FINAL_GROUPS, ALL_FINALS, [NASAL_PAIR[answer]])]);
  }
  const [syl] = splitSyllables(answer) || [];
  if (!syl) return [answer];
  const plain = `${syl.initial}${syl.final}`;
  // Change the final (same initial) or the initial (same final), keeping only
  // real syllables, and alternate the two so both kinds of slip appear.
  const finalGroup = FINAL_GROUPS.find(g => g.includes(syl.final)) || [];
  const initialGroup = INITIAL_GROUPS.find(g => g.includes(syl.initial)) || [];
  const newFinal = [NASAL_PAIR[syl.final], ...shuffle(finalGroup), ...shuffle(ALL_FINALS)]
    .filter(f => f && f !== syl.final && canSpell(syl.initial, f)).map(f => `${syl.initial}${f}`);
  const newInitial = (syl.initial ? [...shuffle(initialGroup), ...shuffle(INITIALS)] : [])
    .filter(i => i !== syl.initial && canSpell(i, syl.final)).map(i => `${i}${syl.final}`);
  const mixed = [];
  for (let k = 0; mixed.length < 6 && (k < newFinal.length || k < newInitial.length); k++) {
    if (newFinal[k]) mixed.push(newFinal[k]);
    if (newInitial[k]) mixed.push(newInitial[k]);
  }
  return shuffle([plain, ...mixed.filter((x, i, a) => x !== plain && a.indexOf(x) === i).slice(0, 3)]);
}
