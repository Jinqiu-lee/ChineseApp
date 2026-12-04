// ── Image data — single consolidated file per level ──────────────────────
const HSK1_IMAGES = require('../data/hsk1/hsk1_images/hsk1_images.json');
const { EXERCISE_IMAGES } = require('./exerciseImages');
const { generateWordMiniExercises, generateGrammarMiniExercises } = require('./exerciseGenerator');
const { hasLearnParts, resolvePart } = require('./learnParts');

// ── Pinyin Foundation exercises (per-lesson quiz pools) ──────────────────
const _PINYIN_POOLS = {
  1:  require('../data/pinyin/pinyin_lesson_1.json').quiz_pool  || [],
  2:  require('../data/pinyin/pinyin_lesson_2.json').quiz_pool  || [],
  3:  require('../data/pinyin/pinyin_lesson_3.json').quiz_pool  || [],
  4:  require('../data/pinyin/pinyin_lesson_4.json').quiz_pool  || [],
  5:  require('../data/pinyin/pinyin_lesson_5.json').quiz_pool  || [],
  6:  require('../data/pinyin/pinyin_lesson_6.json').quiz_pool  || [],
  7:  require('../data/pinyin/pinyin_lesson_7.json').quiz_pool  || [],
  8:  require('../data/pinyin/pinyin_lesson_8.json').quiz_pool  || [],
  9:  require('../data/pinyin/pinyin_lesson_9.json').quiz_pool  || [],
  10: require('../data/pinyin/pinyin_lesson_10.json').quiz_pool || [],
};
const _PINYIN_TYPE_MAP = {
  listen_tone: 'tone_id',    visual_tone: 'tone_id',
  listen_initial: 'initial_id', visual_initial: 'initial_id',
  listen_final: 'final_id',  visual_final: 'final_id',
  listen_syllable: 'syllable_id',
};
function buildFoundationPinyinExercises(lessonNumber) {
  const idx  = Math.min(Math.max(lessonNumber || 1, 1), 10);
  const pool = _PINYIN_POOLS[idx] || _PINYIN_POOLS[1];
  const converted = pool
    .map(item => {
      const subtype = _PINYIN_TYPE_MAP[item.type];
      if (!subtype) return null;
      return {
        type: 'pinyin_exercise',
        subtype,
        syllable:       item.syllable || item.prompt || '',
        audio_syllable: item.audio_key || item.syllable || '',
        chinese:        item.chinese || null,
        english:        item.meaning || null,
        correct:        item.correct,
        choices:        item.choices,
      };
    })
    .filter(Boolean);
  return shuffle(converted);
}

const _imageCache = {};
function getImageData(lessonNumber) {
  const key = lessonNumber || 5;
  if (!_imageCache[key]) {
    try {
      _imageCache[key] = HSK1_IMAGES.lessons?.[String(key)]?.vocab_images || {};
    } catch {
      _imageCache[key] = {};
    }
  }
  return _imageCache[key];
}

// Attach localAsset if a bundled image exists for this image entry's id.
function withLocalAsset(img) {
  if (!img) return img;
  const asset = EXERCISE_IMAGES[img.id];
  return asset != null ? { ...img, localAsset: asset } : img;
}

// ── Image exercise factories ──────────────────────────────────────────────
// Returns true only when the image is a real photo (has url or bundled asset).
// Emoji-only placeholder entries are treated as "no image" and fall back to
// flashcard / audio_choice instead of showing a colored-box-with-emoji exercise.
function hasRealImage(img) {
  return img != null && (img.localAsset != null || (typeof img.url === 'string' && img.url.length > 0));
}

// Returns one "image" entry for a vocab word (picks by imageIndex for variety)
function pickImage(chinese, lessonNumber, imageIndex = 0) {
  const imgData = getImageData(lessonNumber);
  const entry = imgData[chinese];
  if (!entry || !entry.images || entry.images.length === 0) return null;
  const img = entry.images[imageIndex % entry.images.length];
  return withLocalAsset({ ...img, color: entry.color });
}

function pickRandomImage(chinese, lessonNumber) {
  const imgData = getImageData(lessonNumber);
  const entry = imgData[chinese];
  if (!entry || !entry.images || entry.images.length === 0) return null;
  const img = entry.images[Math.floor(Math.random() * entry.images.length)];
  return withLocalAsset({ ...img, color: entry.color });
}

// Search all HSK1 lessons for a real image for `chinese` (used for cross-lesson distractors).
function pickImageFromAllLessons(chinese) {
  const allLessons = HSK1_IMAGES.lessons || {};
  for (const key of Object.keys(allLessons)) {
    const entry = allLessons[key]?.vocab_images?.[chinese];
    if (entry?.images?.length > 0) {
      const img = entry.images[Math.floor(Math.random() * entry.images.length)];
      const result = withLocalAsset({ ...img, color: entry.color });
      if (hasRealImage(result)) return result;
    }
  }
  return null;
}

// Pick 3 distractor vocab items for image exercises.
// Priority: 1) custom `distractors` list from the word's image-data entry in JSON,
//           2) auto-filter — exclude vocab words sharing any character with the correct word,
//           3) plain random (original behaviour).
function pickImageDistractors(correctChinese, allVocab, lessonNumber, count = 3) {
  const entry = getImageData(lessonNumber)[correctChinese];
  if (entry?.distractors?.length >= count) {
    return entry.distractors.slice(0, count).map(ch => {
      const found = allVocab.find(v => v.chinese === ch);
      return found || { id: ch, chinese: ch, pinyin: '', english: '' };
    });
  }
  const correctChars = new Set([...correctChinese]);
  const filtered = shuffle(
    allVocab.filter(v => v.chinese !== correctChinese && ![...v.chinese].some(c => correctChars.has(c)))
  );
  if (filtered.length >= count) return filtered.slice(0, count);
  return shuffle(allVocab.filter(v => v.chinese !== correctChinese)).slice(0, count);
}

function makeImageToWord(vocabItem, allVocab, lessonNumber, imageIndex = 0) {
  const image = pickImage(vocabItem.chinese, lessonNumber, imageIndex);
  if (!image || !hasRealImage(image)) return makeFlashcard(vocabItem); // fallback
  const distractors = pickImageDistractors(vocabItem.chinese, allVocab, lessonNumber, 3);
  return {
    type: 'image_exercise',
    subtype: 'picture_to_word',
    image,
    correct: vocabItem.chinese,
    choices: shuffle([
      { chinese: vocabItem.chinese, pinyin: vocabItem.pinyin || '', english: vocabItem.english },
      ...distractors.map(d => ({ chinese: d.chinese, pinyin: d.pinyin || '', english: d.english })),
    ]),
  };
}

function makeWordToImage(vocabItem, allVocab, lessonNumber, imageIndex = 0) {
  const correctImg = pickImage(vocabItem.chinese, lessonNumber, imageIndex);
  if (!correctImg || !hasRealImage(correctImg)) return makeFlashcard(vocabItem); // fallback
  const distractors = pickImageDistractors(vocabItem.chinese, allVocab, lessonNumber, 3);
  const distractorImgs = distractors
    .map(d => {
      const img = pickRandomImage(d.chinese, lessonNumber) || pickImageFromAllLessons(d.chinese);
      return (img && hasRealImage(img)) ? { ...img, isCorrect: false } : null;
    })
    .filter(Boolean);
  if (distractorImgs.length < 3) return makeFlashcard(vocabItem);
  return {
    type: 'image_exercise',
    subtype: 'word_to_picture',
    chinese: vocabItem.chinese,
    pinyin: vocabItem.pinyin || '',
    english: vocabItem.english,
    choices: shuffle([
      { ...correctImg, isCorrect: true },
      ...distractorImgs,
    ]),
  };
}

function makeSentenceToImage(sentence, keyVocabItem, allVocab, lessonNumber) {
  const correctImg = pickRandomImage(keyVocabItem.chinese, lessonNumber);
  if (!correctImg || !hasRealImage(correctImg)) return makeFillBlank(sentence, allVocab) || makeFlashcard(keyVocabItem);
  const distractors = pickImageDistractors(keyVocabItem.chinese, allVocab, lessonNumber, 3);
  const distractorImgs = distractors
    .map(d => {
      const img = pickRandomImage(d.chinese, lessonNumber) || pickImageFromAllLessons(d.chinese);
      return (img && hasRealImage(img)) ? { ...img, isCorrect: false } : null;
    })
    .filter(Boolean);
  if (distractorImgs.length < 3) return makeFillBlank(sentence, allVocab) || makeFlashcard(keyVocabItem);
  return {
    type: 'image_exercise',
    subtype: 'sentence_to_picture',
    chinese: sentence.chinese,
    pinyin: sentence.pinyin || '',
    english: sentence.english || '',
    choices: shuffle([{ ...correctImg, isCorrect: true }, ...distractorImgs]),
  };
}

function makeListenToImage(vocabItem, allVocab, lessonNumber, imageIndex = 0) {
  const base = makeWordToImage(vocabItem, allVocab, lessonNumber, imageIndex);
  if (base.type !== 'image_exercise') return base;
  return { ...base, subtype: 'listen_to_picture' };
}

// ── Supplemental word list ────────────────────────────────────────────────
// Words that must always be kept as a unit during tokenization even when they
// are not in the lesson's own vocabulary.  Sorted longest-first so that
// three-character entries (来不及, 来得及 …) are tried before two-character
// sub-strings (来, 不 …).
const SUPPLEMENT_WORDS = [
  // 4-char / multi-char compounds
  '来不及','来得及','相比之下','总的来说','说得对了','不得了','了不起',
  '差不多','没关系','没问题','不一定','不知道','不应该','不可以','不需要',
  '城市化','什么时候','这个时候','那个时候',
  // 3-char compounds
  '不得不','不仅仅','不仅是','越来越','找不到','拿不到','看不到','听不到',
  '做不到','走不了','每个人','体育馆','博物馆','图书馆','大使馆','公交车',
  '出租车','运动员','售货员','奖学金','免疫力','幸福感','意志力','矿泉水',
  '登机牌','基本上','说得对',
  // Conjunctions & connectives
  '不仅','不但','而且','虽然','但是','因为','所以','如果','因此',
  '即使','尽管','随着','由于','通过','既然','否则','然而','不过',
  '况且','何况','甚至','反而','其实','事实','总之','总的','毕竟',
  '除非','只要','只有','无论','不管','相反','然后','最后','最终',
  '什么','怎么','怎么样','高兴','细节','进程','加快','关掉','忘记',
  '哪些','这里','那里','那么','这么','为什么','哪儿','还有','还是',
  '东西','顺便','拿走','带走','带来','拿来','放在','记得','放好',
  // Common adverbs / modal verbs
  '已经','刚才','马上','立刻','突然','仍然','依然','竟然','居然',
  '果然','当然','确实','真正','真的','几乎','大约','大概','可能','也许',
  '应该','需要','可以','能够','必须','愿意','打算','计划','希望',
  '一定','一直','一共','一起','一边','一方面','明白','是否','认真',
  '困难','激烈','着急','方便','不错','不同','不再','不够','好多',
  '很多','值得','周末','好听','好看','好吃','他们','她们','我们','你们',
  '宝贵','往往','忽然','确实',
  // Common verbs
  '觉得','认为','知道','发现','相信','担心','害怕','决定','选择',
  '继续','开始','结束','完成','实现','达到','满足','超过','减少',
  '增加','提高','改变','发展','解决','处理','分析','研究','管理',
  '控制','保持','保证','负责','注意','了解','关心','支持','帮助',
  '参加','提供','建议','检查','安排','准备','推迟','取消','举办',
  '进行','影响','联系','表示','表达','翻译','解释','说明','描述',
  '喜欢','谢谢','遇到','进入','加入','争取','取得','记得','记住',
  '变化','变成','申请','相比','接受','坚持','放弃','成功',
  '失败','努力','获得','保护','利用','培养','提出','形成','造成',
  '关上','关门','关灯','打开','走进','走出','搬进','搬出','走错',
  '吸引','告诉','听说','欣赏','认识','讨论','训练','记录','评论',
  '道歉','邀请','重视','违法','迷路','散步','起床','睡觉','读书',
  '说话','走路','看见','感动','感谢','合作','结婚','毕业','招聘',
  '拥挤','发生','发音','减肥','克服','判断','到处','勇敢','包容',
  // Common nouns
  '老师','城市','每天','才能','产品','文化','道理','心情','印象',
  '小时','外面','家里','方面','地方','学期','书包','钥匙','钱包',
  '护照','证件','报告','资料','建筑','药店','环保','收入','以来',
  '去年','今年','明年','每年','这次','那次','之后','之前','这样',
  '那样','这些','那些','这个','那个','哪里','哪个','每个','每次',
  '成绩','进步','成长','成就','声音','复习','历史','数学','科目',
  '时候','时间','明天','昨天','星期','早上','晚上','中午','上午','下午',
  '朋友','同事','同学','家人','哥哥','姐姐','弟弟','妹妹','妈妈','爸爸',
  '老板','医生','医院','护士','律师','教授','教练','导游','记者',
  '学校','学生','教育','课程','语言','语法','词语','词汇','汉语','汉字',
  '电影','电脑','电视','手机','软件','网络','视频','音乐','艺术',
  '节日','节奏','节约','比赛','运动','赛场','冠军','奖金',
  '旅游','签证','航班','飞机','机场','地铁','交通','超市',
  '餐厅','饭馆','饮料','食材','水果','苹果','米饭','面条','牛奶','咖啡',
  '衣服','颜色','漂亮','礼物','礼貌','杯子','桌子','椅子','窗户','空调',
  '天气','气候','温度','阳光','海洋','森林','植物','环境',
  '健康','身体','生病','医疗','治疗','手术','药物','症状','皮肤','咳嗽',
  '压力','情况','感觉','感情','爱情','爱好','幸福','快乐','开心',
  '理想','理解','梦想','意思','道理','价值','精神','文明','传统',
  '社会','经济','政治','法律','法院','权利','责任','义务','规则',
  '竞争','挑战','机会','成功','失败','奋斗','努力','坚强',
  '经验','知识','技术','能力','专业','材料','数据','信息','品牌',
  '市场','企业','公司','利润','投资','合同','合格','合适',
  '语言','文化','民族','传统','习俗','艺术','音乐','京剧','雕塑',
  '展览','创作','作品','表演','演出','演员','节目',
  '词语','母语','外语','方言','口音','口味','发音',
  '科学','科技','人生','阶段','童年','青春','成熟',
  '目的','理想','矛盾','代沟','和睦','误会','矛盾',
  '诚实','尊重','包容','善良','友好','友谊','信任','信心',
  '积极','认真','耐心','细心','自信','自豪','骄傲','勇敢','乐观',
  '谦虚','幽默','活泼','聪明','厉害','优点','缺点','特色','风格',
  '便宜','价格','折扣','打折','免费','付款','销售','顾客','品牌',
  '旁边','左边','右边','附近','这儿','那儿','哪儿',
  '策略','规划','计划','总结','详细','分钟','星期','第一',
  // Common compound nouns (2-char from vocab)
  '项目','员工','合理','赚钱','打针','工作','学习','上学',
  '生活','锻炼','休息','旅行','购物','做饭','打扫','洗衣',
  '上班','下班','上课','下课','回家','出门','出发','到达','离开',
  '方法','方式','效果','条件','要求','标准','质量','内容','关系',
  '态度','习惯','能力','机会','目标','未来','过去',
  '现在','以前','以后','刚刚','总是','经常','偶尔','从来','永远',
  '完全','基本','一般','特别','非常','十分','相当','比较','有点',
  '一些','有些','各种','所有','全部','部分','许多','大量','少量',
  '更加','另外','此外','其中','其他',
  '以及','并且','或者','还是','就是','不是','正是','都是',
  '互相','彼此','自己','自然','当时','同时','经过','通过','关于',
  '对于','根据','按照','除了','包括','比如','例如','尤其','特别',
  '主要','重要','必要','实际','真实','直接','间接',
  '北京','中国','国际','社区','超市','医院','机场','公司',
  '人生','功夫','平时','幸福','热情','回忆','奋斗','珍惜','分手',
  '回去','出去','进来','出来','回来','起来','过来','下载',
  '堵车','坚强','散步','活动','活泼','流利','浪漫','浪费','污染',
  '绿化','环保','节约','节食','营养','菜肴','烹饪','调味','食谱',
  '符合','笔记','聊天','阅读','杂志','邻居','闲事','随手','随便',
  '降低','降落','更新','最近','期间','材料','积累',
  // Animals, body parts, common concrete nouns
  '动物','昆虫','鸟类','鱼类','兽类','爬虫','哺乳','家禽','野生',
  '头发','眼睛','耳朵','嘴巴','鼻子','手腕','手指','脚趾','脖子','肚子',
  // People / groups
  '人们','人民','人类','大人','小孩','儿童','青年','老人','妇女','男人','女人',
  '大家','各位','他人','本人','本身','自身','对方','双方','一方','另一方',
  // Location / directional compounds
  '深处','远处','近处','高处','低处','上面','下面','前面','后面','里面','外面',
  '中间','之间','当中','其中','附近','周围','四周','各地','各处','到处',
  // People names (recurring characters in lessons)
  '大明','小红','小刚','小明','王明','李华',
  // Nature, environment & weather
  '蓝天','白云','大地','天空','气温','大气','土地','山川','河流',
  '草原','草地','沙漠','冰雪','彩虹','暴雨','洪水','台风','地震',
  '海拔','湖泊','峡谷','平原','丘陵','岛屿','湿地','冻土',
  // Adjectives — state / quality
  '适宜','充足','充分','严重','干净','整洁','干燥','潮湿','凉爽','炎热',
  '寒冷','明亮','清晰','清楚','宽阔','遥远','美丽','优美','茂盛',
  '丰富','复杂','简单','新颖','独特','典型','先进','落后','严格',
  '模糊','完整','整齐','新鲜','正确','错误','合法','违法','公平',
  '安全','危险','轻松','紧张','愉快','悲伤','难过','生气','担心',
  // Verbs — environment / society / process
  '改善','增强','减弱','维持','维护','破坏','恢复','重建','保障',
  '逐渐','逐步','不断','渐渐','慢慢','迅速','快速','缓慢',
  '促进','推动','实施','执行','完善','开展','加强','加深','扩大',
  '缩小','消除','避免','预防','减轻','加重','克服','应对',
  '升高','升温','降温','高温','低温','变黄','变绿','变红','变白','变暗',
  '变大','变小','变多','变少','变强','变弱','变好','变坏','变快','变慢',
  '意识','认识','了解','掌握','运用','发挥','体现','反映','表现',
  '参与','承担','履行','遵守','违反','执行','监督','管理',
  // Nouns — society / concepts
  '意义','作用','结果','原因','现象','规律','程度','步骤','过程',
  '方向','方案','目标','任务','计划','策略','措施','方针','政策',
  '季节','冬天','夏天','春天','秋天','冬季','夏季','春季','秋季',
  '公民','居民','市民','村民','百姓','工人','农民','士兵',
  '水分','植被','资源','能源','矿产','粮食','物资','产量',
  '进展','状态','局面','形势','趋势','变化','差异','联系',
  '因素','影响','条件','基础','规模','范围','比例','数量',
  '种类','类型','方式','手段','途径','渠道','模式','体系','制度',
  // Common VO phrases
  '看电影','看电视','看书','看报','看病','看新闻','看比赛',
  '吃早饭','吃午饭','吃晚饭','吃早餐','吃午餐','吃晚餐','吃药','吃饺子',
  '喝水','喝茶','喝酒','喝咖啡','喝饮料','喝果汁',
  '打篮球','打排球','打网球','打乒乓球','打太极','打球',
  '踢足球','踢球',
  '骑车','骑自行车',
  '买东西','买菜','买票','买水果',
  '发邮件','发消息','发短信',
  '做作业','做运动','做游戏',
  '去公园','去超市','去医院','去图书馆','去机场','去车站','去餐厅',
  // 3-char noun / adj compounds
  '咖啡店','咖啡馆','便利店',
  '年轻人','老年人','中年人',
  '好习惯','坏习惯','好主意',
  '有活力','有意思','有意义','有经验',
  '保护环境',
  '新年好','生日快乐',
].sort((a, b) => b.length - a.length);

// Characters that must remain as single-character tokens even when unmatched.
// Only pronouns, sentence-final particles, structural particles, and single-char
// prepositions qualify. Everything else should be merged with adjacent singles.
const ALWAYS_SINGLE = new Set([
  // Pronouns
  '我','你','他','她','它','您','咱',
  // Sentence-final / modal particles
  '了','吗','呢','啊','吧','嘛','哦','哈','嗯',
  // Structural particles
  '的','地','得','着','过',
  // Single-char prepositions / coverbs
  '在','给','从','跟','把','被','对','向','往','用','比','以','于','替','和',
]);

// ── Tokenizer (same logic as SentenceBuilder) ───────────────────────────
function tokenizeSentence(chineseSentence, vocab) {
  if (!chineseSentence) return [];
  const knownWords = [
    ...SUPPLEMENT_WORDS,
    ...vocab.map(v => v.chinese).filter(Boolean),
  ].sort((a, b) => b.length - a.length);

  // Pass 1: greedy longest-match
  const raw = [];
  let i = 0;
  while (i < chineseSentence.length) {
    const ch = chineseSentence[i];
    if (ch === ' ' || ch === '　') { i++; continue; }
    if (ch === '，') { raw.push('，'); i++; continue; } // keep comma as its own tile
    if (/[\u3000-\u303f\uff00-\uffef，。！？、；：""''（）【】《》…—~·]/.test(ch)) {
      i++; continue;
    }
    let matched = false;
    for (const word of knownWords) {
      if (word.length > 1 && chineseSentence.startsWith(word, i)) {
        raw.push(word);
        i += word.length;
        matched = true;
        break;
      }
    }
    if (!matched) { raw.push(ch); i++; }
  }

  // Pass 2: merge consecutive non-functional single characters into words.
  // Any single char NOT in ALWAYS_SINGLE should not stand alone — group with
  // adjacent unknown singles to reconstruct the original multi-char word.
  const tokens = [];
  let buf = '';
  for (const t of raw) {
    if (t === '，') {
      if (buf) { tokens.push(buf); buf = ''; }
      tokens.push(t);
    } else if (t.length === 1 && !ALWAYS_SINGLE.has(t)) {
      buf += t;
    } else {
      if (buf) { tokens.push(buf); buf = ''; }
      tokens.push(t);
    }
  }
  if (buf) tokens.push(buf);

  return tokens;
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Stable key that identifies an exercise by its question content.
function exerciseKey(ex) {
  if (!ex) return '__null__';
  switch (ex.type) {
    case 'flashcard':       return `fc:${ex.vocabItem?.chinese ?? ''}`;
    case 'audio_choice':    return `ac:${ex.chinese ?? ''}`;
    case 'fill_blank':      return `fb:${ex.displayText ?? ''}`;
    case 'arrange':         return `arr:${(ex.correctTokens || []).join('')}`;
    case 'match_pairs':     return `mp:${(ex.pairs || []).map(p => p.chinese).sort().join(',')}`;
    case 'speak':           return `sp:${ex.subtype}:${ex.chinese || ex.answerChinese || ''}`;
    case 'image_exercise':  return `img:${ex.subtype}:${ex.correct || ex.chinese || ''}`;
    case 'pinyin_exercise': return `pn:${ex.subtype}:${ex.syllable ?? ''}`;
    case 'listen_choose':   return `lc:${ex.question?.chinese ?? ''}`;
    case 'english_fill':    return `ef:${ex.chinese ?? ''}`;
    default:                return `${ex.type}`;
  }
}

// Remove occurrences beyond maxTimes of the same exercise within one stage.
function capRepeats(exercises, maxTimes = 2) {
  const counts = new Map();
  return exercises.filter(ex => {
    const k = exerciseKey(ex);
    const n = (counts.get(k) ?? 0) + 1;
    counts.set(k, n);
    return n <= maxTimes;
  });
}

// Fix 3: per-stage sentence picker with soft dedup.
// Cycles through pool without repeating Chinese strings within a stage.
// When the pool is exhausted, falls back to allow repeats so stages never break.
function makeSentPicker(pool) {
  const items = pool.filter(Boolean);
  const used  = new Set();
  let fallIdx = 0;
  return {
    next() {
      for (const s of items) {
        if (!used.has(s.chinese)) { used.add(s.chinese); return s; }
      }
      const s = items[fallIdx % items.length] ?? null;
      fallIdx++;
      return s;
    },
  };
}

function pickDistractors(correctId, allVocab, count = 3) {
  return shuffle(allVocab.filter(v => v.id !== correctId)).slice(0, count);
}

// ── Mini-exercise helpers (vocabulary[] / grammar_points[].mini_exercises) ──
function convertMiniExercise(ex, vocabItem) {
  if (!ex?.options?.length || !ex.correct) return null;
  // Shuffle options while keeping option_pinyin aligned
  const pairs = (ex.options || []).map((o, i) => ({ opt: o, pin: (ex.option_pinyin || [])[i] || '' }));
  const shuffled = shuffle([...pairs]);
  if (ex.type === 'fill_blank') {
    // Use structured fields when available (grammar fill_blank), else fall back to question
    const displayText = ex.question_chinese
      ? ex.question_chinese.replace(/___+/, '____')
      : (ex.question || '').replace(/___+/, '____');
    return {
      type: 'fill_blank',
      displayText,
      sentence_pinyin: ex.question_pinyin || '',
      correct: ex.correct,
      choices: shuffled.map(p => p.opt),
      choices_pinyin: shuffled.map(p => p.pin),
      hint: ex.question_english || '',
    };
  }
  // multiple_choice with a vocab item → audio_choice (plays character audio + English options)
  // Only valid when options are English; skip exercises where options are Chinese characters
  // (those are covered by fill_blank exercises and would display garbled in AudioChoiceExercise)
  if (vocabItem?.chinese) {
    const hasChinese = /[一-鿿㐀-䶿]/.test(ex.correct || '');
    if (hasChinese) return null;
    return {
      type: 'audio_choice',
      chinese: vocabItem.chinese,
      pinyin: vocabItem.pinyin || '',
      correct: ex.correct,
      choices: shuffled.map(p => p.opt),
    };
  }
  // Grammar multiple_choice (no single vocab audio) → fill_blank with question as prompt
  return {
    type: 'fill_blank',
    displayText: ex.question || '',
    sentence_pinyin: '',
    correct: ex.correct,
    choices: shuffled.map(p => p.opt),
    choices_pinyin: shuffled.map(p => p.pin),
    hint: '',
  };
}

function buildMiniExercisePool(lessonData) {
  const pool = [];
  const seen = new Set();
  const key  = (ex) => ex.question_chinese || ex.question || '';

  const vocabWords = (lessonData.vocabulary || []).filter(v => v.part_of_speech !== 'phrase');

  for (const item of vocabWords) {
    const exArr = (item.mini_exercises || []).length > 0
      ? item.mini_exercises
      : generateWordMiniExercises(item, vocabWords);
    for (const ex of exArr) {
      if (!ex || seen.has(key(ex))) continue;
      seen.add(key(ex));
      const q = convertMiniExercise(ex, item);
      if (q) pool.push(q);
    }
  }

  for (const gp of (lessonData.grammar_points || [])) {
    const exArr = (gp.mini_exercises || []).length > 0
      ? gp.mini_exercises
      : generateGrammarMiniExercises(gp);
    for (const ex of exArr) {
      if (!ex || seen.has(key(ex))) continue;
      seen.add(key(ex));
      const q = convertMiniExercise(ex, null);
      if (q) pool.push(q);
    }
  }

  return shuffle(pool);
}

// Build a pinyin lookup map from vocab: { chineseWord: pinyin }
function buildPinyinMap(vocab) {
  const map = {};
  vocab.forEach(v => { if (v.chinese) map[v.chinese] = v.pinyin || ''; });
  return map;
}

// ── Pinyin exercise helpers ──────────────────────────────────────────────

const TONE_NUM = {
  'ā':1,'á':2,'ǎ':3,'à':4,
  'ē':1,'é':2,'ě':3,'è':4,
  'ī':1,'í':2,'ǐ':3,'ì':4,
  'ō':1,'ó':2,'ǒ':3,'ò':4,
  'ū':1,'ú':2,'ǔ':3,'ù':4,
  'ǖ':1,'ǘ':2,'ǚ':3,'ǜ':4,
};
const TONE_STRIP = {
  'ā':'a','á':'a','ǎ':'a','à':'a',
  'ē':'e','é':'e','ě':'e','è':'e',
  'ī':'i','í':'i','ǐ':'i','ì':'i',
  'ō':'o','ó':'o','ǒ':'o','ò':'o',
  'ū':'u','ú':'u','ǔ':'u','ù':'u',
  'ǖ':'u','ǘ':'u','ǚ':'u','ǜ':'u',
};
// Tone answers are the tone numbers, drawn as tone marks (ˉ ˊ ˇ ˋ) as in the Pinyin lessons
const TONE_CHOICES = ['1', '2', '3', '4'];
const INITIALS_ORDERED = ['zh','ch','sh','b','p','m','f','d','t','n','l','g','k','h','j','q','x','r','z','c','s','y','w'];

function detectTone(syllable) {
  for (const ch of syllable) { if (TONE_NUM[ch]) return TONE_NUM[ch]; }
  return 0;
}

function stripTones(s) {
  return [...s].map(c => TONE_STRIP[c] ?? c).join('');
}

function extractInitial(syllable) {
  const base = stripTones(syllable.toLowerCase().split(' ')[0]);
  for (const init of INITIALS_ORDERED) {
    if (base.startsWith(init)) return init;
  }
  return null;
}

function extractFinal(syllable) {
  const base = stripTones(syllable.toLowerCase().split(' ')[0]);
  const init = extractInitial(syllable);
  if (!init) return base;
  return base.slice(init.length) || null;
}

// ── Pinyin exercise factories ─────────────────────────────────────────────

// Extract only the first syllable from a compound pinyin string (with or without spaces).
// Strategy: find the first tone-marked vowel (the syllable's "peak"), then continue
// through any trailing vowels and final consonants (n / ng / r) until the next initial.
//
// Examples:
//   "tiānqì"    → "tiān"     "gōngzuò"  → "gōng"
//   "piàoliang" → "piào"     "fēnzhōng" → "fēn"
//   "zěnmeyàng" → "zěn"      "xuéxí"    → "xué"
//   "yīshēng"   → "yī"       "péngyou"  → "péng"
function extractFirstPinyinSyllable(pinyin) {
  if (!pinyin) return pinyin;
  // Find the first tone-marked character
  let toneIdx = -1;
  for (let i = 0; i < pinyin.length; i++) {
    if (TONE_NUM[pinyin[i]]) { toneIdx = i; break; }
  }
  if (toneIdx === -1) return pinyin; // no tone mark, return as-is

  // After the tone vowel, continue consuming characters still in this syllable:
  //   · more vowels (diphthong / triphthong)
  //   · final nasal 'n' (but NOT when followed by a vowel — that 'n' starts the next syllable)
  //   · 'ng' ending (n + g)
  //   · erhua 'r'
  const rest     = pinyin.slice(toneIdx + 1);
  const restBase = stripTones(rest.toLowerCase());
  let extra = 0;
  for (let i = 0; i < restBase.length; i++) {
    const ch   = restBase[i];
    const next = restBase[i + 1];
    if ('aeiouv'.includes(ch)) {
      extra++;                          // still in the same vowel group
    } else if (ch === 'n') {
      if (next && 'aeiouv'.includes(next)) break; // 'n' begins the next syllable
      extra++;                          // final -n
      if (next === 'g') extra++;        // final -ng: consume the 'g' too
      break;
    } else if (ch === 'r' && i === 0) {
      extra++;                          // erhua
      break;
    } else {
      break;                            // consonant of the next syllable
    }
  }
  return pinyin.slice(0, toneIdx + 1 + extra);
}

// Return { syl, char } containing only the FIRST syllable and FIRST character.
// Handles: explicit separators (space / apostrophe) AND seamless compounds ("tiānqì").
function splitFirstSyllable(syllable, chinese) {
  const charsArr = chinese ? [...chinese] : [];
  const hasExplicitSep = /[\s']/.test(syllable);
  const isMulti = hasExplicitSep || charsArr.length > 1;

  if (!isMulti) return { syl: syllable, char: chinese ?? null };

  const firstChar = charsArr[0] ?? null;
  if (hasExplicitSep) {
    return { syl: syllable.split(/[\s']+/)[0], char: firstChar };
  }
  // Seamless compound — split by tone-mark analysis
  return { syl: extractFirstPinyinSyllable(syllable), char: firstChar };
}

function makePinyinToneId(syllable, vocabItem = null) {
  const { syl, char } = splitFirstSyllable(syllable, vocabItem?.chinese ?? null);
  const toneNum = detectTone(syl);
  if (!toneNum) return null; // skip neutral / undetected
  return {
    type: 'pinyin_exercise',
    subtype: 'tone_id',
    syllable: syl,
    chinese: char,
    english: vocabItem?.english ?? null,
    correct: String(toneNum),
    choices: TONE_CHOICES.slice(),
  };
}

function makePinyinInitialId(syllable, initialsPool, vocabItem = null) {
  const { syl, char } = splitFirstSyllable(syllable, vocabItem?.chinese ?? null);
  const correct = extractInitial(syl);
  if (!correct || !initialsPool.includes(correct)) return null;
  const others = shuffle(initialsPool.filter(i => i !== correct)).slice(0, 3);
  if (others.length < 2) return null;
  return {
    type: 'pinyin_exercise',
    subtype: 'initial_id',
    syllable: syl,
    chinese: char,
    english: vocabItem?.english ?? null,
    correct,
    choices: shuffle([correct, ...others]),
  };
}

function makePinyinFinalId(syllable, finalsPool, vocabItem = null) {
  const { syl, char } = splitFirstSyllable(syllable, vocabItem?.chinese ?? null);
  const correct = extractFinal(syl);
  if (!correct || !finalsPool.includes(correct)) return null;
  const others = shuffle(finalsPool.filter(f => f !== correct)).slice(0, 3);
  if (others.length < 2) return null;
  return {
    type: 'pinyin_exercise',
    subtype: 'final_id',
    syllable: syl,
    chinese: char,
    english: vocabItem?.english ?? null,
    correct,
    choices: shuffle([correct, ...others]),
  };
}

// Build all pinyin exercises for a lesson from its pinyin_focus data
export function buildPinyinExercises(lessonData) {
  const pf = lessonData?.pinyin_focus;
  if (!pf) return [];

  const tonePractice = pf.tone_practice || [];
  const initials     = pf.initials_focus  || pf.initials_review  || [];
  const finals       = pf.finals_focus    || pf.finals_review    || [];

  // Build vocab lookup: exact full-pinyin key first (preserves tone disambiguation),
  // then stripped-pinyin as fallback for syllables that differ only by tone.
  const vocabByExact   = {};
  const vocabByStripped = {};
  (lessonData.vocabulary || []).forEach(v => {
    if (!v.pinyin) return;
    const exact   = v.pinyin.toLowerCase().trim();
    const stripped = stripTones(exact);
    vocabByExact[exact] = v;
    if (!vocabByStripped[stripped]) vocabByStripped[stripped] = v; // first-wins for stripped
  });

  const exercises = [];
  for (const syllable of tonePractice) {
    const exact      = syllable.toLowerCase().trim();
    const stripped   = stripTones(exact);
    const firstExact = syllable.split(' ')[0].toLowerCase();
    const vocabItem  = vocabByExact[exact]
                    || vocabByExact[firstExact]
                    || vocabByStripped[stripped]
                    || vocabByStripped[stripTones(firstExact)]
                    || null;

    const toneEx   = makePinyinToneId(syllable, vocabItem);
    if (toneEx) exercises.push(toneEx);

    if (initials.length >= 3) {
      const initEx = makePinyinInitialId(syllable, initials, vocabItem);
      if (initEx) exercises.push(initEx);
    }
    if (finals.length >= 3) {
      const finalEx = makePinyinFinalId(syllable, finals, vocabItem);
      if (finalEx) exercises.push(finalEx);
    }
  }
  return exercises.filter(Boolean);
}

// ── Exercise factories ───────────────────────────────────────────────────
function makeFlashcard(vocabItem) {
  return { type: 'flashcard', vocabItem };
}

function makeAudioChoice(vocabItem, allVocab) {
  const distractors = pickDistractors(vocabItem.id, allVocab, 3);
  return {
    type: 'audio_choice',
    chinese: vocabItem.chinese,
    pinyin: vocabItem.pinyin || '',
    correct: vocabItem.english,
    choices: shuffle([vocabItem.english, ...distractors.map(d => d.english)]),
  };
}

function makeFillBlank(sentence, allVocab) {
  const tokens = tokenizeSentence(sentence.chinese, allVocab);
  const vocabSet = new Set(allVocab.map(v => v.chinese));
  const blankable = tokens.reduce((acc, t, i) => {
    if (vocabSet.has(t)) acc.push(i);
    return acc;
  }, []);
  if (blankable.length === 0) return null;

  const blankIdx = blankable[Math.floor(Math.random() * blankable.length)];
  const correctWord = tokens[blankIdx];
  const correctVocab = allVocab.find(v => v.chinese === correctWord);
  if (!correctVocab) return null;

  const distractors = pickDistractors(correctVocab.id, allVocab, 3);
  const pinyinMap = buildPinyinMap(allVocab);

  // Shuffle choices as pairs so pinyin stays aligned
  const pairs = shuffle([
    { word: correctWord, pinyin: pinyinMap[correctWord] || '' },
    ...distractors.map(d => ({ word: d.chinese, pinyin: pinyinMap[d.chinese] || '' })),
  ]);

  return {
    type: 'fill_blank',
    displayText: tokens.map((t, i) => i === blankIdx ? '____' : t).join(''),
    sentence_pinyin: sentence.pinyin || '',
    correct: correctWord,
    choices: pairs.map(p => p.word),
    choices_pinyin: pairs.map(p => p.pinyin),
    hint: sentence.english,
  };
}

function makeArrange(sentence, allVocab) {
  const tokens = tokenizeSentence(sentence.chinese, allVocab);
  if (tokens.length < 2) return null;
  // Reject if more than 30% of tiles are single characters — too many fragments
  // Exclude punctuation tiles (，) from the fragment count
  const wordTokens = tokens.filter(t => t !== '，');
  const singleCount = wordTokens.filter(t => t.length === 1).length;
  if (wordTokens.length > 3 && singleCount / wordTokens.length > 0.3) return null;
  const pinyinMap = buildPinyinMap(allVocab);
  return {
    type: 'arrange',
    correctTokens: tokens,
    shuffledTokens: shuffle([...tokens]),
    token_pinyin_map: pinyinMap,
    hint: sentence.english,
  };
}

function makeMatchPairs(vocabItems) {
  const items = vocabItems.slice(0, 4);
  return {
    type: 'match_pairs',
    pairs: items.map(v => ({ id: v.id, chinese: v.chinese, pinyin: v.pinyin || '', english: v.english })),
  };
}

function makeSpeakRepeat(vocabItem) {
  return {
    type: 'speak',
    subtype: 'repeat',
    chinese: vocabItem.chinese,
    pinyin: vocabItem.pinyin || '',
    english: vocabItem.english,
  };
}

function makeSpeakTranslate(vocabItem) {
  return {
    type: 'speak',
    subtype: 'translate',
    chinese: vocabItem.chinese,
    pinyin: vocabItem.pinyin || '',
    english: vocabItem.english,
  };
}

// Derive HSK level (1-5) from lessonData vocabulary IDs
function getHskLevel(lessonData) {
  const id = lessonData?.vocabulary?.[0]?.id || '';
  const match = id.match(/^hsk(\d)/);
  return match ? parseInt(match[1], 10) : 1;
}

// Count Chinese characters only (excludes punctuation, spaces, pinyin)
function countChineseChars(text) {
  if (!text) return 0;
  let n = 0;
  for (const ch of text) {
    if ((ch >= '一' && ch <= '鿿') || (ch >= '㐀' && ch <= '䶿')) n++;
  }
  return n;
}

// Returns true if a sentence's Chinese text is short enough for the given level.
// L2-4: ≤10 Chinese chars.
// L5-6: ≤10 chars normally; if the sentence contains a comma and total is <15, also OK.
function sentenceAllowedForLevel(chinese, hskLevel) {
  if (!chinese || hskLevel <= 1) return true;
  const n = countChineseChars(chinese);
  if (hskLevel >= 5) {
    if (chinese.includes('，') && n > 10) return n < 15;
    return n <= 10;
  }
  // L2-4
  return n <= 10;
}

// Filter a sentence array to only items allowed at the given level
function filterSentencesForLevel(sentences, hskLevel) {
  if (hskLevel <= 1) return sentences;
  return sentences.filter(s => sentenceAllowedForLevel(s?.chinese, hskLevel));
}

// ── Grammar / Culture content extractors ─────────────────────────────────
function extractGrammarSentences(lessonData) {
  return (lessonData.grammar_points || [])
    .flatMap(g => g.examples || [])
    .filter(e => e?.chinese);
}

function extractIdiomItems(lessonData) {
  return (lessonData.culture_notes || [])
    .flatMap(n => n.idioms || [])
    .filter(i => i?.chinese);
}

// Unified sentence pool for Rounds 2 & 3.
// Combines key_sentences + grammar examples + dialogue lines + vocab example sentences,
// deduplicated by Chinese string.
function buildUnifiedSentPool(lessonData) {
  const keySents    = (lessonData.key_sentences || []).filter(s => s?.chinese);
  const gramSents   = extractGrammarSentences(lessonData);
  const dialogLines = (lessonData.dialogues || [])
    .flatMap(d => d.lines || [])
    .filter(l => l?.chinese)
    .map(l => ({ chinese: l.chinese, pinyin: l.pinyin || '', english: l.english || '' }));
  const vocabExamples = (lessonData.vocabulary || [])
    .filter(v => v.part_of_speech !== 'phrase' && v.example)
    .map(v => ({ chinese: v.example, pinyin: v.example_pinyin || '', english: v.translation || '' }));
  const seen = new Set();
  const result = [];
  for (const s of [...keySents, ...gramSents, ...dialogLines, ...vocabExamples]) {
    if (s?.chinese && !seen.has(s.chinese)) { seen.add(s.chinese); result.push(s); }
  }
  return result;
}

// ── Stage builder helpers ────────────────────────────────────────────────
function fallbackAudio(i, vocab) {
  return makeAudioChoice(vocab[i % vocab.length], vocab);
}

function fillOrFallback(sentence, i, vocab) {
  return makeFillBlank(sentence, vocab) || fallbackAudio(i, vocab);
}

function arrangeOrFallback(sentence, i, vocab) {
  return makeArrange(sentence, vocab) || makeFillBlank(sentence, vocab) || fallbackAudio(i, vocab);
}

// ── Shared setup ─────────────────────────────────────────────────────────
// Builds the speak pool from vocab + sentences, filtering sentences by level.
// Vocab items (single words) are never filtered — length limits only apply to sentences.
function buildSpeakPool(vocab, sentences, hskLevel = 1) {
  const multiChar = vocab.filter(v => v.chinese && [...v.chinese].length >= 2);
  const allowed = filterSentencesForLevel(sentences, hskLevel);
  const sentItems = allowed.map(s => ({ chinese: s.chinese, pinyin: s.pinyin || '', english: s.english || '' }));
  const pool = shuffle([...multiChar, ...sentItems]);
  return pool.length > 0 ? pool : vocab;
}

// Helpers that wrap index with modulo so we never go out of bounds
function v(vocab, i) { return vocab[i % vocab.length]; }
function s(sentences, i) { return sentences[i % sentences.length]; }
function p(pool, i) { return pool[i % pool.length]; }

// ── Round 1 – Learn: recognition & introduction ──────────────────────────
// Stage 1 & 2: new words only (no phrases, no sentences, no speaking)
// Stage 3-5:   new words + phrases + sentences + grammar sentences mixed
function buildLearnRound(newWords, allWords, sentences, gramSentences, gramPoints, pool, L) {
  const sv = shuffle([...newWords]);   // stages 1-2: new words only
  const av = shuffle([...allWords]);   // stages 3-5: new words + phrases
  const sp = shuffle([...pool]);
  let spIdx = 0;
  const nextSp = () => sp[spIdx++ % sp.length];
  let fbIdx = 0;
  const fillFb = (sent) => makeFillBlank(sent, av) || fallbackAudio(fbIdx++, av);
  const arrFb  = (sent) => makeArrange(sent, av) || makeFillBlank(sent, av) || fallbackAudio(fbIdx++, av);

  // Fix 4: unified sentence pool for stages 3-5 (key sentences + grammar examples; no dialogue yet)
  const allSent = shuffle([...sentences, ...gramSentences]).filter(Boolean);

  // Fix 2: guarantee one fill_blank/arrange per grammar point, distributed across stages 3, 4, 5.
  // Pick the first valid example from each grammar point, deduplicated.
  const gramGuaranteed = [];
  const gramSeen = new Set();
  for (const gp of (gramPoints || [])) {
    for (const e of (gp.examples || [])) {
      if (e?.chinese && !gramSeen.has(e.chinese)) {
        gramSeen.add(e.chinese);
        gramGuaranteed.push(e);
        break;
      }
    }
  }
  // Round-robin distribution: index%3===0 → stage 3, ===1 → stage 4, ===2 → stage 5
  const gramForS3 = gramGuaranteed.filter((_, i) => i % 3 === 0);
  const gramForS4 = gramGuaranteed.filter((_, i) => i % 3 === 1);
  const gramForS5 = gramGuaranteed.filter((_, i) => i % 3 === 2);

  // Fix 3: per-stage sentence pickers — grammar examples prepended so they appear first
  const pickerS3 = makeSentPicker([...gramForS3, ...allSent]);
  const pickerS4 = makeSentPicker([...gramForS4, ...allSent]);
  const pickerS5 = makeSentPicker([...gramForS5, ...allSent]);

  // Stage 1: First Look — flashcards + images + audio + match (vocab only)
  // sv[0-2] used for both flashcard and imageToWord to reinforce recognition
  const s1 = [
    makeFlashcard(sv[0]),
    makeFlashcard(sv[1]),
    makeFlashcard(sv[2]),
    makeFlashcard(sv[3]),
    makeImageToWord(sv[0], sv, L, 0),
    makeImageToWord(sv[1], sv, L, 0),
    makeImageToWord(sv[2], sv, L, 0),
    makeAudioChoice(sv[4 % sv.length], sv),
    makeAudioChoice(sv[5 % sv.length], sv),
    makeMatchPairs(shuffle([...sv])),
  ];
  // Stage 2: Listen & Choose — audio + listen-to-image + match (vocab only)
  const s2 = [
    makeAudioChoice(sv[0], sv),
    makeAudioChoice(sv[1], sv),
    makeAudioChoice(sv[2], sv),
    makeListenToImage(sv[3 % sv.length], sv, L, 0),
    makeListenToImage(sv[4 % sv.length], sv, L, 0),
    makeListenToImage(sv[5 % sv.length], sv, L, 0),
    makeAudioChoice(sv[6 % sv.length], sv),
    makeAudioChoice(sv[7 % sv.length], sv),
    makeMatchPairs(shuffle([...sv])),
    makeMatchPairs(shuffle([...sv])),
  ];
  // Stage 3: Build Sentences — sentences + grammar + new words + phrases
  const s3 = [
    makeImageToWord(av[3 % av.length], av, L, 1),
    makeImageToWord(av[4 % av.length], av, L, 1),
    arrFb(pickerS3.next()),
    arrFb(pickerS3.next()),
    arrFb(pickerS3.next()),
    fillFb(pickerS3.next()),
    fillFb(pickerS3.next()),
    fillFb(pickerS3.next()),
    makeSpeakTranslate(nextSp()),
    makeSpeakTranslate(nextSp()),
  ];
  // Stage 4: Match & Review — match + listen-to-image + sentences + speak (new words + phrases)
  const s4 = [
    makeMatchPairs(shuffle([...av])),
    makeMatchPairs(shuffle([...av])),
    makeMatchPairs(shuffle([...av])),
    makeListenToImage(av[6 % av.length], av, L, 0),
    makeListenToImage(av[7 % av.length], av, L, 0),
    fillFb(pickerS4.next()),
    fillFb(pickerS4.next()),
    makeAudioChoice(av[8 % av.length], av),
    makeSpeakRepeat(nextSp()),
    makeSpeakRepeat(nextSp()),
  ];
  // Stage 5: Final Challenge — full mix with new words + phrases + sentences + grammar
  const s5 = [
    makeImageToWord(av[5 % av.length], av, L, 2),
    makeImageToWord(av[6 % av.length], av, L, 2),
    makeAudioChoice(av[9 % av.length], av),
    fillFb(pickerS5.next()),
    arrFb(pickerS5.next()),
    makeMatchPairs(shuffle([...av])),
    makeSpeakRepeat(nextSp()),
    makeSpeakRepeat(nextSp()),
    makeSpeakTranslate(nextSp()),
    makeSpeakTranslate(nextSp()),
  ];
  return [s1, s2, s3, s4, s5];
}

// ── Round 2 – Practice: sentence production ──────────────────────────────
function buildPracticeRound(vocab, sentences, pool, respondOrFallback, L) {
  // Fix 1: shuffle vocab and speak pool fresh; each stage gets its own sentence picker
  const sv = shuffle([...vocab]);
  const sp = shuffle([...pool]);
  let spIdx = 0;
  const nextSp = () => sp[spIdx++ % sp.length];
  let fbIdx = 0;
  const fillFb = (sent) => makeFillBlank(sent, sv) || fallbackAudio(fbIdx++, sv);
  const arrFb  = (sent) => makeArrange(sent, sv) || makeFillBlank(sent, sv) || fallbackAudio(fbIdx++, sv);

  // Stage 1
  const sent1 = makeSentPicker(shuffle([...sentences]));
  const s1 = [
    makeFlashcard(sv[0]),
    makeFlashcard(sv[1]),
    makeWordToImage(sv[2 % sv.length], sv, L, 0),
    makeWordToImage(sv[3 % sv.length], sv, L, 0),
    makeWordToImage(sv[4 % sv.length], sv, L, 0),
    makeAudioChoice(sv[5 % sv.length], sv),
    makeAudioChoice(sv[6 % sv.length], sv),
    fillFb(sent1.next()),
    fillFb(sent1.next()),
    makeMatchPairs(shuffle([...sv])),
    makeMatchPairs(shuffle([...sv])),
  ];
  // Stage 2
  const sent2 = makeSentPicker(shuffle([...sentences]));
  const s2 = [
    fillFb(sent2.next()),
    fillFb(sent2.next()),
    fillFb(sent2.next()),
    fillFb(sent2.next()),
    arrFb(sent2.next()),
    arrFb(sent2.next()),
    arrFb(sent2.next()),
    makeSpeakRepeat(nextSp()),
    makeSpeakTranslate(nextSp()),
    respondOrFallback(0),
  ];
  // Stage 3
  const sent3 = makeSentPicker(shuffle([...sentences]));
  const s3 = [
    arrFb(sent3.next()),
    arrFb(sent3.next()),
    arrFb(sent3.next()),
    arrFb(sent3.next()),
    arrFb(sent3.next()),
    fillFb(sent3.next()),
    fillFb(sent3.next()),
    fillFb(sent3.next()),
    makeSpeakTranslate(nextSp()),
    makeSpeakTranslate(nextSp()),
  ];
  // Stage 4 — interleave match_pairs with audio/fill to break up runs of 4 identical types
  const sent4 = makeSentPicker(shuffle([...sentences]));
  const s4 = [
    makeMatchPairs(shuffle([...sv])),
    makeAudioChoice(sv[7 % sv.length], sv),
    makeMatchPairs(shuffle([...sv])),
    fillFb(sent4.next()),
    makeMatchPairs(shuffle([...sv])),
    makeAudioChoice(sv[8 % sv.length], sv),
    makeSpeakRepeat(nextSp()),
    makeSpeakTranslate(nextSp()),
    respondOrFallback(1),
    respondOrFallback(2),
  ];
  // Stage 5
  const sent5 = makeSentPicker(shuffle([...sentences]));
  const s5 = [
    makeAudioChoice(sv[9  % sv.length], sv),
    makeAudioChoice(sv[10 % sv.length], sv),
    fillFb(sent5.next()),
    fillFb(sent5.next()),
    arrFb(sent5.next()),
    arrFb(sent5.next()),
    makeMatchPairs(shuffle([...sv])),
    makeSpeakRepeat(nextSp()),
    makeSpeakTranslate(nextSp()),
    respondOrFallback(3),
  ];
  return [s1, s2, s3, s4, s5];
}

// ── Round 3 – Master: heavy speaking & full production ────────────────────
function buildMasteryRound(vocab, sentences, pool, respondOrFallback, L) {
  // Fix 1: shuffle vocab and speak pool fresh; each stage gets its own sentence picker
  const sv = shuffle([...vocab]);
  const sp = shuffle([...pool]);
  let spIdx = 0;
  const nextSp = () => sp[spIdx++ % sp.length];
  let fbIdx = 0;
  const fillFb = (sent) => makeFillBlank(sent, sv) || fallbackAudio(fbIdx++, sv);
  const arrFb  = (sent) => makeArrange(sent, sv) || makeFillBlank(sent, sv) || fallbackAudio(fbIdx++, sv);

  // Stage 1
  const sent1 = makeSentPicker(shuffle([...sentences]));
  const s1 = [
    arrFb(sent1.next()),
    arrFb(sent1.next()),
    arrFb(sent1.next()),
    fillFb(sent1.next()),
    fillFb(sent1.next()),
    fillFb(sent1.next()),
    makeSpeakRepeat(nextSp()),
    makeSpeakRepeat(nextSp()),
    makeMatchPairs(shuffle([...sv])),
    makeMatchPairs(shuffle([...sv])),
  ];
  // Stage 2
  const sent2 = makeSentPicker(shuffle([...sentences]));
  const s2 = [
    makeSpeakRepeat(nextSp()),
    makeSpeakRepeat(nextSp()),
    makeSpeakRepeat(nextSp()),
    makeSpeakRepeat(nextSp()),
    fillFb(sent2.next()),
    fillFb(sent2.next()),
    fillFb(sent2.next()),
    makeMatchPairs(shuffle([...sv])),
    makeMatchPairs(shuffle([...sv])),
    makeMatchPairs(shuffle([...sv])),
  ];
  // Stage 3
  const sent3 = makeSentPicker(shuffle([...sentences]));
  const s3 = [
    makeSpeakTranslate(nextSp()),
    makeSpeakTranslate(nextSp()),
    makeSpeakTranslate(nextSp()),
    makeSentenceToImage(sent3.next(), sv[2 % sv.length], sv, L),
    makeSentenceToImage(sent3.next(), sv[5 % sv.length], sv, L),
    arrFb(sent3.next()),
    arrFb(sent3.next()),
    fillFb(sent3.next()),
    fillFb(sent3.next()),
  ];
  // Stage 4
  const s4 = [
    makeSpeakRepeat(nextSp()),
    makeSpeakRepeat(nextSp()),
    makeSpeakRepeat(nextSp()),
    makeSpeakTranslate(nextSp()),
    makeSpeakTranslate(nextSp()),
    makeSpeakTranslate(nextSp()),
    respondOrFallback(4),
    respondOrFallback(5),
    makeMatchPairs(shuffle([...sv])),
    makeAudioChoice(sv[10 % sv.length], sv),
  ];
  // Stage 5
  const sent5 = makeSentPicker(shuffle([...sentences]));
  const s5 = [
    makeSentenceToImage(sent5.next(), sv[0], sv, L),
    makeSentenceToImage(sent5.next(), sv[1 % sv.length], sv, L),
    arrFb(sent5.next()),
    arrFb(sent5.next()),
    makeMatchPairs(shuffle([...sv])),
    makeSpeakRepeat(nextSp()),
    makeSpeakTranslate(nextSp()),
    respondOrFallback(6),
    respondOrFallback(7),
    respondOrFallback(8),
  ];
  return [s1, s2, s3, s4, s5];
}

// ── Lesson-written practice questions ────────────────────────────────────
// A lesson can list its own questions in `practice_questions`:
//   listen_choose: [{ part?, question: {chinese, pinyin, english},
//                     answer: {chinese, pinyin, english}, wrong: {…} }]
//     — the question is played; pick the reply from two.
//   english_fill:  [{ part?, english, chinese: '我___名字是李明。', pinyin,
//                     answer, answer_pinyin, wrong, wrong_pinyin }]
//     — the English is shown and the full sentence played; type the missing
//       word, or pick it from two.
//   say_image:     [{ part?, word, image_id?, emoji? }]
//     — a picture and its English; say the word. Only for nouns and verbs that
//       have a picture or a clear emoji.
// `part` (1–3) puts a question in that Learn part's stage; without it the
// question is used only where the whole lesson is practised (Stages 4–5).
// Lessons without `practice_questions` get none of these.
function findImageById(id) {
  for (const lesson of Object.values(HSK1_IMAGES.lessons || {})) {
    for (const [, entry] of Object.entries(lesson?.vocab_images || {})) {
      const img = (entry.images || []).find(x => x.id === id);
      if (img) return withLocalAsset({ ...img, color: entry.color });
    }
  }
  return null;
}

function makeListenChoose(item) {
  return {
    type: 'listen_choose',
    featured: true,
    question: item.question,
    options: shuffle([{ ...item.answer, isCorrect: true }, { ...item.wrong, isCorrect: false }]),
  };
}

// R1 shows the two choices at once; R2 and R3 ask for the word to be typed,
// with the two choices as the easier way out.
function makeEnglishFill(item, roundIndex) {
  return {
    type: 'english_fill',
    featured: true,
    english: item.english,
    chinese: item.chinese,
    pinyin: item.pinyin || '',
    answer: item.answer,
    answerPinyin: item.answer_pinyin || '',
    choices: shuffle([
      { chinese: item.answer, pinyin: item.answer_pinyin || '' },
      { chinese: item.wrong, pinyin: item.wrong_pinyin || '' },
    ]),
    startWithChoices: roundIndex === 0,
  };
}

function makeSayImage(item, lessonData) {
  const vocab = (lessonData.vocabulary || []).find(v => v.chinese === item.word) || {};
  const image = (item.image_id && findImageById(item.image_id)) || (item.emoji ? { emoji: item.emoji } : null);
  if (!image) return null;
  return {
    type: 'speak',
    subtype: 'image',
    featured: true,
    chinese: item.word,
    pinyin: vocab.pinyin || item.pinyin || '',
    english: item.english || vocab.english || '',
    image,
  };
}

function buildLessonQuestions(lessonData, roundIndex) {
  const q = lessonData.practice_questions || {};
  return shuffle([
    ...(q.listen_choose || []).map(makeListenChoose),
    ...(q.english_fill || []).map(item => makeEnglishFill(item, roundIndex)),
    ...(q.say_image || []).map(item => makeSayImage(item, lessonData)),
  ].filter(Boolean));
}

// ── Quiz Round – mixed types including pinyin, no flashcards ─────────────
export function generateQuizRound(lessonData) {
  const allVocab   = lessonData.vocabulary || [];
  const newWords   = allVocab.filter(v => v.part_of_speech !== 'phrase');
  const phrases    = allVocab.filter(v => v.part_of_speech === 'phrase');
  const allWords   = [...newWords, ...phrases];
  const sentences  = (lessonData.key_sentences || []).filter(s => s?.chinese);
  const L          = lessonData.lesson || 5;
  const hskLevel   = getHskLevel(lessonData);
  const pool       = buildSpeakPool(allWords, sentences, hskLevel);

  // Pinyin exercises only for HSK1
  const pinyinPool = hskLevel === 1 ? buildFoundationPinyinExercises(lessonData?.lesson) : [];
  const pinyinPick = pinyinPool.slice(0, 3);

  const raw = [
    // Audio listen-and-choose (3)
    makeAudioChoice(v(allWords, 0), allWords),
    makeAudioChoice(v(allWords, 4), allWords),
    makeAudioChoice(v(allWords, 8), allWords),
    // Fill in the blank (3)
    fillOrFallback(s(sentences, 0), 0, allWords),
    fillOrFallback(s(sentences, 2), 2, allWords),
    fillOrFallback(s(sentences, 4), 4, allWords),
    // Arrange / build sentence (3)
    arrangeOrFallback(s(sentences, 1), 1, allWords),
    arrangeOrFallback(s(sentences, 3), 3, allWords),
    arrangeOrFallback(s(sentences, 5), 5, allWords),
    // Match pairs (2)
    makeMatchPairs(shuffle([...allWords]).slice(0, 4)),
    makeMatchPairs(shuffle([...allWords]).slice(0, 4)),
    // Image exercises (2) — fall back to audio_choice if no images available
    (function() { const r = makeImageToWord(v(allWords, 2), allWords, L, 0); return r.type === 'flashcard' ? makeAudioChoice(v(allWords, 2), allWords) : r; })(),
    (function() { const r = makeWordToImage(v(allWords, 5), allWords, L, 1); return r.type === 'flashcard' ? makeAudioChoice(v(allWords, 5), allWords) : r; })(),
    // Speaking – repeat (2), translate (1)
    makeSpeakRepeat(p(pool, 1)),
    makeSpeakTranslate(p(pool, 3)),
    makeSpeakRepeat(p(pool, 5)),
    // Pinyin focus (up to 3)
    ...pinyinPick,
  ].filter(Boolean);

  return shuffle(raw);
}

// ── Lessons taught in Learn parts ────────────────────────────────────────
// Stage 1 practises New Words 1 only, Stage 2 New Words 2, Stage 3 New Words 3;
// Stages 4 and 5 mix the whole lesson (all parts, plus the dialogue lines that
// Rounds 2 and 3 already draw on). Stages 1–4 are 10 questions and Stage 5 is
// 15. From a level's Lesson 2 on, Stage 5 is 8 questions from this lesson and
// 7 reviewing the lessons before it, as in the Pinyin and Characters courses.
// Each round keeps its own kinds of question (Round 1 recognition, Round 2
// production, Round 3 mastery): a stage samples the round built from its part.
export const STAGE_LENGTH = 10;
export const FINAL_STAGE_LENGTH = 15;
const FINAL_FROM_CURRENT = 8;

// The lesson cut down to one part's words, phrases, grammar and sentences.
function partLesson(lessonData, part, index) {
  const { words, phrases, grammar, sentences } = resolvePart(lessonData, part);
  const own = (list = []) => list.filter(item => item.part === index + 1);
  const q = lessonData.practice_questions || {};
  return {
    ...lessonData,
    vocabulary: [...words, ...phrases],
    key_sentences: sentences,
    grammar_points: grammar ? [grammar] : [],
    dialogues: [],
    culture_notes: [],
    practice_questions: {
      listen_choose: own(q.listen_choose),
      english_fill: own(q.english_fill),
      say_image: own(q.say_image),
    },
  };
}

// `count` different questions from the pool, avoiding `avoid`; repeats only
// when the pool is too small to fill the stage. The lesson's own written
// questions go in first, up to 40% of the stage.
function sampleStage(pool, count, avoid = new Set()) {
  const all = shuffle(pool.filter(Boolean));
  const featured = all.filter(ex => ex.featured).slice(0, Math.ceil(count * 0.4));
  const items = [...featured, ...all.filter(ex => !featured.includes(ex))];
  const seen = new Set(avoid);
  const out = [];
  for (const ex of items) {
    const k = exerciseKey(ex);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(ex);
    if (out.length === count) return out;
  }
  for (let i = 0; out.length < count && items.length > 0 && i < count * 2; i++) out.push(items[i % items.length]);
  return out;
}

function generatePartRounds(lessonData, earlierLessons) {
  const parts = lessonData.learn_parts;
  const partRounds = parts.map((part, i) => legacyRounds(partLesson(lessonData, part, i)));
  const fullRounds = legacyRounds(lessonData);
  const earlierRounds = earlierLessons.map(l => legacyRounds(l));

  return [0, 1, 2].map(r => {
    // The lesson's general pinyin drills belong to no part, so they wait for Stages 4–5.
    const stages = [0, 1, 2].map(i => sampleStage(
      partRounds[Math.min(i, parts.length - 1)][r].flat(),
      STAGE_LENGTH,
    ));
    const whole = fullRounds[r].flat();
    const s4 = sampleStage(whole, STAGE_LENGTH);
    const used = new Set(s4.map(exerciseKey));
    const s5 = earlierRounds.length > 0
      ? shuffle([
          ...sampleStage(whole, FINAL_FROM_CURRENT, used),
          ...sampleStage(earlierRounds.flatMap(er => er[r].flat()), FINAL_STAGE_LENGTH - FINAL_FROM_CURRENT),
        ])
      : sampleStage(whole, FINAL_STAGE_LENGTH, used);
    return [...stages, s4, s5];
  });
}

// ── Exports ───────────────────────────────────────────────────────────────
// earlierLessons — the lessons before this one in its level, for Stage 5's
// review; used only by lessons taught in Learn parts.
export function generateRounds(lessonData, earlierLessons = []) {
  if (hasLearnParts(lessonData)) return generatePartRounds(lessonData, earlierLessons);
  return legacyRounds(lessonData);
}

// The original five stages built from the whole lesson at once.
function legacyRounds(lessonData) {
  const allVocab     = lessonData.vocabulary || [];
  const newWords     = allVocab.filter(v => v.part_of_speech !== 'phrase');
  const phrases      = allVocab.filter(v => v.part_of_speech === 'phrase');
  const allWords     = [...newWords, ...phrases];  // used in R1 s3-5, R2, R3
  const sentences    = (lessonData.key_sentences || []).filter(s => s?.chinese);
  const gramSentences = extractGrammarSentences(lessonData);
  const gramPoints   = lessonData.grammar_points || [];
  const idiomItems   = extractIdiomItems(lessonData);
  const L            = lessonData.lesson || 5;
  const hskLevel     = getHskLevel(lessonData);

  // R1 speak pool uses only new words (stages 1-2 haven't introduced phrases yet)
  const pool = buildSpeakPool(newWords, sentences, hskLevel);

  // R2 & R3 unified sentence pool: key + grammar + dialogue + vocab examples
  const unifiedSents = buildUnifiedSentPool(lessonData);
  const extSentences = unifiedSents.length > 0 ? unifiedSents : sentences;
  // R2 & R3 speak pool includes phrases and all sentence types
  const extPool = buildSpeakPool([...allWords], [...sentences, ...gramSentences, ...idiomItems], hskLevel);

  // The slots that once held "listen to the question, then answer"
  const respondOrFallback = (i) => makeSpeakRepeat(p(extPool, i));

  const rounds = [
    // R1: stages 1-2 = new words only; stages 3-5 = new words + phrases + sentences
    buildLearnRound(newWords, allWords, sentences, gramSentences, gramPoints, pool, L),
    // R2 & R3: all words (new + phrases) + vocab examples + grammar + key sentences
    buildPracticeRound(allWords, extSentences, extPool, respondOrFallback, L),
    buildMasteryRound(allWords, extSentences, extPool, respondOrFallback, L),
  ];

  // Practice stages have no pinyin questions — those belong to the Pinyin
  // course. The lesson quiz keeps its own (generateQuizRound).

  // Inject mini_exercises across ALL 5 stages of each round (up to 2 per stage).
  // Distributing evenly ensures the full pool is covered rather than stacking on S1/S3 only.
  const miniPool = buildMiniExercisePool(lessonData);
  if (miniPool.length > 0) {
    let mIdx = 0;
    for (const round of rounds) {
      for (let stageIdx = 0; stageIdx < 5; stageIdx++) {
        for (let k = 0; k < 2 && mIdx < miniPool.length; k++) {
          round[stageIdx].push(miniPool[mIdx++]);
        }
      }
    }
  }

  // The lesson's written practice questions (listen & choose, English → fill
  // the blank, say the pictured word), shared across Stages 2–5 of each round.
  rounds.forEach((round, r) => {
    buildLessonQuestions(lessonData, r).forEach((ex, i) => round[1 + (i % 4)].push(ex));
  });

  // Ensure no exercise appears more than twice within any single stage.
  for (const round of rounds) {
    for (let i = 0; i < round.length; i++) {
      round[i] = capRepeats(round[i]);
    }
  }

  return rounds;
}

// Backward-compat alias
export function generateStages(lessonData) {
  return generateRounds(lessonData)[0];
}
