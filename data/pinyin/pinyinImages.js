// Pictures that replace an emoji wherever their sound or word appears in the
// Pinyin lessons. Files live in assets/images_pinyin with ASCII names (a
// Chinese filename breaks the Android build). Anything not listed keeps its emoji.
export const SOUND_IMAGES = {
  p: require('../../assets/images_pinyin/l1_p_po1.jpg'),   // 泼 pō
  f: require('../../assets/images_pinyin/l1_f_fo2.jpg'),   // 佛 fó
  s: require('../../assets/images_pinyin/l4_s_si1.jpeg'),  // 丝 sī
};

export const WORD_IMAGES = {
  '泼':   require('../../assets/images_pinyin/l1_p_po1.jpg'),
  '佛':   require('../../assets/images_pinyin/l1_f_fo2.jpg'),
  '丝':   require('../../assets/images_pinyin/l4_s_si1.jpeg'),
  '爸爸': require('../../assets/images_pinyin/l9_baba4.png'),
  '妈妈': require('../../assets/images_pinyin/l9_mama1.jpeg'),
  '哪儿': require('../../assets/images_pinyin/l9_nar3.png'),
  '那儿': require('../../assets/images_pinyin/l9_nar4.png'),
  '这儿': require('../../assets/images_pinyin/l9_zher4.png'),
};
