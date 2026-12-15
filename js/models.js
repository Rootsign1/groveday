(function () {
  const Grove = (window.Grove = window.Grove || {});

  const WEEKDAYS_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  function pad2(n) {
    return n < 10 ? '0' + n : '' + n;
  }

  function toDateStr(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function parseDateStr(str) {
    const parts = str.split('-').map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0, 0);
  }

  function todayStr() {
    return toDateStr(new Date());
  }

  function shiftDate(dateStr, deltaDays) {
    const d = parseDateStr(dateStr);
    d.setDate(d.getDate() + deltaDays);
    return toDateStr(d);
  }

  function formatChineseDate(dateStr) {
    const d = parseDateStr(dateStr);
    return `${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAYS_CN[d.getDay()]}`;
  }

  function formatFullChineseDate(dateStr) {
    const d = parseDateStr(dateStr);
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAYS_CN[d.getDay()]}`;
  }

  function getMonthKey(dateStr) {
    return dateStr.slice(0, 7);
  }

  function formatMonthCN(monthKey) {
    const [y, m] = monthKey.split('-').map(Number);
    return `${y}年${m}月`;
  }

  function hashString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) / 4294967295;
  }

  function uuid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  const SPECIES_CATALOG = {
    ginkgo: {
      id: 'ginkgo',
      name: '银杏',
      subtitle: '沉静书香',
      badgeColor: '#e0ad38',
      softBg: '#fdf4dc',
      trunk: '#7c5d46',
      canopyMain: '#ebb844',
      canopyLight: '#f7d577',
      canopyDark: '#c78c24',
      particle: '#f9db78'
    },
    pine: {
      id: 'pine',
      name: '苍松',
      subtitle: '轻盈有氧',
      badgeColor: '#427c55',
      softBg: '#e5f2e8',
      trunk: '#6c4f3b',
      canopyMain: '#478259',
      canopyLight: '#6ca679',
      canopyDark: '#2f5e3f',
      particle: '#8cc495'
    },
    oak: {
      id: 'oak',
      name: '橡树',
      subtitle: '坚实力量',
      badgeColor: '#57874b',
      softBg: '#e9f3e2',
      trunk: '#6e4e35',
      canopyMain: '#5d9150',
      canopyLight: '#85b872',
      canopyDark: '#3f6b36',
      particle: '#a0cc8a'
    },
    maple: {
      id: 'maple',
      name: '红枫',
      subtitle: '热烈活力',
      badgeColor: '#cf5d47',
      softBg: '#fbeae6',
      trunk: '#6a4a3f',
      canopyMain: '#d9634c',
      canopyLight: '#f08a6c',
      canopyDark: '#a64130',
      particle: '#f49976'
    },
    sakura: {
      id: 'sakura',
      name: '樱花',
      subtitle: '好梦安眠',
      badgeColor: '#df8fa1',
      softBg: '#fdf0f3',
      trunk: '#6f514b',
      canopyMain: '#f2b5c3',
      canopyLight: '#fbd6df',
      canopyDark: '#d48699',
      particle: '#fce0e7'
    },
    bamboo: {
      id: 'bamboo',
      name: '翠竹',
      subtitle: '平和清风',
      badgeColor: '#4c9979',
      softBg: '#e4f4ed',
      trunk: '#529c76',
      canopyMain: '#63b289',
      canopyLight: '#8fd1ac',
      canopyDark: '#3b7a5b',
      particle: '#e8f59d'
    },
    cedar: {
      id: 'cedar',
      name: '雪松',
      subtitle: '澄澈自律',
      badgeColor: '#4d7f89',
      softBg: '#e6f1f3',
      trunk: '#655043',
      canopyMain: '#548994',
      canopyLight: '#7db0b9',
      canopyDark: '#37636d',
      particle: '#b7dce2'
    },
    orange: {
      id: 'orange',
      name: '暖橘',
      subtitle: '丰盈日常',
      badgeColor: '#e08934',
      softBg: '#fdf1e3',
      trunk: '#75563e',
      canopyMain: '#5e9652',
      canopyLight: '#81b971',
      canopyDark: '#3f6e38',
      fruit: '#f29530',
      particle: '#f8be68'
    }
  };

  const DEFAULT_HABITS = [
    {
      id: 'reading',
      name: '阅读',
      question: '今天看书达到 20 分钟或以上了吗？',
      metricType: 'duration',
      unit: '分钟',
      threshold: 20,
      minVal: 5,
      maxVal: 180,
      step: 5,
      presets: [20, 30, 45, 60, 90],
      species: 'ginkgo',
      subTags: null,
      ratingLabels: null,
      notePlaceholder: '记下读的书名，或一句触动你的句子…',
      archived: false,
      order: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z'
    },
    {
      id: 'exercise',
      name: '运动',
      question: '今天运动达到 20 分钟或以上了吗？',
      metricType: 'duration',
      unit: '分钟',
      threshold: 20,
      minVal: 5,
      maxVal: 180,
      step: 5,
      presets: [20, 30, 45, 60, 90],
      species: 'pine',
      subTags: [
        { id: 'cardio', label: '有氧', species: 'pine' },
        { id: 'strength', label: '无氧', species: 'oak' },
        { id: 'mixed', label: '混合', species: 'maple' }
      ],
      ratingLabels: null,
      notePlaceholder: '记下今天的运动项目、配速或身体感受…',
      archived: false,
      order: 2,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z'
    },
    {
      id: 'sleep',
      name: '睡眠',
      question: '昨晚睡够 8 小时了吗？',
      metricType: 'duration',
      unit: '小时',
      threshold: 8,
      minVal: 4,
      maxVal: 11,
      step: 0.5,
      presets: [7, 7.5, 8, 8.5, 9],
      species: 'sakura',
      subTags: null,
      ratingLabels: null,
      notePlaceholder: '昨晚睡得安稳吗？早起精神如何？',
      archived: false,
      order: 3,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z'
    },
    {
      id: 'mindset',
      name: '平和的心态',
      question: '今天内心保持平和了吗？',
      metricType: 'rating',
      unit: '档',
      threshold: 3,
      minVal: 1,
      maxVal: 5,
      step: 1,
      presets: [1, 2, 3, 4, 5],
      species: 'bamboo',
      subTags: null,
      ratingLabels: ['略有起伏', '慢慢平复', '总体平和', '从容安宁', '澄明如水'],
      notePlaceholder: '有感而发：是什么让你感到平静，或今天有什么新领悟？',
      archived: false,
      order: 4,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z'
    }
  ];

  const DEFAULT_SETTINGS = {
    appName: '森屿',
    timeAtmosphere: 'auto', // 'auto' | 'dawn' | 'day' | 'dusk' | 'night'
    soundEnabled: true,
    isDemoLoaded: false
  };

  function resolveEffectiveSpecies(habit, subTagId) {
    if (habit && Array.isArray(habit.subTags) && subTagId) {
      const found = habit.subTags.find((t) => t.id === subTagId);
      if (found && found.species && SPECIES_CATALOG[found.species]) {
        return found.species;
      }
    }
    return (habit && SPECIES_CATALOG[habit.species]) ? habit.species : 'oak';
  }

  function computeGrowthLevel(habit, status, value) {
    if (status === 'sprout') return 0;
    const metricType = habit ? habit.metricType : 'duration';
    const threshold = Math.max(Number(habit && habit.threshold) || 1, 0.5);
    const val = Number(value) || threshold;

    if (metricType === 'boolean') {
      return 1.38;
    }

    if (metricType === 'rating') {
      const clamped = Math.max(threshold, Math.min(5, val));
      const span = Math.max(5 - threshold, 1);
      const t = (clamped - threshold) / span;
      return +(1.12 + t * 0.96).toFixed(2);
    }

    // Duration-based habits
    if (habit && habit.unit === '小时') {
      // Healthy sleep optimum around 8 ~ 9.5 hours
      const over = Math.max(0, val - threshold);
      if (val <= threshold + 1.5) {
        return +(1.22 + (over / 1.5) * 0.78).toFixed(2);
      }
      // Gentle taper if > 9.5h
      const extra = Math.min(2, val - (threshold + 1.5));
      return +(2.0 - extra * 0.16).toFixed(2);
    }

    // Minute-based habits (reading, exercise, custom duration)
    const ratio = Math.max(1, val / threshold);
    // Smooth logarithmic growth: 1x -> 1.0, 1.5x -> 1.3, 2.25x -> 1.62, 3x -> 1.85, 5x+ -> 2.25
    const level = 1.0 + Math.log(ratio) * 0.77;
    return +Math.min(2.3, Math.max(1.0, level)).toFixed(2);
  }

  function getGrowthTierLabel(status, growthLevel) {
    if (status === 'sprout' || growthLevel <= 0) return '破土嫩芽';
    if (growthLevel < 1.25) return '清秀初成';
    if (growthLevel < 1.58) return '枝繁叶茂';
    if (growthLevel < 1.9) return '苍翠茁壮';
    return '参天芳华';
  }

  function formatEntryMetric(entry, habit) {
    const h = habit || {
      metricType: entry.unitSnapshot === '档' ? 'rating' : (entry.unitSnapshot ? 'duration' : 'boolean'),
      unit: entry.unitSnapshot || '',
      ratingLabels: ['略有起伏', '慢慢平复', '总体平和', '从容安宁', '澄明如水'],
      subTags: [
        { id: 'cardio', label: '有氧' },
        { id: 'strength', label: '无氧' },
        { id: 'mixed', label: '混合' }
      ]
    };

    if (h.metricType === 'boolean') {
      return entry.status === 'sprout' ? '稍作尝试' : '已达标完成';
    }
    if (h.metricType === 'rating') {
      const idx = Math.max(0, Math.min(4, Math.round(entry.value) - 1));
      const label = (h.ratingLabels && h.ratingLabels[idx]) || `${entry.value} 档`;
      return `${entry.value}/5 · ${label}`;
    }
    let text = `${entry.value} ${h.unit || entry.unitSnapshot || ''}`.trim();
    if (entry.subTag && h.subTags) {
      const st = h.subTags.find((s) => s.id === entry.subTag);
      if (st) text = `${st.label} · ${text}`;
    }
    return text;
  }

  function createEntry({ date, habit, status, value, subTag, note }) {
    const now = new Date().toISOString();
    const id = `${date}__${habit.id}`;
    const species = resolveEffectiveSpecies(habit, subTag);
    const growthLevel = computeGrowthLevel(habit, status, value);
    return {
      id,
      date,
      habitId: habit.id,
      status, // 'completed' | 'sprout'
      value: Number(value),
      subTag: subTag || null,
      note: (note || '').trim(),
      speciesSnapshot: species,
      habitNameSnapshot: habit.name,
      unitSnapshot: habit.unit || '',
      thresholdSnapshot: habit.threshold,
      growthLevel,
      seed: hashString(id + ':' + species),
      createdAt: now,
      updatedAt: now
    };
  }

  function generateSampleEntries(habits) {
    const byId = {};
    habits.forEach((h) => { byId[h.id] = h; });
    const reading = byId.reading || DEFAULT_HABITS[0];
    const exercise = byId.exercise || DEFAULT_HABITS[1];
    const sleep = byId.sleep || DEFAULT_HABITS[2];
    const mindset = byId.mindset || DEFAULT_HABITS[3];

    const today = todayStr();
    const plan = [
      { d: -13, items: [
        { h: reading, status: 'completed', value: 25, note: '翻开《瓦尔登湖》，决定给每天留出一段不被打扰的安静时间。' },
        { h: exercise, status: 'completed', value: 25, subTag: 'cardio', note: '' },
        { h: sleep, status: 'completed', value: 8, note: '' },
        { h: mindset, status: 'completed', value: 4, note: '' }
      ]},
      { d: -12, items: [
        { h: reading, status: 'completed', value: 40, note: '' },
        { h: sleep, status: 'sprout', value: 6.5, note: '睡前多刷了会手机，明天早点放下屏幕。' },
        { h: mindset, status: 'completed', value: 3, note: '' }
      ]},
      { d: -11, items: [
        { h: reading, status: 'completed', value: 30, note: '' },
        { h: exercise, status: 'completed', value: 45, subTag: 'strength', note: '完成全身核心与哑铃训练，流完汗整个人都松弛下来。' },
        { h: sleep, status: 'completed', value: 8.5, note: '' },
        { h: mindset, status: 'completed', value: 4, note: '' }
      ]},
      { d: -10, items: [
        { h: reading, status: 'sprout', value: 10, note: '' },
        { h: exercise, status: 'completed', value: 30, subTag: 'cardio', note: '' },
        { h: sleep, status: 'completed', value: 8, note: '' },
        { h: mindset, status: 'sprout', value: 2, note: '下午工作节奏有点急，深呼吸了十分钟，提醒自己不必事事完美。' }
      ]},
      { d: -9, items: [
        { h: reading, status: 'completed', value: 55, note: '' },
        { h: exercise, status: 'completed', value: 50, subTag: 'mixed', note: '' },
        { h: sleep, status: 'completed', value: 8.5, note: '' },
        { h: mindset, status: 'completed', value: 5, note: '晚饭后散步看见柔和晚霞，原来平静并不遥远，就在当下这一步。' }
      ]},
      { d: -8, items: [
        { h: reading, status: 'completed', value: 20, note: '' },
        { h: sleep, status: 'completed', value: 8, note: '' },
        { h: mindset, status: 'completed', value: 4, note: '' }
      ]},
      { d: -7, items: [
        { h: reading, status: 'completed', value: 75, note: '周末午后泡了一壶茶，一口气读完三章，金黄银杏一定会很高吧。' },
        { h: exercise, status: 'completed', value: 60, subTag: 'cardio', note: '' },
        { h: sleep, status: 'completed', value: 9, note: '' },
        { h: mindset, status: 'completed', value: 5, note: '' }
      ]},
      { d: -6, items: [
        { h: reading, status: 'completed', value: 30, note: '' },
        { h: exercise, status: 'completed', value: 35, subTag: 'strength', note: '' },
        { h: sleep, status: 'completed', value: 8, note: '' },
        { h: mindset, status: 'completed', value: 4, note: '' }
      ]},
      { d: -5, items: [
        { h: reading, status: 'completed', value: 45, note: '' },
        { h: exercise, status: 'sprout', value: 12, note: '' },
        { h: sleep, status: 'completed', value: 8, note: '' },
        { h: mindset, status: 'completed', value: 3, note: '' }
      ]},
      { d: -4, items: [
        { h: reading, status: 'completed', value: 25, note: '' },
        { h: exercise, status: 'completed', value: 40, subTag: 'mixed', note: '慢跑加拉伸，膝盖和肩膀都很轻快。' },
        { h: sleep, status: 'completed', value: 8.5, note: '' },
        { h: mindset, status: 'completed', value: 4, note: '' }
      ]},
      { d: -3, items: [
        { h: reading, status: 'completed', value: 60, note: '' },
        { h: exercise, status: 'completed', value: 30, subTag: 'cardio', note: '' },
        { h: sleep, status: 'completed', value: 8, note: '' },
        { h: mindset, status: 'completed', value: 5, note: '睡前没有焦虑明天的待办，把思绪轻轻放下，内心像湖面一样清亮。' }
      ]},
      { d: -2, items: [
        { h: reading, status: 'completed', value: 35, note: '' },
        { h: exercise, status: 'completed', value: 50, subTag: 'strength', note: '' },
        { h: sleep, status: 'completed', value: 8, note: '' },
        { h: mindset, status: 'completed', value: 4, note: '' }
      ]},
      { d: -1, items: [
        { h: reading, status: 'completed', value: 50, note: '读到一句很喜欢的话：种一棵树最好的时间是十年前，其次是现在。' },
        { h: exercise, status: 'completed', value: 35, subTag: 'cardio', note: '' },
        { h: sleep, status: 'completed', value: 8.5, note: '' },
        { h: mindset, status: 'completed', value: 5, note: '' }
      ]}
    ];

    const results = [];
    plan.forEach((day) => {
      const date = shiftDate(today, day.d);
      day.items.forEach((it) => {
        results.push(createEntry({
          date,
          habit: it.h,
          status: it.status,
          value: it.value,
          subTag: it.subTag || null,
          note: it.note || ''
        }));
      });
    });
    return results;
  }

  function resolveAtmosphere(pref) {
    if (pref && pref !== 'auto') return pref;
    const h = new Date().getHours();
    if (h >= 5 && h < 8) return 'dawn';
    if (h >= 8 && h < 17) return 'day';
    if (h >= 17 && h < 20) return 'dusk';
    return 'night';
  }

  Grove.Models = {
    SPECIES_CATALOG,
    DEFAULT_HABITS,
    DEFAULT_SETTINGS,
    todayStr,
    toDateStr,
    parseDateStr,
    shiftDate,
    formatChineseDate,
    formatFullChineseDate,
    getMonthKey,
    formatMonthCN,
    hashString,
    uuid,
    resolveEffectiveSpecies,
    computeGrowthLevel,
    getGrowthTierLabel,
    formatEntryMetric,
    createEntry,
    generateSampleEntries,
    resolveAtmosphere
  };
})();
