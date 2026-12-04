// English for any Chinese word in a Journey exercise, for the tap-to-reveal
// underlines. Looked up in order: this lesson's own words, a short list of
// common words and names the lessons use without teaching
// (data/journey_common_words.json), every Journey lesson's words, then the
// Characters course.
import COMMON_WORDS from '../data/journey_common_words.json';
import { getCharacterMeaning } from '../data/characters';

// 他的/她的 with "his/her" gives 他的 → his and 她的 → her; when the English
// does not split the same way, each form gets the whole of it.
function addVocab(map, vocab = []) {
  for (const v of vocab) {
    const forms = (v.chinese || '').split('/').map(x => x.trim()).filter(Boolean);
    const meanings = (v.english || '').split('/').map(x => x.trim());
    forms.forEach((form, i) => {
      if (map[form]) return;
      map[form] = forms.length > 1 && meanings.length === forms.length ? meanings[i] : v.english;
    });
  }
}

export function makeGlossary(lesson, allLessons = []) {
  const own = {};
  const all = {};
  addVocab(own, lesson?.vocabulary);
  allLessons.forEach(l => addVocab(all, l?.vocabulary));
  return (text) => own[text] || COMMON_WORDS[text] || all[text] || getCharacterMeaning(text) || null;
}
