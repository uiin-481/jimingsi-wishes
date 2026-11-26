(function (global) {
  'use strict';

  const STORAGE_KEY = 'jimingsi_site_data_v2';
  const LEGACY_STORAGE_KEY = 'jimingsi_site_data_v1';
  const WISHES_KEY = 'jimingsi_user_wishes_v1';
  const FORTUNE_KEY = 'jimingsi_daily_fortune_v1';

  // 默认拍立得留白框插画（可在编辑器中直接替换为你们的专属合照）
  const DEFAULT_POLAROID_SVG =
    'data:image/svg+xml;charset=utf-8,' +
    encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#2c0707"/>
      <stop offset="55%" stop-color="#611210"/>
      <stop offset="100%" stop-color="#962319"/>
    </linearGradient>
    <radialGradient id="moon" cx="50%" cy="40%" r="45%">
      <stop offset="0%" stop-color="#fff4d2" stop-opacity="0.95"/>
      <stop offset="55%" stop-color="#f0c975" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="#f0c975" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#fae1a6"/>
      <stop offset="100%" stop-color="#c9933c"/>
    </linearGradient>
  </defs>
  <rect width="640" height="420" fill="url(#sky)"/>
  <circle cx="485" cy="115" r="95" fill="url(#moon)"/>
  <circle cx="485" cy="115" r="34" fill="#fff4d5" opacity="0.92"/>
  <g fill="#f7d58b" opacity="0.55">
    <circle cx="110" cy="72" r="2.2"/><circle cx="185" cy="48" r="1.6"/>
    <circle cx="265" cy="92" r="2.5"/><circle cx="560" cy="70" r="1.8"/>
    <circle cx="95" cy="165" r="1.8"/><circle cx="385" cy="60" r="1.5"/>
    <circle cx="545" cy="215" r="2.2"/><circle cx="145" cy="240" r="1.7"/>
  </g>
  <!-- 远山与黄墙黛瓦剪影 -->
  <path d="M0 365 Q160 320 330 350 T640 335 L640 420 L0 420 Z" fill="#1b0505" opacity="0.85"/>
  <path d="M0 390 Q240 355 460 385 T640 375 L640 420 L0 420 Z" fill="#120303"/>
  <!-- 七层药师塔剪影 -->
  <g transform="translate(320, 44)" fill="none" stroke="url(#gold)" stroke-width="2">
    <line x1="0" y1="0" x2="0" y2="34" stroke-width="2.5"/>
    <circle cx="0" cy="12" r="4" fill="#fae1a6"/>
    <path d="M-24 44 Q0 34 24 44 L-24 44 Z" fill="#3a0a09"/>
    <path d="M-32 74 Q0 62 32 74 L-32 74 Z" fill="#3a0a09"/>
    <path d="M-40 106 Q0 92 40 106 L-40 106 Z" fill="#3a0a09"/>
    <path d="M-48 140 Q0 124 48 140 L-48 140 Z" fill="#3a0a09"/>
    <path d="M-56 176 Q0 158 56 176 L-56 176 Z" fill="#3a0a09"/>
    <path d="M-64 214 Q0 194 64 214 L-64 214 Z" fill="#3a0a09"/>
    <path d="M-74 254 Q0 232 74 254 L-74 254 Z" fill="#3a0a09"/>
    <rect x="-13" y="44" width="26" height="22" fill="#4f0f0d"/>
    <rect x="-17" y="74" width="34" height="24" fill="#4f0f0d"/>
    <rect x="-21" y="106" width="42" height="26" fill="#4f0f0d"/>
    <rect x="-25" y="140" width="50" height="28" fill="#4f0f0d"/>
    <rect x="-29" y="176" width="58" height="30" fill="#4f0f0d"/>
    <rect x="-33" y="214" width="66" height="32" fill="#4f0f0d"/>
    <rect x="-38" y="254" width="76" height="36" fill="#4f0f0d"/>
    <!-- 塔窗暖灯 -->
    <g fill="#ffdf8e" stroke="none">
      <rect x="-4" y="50" width="8" height="10" rx="2"/>
      <rect x="-5" y="80" width="10" height="12" rx="2"/>
      <rect x="-5" y="113" width="10" height="13" rx="2"/>
      <rect x="-6" y="147" width="12" height="14" rx="2"/>
      <rect x="-6" y="183" width="12" height="15" rx="2"/>
      <rect x="-7" y="222" width="14" height="16" rx="2"/>
      <rect x="-8" y="263" width="16" height="18" rx="2"/>
    </g>
  </g>
  <!-- 漫天夜樱花瓣与心灯 -->
  <g fill="#f8c8cf" opacity="0.82">
    <ellipse cx="145" cy="140" rx="5" ry="3" transform="rotate(-25 145 140)"/>
    <ellipse cx="185" cy="210" rx="4.5" ry="2.6" transform="rotate(20 185 210)"/>
    <ellipse cx="445" cy="185" rx="5" ry="2.8" transform="rotate(-15 445 185)"/>
    <ellipse cx="515" cy="255" rx="4.2" ry="2.4" transform="rotate(35 515 255)"/>
    <ellipse cx="220" cy="300" rx="4" ry="2.2" transform="rotate(-35 220 300)"/>
  </g>
  <g fill="#ffe194" opacity="0.9">
    <rect x="116" y="225" width="14" height="18" rx="3"/>
    <rect x="520" y="160" width="12" height="16" rx="3"/>
    <rect x="200" y="102" width="10" height="14" rx="2.5"/>
  </g>
  <text x="320" y="395" text-anchor="middle" fill="#f3d696" font-size="14" letter-spacing="4" opacity="0.88">点击右侧「替换合照」放入这次相聚的纪念留影</text>
</svg>`);

/* __JIMING_DEFAULT_DATA_START__ */
  const DEFAULT_DATA = {
    publishedAt: 1795137200000,
    meta: {
      pageTitle: '03 雞鳴寺 · 愿有回响 | 心燈長明',
      topBrand: '03 雞鳴寺 · 心燈長明',
      title: '愿有回响',
      enTitle: 'WISHES & ECHOES',
      subtitle: '和光同尘',
      plaqueText: '鷄鳴香海',
      location: '❖ JIMINGSI, NANJING ❖',
      coords: '32°03′40″N · 118°47′43″E',
      wishCode: '愿笺其叁',
      signature: '－丙午年·〢〇〢一 芝年－',
      tapHint: '轻触风铃 · 或摇晃手机叩响许愿',
      recipientName: '远道而来的你',
      senderName: 'Uiin'
    },
    photoFrame: {
      src: '',
      fallbackSvg: DEFAULT_POLAROID_SVG,
      caption: '谢谢你远道而来赴这场相聚，愿鸡鸣寺的风替你带去岁岁安康。',
      dateLabel: '丙午年 · 南京鸡鸣寺'
    },
    pagodaTiers: [
      {
        tier: 1,
        name: '初层 · 平安灯',
        tag: '第一重愿 · 岁岁安康',
        poem: '山门烟雨静，檐角铜铃清。',
        message: '愿远道而来的你，往后三餐四季皆康健；无论晴雨奔波，归途总有温暖灯火相候。'
      },
      {
        tier: 2,
        name: '二层 · 顺遂灯',
        tag: '第二重愿 · 诸事皆宜',
        poem: '长风破晓雾，万事尽从容。',
        message: '愿所有悬而未决的小烦恼都能迎刃而解，所有认真付出都能收获恰如其分的回响。'
      },
      {
        tier: 3,
        name: '三层 · 自由灯',
        tag: '第三重愿 · 自在如风',
        poem: '心随云舒卷，步履生清欢。',
        message: '愿你永远保留说走就走的勇气和松弛感，喜欢的事不必等，想去的地方都能抵达。'
      },
      {
        tier: 4,
        name: '四层 · 逢春灯',
        tag: '第四重愿 · 樱花常盛',
        poem: '鸡鸣春色早，枝头岁岁红。',
        message: '愿你的生活像春日鸡鸣寺路口的樱花一样明媚，总有不期而遇的好风景和温柔的人。'
      },
      {
        tier: 5,
        name: '五层 · 和光灯',
        tag: '第五重愿 · 和光同尘',
        poem: '和光而不耀，同尘亦自在。',
        message: '不必事事强求完美，允许自己偶尔歇脚发呆。你原本的样子，就已经足够闪闪发光。'
      },
      {
        tier: 6,
        name: '六层 · 常伴灯',
        tag: '第六重愿 · 岁岁相逢',
        poem: '人间多聚散，故人总相逢。',
        message: '谢谢你愿意奔赴这一场相聚。愿我们以后还有无数个秋天可以走梧桐大道，无数个晴天并肩看玄武湖，岁岁常相见。'
      },
      {
        tier: 7,
        name: '七层 · 心灯长明',
        tag: '塔顶圆满 · 愿有回响',
        poem: '七重宝塔明，万愿皆成真。',
        message: '第七盏灯留给你的三张愿笺。此刻起，药师塔心灯长明，愿远道而来的你所求皆如愿，所行化坦途。'
      }
    ],
    wishSlips: [
      {
        id: 1,
        title: '愿笺其壹 · 致前路',
        prompt: '写下接下来最想实现的一个小目标或心愿',
        placeholder: '比如：去想去的海边看日出、顺顺利利拿到想要的结果…',
        quickTags: ['事事顺遂', '暴富且快乐', '去见想见的人', '保持好睡眠'],
        echoTitle: '回响其壹 · 必有回音',
        echoContent: '不管你写下的是宏大远方还是微小日常，我都会在远处替你加油鼓掌。只要是你认准的事，一定都能慢慢实现！',
        echoQuote: '“念念不忘，风铃会替你告诉春天。”'
      },
      {
        id: 2,
        title: '愿笺其贰 · 致自己',
        prompt: '想对接下来奔赴山海的自己，说一句怎样的祝福？',
        placeholder: '比如：永远热爱、不内耗、每天都开开心心…',
        quickTags: ['少内耗多开心', '永远热爱生活', '身体健康平安', '做自由的自己'],
        echoTitle: '回响其贰 · 和光同尘',
        echoContent: '希望往后的日子里，你可以理直气壮地偏爱自己、照顾好情绪。疲惫的时候随时找我聊聊，开心的时候更要记得分享给我！',
        echoQuote: '“你只管往前走，快乐和好运会追上你。”'
      },
      {
        id: 3,
        title: '愿笺其叁 · 致相逢',
        prompt: '最后一个愿望，留给下一次相聚要去哪里或一起做什么吧',
        placeholder: '比如：下次再一起逛南京、吃遍好吃的、一直做好朋友…',
        quickTags: ['岁岁常相见', '再聚南京城', '一起吃顿大餐', '解锁新旅行'],
        echoTitle: '回响其叁 · 心灯长明',
        echoContent: '从梧桐大道到玄武湖，再到今天的鸡鸣寺——这三块小小的纪念板，是给每一位愿意专程赴约的朋友的谢礼。谢谢你出现在我的这一岁里，愿你往后岁岁平安，万事胜意！',
        echoQuote: '“山海相逢，愿有回响，心灯长明。”'
      }
    ],
    dailyFortunes: [
      { number: '第壹签', rank: '上上签', title: '风铃清响', poem: '铜铃摇细雨，古寺纳清风。所思皆顺意，笑看花满城。', meaning: '今天是很适合把心放宽的一天。你之前悬着的小事，很快会朝好的方向转弯。', yi: '喝一杯喜欢的热饮、夸夸自己', ji: '过度纠结已经过去的事' },
      { number: '第贰签', rank: '大吉', title: '心灯初照', poem: '一灯能除暗，微光亦照心。莫愁前路远，处处逢知音。', meaning: '就算今天有一点累，也不要怀疑自己的节奏。属于你的光正在亮起来。', yi: '早点休息、听一首老歌', ji: '熬夜刷手机到太晚' },
      { number: '第叁签', rank: '上上签', title: '梧桐逢春', poem: '叶落归秋色，新芽待春风。人间好时节，恰好你逢春。', meaning: '好消息已经在路上了！适合迈出拖延了一阵子的小计划，会有意外之喜。', yi: '整理桌面、联系好朋友聊天', ji: '因为怕麻烦而放弃机会' },
      { number: '第肆签', rank: '大吉', title: '玄武波平', poem: '长湖收暮色，孤塔映星河。心静风自定，无事不可乐。', meaning: '今日宜慢下来。散步、看晚霞、或者单纯发会儿呆，能量会自动回满。', yi: '傍晚出门散步、拍一张天空', ji: '被别人的节奏打乱步调' },
      { number: '第伍签', rank: '上上签', title: '锦鲤入怀', poem: '香海浮瑞气，朱门报喜音。随心皆得手，处处是欢欣。', meaning: '今天运气站在你这边！无论是抽奖、抢票、还是想做决定，都可以大胆一点。', yi: '吃顿一直想吃的好吃的', ji: '对自己太抠门' },
      { number: '第陆签', rank: '大吉', title: '和光同尘', poem: '尘世虽喧闹，心中有桃源。一笑解千结，自在便是仙。', meaning: '遇到奇葩的人或事时，笑笑就翻篇吧，不值得消耗你宝贵的好心情。', yi: '戴上耳机隔绝喧嚣', ji: '为不值得的人内耗' },
      { number: '第柒签', rank: '上上签', title: '星光满袖', poem: '夜樱飞似雪，灯火满江南。抬头见明月，低头满袖香。', meaning: '近期在心里默默耕耘的努力，马上就要被人看见并得到肯定啦。', yi: '记录下今天的灵感或小确幸', ji: '妄自菲薄' },
      { number: '第捌签', rank: '大吉', title: '药师安康', poem: '古刹钟声远，松风入梦凉。三餐皆有味，四季保康强。', meaning: '身体是头等大事！今天一定要按时吃饭喝水，照顾好自己比什么都重要。', yi: '多喝温水、拉伸肩颈五分钟', ji: '空腹喝冰饮或忘记吃饭' },
      { number: '第玖签', rank: '上上签', title: '得偿所愿', poem: '千山寻好景，百转遇良缘。心之所向处，自有春风迎。', meaning: '你念叨了很久的那件事，正在悄悄向你奔赴。请再多给它一点点耐心。', yi: '穿一件让自己心情好的衣服', ji: '还没开始就先否定自己' },
      { number: '第拾签', rank: '大吉', title: '清风徐来', poem: '不问明日事，且听此时风。花开各有期，不必急匆匆。', meaning: '允许事情慢慢发生，允许自己慢慢成长。慢一点，反而更容易走得稳。', yi: '泡一杯茶、看几页喜欢的书', ji: '拿自己和别人做无谓比较' },
      { number: '第拾壹签', rank: '上上签', title: '喜乐无忧', poem: '朱砂写新愿，金印落纸香。烦忧随烟散，余生尽欢康。', meaning: '今天有隐藏的小确幸触发！可能会收到朋友的消息、一份礼物或一个好消息。', yi: '主动给想念的朋友发个表情包', ji: '憋着不开心的情绪不说' },
      { number: '第拾贰签', rank: '大吉', title: '长明不熄', poem: '七层明灯暖，十里夜樱深。但愿人长久，岁岁共良辰。', meaning: '记住，无论什么时候碰一碰这块鸡鸣寺纪念板，都有一份祝福在这里为你亮着灯。', yi: '微笑一下，迎接今天的好运', ji: '忘记自己是很棒的人' },
      { number: '第拾叁签', rank: '上上签', title: '金陵夜色', poem: '紫峰收远岫，古寺听钟声。此城风月好，处处记曾经。', meaning: '怀旧的记忆会带来温暖的力量，今天适合翻翻老照片，回忆一下快乐的瞬间。', yi: '听一首有回忆的歌', ji: '沉溺于遗憾里走不出来' },
      { number: '第拾肆签', rank: '大吉', title: '万事胜意', poem: '墨落愿笺上，印成金缕章。不必求百全，胜意即安康。', meaning: '不求事事百分百如预期，但求结果常常比想象中还要好一点点——万事胜意！', yi: '允许计划有一点小惊喜的变化', ji: '钻牛角尖' },
      { number: '第拾伍签', rank: '上上签', title: '财喜双临', poem: '金风吹小院，玉露润兰芝。钱包鼓鼓日，开心无尽时。', meaning: '财运与口福双双在线的一天！可能会有意想不到的省钱小惊喜或美食局。', yi: '给自己买一束小花或一份甜品', ji: '饥肠辘辘还硬扛' },
      { number: '第拾陆签', rank: '上上签', title: '百无禁忌', poem: '既敲青铜铃，便得天地宽。今日诸事吉，百无禁忌安。', meaning: '特级彩蛋签！今天诸事皆宜、百无禁忌，想做什么就放心大胆去做吧！', yi: '把今天当成迷你小节日来过', ji: '扫兴' }
    ],
    audio: {
      bgmSrc: 'assets/media/bgm.m4a',
      bgmTitle: 'Rain - Differences',
      bgmEnabled: true,
      bgmVolume: 0.36,
      sfxEnabled: true,
      zenNoiseDefault: false
    },
    model: {
      glbSrc: 'assets/models/jiming-temple.glb',
      customName: '鸡鸣寺微缩庭院 (2.22MB 极速版)'
    }
  };
  /* __JIMING_DEFAULT_DATA_END__ */

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function mergeObjects(base, override) {
    if (!override || typeof override !== 'object') return deepClone(base);
    if (Array.isArray(base)) {
      return Array.isArray(override) ? deepClone(override) : deepClone(base);
    }
    const out = {};
    const keys = new Set([...Object.keys(base), ...Object.keys(override)]);
    keys.forEach((k) => {
      if (override[k] === undefined) {
        out[k] = deepClone(base[k]);
      } else if (base[k] && typeof base[k] === 'object' && !Array.isArray(base[k]) && typeof override[k] === 'object' && !Array.isArray(override[k])) {
        out[k] = mergeObjects(base[k], override[k]);
      } else {
        out[k] = deepClone(override[k]);
      }
    });
    return out;
  }

  function normalizeLoadedAudioSrc(data) {
    if (data && data.audio && data.audio.bgmSrc === 'assets/media/bgm.ogg') {
      data.audio.bgmSrc = 'assets/media/bgm.m4a';
    }
    return data;
  }

  function loadJimingSiteData() {
    const base = deepClone(DEFAULT_DATA);
    try {
      if (!global.localStorage) return base;
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        // 仅当本地草稿版本 >= 默认发布版本时应用，避免旧缓存覆盖最新导出的打包网站
        const savedTs = Number((saved && saved.publishedAt) || 0);
        if (savedTs && savedTs < Number(base.publishedAt || 0)) {
          return base;
        }
        return normalizeLoadedAudioSrc(mergeObjects(base, saved));
      }

      // 升级缓存版本时保留旧草稿中已上传的自定义合照/音乐/模型，同时启用新版通用文案
      const legacyRaw = global.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacyRaw) {
        const legacy = JSON.parse(legacyRaw);
        if (legacy && typeof legacy === 'object') {
          if (legacy.photoFrame && legacy.photoFrame.src) {
            base.photoFrame.src = legacy.photoFrame.src;
          }
          if (legacy.audio && /^data:/i.test(String(legacy.audio.bgmSrc || ''))) {
            base.audio.bgmSrc = legacy.audio.bgmSrc;
            if (legacy.audio.bgmTitle) base.audio.bgmTitle = legacy.audio.bgmTitle;
          }
          if (legacy.model && /^data:/i.test(String(legacy.model.glbSrc || ''))) {
            base.model.glbSrc = legacy.model.glbSrc;
            if (legacy.model.customName) base.model.customName = legacy.model.customName;
          }
        }
      }
      return base;
    } catch (_) {
      return base;
    }
  }

  function saveJimingSiteData(data) {
    const next = mergeObjects(DEFAULT_DATA, data);
    next.publishedAt = Math.max(Number(DEFAULT_DATA.publishedAt || 0), Date.now());
    try {
      if (global.localStorage) {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      }
      return { ok: true, data: next };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err), data: next };
    }
  }

  function resetJimingSiteData() {
    try {
      if (global.localStorage) {
        global.localStorage.removeItem(STORAGE_KEY);
        global.localStorage.removeItem(LEGACY_STORAGE_KEY);
      }
    } catch (_) {}
    return deepClone(DEFAULT_DATA);
  }

  function loadUserWishes() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(WISHES_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.slips)) return parsed;
    } catch (_) {}
    return null;
  }

  function saveUserWishes(record) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(WISHES_KEY, JSON.stringify(record));
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function clearUserWishes() {
    try {
      if (global.localStorage) global.localStorage.removeItem(WISHES_KEY);
    } catch (_) {}
  }

  function loadTodayFortune() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(FORTUNE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function saveTodayFortune(fortune) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(FORTUNE_KEY, JSON.stringify(fortune));
      }
    } catch (_) {}
  }

  global.JIMING_DEFAULT_DATA = DEFAULT_DATA;
  global.loadJimingSiteData = loadJimingSiteData;
  global.saveJimingSiteData = saveJimingSiteData;
  global.resetJimingSiteData = resetJimingSiteData;
  global.loadUserWishes = loadUserWishes;
  global.saveUserWishes = saveUserWishes;
  global.clearUserWishes = clearUserWishes;
  global.loadTodayFortune = loadTodayFortune;
  global.saveTodayFortune = saveTodayFortune;
})(window);
