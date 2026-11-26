import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system/legacy';
import { GOOGLE_API_KEY } from '../config/googleApiKey';
import AVATAR_VOICES from '../config/avatarVoices';
import { PINYIN_AUDIO } from './pinyinAudio';
import { REPLACE_AUDIO, REPLACE_AUDIO_BY_PINYIN } from './replaceAudio';
import { getFavouriteAvatar } from './favouriteAvatar';

const ELEVENLABS_API_KEY = process.env.EXPO_PUBLIC_ELEVENLABS_API_KEY || '';

const GOOGLE_TTS_API_KEY = GOOGLE_API_KEY;

// Character-level overrides: every instance of this character gets the given pinyin.
// Value is the pinyin tone-number string passed to SSML <phoneme>.
const PHONEME_OVERRIDES = {
  // The stroke 撇 is piě. Google TTS reads the bare character as piē.
  '撇': 'pie3',
  '谁': 'shei2',
  // 什 alone is shí; the course only ever means shén (什么).
  '什': 'shen2',
  // 没 is polyphonic (méi = not have, mò = sink). The course only ever uses
  // méi, and Google TTS reads the bare character as mò.
  '没': 'mei2',
  // 说 — Google TTS zh-CN misreads this as shui4; force shuō (tone 1)
  '说': 'shuo1',
  // 呢 is ní only in 呢子 (wool). As a sentence-final particle it is ne,
  // which is the only way this course uses it — 裤子呢？
  '呢': 'ne5',
  // Note: 背 is polyphonic (bēi = carry on back, bèi = background/memorize)
  // and handled per-compound in COMPOUND_PHONEME_OVERRIDES below.
  // Note: 还 is NOT here — it is polyphonic (hái vs huán) and handled
  // per-compound in COMPOUND_PHONEME_OVERRIDES below.
};

// Compound-word overrides: matched BEFORE character-level overrides.
// Each entry maps a multi-character string → array of [char, pinyin] pairs.
// Use this for polyphonic characters whose reading depends on the word they appear in.
// Default TTS reads 还 as hái (still/also) — override only "return" compounds to huán.
// 不了 as a sentence-final particle is read as bù le (neutral tone), not bù liǎo.
const COMPOUND_PHONEME_OVERRIDES = {
  // ── Words where 子 keeps its full third tone ─────────────────────────
  // 子 is neutral as a suffix (儿子, 桌子) but zǐ in these.
  // 不 is toned bù alone, but unstressed inside a V-not-V phrase.
  '来不及': [['来', 'lai2'], ['不', 'bu5'], ['及', 'ji2']],
  // 什 is shí alone but shén in 什么, and 么 goes neutral.
  '什么': [['什', 'shen2'], ['么', 'me5']],
  '女子': [['女', 'nv3'], ['子', 'zi3']],
  '子女': [['子', 'zi3'], ['女', 'nv3']],

  // ── Stroke names (笔画) ───────────────────────────────────────────────
  // 撇 defaults to piē and 折 to zhē; as stroke names they are piě and zhé.
  // Longest first: these are applied in order, so a prefix must not match
  // before the longer name it belongs to.
  '横折折折钩': [['横', 'heng2'], ['折', 'zhe2'], ['折', 'zhe2'], ['折', 'zhe2'], ['钩', 'gou1']],
  '横折折撇': [['横', 'heng2'], ['折', 'zhe2'], ['折', 'zhe2'], ['撇', 'pie3']],
  '横撇弯钩': [['横', 'heng2'], ['撇', 'pie3'], ['弯', 'wan1'], ['钩', 'gou1']],
  '横折弯钩': [['横', 'heng2'], ['折', 'zhe2'], ['弯', 'wan1'], ['钩', 'gou1']],
  '竖折折钩': [['竖', 'shu4'], ['折', 'zhe2'], ['折', 'zhe2'], ['钩', 'gou1']],
  // 横折弯 must stay BELOW 横折弯钩 above: it is a prefix of it, and whichever
  // entry is listed first wins.
  '横折弯': [['横', 'heng2'], ['折', 'zhe2'], ['弯', 'wan1']],
  '横斜钩': [['横', 'heng2'], ['斜', 'xie2'], ['钩', 'gou1']],
  '竖折撇': [['竖', 'shu4'], ['折', 'zhe2'], ['撇', 'pie3']],
  '横折折撇': [['横', 'heng2'], ['折', 'zhe2'], ['折', 'zhe2'], ['撇', 'pie3']],
  '横折提': [['横', 'heng2'], ['折', 'zhe2'], ['提', 'ti2']],
  '横折钩': [['横', 'heng2'], ['折', 'zhe2'], ['钩', 'gou1']],
  '竖弯钩': [['竖', 'shu4'], ['弯', 'wan1'], ['钩', 'gou1']],
  '撇折': [['撇', 'pie3'], ['折', 'zhe2']],
  '撇点': [['撇', 'pie3'], ['点', 'dian3']],
  '横撇': [['横', 'heng2'], ['撇', 'pie3']],
  '横折': [['横', 'heng2'], ['折', 'zhe2']],
  '横钩': [['横', 'heng2'], ['钩', 'gou1']],
  '竖折': [['竖', 'shu4'], ['折', 'zhe2']],
  '竖弯': [['竖', 'shu4'], ['弯', 'wan1']],
  '竖提': [['竖', 'shu4'], ['提', 'ti2']],
  '竖钩': [['竖', 'shu4'], ['钩', 'gou1']],
  '竖勾': [['竖', 'shu4'], ['勾', 'gou1']],
  '卧钩': [['卧', 'wo4'], ['钩', 'gou1']],
  '斜钩': [['斜', 'xie2'], ['钩', 'gou1']],
  '弯钩': [['弯', 'wan1'], ['钩', 'gou1']],

  // 还 huán (return) — default TTS reads hái, so override return-meaning compounds only
  '还书': [['还', 'huan2'], ['书', 'shu1']],
  '还钱': [['还', 'huan2'], ['钱', 'qian2']],
  '还给': [['还', 'huan2'], ['给', 'gei3']],
  '还回': [['还', 'huan2'], ['回', 'hui2']],
  '归还': [['归', 'gui1'], ['还', 'huan2']],
  '偿还': [['偿', 'chang2'], ['还', 'huan2']],
  '还款': [['还', 'huan2'], ['款', 'kuan3']],
  '还原': [['还', 'huan2'], ['原', 'yuan2']],
  '还清': [['还', 'huan2'], ['清', 'qing1']],
  '还债': [['还', 'huan2'], ['债', 'zhai4']],
  // 背 — polyphonic: bēi (carry on back) vs bèi (background / memorize / back of body)
  // bèi4 compounds:
  '背景': [['背', 'bei4'], ['景', 'jing3']],
  '背诵': [['背', 'bei4'], ['诵', 'song4']],
  '违背': [['违', 'wei2'], ['背', 'bei4']],
  '后背': [['后', 'hou4'], ['背', 'bei4']],
  '背叛': [['背', 'bei4'], ['叛', 'pan4']],
  // bēi1 compounds:
  '背包': [['背', 'bei1'], ['包', 'bao1']],
  '背着': [['背', 'bei1'], ['着', 'zhe0']],
  '背负': [['背', 'bei1'], ['负', 'fu4']],
  // 不了 as a sentence-final particle is read as bù le (neutral tone), not bù liǎo.
  '不了': [['不', 'bu4'], ['了', 'le0']],
  // 加缪 — surname 缪 is read miu4 (not miao4) for the name Camus
  '加缪': [['加', 'jia1'], ['缪', 'miu4']],
  // 讨价还价 — to bargain/haggle; 还 = huán (huan2), not hái.
  // POLYPHONIC_RULES returns hai2 for 还 before 价 (not in trigger set), so override explicitly.
  '讨价还价': [['讨','tao3'],['价','jia4'],['还','huan2'],['价','jia4']],
  // 旅行 — travel; 行 = xíng (xing2), not háng.
  // POLYPHONIC_RULES default excludes 旅 from háng triggers, but this compound
  // override is an extra safeguard so buildSSML always forces xing2 explicitly.
  '旅行': [['旅', 'lv3'], ['行', 'xing2']],
  // 都 is dū (a capital) but dōu (all) in everyday use — the Characters
  // course teaches the second. 行 is xíng here, not háng.
  '都行': [['都', 'dou1'], ['行', 'xing2']],
  '行人': [['行', 'xing2'], ['人', 'ren2']],
  // 大夫 — colloquial word for doctor: 大 is dài (dai4), not dà (da4)
  '大夫': [['大', 'dai4'], ['夫', 'fu0']],
  // 体重 — always zhòng4 (body weight); prevents word-boundary false trigger
  // (e.g. "体重来判断" — 重 followed by 来 would wrongly fire chóng rule)
  '体重': [['体', 'ti3'], ['重', 'zhong4']],
  // Other 重=zhòng4 compounds that could appear before a chóng-trigger character
  '严重': [['严', 'yan2'], ['重', 'zhong4']],
  '尊重': [['尊', 'zun1'], ['重', 'zhong4']],
  '沉重': [['沉', 'chen2'], ['重', 'zhong4']],
  '繁重': [['繁', 'fan2'], ['重', 'zhong4']],
  // 差 — polyphonic: chā (cha1) = difference/error, chà (cha4) = bad/inferior, chāi (chai1) = errand
  // Default TTS reads chā1; override chà4 compounds explicitly.
  '变差': [['变', 'bian4'], ['差', 'cha4']],
  '差劲': [['差', 'cha4'], ['劲', 'jin4']],
  // 量 — polyphonic: liáng (liang2) as verb "to measure", liàng (liang4) as noun "quantity/amount"
  // Verb compounds (liang2):
  '量体温': [['量', 'liang2'], ['体', 'ti3'], ['温', 'wen1']],
  '量一下': [['量', 'liang2'], ['一', 'yi1'], ['下', 'xia4']],
  '商量':   [['商', 'shang1'], ['量', 'liang2']],
  // Noun compounds (liang4):
  '数量':   [['数', 'shu4'], ['量', 'liang4']],
  '重量':   [['重', 'zhong4'], ['量', 'liang4']],
  '质量':   [['质', 'zhi4'], ['量', 'liang4']],
  '力量':   [['力', 'li4'], ['量', 'liang4']],
  '能量':   [['能', 'neng2'], ['量', 'liang4']],
  '用量':   [['用', 'yong4'], ['量', 'liang4']],
  '剂量':   [['剂', 'ji4'], ['量', 'liang4']],
};

// ── Polyphonic context resolver ──────────────────────────────────────────────
// Scans a plain-text string for known polyphonic characters and wraps each
// bare occurrence (i.e. not already inside an SSML tag) with the correct
// <phoneme> reading, determined by surrounding characters.
//
// Rules (checked after compound overrides, so recognised multi-char words like
// 归还/还书/重量 are already wrapped and skipped here):
//   还 — followed by 是/有/好/可/要/会/需/值/得/行 → hái (still/also)
//         otherwise → huán (return)
//   长 — followed by 大/高/胖/进/出 or preceded by 成/生/茁/院/拔 → zhǎng (grow)
//         otherwise → cháng (long)
//   行 — preceded by 银/商/旅/同/业 → háng (profession/row)
//         otherwise → xíng (ok/travel)
//   重 — followed by 新/复/来/做/写/试 → chóng (repeat)
//         otherwise → zhòng (heavy/important)
const POLYPHONIC_RULES = [
  {
    char: '还',
    resolve: (chars, i) => {
      const next = chars[i + 1] || '';
      // huan2 only when followed by personal pronouns (还他/她/你/我 = return to sb)
      // Specific huán compounds (还书/还钱/还款/还原/还清/还债 etc.)
      // are handled in COMPOUND_PHONEME_OVERRIDES above.
      if ('他她你我'.includes(next)) return 'huan2';
      // Everything else → hái (still/also/even) — the vastly more common reading
      return 'hai2';
    },
  },
  {
    char: '长',
    resolve: (chars, i) => {
      const next = chars[i + 1] || '';
      const prev = chars[i - 1] || '';
      if ('大高胖进出'.includes(next)) return 'zhang3';
      if ('成生茁院拔'.includes(prev)) return 'zhang3';
      return 'chang2';
    },
  },
  {
    char: '行',
    resolve: (chars, i) => {
      const prev = chars[i - 1] || '';
      // háng only when preceded by 银(bank)/商(firm)/同(same trade)
      // NOTE: 旅 is intentionally excluded — 旅行 is always xíng (travel), never háng.
      return '银商同'.includes(prev) ? 'hang2' : 'xing2';
    },
  },
  {
    char: '重',
    resolve: (chars, i) => {
      const next = chars[i + 1] || '';
      const prev = chars[i - 1] || '';
      // When 重 follows these chars it's always zhòng4 regardless of what comes next
      if ('体严尊郑轻繁沉'.includes(prev)) return 'zhong4';
      // chóng before these action verbs (重新/重来/重复/重做/重写/重试)
      if ('新复来做写试'.includes(next)) return 'chong2';
      return 'zhong4';
    },
  },
];

// Returns true if position i in the string is inside an SSML tag.
function insideTag(str, i) {
  const before = str.lastIndexOf('<', i);
  const close  = str.lastIndexOf('>', i);
  return before > close; // inside a tag if < comes after the last >
}

function resolvePolyphonic(text) {
  let result = text;
  for (const { char, resolve } of POLYPHONIC_RULES) {
    // Rebuild on each pass so tag offsets stay accurate.
    let out = '';
    const chars = [...result]; // unicode-safe split
    let skip = 0; // chars to skip (already consumed by tag traversal)
    for (let i = 0; i < chars.length; i++) {
      if (chars[i] !== char) { out += chars[i]; continue; }
      // If this char is inside an existing SSML tag, leave it untouched.
      if (insideTag(out, out.length)) { out += chars[i]; continue; }
      const pinyin = resolve(chars, i);
      out += `<phoneme alphabet="pinyin" ph="${pinyin}">${char}</phoneme>`;
    }
    result = out;
  }
  return result;
}

// Wraps bare occurrences of `char`, skipping any already inside a <phoneme>
// element — a compound override may have handled them already, and nesting
// phoneme tags produces invalid SSML.
function wrapBareChar(text, char, pinyin) {
  const tag = `<phoneme alphabet="pinyin" ph="${pinyin}">${char}</phoneme>`;
  let out = '';
  let i = 0;
  let depth = 0;
  while (i < text.length) {
    if (text[i] === '<') {
      const close = text.indexOf('>', i);
      const chunk = text.slice(i, close === -1 ? text.length : close + 1);
      if (chunk.startsWith('</phoneme')) depth -= 1;
      else if (chunk.startsWith('<phoneme')) depth += 1;
      out += chunk;
      i += chunk.length;
      continue;
    }
    if (text[i] === char && depth === 0) { out += tag; i += 1; continue; }
    out += text[i];
    i += 1;
  }
  return out;
}

// Some characters cannot be read correctly from the text alone: 子 is zǐ on its
// own but neutral in 儿子/桌子, and 了 is le or liǎo depending on the sentence.
// When the caller knows the reading, use it rather than guessing.
function ssmlFromPinyin(text, hint) {
  const chars = [...text];
  const syllables = hint.trim().split(/[\s']+/);
  if (syllables.length !== chars.length) return null; // can't line them up
  const inner = chars
    .map((c, i) => `<phoneme alphabet="pinyin" ph="${pinyinToNumbered(syllables[i])}">${c}</phoneme>`)
    .join('');
  return `<speak>${inner}</speak>`;
}

function buildSSML(text) {
  let inner = text;

  // Step 1: apply compound overrides first (longest-match wins within this map)
  for (const [compound, chars] of Object.entries(COMPOUND_PHONEME_OVERRIDES)) {
    if (inner.includes(compound)) {
      const ssml = chars
        .map(([ch, ph]) => `<phoneme alphabet="pinyin" ph="${ph}">${ch}</phoneme>`)
        .join('');
      inner = inner.replaceAll(compound, ssml);
    }
  }

  // Step 2: context-aware polyphonic resolver for 还/长/行/重
  // Runs after compound overrides so already-wrapped chars are skipped.
  inner = resolvePolyphonic(inner);

  // Step 3: apply single-character overrides to any remaining bare characters
  for (const [char, pinyin] of Object.entries(PHONEME_OVERRIDES)) {
    inner = wrapBareChar(inner, char, pinyin);
  }

  return `<speak>${inner}</speak>`;
}

// Simple in-memory cache: cacheKey (text+gender) → base64 MP3 string
const audioCache = new Map();

const TMP_FILE = FileSystem.cacheDirectory + 'tts_temp.mp3';

// ── Active-sound tracker ─────────────────────────────────────────────────────
// Keeps a reference to the currently playing sound so we can:
//  • stop it before starting a new one
//  • toggle (stop) it when the same text is clicked again
//  • await full playback completion for sequential dialogue auto-play
let _activeSound   = null;
let _activeText    = null;
let _resolveActive = null; // resolves the Promise returned by _playFromUri

async function _stopActive() {
  if (_activeSound) {
    try { await _activeSound.stopAsync();   } catch (_) {}
    try { await _activeSound.unloadAsync(); } catch (_) {}
    _activeSound = null;
    _activeText  = null;
  }
  // Resolve any awaiting caller so it doesn't hang
  if (_resolveActive) { _resolveActive(false); _resolveActive = null; }
}

// Shared playback helper used by all speak paths.
// Returns a Promise that resolves to:
//   false  — toggled off (same text stopped) or stopped externally
//   true   — playback finished naturally
async function _playFromUri(uri, text) {
  // Toggle: clicking the same audio again stops it
  if (_activeText === text && _activeSound) {
    await _stopActive();
    return false;
  }
  await _stopActive();

  await Audio.setAudioModeAsync({ playsInSilentModeIOS: true });
  const { sound } = await Audio.Sound.createAsync({ uri });
  _activeSound = sound;
  _activeText  = text;
  await sound.playAsync();

  return new Promise((resolve) => {
    _resolveActive = resolve;
    sound.setOnPlaybackStatusUpdate((s) => {
      if (s.didJustFinish) {
        sound.unloadAsync();
        if (_activeSound === sound) { _activeSound = null; _activeText = null; }
        if (_resolveActive === resolve) { _resolveActive = null; }
        resolve(true);
      }
    });
  });
}

// Stop whatever is currently playing. Resolves the awaiting Promise so any
// sequential playback loop is unblocked and can exit cleanly.
export async function stopAudio() {
  await _stopActive();
}

// Voice configs by gender
// Male: higher pitch + slower rate → soft, young, non-aggressive
const VOICE_CONFIG = {
  female: { ssmlGender: 'FEMALE', speakingRate: 0.9, pitch: 2.0 },
  male:   { ssmlGender: 'MALE',   speakingRate: 0.85, pitch: 5.0 },
};

// ── Pinyin TTS helpers ───────────────────────────────────────────────────
const PY_TONE_NUM = {
  'ā':1,'á':2,'ǎ':3,'à':4,
  'ē':1,'é':2,'ě':3,'è':4,
  'ī':1,'í':2,'ǐ':3,'ì':4,
  'ō':1,'ó':2,'ǒ':3,'ò':4,
  'ū':1,'ú':2,'ǔ':3,'ù':4,
  'ǖ':1,'ǘ':2,'ǚ':3,'ǜ':4,
};
const PY_STRIP = {
  'ā':'a','á':'a','ǎ':'a','à':'a',
  'ē':'e','é':'e','ě':'e','è':'e',
  'ī':'i','í':'i','ǐ':'i','ì':'i',
  'ō':'o','ó':'o','ǒ':'o','ò':'o',
  'ū':'u','ú':'u','ǔ':'u','ù':'u',
  'ǖ':'v','ǘ':'v','ǚ':'v','ǜ':'v',
};

// Convert diacritic pinyin syllable to numbered format: "mā" → "ma1", "zhōng" → "zhong1"
function pinyinToNumbered(syllable) {
  // Already numbered (xiang3, yin2): leave it, or it becomes 'xiang30', which
  // Google cannot read and says as a plain 'a'.
  if (/^[a-zü]+[0-5]$/.test(syllable.toLowerCase().trim())) return syllable.toLowerCase().trim();
  let tone = 0; // neutral tone = 0
  let base = '';
  for (const ch of syllable.toLowerCase().trim()) {
    if (PY_TONE_NUM[ch]) { tone = PY_TONE_NUM[ch]; base += PY_STRIP[ch]; }
    else base += ch;
  }
  return base + tone;
}

// Canonical numbered-pinyin syllable for each initial (as taught in class)
const INITIAL_CANONICAL_PY = {
  'b':'bo1','p':'po4','m':'mo2','f':'fo2',
  'd':'de2','t':'te4','n':'na4','l':'la1',
  'g':'ge1','k':'ke1','h':'he2',
  'j':'ji1','q':'qi2','x':'xi1',
  'zh':'zhi1','ch':'chi2','sh':'shi4','r':'ri4',
  'z':'zi4','c':'ci2','s':'si1',
  'y':'yi1','w':'wu2',
};

// Canonical numbered-pinyin for each final
const FINAL_CANONICAL_PY = {
  'a':'a1','o':'o1','e':'e2','i':'yi1','u':'wu2','ü':'yu2','v':'yu2',
  'ai':'ai4','ei':'ei1','ui':'wei4','ao':'ao4','ou':'ou3',
  'iu':'you3','ie':'ye2','üe':'yue4','er':'er3',
  'an':'an1','en':'en1','in':'yin1','un':'wen2','ün':'yun1',
  'ang':'ang2','eng':'eng1','ing':'ying1','ong':'hong2',
};

// Derive the PINYIN_AUDIO map key for a given syllable input.
// Returns e.g. 'init_b', 'fin_ao', 'fin_v' (for ü), or 'ma1' for tone practice.
function getPinyinAudioKey(syllable) {
  const lower = syllable.toLowerCase().trim();
  // If the input is already a key in the map (e.g. 'nv1', 'ba1'), use it directly.
  if (PINYIN_AUDIO[lower]) return lower;
  // Normalize ü → v and remove apostrophes for filename safety
  const normalized = lower.replace(/ü/g, 'v').replace(/'/g, '');
  if (INITIAL_CANONICAL_PY[normalized] || INITIAL_CANONICAL_PY[lower]) return `init_${normalized}`;
  if (FINAL_CANONICAL_PY[normalized] || FINAL_CANONICAL_PY[lower])   return `fin_${normalized}`;
  // Multi-syllable input (e.g. "bà ba", "mā ma") → join with underscore (matches filename convention)
  if (normalized.includes(' ')) {
    const multiKey = normalized.trim().split(/\s+/).map(pinyinToNumbered).join('_');
    return multiKey;
  }
  // Tone-practice syllable → numbered form (e.g. "mā" → "ma1", "nǚ'ér" → "nuer2")
  const numbered = pinyinToNumbered(normalized);
  if (PINYIN_AUDIO[numbered]) return numbered;
  // Fallback: if only a single fin_ recording exists (no 4-tone set), strip the tone digit
  const base = numbered.replace(/\d$/, '');
  if (PINYIN_AUDIO[`fin_${base}`]) return `fin_${base}`;
  return numbered;
}

// Play a bundled local MP3 asset (from the require() map).
// Returns a Promise that resolves when playback finishes or is stopped.
async function playLocalAudio(assetModule, text = null) {
  if (text && _activeText === text && _activeSound) {
    await _stopActive();
    return false;
  }
  await _stopActive();

  await Audio.setAudioModeAsync({ playsInSilentModeIOS: true });
  const { sound } = await Audio.Sound.createAsync(assetModule);
  _activeSound = sound;
  _activeText  = text;
  await sound.playAsync();

  return new Promise((resolve) => {
    _resolveActive = resolve;
    sound.setOnPlaybackStatusUpdate((s) => {
      if (s.didJustFinish) {
        sound.unloadAsync();
        if (_activeSound === sound) { _activeSound = null; _activeText = null; }
        if (_resolveActive === resolve) { _resolveActive = null; }
        resolve(true);
      }
    });
  });
}

// The Google voice for speakPinyin / speakChinese. Once the user has picked a
// favourite guide, generated speech uses that guide's voice, as the Journey
// does; otherwise the plain male/female voice. Recordings are never affected.
// `fixedVoice` keeps the plain voice (dialogue speakers have their own).
async function pickVoice(gender, fixedVoice) {
  const guide = fixedVoice ? null : await getFavouriteAvatar();
  if (guide && AVATAR_VOICE_CONFIG[guide]) return { vc: AVATAR_VOICE_CONFIG[guide], voiceKey: guide };
  return { vc: VOICE_CONFIG[gender] || VOICE_CONFIG.female, voiceKey: gender };
}

// Speak a pinyin syllable. Uses your recorded MP3 if available, falls back to TTS.
// Examples: speakPinyin("mā"), speakPinyin("b"), speakPinyin("ao")
export async function speakPinyin(syllable, gender = 'female') {
  // ── 1. Try local recording first ────────────────────────────────────────
  const key = getPinyinAudioKey(syllable);
  const localAsset = PINYIN_AUDIO[key];
  if (localAsset) {
    try {
      await playLocalAudio(localAsset, `py:${syllable}`);
      return;
    } catch (err) {
      console.warn('speakPinyin: local file failed, falling back to TTS:', err);
    }
  }

  // ── 2. Fall back to Google TTS ───────────────────────────────────────────
  if (!GOOGLE_TTS_API_KEY || GOOGLE_TTS_API_KEY === 'YOUR_GOOGLE_CLOUD_API_KEY_HERE') {
    console.warn('tts.js: No local audio and no API key set.');
    return;
  }

  const lower = syllable.toLowerCase().trim();
  let numbered;
  if (INITIAL_CANONICAL_PY[lower]) {
    numbered = INITIAL_CANONICAL_PY[lower];
  } else if (FINAL_CANONICAL_PY[lower]) {
    numbered = FINAL_CANONICAL_PY[lower];
  } else {
    numbered = pinyinToNumbered(lower);
  }

  const { vc, voiceKey } = await pickVoice(gender);
  const cacheKey = `py:${voiceKey}:${numbered}`;

  try {
    let base64Audio = audioCache.get(cacheKey);
    if (!base64Audio) {
      const ssml = `<speak><phoneme alphabet="pinyin" ph="${numbered}">啊</phoneme></speak>`;
      const res = await fetch(
        `https://texttospeech.googleapis.com/v1/text:synthesize?key=${GOOGLE_TTS_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            input: { ssml },
            voice: {
              languageCode: 'zh-CN',
              ssmlGender: vc.ssmlGender,
              ...(vc.voiceName ? { name: vc.voiceName } : {}),
            },
            audioConfig: { audioEncoding: 'MP3', speakingRate: 0.8, pitch: vc.pitch },
          }),
        },
      );
      const json = await res.json();
      if (!json.audioContent) { console.error('speakPinyin API error:', JSON.stringify(json)); return; }
      base64Audio = json.audioContent;
      audioCache.set(cacheKey, base64Audio);
    }
    await FileSystem.writeAsStringAsync(TMP_FILE, base64Audio, { encoding: 'base64' });
    await _playFromUri(TMP_FILE, `py:${syllable}`);
  } catch (err) {
    console.error('speakPinyin error:', err);
  }
}

// ── Avatar voice configs ─────────────────────────────────────────────────
// Pitch range: -20 to +20 semitones. Rate range: 0.25–4.0 (1.0 = normal).
// Each avatar is tuned to be clearly distinct from the others.
const AVATAR_VOICE_CONFIG = {
  // Li Bai — young, bright, passionate; cmn-CN-Wavenet-C
  // Li Bai — mature, resonant, unhurried poet; Wavenet-B for depth, slight pitch drop, relaxed pace
  libai:  { ssmlGender: 'MALE',   voiceName: 'cmn-CN-Wavenet-B', pitch: -1,  speakingRate: 0.90 },
  // Lu Xun — stern, blunt, deliberate: noticeably low pitch + slow
  luxun:  { ssmlGender: 'MALE',   voiceName: 'cmn-CN-Wavenet-B', pitch: -9,  speakingRate: 0.80, volumeGainDb: -1.5 },
  // Eileen Chang — controlled, precise, cool; cmn-CN-Wavenet-A
  eileen: { ssmlGender: 'FEMALE', voiceName: 'cmn-CN-Wavenet-A', pitch:  0,  speakingRate: 0.90 },
  // Jane Austen
  jane:   { ssmlGender: 'FEMALE', pitch:  2,  speakingRate: 0.85 },
  // Camus — calm, even, measured: mildly low male + moderately slow
  camus:    { ssmlGender: 'MALE',   pitch: -2,  speakingRate: 0.87 },
  // Dante — deep, grave, solemn: lowest pitch + slowest male rate
  dante:    { ssmlGender: 'MALE',   pitch: -8,  speakingRate: 0.76 },
  // Elena Ferrante — soft, medium-low female, thoughtful, intimate
  elena:    { ssmlGender: 'FEMALE', pitch: -2.5, speakingRate: 0.85 },
  // Liu Cixin — calm, slightly deep male, emotionally restrained, vast
  liucixin: { ssmlGender: 'MALE',   pitch: -4,  speakingRate: 0.82 },
  // Van Gogh — impassioned, intense, slightly unpredictable artist
  vangogh:  { ssmlGender: 'MALE',   pitch:  3,  speakingRate: 0.92 },
  // Simone de Beauvoir — 40s, wise, lower, steady and passionate
  beauvoir: { ssmlGender: 'FEMALE', pitch: -4,  speakingRate: 0.82 },
  // Virginia Woolf — controlled, precise, cool; cmn-CN-Wavenet-A
  woolf:    { ssmlGender: 'FEMALE', voiceName: 'cmn-CN-Wavenet-A', pitch:  0,  speakingRate: 0.90 },
  // Picasso — 50s, witty, humorous, faster with Spanish-flavoured passion
  picasso:  { ssmlGender: 'MALE',   pitch:  4,  speakingRate: 1.00 },
  // Sartre — philosophical, deliberate, deep
  sartre:   { ssmlGender: 'MALE',   pitch: -3,  speakingRate: 0.80 },
  // Su Shi — mid-age, warm, grounded; cmn-CN-Wavenet-B
  sushi:    { ssmlGender: 'MALE',   voiceName: 'cmn-CN-Wavenet-B', pitch: -5,  speakingRate: 0.90 },
  // Yang Jiang — elderly grandmother; deeper mature female, maximum low pitch, very slow
  yangjiang:{ ssmlGender: 'FEMALE', voiceName: 'cmn-CN-Wavenet-A', pitch: -15, speakingRate: 0.79 },

  // ── Grandparent voices (shared across all dialogues with 奶奶/外婆 or 爷爷/外公) ──
  // Grandma (奶奶/外婆): same profile as Yang Jiang — warm, slow, elderly female
  grandma:  { ssmlGender: 'FEMALE', voiceName: 'cmn-CN-Wavenet-A', pitch: -15, speakingRate: 0.75 },
  // Grandpa (爷爷/外公): deep elderly male — low pitch, very slow, measured
  grandpa:  { ssmlGender: 'MALE',   voiceName: 'cmn-CN-Wavenet-B', pitch: -10, speakingRate: 0.74 },
  // Auntie / Mum (阿姨/妈妈): middle-aged woman 40–50 — warm mature female, moderately low, slightly slow
  auntie:   { ssmlGender: 'FEMALE', voiceName: 'cmn-CN-Wavenet-A', pitch:  -6, speakingRate: 0.83 },
  // Uncle / Dad (叔叔/爸爸): middle-aged man 40–50 — steady mature male, moderately low, slightly slow
  uncle:    { ssmlGender: 'MALE',   voiceName: 'cmn-CN-Wavenet-B', pitch:  -5, speakingRate: 0.83 },
  // Teacher / Professor female (老师/教授): calm, warm, authoritative — slightly lower than young female, gentle pace
  teacher_f: { ssmlGender: 'FEMALE', voiceName: 'cmn-CN-Wavenet-A', pitch: -4, speakingRate: 0.85 },
  // Teacher / Professor male (老师/教授): measured, steady, authoritative — moderately low, calm pace
  teacher_m: { ssmlGender: 'MALE',   voiceName: 'cmn-CN-Wavenet-B', pitch: -3, speakingRate: 0.85 },
};

// Speak text using the avatar's personalised voice profile.
// Tries ElevenLabs first (if key + voiceId are set), then falls back to Google TTS,
// then falls back to speakChinese().
export async function speakAsAvatar(text, avatarId = 'eileen', pinyinHint = null) {
  // ── 0a. Pinyin-keyed replacement (polyphonic disambiguation, e.g. 还=hái vs huán) ─
  if (pinyinHint) {
    const numbered = pinyinHint.trim().split(/\s+/).map(pinyinToNumbered).join('_');
    const asset = REPLACE_AUDIO_BY_PINYIN[`${text}_${numbered}`];
    if (asset) {
      try { return await playLocalAudio(asset, text); } catch (err) {}
    }
  }
  // ── 0b. Check REPLACE_AUDIO first (exact match) ──────────────────────────
  // ElevenLabs sends raw text so phoneme overrides don't apply; pre-generated
  // files in REPLACE_AUDIO let us fix specific lines with wrong readings.
  if (REPLACE_AUDIO[text]) {
    try {
      return await playLocalAudio(REPLACE_AUDIO[text], text);
    } catch (err) {
      console.warn('speakAsAvatar: replacement file failed, falling through:', err);
    }
  }

  // ── 1. ElevenLabs path ──────────────────────────────────────────────────
  if (ELEVENLABS_API_KEY && ELEVENLABS_API_KEY !== 'YOUR_ELEVENLABS_API_KEY_HERE') {
    const voiceEntry = AVATAR_VOICES[avatarId];
    // voiceId: null means "skip ElevenLabs, fall back to Google TTS" (dante, elena, liucixin).
    // voiceId: undefined (avatar not in config) also skips ElevenLabs.
    // Also skip if voiceId is an unfilled placeholder string.
    const voiceId = voiceEntry?.voiceId ?? null;

    if (voiceId !== null && !voiceId.startsWith('PLACEHOLDER')) {
      // Cache stores base64 string (same pattern as Google TTS path)
      const cacheKey = `eleven_v1:${avatarId}:${text}`;
      try {
        let base64Audio = audioCache.get(cacheKey);

        if (!base64Audio) {
          const res = await fetch(
            `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'xi-api-key': ELEVENLABS_API_KEY,
              },
              body: JSON.stringify({
                text,
                model_id: 'eleven_multilingual_v2',
                voice_settings: { stability: 0.5, similarity_boost: 0.75 },
              }),
            },
          );

          if (!res.ok) {
            console.warn(`speakAsAvatar ElevenLabs error for ${avatarId}:`, res.status);
            // fall through to Google TTS below
          } else {
            // ElevenLabs returns raw MP3 bytes — convert to base64 for FileSystem
            const arrayBuffer = await res.arrayBuffer();
            const uint8 = new Uint8Array(arrayBuffer);
            let binary = '';
            for (let i = 0; i < uint8.byteLength; i++) binary += String.fromCharCode(uint8[i]);
            base64Audio = btoa(binary);
            audioCache.set(cacheKey, base64Audio);
          }
        }

        if (base64Audio) {
          await FileSystem.writeAsStringAsync(TMP_FILE, base64Audio, { encoding: 'base64' });
          return await _playFromUri(TMP_FILE, text);
        }
      } catch (err) {
        console.warn('speakAsAvatar ElevenLabs error, falling through to Google TTS:', err);
      }
    }
  }

  // ── 2. Google TTS path ──────────────────────────────────────────────────
  if (!GOOGLE_TTS_API_KEY || GOOGLE_TTS_API_KEY === 'YOUR_GOOGLE_CLOUD_API_KEY_HERE') {
    return speakChinese(text);
  }

  const vc = AVATAR_VOICE_CONFIG[avatarId];
  if (!vc) return speakChinese(text);

  const cacheKey = `avatar_v4:${avatarId}:${text}`;

  try {
    let base64Audio = audioCache.get(cacheKey);

    if (!base64Audio) {
      const res = await fetch(
        `https://texttospeech.googleapis.com/v1/text:synthesize?key=${GOOGLE_TTS_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            input: { ssml: buildSSML(text) },
            voice: {
              languageCode: 'zh-CN',
              ssmlGender: vc.ssmlGender,
              ...(vc.voiceName ? { name: vc.voiceName } : {}),
            },
            audioConfig: {
              audioEncoding: 'MP3',
              speakingRate: vc.speakingRate,
              pitch: vc.pitch,
              ...(vc.volumeGainDb != null ? { volumeGainDb: vc.volumeGainDb } : {}),
            },
          }),
        },
      );

      const json = await res.json();
      if (!json.audioContent) {
        console.warn(`speakAsAvatar: API error for ${avatarId}, falling back:`, JSON.stringify(json));
        return speakChinese(text);
      }
      base64Audio = json.audioContent;
      audioCache.set(cacheKey, base64Audio);
    }

    await FileSystem.writeAsStringAsync(TMP_FILE, base64Audio, { encoding: 'base64' });
    return await _playFromUri(TMP_FILE, text);
  } catch (err) {
    console.warn('speakAsAvatar error, falling back to speakChinese:', err);
    return speakChinese(text, 'female', pinyinHint);
  }
}

// speakChinese(text, gender, pinyinHint)
// pinyinHint — optional diacritic pinyin string from the vocabulary entry
// (e.g. 'hái', 'huán'). Used to disambiguate polyphonic single-character
// vocabulary words via REPLACE_AUDIO_BY_PINYIN before falling back to TTS.
export async function speakChinese(text, gender = 'female', pinyinHint = null, { fixedVoice = false } = {}) {
  // ── 0a. Pinyin-keyed replacement (polyphonic vocab disambiguation) ────────
  if (pinyinHint) {
    // Build lookup key: join numbered form of each syllable with '_'
    const numbered = pinyinHint.trim().split(/\s+/).map(pinyinToNumbered).join('_');
    const key = `${text}_${numbered}`;
    const asset = REPLACE_AUDIO_BY_PINYIN[key];
    if (asset) {
      try {
        return await playLocalAudio(asset, text);
      } catch (err) {
        console.warn('speakChinese: pinyin-keyed replacement failed, falling through:', err);
      }
    }
  }

  // ── 0b. Check for replacement audio (exact text match) ───────────────────
  if (REPLACE_AUDIO[text]) {
    try {
      return await playLocalAudio(REPLACE_AUDIO[text], text);
    } catch (err) {
      console.warn('speakChinese: replacement file failed, falling back to TTS:', err);
    }
  }

  if (!GOOGLE_TTS_API_KEY || GOOGLE_TTS_API_KEY === 'YOUR_GOOGLE_CLOUD_API_KEY_HERE') {
    console.warn('tts.js: Set your GOOGLE_TTS_API_KEY to enable audio.');
    return;
  }

  const { vc, voiceKey } = await pickVoice(gender, fixedVoice);
  const cacheKey = `${voiceKey}:${text}:${pinyinHint || ''}`;

  try {
    let base64Audio = audioCache.get(cacheKey);

    if (!base64Audio) {
      const res = await fetch(
        `https://texttospeech.googleapis.com/v1/text:synthesize?key=${GOOGLE_TTS_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            input: { ssml: (pinyinHint && ssmlFromPinyin(text, pinyinHint)) || buildSSML(text) },
            voice: {
              languageCode: 'zh-CN',
              ssmlGender: vc.ssmlGender,
              ...(vc.voiceName ? { name: vc.voiceName } : {}),
            },
            audioConfig: {
              audioEncoding: 'MP3',
              speakingRate: vc.speakingRate,
              pitch: vc.pitch,
              ...(vc.volumeGainDb != null ? { volumeGainDb: vc.volumeGainDb } : {}),
            },
          }),
        },
      );

      const json = await res.json();
      if (!json.audioContent) {
        console.error('TTS API error:', JSON.stringify(json));
        return;
      }
      base64Audio = json.audioContent;
      audioCache.set(cacheKey, base64Audio);
    }

    await FileSystem.writeAsStringAsync(TMP_FILE, base64Audio, { encoding: 'base64' });
    return await _playFromUri(TMP_FILE, text);
  } catch (err) {
    console.error('speakChinese error:', err);
  }
}
