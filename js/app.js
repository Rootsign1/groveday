(function () {
  const Grove = (window.Grove = window.Grove || {});

  const AppState = {
    habits: [],
    entries: [],
    settings: Object.assign({}, Grove.Models.DEFAULT_SETTINGS),
    selectedDate: Grove.Models.todayStr(),
    activeTab: 'today',
    expandedHabitId: null,
    draftByHabit: {}, // temporary form state while user adjusts slider/note
    selectedEntryId: null,
    strollMode: false,
    strollIndex: 0,
    calYear: new Date().getFullYear(),
    calMonth: new Date().getMonth(),
    trendMetric: 'reading'
  };

  let forestRenderer = null;
  let focusTimer = null;
  let toastTimer = null;

  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2800);
  }

  function escapeHTML(str) {
    return (str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getEntry(dateStr, habitId) {
    return AppState.entries.find((e) => e.date === dateStr && e.habitId === habitId) || null;
  }

  function applyAtmosphereUI() {
    const resolved = Grove.Models.resolveAtmosphere(AppState.settings.timeAtmosphere);
    document.body.setAttribute('data-atmosphere', resolved);
    if (forestRenderer) forestRenderer.setAtmosphere(resolved);

    document.querySelectorAll('.atm-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.atm === AppState.settings.timeAtmosphere);
    });
  }

  function updateSoundUI() {
    const btn = document.getElementById('btnSoundToggle');
    btn.classList.toggle('muted', !AppState.settings.soundEnabled);
    Grove.Audio.setEnabled(AppState.settings.soundEnabled);
  }

  function refreshMonthSelect() {
    const sel = document.getElementById('monthHighlightSelect');
    const prevVal = sel.value;
    const months = Array.from(new Set(AppState.entries.map((e) => Grove.Models.getMonthKey(e.date)))).sort().reverse();
    sel.innerHTML = '<option value="">全部月份</option>';
    months.forEach((m) => {
      const opt = document.createElement('option');
      opt.value = m;
      opt.textContent = Grove.Models.formatMonthCN(m);
      sel.appendChild(opt);
    });
    if (months.includes(prevVal)) sel.value = prevVal;
    else sel.value = '';
  }

  function refreshForestAndBadges(options) {
    const opts = options || {};
    forestRenderer.setData(AppState.entries, AppState.habits, opts);

    const summary = Grove.Stats.computeSummary(AppState.entries);
    document.getElementById('stageSummaryText').textContent =
      `${summary.totalTrees} 棵树 · ${summary.totalSprouts} 嫩芽 · ${summary.memoryCount} 木牌`;
    document.getElementById('memoryCountBadge').textContent = summary.memoryCount;

    const emptyBanner = document.getElementById('emptyForestBanner');
    emptyBanner.classList.toggle('hidden', AppState.entries.length > 0);

    refreshMonthSelect();

    if (AppState.strollMode) {
      updateStrollUI();
    }
  }

  // =============================
  // Tree Detail / Wooden Wish-Tag Card
  // =============================
  function openTreeDetailCard(node) {
    const card = document.getElementById('treeDetailCard');
    if (!node) {
      card.classList.add('hidden');
      AppState.selectedEntryId = null;
      return;
    }

    const entry = node.entry;
    AppState.selectedEntryId = entry.id;
    const habit = AppState.habits.find((h) => h.id === entry.habitId);
    const spec = Grove.Models.SPECIES_CATALOG[entry.speciesSnapshot] || Grove.Models.SPECIES_CATALOG.oak;
    const isSprout = entry.status === 'sprout';

    document.getElementById('detailSpeciesDot').style.background = isSprout ? '#7bc45f' : spec.badgeColor;
    document.getElementById('detailTitle').textContent = isSprout
      ? `${entry.habitNameSnapshot || (habit && habit.name) || '习惯'} · 小嫩芽`
      : `${entry.habitNameSnapshot || (habit && habit.name) || '习惯'} · ${spec.name}`;
    document.getElementById('detailDate').textContent = Grove.Models.formatFullChineseDate(entry.date);
    document.getElementById('detailMetricPill').textContent = Grove.Models.formatEntryMetric(entry, habit);
    document.getElementById('detailTierPill').textContent = Grove.Models.getGrowthTierLabel(entry.status, entry.growthLevel);

    const noteWrap = document.getElementById('detailNoteWrap');
    if (entry.note && entry.note.trim()) {
      noteWrap.classList.remove('hidden');
      document.getElementById('detailNoteText').textContent = entry.note;
      Grove.Audio.playWoodTag();
    } else {
      noteWrap.classList.add('hidden');
    }

    card.classList.remove('hidden');
  }

  // =============================
  // Memory Stroll Mode (时光漫步)
  // =============================
  function toggleStrollMode(forceState) {
    const memories = forestRenderer.layout.memoryNodes;
    const next = typeof forceState === 'boolean' ? forceState : !AppState.strollMode;

    if (next && !memories.length) {
      showToast('还没有祈愿木牌小记哦，打卡时写一句感想就会挂上木牌～');
      return;
    }

    AppState.strollMode = next;
    document.getElementById('btnStrollToggle').classList.toggle('active', next);
    document.getElementById('strollBar').classList.toggle('hidden', !next);

    if (next) {
      AppState.strollIndex = Math.max(0, memories.length - 1); // start from latest reflection
      focusCurrentStrollMemory();
    } else {
      forestRenderer.setStrollMode(false, null);
      openTreeDetailCard(null);
    }
  }

  function updateStrollUI() {
    const memories = forestRenderer.layout.memoryNodes;
    if (!memories.length) {
      toggleStrollMode(false);
      return;
    }
    if (AppState.strollIndex >= memories.length) AppState.strollIndex = memories.length - 1;
    if (AppState.strollIndex < 0) AppState.strollIndex = 0;
    document.getElementById('strollCounter').textContent = `${AppState.strollIndex + 1} / ${memories.length}`;
  }

  function focusCurrentStrollMemory() {
    const memories = forestRenderer.layout.memoryNodes;
    if (!memories.length) return;
    AppState.strollIndex = ((AppState.strollIndex % memories.length) + memories.length) % memories.length;
    const node = memories[AppState.strollIndex];
    forestRenderer.setStrollMode(true, node.id);
    openTreeDetailCard(node);
    updateStrollUI();
  }

  // =============================
  // Today Q&A Check-in Rendering
  // =============================
  function renderDateHeader() {
    const today = Grove.Models.todayStr();
    const isToday = AppState.selectedDate === today;
    const isYesterday = AppState.selectedDate === Grove.Models.shiftDate(today, -1);
    const prefix = isToday ? '今天 · ' : (isYesterday ? '昨天 · ' : '');

    document.getElementById('selectedDateLabel').textContent = prefix + Grove.Models.formatChineseDate(AppState.selectedDate);
    document.getElementById('datePickerInput').value = AppState.selectedDate;
    document.getElementById('backfillBanner').classList.toggle('hidden', isToday);

    const dayEntries = AppState.entries.filter((e) => e.date === AppState.selectedDate);
    const trees = dayEntries.filter((e) => e.status === 'completed').length;
    const sprouts = dayEntries.filter((e) => e.status === 'sprout').length;
    const notes = dayEntries.filter((e) => e.note && e.note.trim()).length;

    let sub = `${isToday ? '今日' : '当日'}已种下 ${trees} 棵大树`;
    if (sprouts > 0) sub += ` · ${sprouts} 棵嫩芽`;
    if (notes > 0) sub += ` · ${notes} 枚木牌`;
    if (trees === 0 && sprouts === 0) sub = isToday ? '新的一天，挑一件小事种下第一棵树吧' : '这一天还没有记录，随时可以补签';
    document.getElementById('dayProgressSub').textContent = sub;
  }

  function initDraft(habit, modeStatus) {
    const existing = getEntry(AppState.selectedDate, habit.id);
    if (existing) {
      return {
        status: modeStatus || existing.status,
        value: existing.value,
        subTag: existing.subTag || (habit.subTags ? habit.subTags[0].id : null),
        note: existing.note || ''
      };
    }

    let defaultVal = habit.threshold;
    if (modeStatus === 'sprout') {
      if (habit.metricType === 'rating') defaultVal = Math.max(1, habit.threshold - 1);
      else if (habit.metricType === 'duration') {
        defaultVal = habit.unit === '小时'
          ? Math.max(habit.minVal || 4, +(habit.threshold - 1.5).toFixed(1))
          : Math.max(habit.minVal || 5, Math.round(habit.threshold * 0.5 / (habit.step || 5)) * (habit.step || 5));
      } else {
        defaultVal = 0;
      }
    } else {
      if (habit.metricType === 'rating') defaultVal = Math.min(5, Math.max(habit.threshold, 4));
      else if (habit.metricType === 'boolean') defaultVal = 1;
    }

    return {
      status: modeStatus || 'completed',
      value: defaultVal,
      subTag: habit.subTags ? habit.subTags[0].id : null,
      note: ''
    };
  }

  function renderHabitCards() {
    renderDateHeader();
    const list = document.getElementById('habitCardsList');
    const activeHabits = AppState.habits.filter((h) => !h.archived);

    list.innerHTML = '';

    activeHabits.forEach((habit) => {
      const existing = getEntry(AppState.selectedDate, habit.id);
      const isExpanded = AppState.expandedHabitId === habit.id;
      const draft = isExpanded ? (AppState.draftByHabit[habit.id] || initDraft(habit)) : null;

      const effectiveSpeciesId = Grove.Models.resolveEffectiveSpecies(
        habit,
        (draft && draft.subTag) || (existing && existing.subTag)
      );
      const spec = Grove.Models.SPECIES_CATALOG[effectiveSpeciesId] || Grove.Models.SPECIES_CATALOG.oak;

      const card = document.createElement('article');
      card.className = 'habit-card' + (existing ? ` state-${existing.status}` : '');

      let bodyHtml = '';

      // Top header of habit card
      const headerHtml = `
        <div class="hc-top">
          <div class="hc-title-block">
            <div class="hc-species-badge" style="background:${spec.softBg};color:${spec.badgeColor}">
              ${spec.name.slice(0, 1)}
            </div>
            <div>
              <div class="hc-name-row">
                <span class="hc-name">${escapeHTML(habit.name)}</span>
                <span class="hc-species-name">${spec.name}</span>
              </div>
              <p class="hc-question">${escapeHTML(habit.question)}</p>
            </div>
          </div>
        </div>
      `;

      // If logged and not currently editing -> serene completed summary strip
      if (existing && !isExpanded) {
        const tierLabel = Grove.Models.getGrowthTierLabel(existing.status, existing.growthLevel);
        const metricText = Grove.Models.formatEntryMetric(existing, habit);
        const statusPrefix = existing.status === 'sprout' ? '🌱 已种下小嫩芽' : `🌳 ${tierLabel}`;
        const noteBlock = existing.note
          ? `<div class="hc-done-note"><span class="wood-tag-chip">祈愿木牌</span><span>${escapeHTML(existing.note)}</span></div>`
          : '';

        bodyHtml = `
          <div class="hc-done-strip">
            <div class="hc-done-main">
              <span class="hc-done-status">${statusPrefix} · ${escapeHTML(metricText)}</span>
              <div class="hc-done-actions">
                <button type="button" class="btn-ghost-sm act-locate" data-entry-id="${existing.id}">林中查看</button>
                <button type="button" class="btn-secondary-sm act-edit" data-habit-id="${habit.id}">修改</button>
              </div>
            </div>
            ${noteBlock}
          </div>
        `;
      } else {
        // Gentle Q&A choice bar
        const activeYes = isExpanded && draft.status === 'completed';
        const activeSprout = isExpanded && draft.status === 'sprout';

        bodyHtml = `
          <div class="hc-choices">
            <button type="button" class="choice-btn choice-yes ${activeYes ? 'active' : ''}" data-act="open-yes" data-habit-id="${habit.id}">做到了 ✓</button>
            <button type="button" class="choice-btn choice-sprout ${activeSprout ? 'active' : ''}" data-act="open-sprout" data-habit-id="${habit.id}">做了一点 🌱</button>
            ${existing
              ? `<button type="button" class="choice-btn choice-clear" data-act="remove-entry" data-habit-id="${habit.id}" title="移除当天记录">清空</button>`
              : `<button type="button" class="choice-btn choice-clear" data-act="skip-habit" data-habit-id="${habit.id}">暂未</button>`
            }
          </div>
        `;
      }

      // Expanded inline editor
      if (isExpanded && draft) {
        let controlHtml = '';

        // Exercise sub-tags (有氧 / 无氧 / 混合)
        if (Array.isArray(habit.subTags) && habit.subTags.length) {
          const pills = habit.subTags.map((st) => {
            const sp = Grove.Models.SPECIES_CATALOG[st.species] || spec;
            return `<button type="button" class="subtag-pill ${draft.subTag === st.id ? 'active' : ''}" data-subtag="${st.id}" data-habit-id="${habit.id}">${st.label}（${sp.name}）</button>`;
          }).join('');
          controlHtml += `
            <div>
              <span class="field-label">选择类型（不同类型会微调树种）</span>
              <div class="pill-group">${pills}</div>
            </div>
          `;
        }

        if (habit.metricType === 'duration') {
          const effectiveStatus = draft.value >= habit.threshold ? 'completed' : 'sprout';
          const gl = Grove.Models.computeGrowthLevel(habit, effectiveStatus, draft.value);
          const tier = Grove.Models.getGrowthTierLabel(effectiveStatus, gl);
          const presets = (habit.presets || [habit.threshold]).map((p) =>
            `<button type="button" class="preset-chip ${Number(draft.value) === Number(p) ? 'active' : ''}" data-preset="${p}" data-habit-id="${habit.id}">${p}${habit.unit}</button>`
          ).join('');

          controlHtml += `
            <div>
              <div class="slider-head">
                <span class="slider-val-big" id="valReadout_${habit.id}">${draft.value} ${habit.unit}</span>
                <span class="slider-tier-hint" id="tierReadout_${habit.id}">${effectiveStatus === 'sprout' ? '未满门槛 · 长出鼓励嫩芽' : '预计形态 · ' + tier}</span>
              </div>
              <input type="range" class="range-slider" data-slider="${habit.id}" min="${habit.minVal || 5}" max="${habit.maxVal || 180}" step="${habit.step || 5}" value="${draft.value}" />
              <div class="preset-row" style="margin-top:6px">${presets}</div>
            </div>
          `;
        } else if (habit.metricType === 'rating') {
          const labels = habit.ratingLabels || ['1档', '2档', '3档', '4档', '5档'];
          const pills = labels.map((lb, idx) => {
            const val = idx + 1;
            return `<button type="button" class="rating-pill ${Number(draft.value) === val ? 'active' : ''}" data-rating="${val}" data-habit-id="${habit.id}"><strong>${val}</strong><span>${lb}</span></button>`;
          }).join('');
          const effectiveStatus = draft.value >= habit.threshold ? 'completed' : 'sprout';
          controlHtml += `
            <div>
              <div class="slider-head" style="margin-bottom:6px">
                <span class="field-label" style="margin:0">此刻心境档位</span>
                <span class="slider-tier-hint">${effectiveStatus === 'sprout' ? '给今天一个温柔嫩芽' : '达标 · 拔节成翠竹'}</span>
              </div>
              <div class="rating-grid">${pills}</div>
            </div>
          `;
        }

        const effectiveIsSprout = habit.metricType === 'boolean'
          ? draft.status === 'sprout'
          : draft.value < habit.threshold;

        const saveLabel = existing
          ? '更新这棵树'
          : (effectiveIsSprout ? '种下这棵小嫩芽' : `种下这棵${spec.name}`);

        bodyHtml += `
          <div class="hc-editor">
            ${controlHtml}
            <div class="note-input-wrap">
              <label class="note-hint-label" for="noteField_${habit.id}">有感而发？写一句小记，将自动挂上枝头祈愿木牌（可选）</label>
              <textarea id="noteField_${habit.id}" class="input-textarea" data-note="${habit.id}" rows="2" maxlength="260" placeholder="${escapeHTML(habit.notePlaceholder || '记录今天的感悟、书名或心境…')}">${escapeHTML(draft.note)}</textarea>
            </div>
            <div class="hc-editor-actions">
              <button type="button" class="btn-ghost-sm" data-act="cancel-edit" data-habit-id="${habit.id}">收起</button>
              <button type="button" class="btn-primary" data-act="save-plant" data-habit-id="${habit.id}">${saveLabel}</button>
            </div>
          </div>
        `;
      }

      card.innerHTML = headerHtml + bodyHtml;
      list.appendChild(card);
    });

    bindHabitCardEvents(list);
  }

  function bindHabitCardEvents(list) {
    list.querySelectorAll('[data-act="open-yes"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hid = btn.dataset.habitId;
        const habit = AppState.habits.find((h) => h.id === hid);
        AppState.expandedHabitId = hid;
        AppState.draftByHabit[hid] = initDraft(habit, 'completed');
        renderHabitCards();
      });
    });

    list.querySelectorAll('[data-act="open-sprout"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hid = btn.dataset.habitId;
        const habit = AppState.habits.find((h) => h.id === hid);
        AppState.expandedHabitId = hid;
        AppState.draftByHabit[hid] = initDraft(habit, 'sprout');
        renderHabitCards();
      });
    });

    list.querySelectorAll('[data-act="skip-habit"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        AppState.expandedHabitId = null;
        renderHabitCards();
        showToast('没关系，保持平和，明天再来种树就好');
      });
    });

    list.querySelectorAll('.act-edit').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hid = btn.dataset.habitId;
        const habit = AppState.habits.find((h) => h.id === hid);
        AppState.expandedHabitId = hid;
        AppState.draftByHabit[hid] = initDraft(habit);
        renderHabitCards();
      });
    });

    list.querySelectorAll('.act-locate').forEach((btn) => {
      btn.addEventListener('click', () => {
        const node = forestRenderer.focusEntryById(btn.dataset.entryId, 1.3);
        if (node) openTreeDetailCard(node);
      });
    });

    list.querySelectorAll('[data-act="cancel-edit"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        AppState.expandedHabitId = null;
        renderHabitCards();
      });
    });

    list.querySelectorAll('[data-act="remove-entry"]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const hid = btn.dataset.habitId;
        const entry = getEntry(AppState.selectedDate, hid);
        if (!entry) return;
        await Grove.Storage.deleteEntry(entry.id);
        AppState.entries = AppState.entries.filter((e) => e.id !== entry.id);
        AppState.expandedHabitId = null;
        if (AppState.selectedEntryId === entry.id) openTreeDetailCard(null);
        refreshForestAndBadges();
        renderHabitCards();
        refreshStatsView();
        if (Grove.GistSync) Grove.GistSync.scheduleSync();
        showToast('已移除当天这项记录');
      });
    });

    // Sub-tags (有氧/无氧/混合)
    list.querySelectorAll('[data-subtag]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hid = btn.dataset.habitId;
        if (!AppState.draftByHabit[hid]) return;
        AppState.draftByHabit[hid].subTag = btn.dataset.subtag;
        renderHabitCards();
      });
    });

    // Preset chips
    list.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hid = btn.dataset.habitId;
        const habit = AppState.habits.find((h) => h.id === hid);
        if (!AppState.draftByHabit[hid] || !habit) return;
        const val = Number(btn.dataset.preset);
        AppState.draftByHabit[hid].value = val;
        AppState.draftByHabit[hid].status = val >= habit.threshold ? 'completed' : 'sprout';
        renderHabitCards();
      });
    });

    // Rating 1-5 pills
    list.querySelectorAll('[data-rating]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hid = btn.dataset.habitId;
        const habit = AppState.habits.find((h) => h.id === hid);
        if (!AppState.draftByHabit[hid] || !habit) return;
        const val = Number(btn.dataset.rating);
        AppState.draftByHabit[hid].value = val;
        AppState.draftByHabit[hid].status = val >= habit.threshold ? 'completed' : 'sprout';
        renderHabitCards();
      });
    });

    // Range slider smooth live update without losing focus
    list.querySelectorAll('[data-slider]').forEach((slider) => {
      slider.addEventListener('input', () => {
        const hid = slider.dataset.slider;
        const habit = AppState.habits.find((h) => h.id === hid);
        if (!AppState.draftByHabit[hid] || !habit) return;
        const val = Number(slider.value);
        AppState.draftByHabit[hid].value = val;
        const effStatus = val >= habit.threshold ? 'completed' : 'sprout';
        AppState.draftByHabit[hid].status = effStatus;
        const gl = Grove.Models.computeGrowthLevel(habit, effStatus, val);
        const tier = Grove.Models.getGrowthTierLabel(effStatus, gl);

        const readout = document.getElementById('valReadout_' + hid);
        const tierEl = document.getElementById('tierReadout_' + hid);
        if (readout) readout.textContent = `${val} ${habit.unit}`;
        if (tierEl) tierEl.textContent = effStatus === 'sprout' ? '未满门槛 · 长出鼓励嫩芽' : '预计形态 · ' + tier;
      });
      slider.addEventListener('change', () => renderHabitCards());
    });

    // Note textarea
    list.querySelectorAll('[data-note]').forEach((ta) => {
      ta.addEventListener('input', () => {
        const hid = ta.dataset.note;
        if (AppState.draftByHabit[hid]) {
          AppState.draftByHabit[hid].note = ta.value;
        }
      });
    });

    // Save & plant button!
    list.querySelectorAll('[data-act="save-plant"]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const hid = btn.dataset.habitId;
        const habit = AppState.habits.find((h) => h.id === hid);
        const draft = AppState.draftByHabit[hid];
        if (!habit || !draft) return;

        const finalStatus = habit.metricType === 'boolean'
          ? draft.status
          : (draft.value >= habit.threshold ? 'completed' : 'sprout');

        await plantOrUpdateEntry({
          date: AppState.selectedDate,
          habit,
          status: finalStatus,
          value: draft.value,
          subTag: draft.subTag,
          note: draft.note
        });
      });
    });
  }

  async function plantOrUpdateEntry({ date, habit, status, value, subTag, note }) {
    const entry = Grove.Models.createEntry({ date, habit, status, value, subTag, note });
    const existingIdx = AppState.entries.findIndex((e) => e.id === entry.id);
    if (existingIdx >= 0) {
      entry.createdAt = AppState.entries[existingIdx].createdAt;
      AppState.entries[existingIdx] = entry;
    } else {
      AppState.entries.push(entry);
    }

    await Grove.Storage.saveEntry(entry);
    if (Grove.GistSync) Grove.GistSync.scheduleSync();

    AppState.expandedHabitId = null;
    if (AppState.strollMode && !entry.note) {
      toggleStrollMode(false);
    }

    refreshForestAndBadges({ animateEntryId: entry.id });
    renderHabitCards();
    refreshStatsView();

    if (status === 'sprout') {
      Grove.Audio.playPlantSprout();
      showToast(entry.note ? '已种下小嫩芽，并插上了你的小木牌 🌱' : '已种下温柔小嫩芽，每一次尝试都算数 🌱');
    } else {
      Grove.Audio.playPlantTree(entry.growthLevel);
      const spec = Grove.Models.SPECIES_CATALOG[entry.speciesSnapshot] || Grove.Models.SPECIES_CATALOG.oak;
      showToast(entry.note ? `种下了一棵${spec.name}，枝头已挂上你的祈愿木牌 ✨` : `种下了一棵${spec.name}，森林又茁壮了一分 🌳`);
    }
  }

  // =============================
  // Stats & Calendar Tab
  // =============================
  function refreshStatsView() {
    const summary = Grove.Stats.computeSummary(AppState.entries);
    Grove.Stats.renderKPIs(document.getElementById('statsKpiGrid'), summary);
    Grove.Stats.renderCalendarHeatmap(
      document.getElementById('calendarHeatmapGrid'),
      document.getElementById('calMonthTitle'),
      AppState.calYear,
      AppState.calMonth,
      AppState.entries,
      AppState.selectedDate,
      (pickedDate) => {
        AppState.selectedDate = pickedDate;
        switchTab('today');
        renderHabitCards();
        forestRenderer.focusDate(pickedDate);
        showToast(`已定位到 ${Grove.Models.formatChineseDate(pickedDate)}`);
      }
    );
    Grove.Stats.renderTrendChart(
      document.getElementById('trendChartContainer'),
      AppState.entries,
      AppState.habits,
      AppState.trendMetric
    );
  }

  // =============================
  // Habits Management & Modal
  // =============================
  function renderManageHabits() {
    const container = document.getElementById('manageHabitsList');
    container.innerHTML = '';

    AppState.habits.forEach((h) => {
      const spec = Grove.Models.SPECIES_CATALOG[h.species] || Grove.Models.SPECIES_CATALOG.oak;
      const metricDesc = h.metricType === 'duration'
        ? `时长门槛 ≥ ${h.threshold} ${h.unit}`
        : (h.metricType === 'rating' ? `心境评分 ≥ ${h.threshold} 档` : '简单是非达标');

      const item = document.createElement('div');
      item.className = 'manage-habit-item' + (h.archived ? ' archived' : '');
      item.innerHTML = `
        <div class="mh-info">
          <span class="species-dot" style="background:${spec.badgeColor}"></span>
          <div class="mh-text">
            <div class="mh-name">${escapeHTML(h.name)}${h.archived ? '（已归档）' : ''}</div>
            <div class="mh-meta">${spec.name} · ${metricDesc}</div>
          </div>
        </div>
        <div class="mh-actions">
          <button type="button" class="btn-secondary-sm" data-edit-habit="${h.id}">编辑</button>
          <button type="button" class="btn-ghost-sm" data-archive-habit="${h.id}">${h.archived ? '恢复' : '归档'}</button>
        </div>
      `;
      container.appendChild(item);
    });

    container.querySelectorAll('[data-edit-habit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const h = AppState.habits.find((x) => x.id === btn.dataset.editHabit);
        if (h) openHabitModal(h);
      });
    });

    container.querySelectorAll('[data-archive-habit]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const h = AppState.habits.find((x) => x.id === btn.dataset.archiveHabit);
        if (!h) return;
        h.archived = !h.archived;
        await Grove.Storage.saveHabit(h);
        if (Grove.GistSync) Grove.GistSync.scheduleSync();
        renderManageHabits();
        renderHabitCards();
        focusTimer.setHabits(AppState.habits);
        showToast(h.archived ? `已归档「${h.name}」，历史种下的树依然保留` : `已恢复习惯「${h.name}」`);
      });
    });
  }

  let modalSelectedSpecies = 'cedar';

  function renderSpeciesPicker() {
    const grid = document.getElementById('hfSpeciesGrid');
    grid.innerHTML = '';
    Object.values(Grove.Models.SPECIES_CATALOG).forEach((sp) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'species-option' + (sp.id === modalSelectedSpecies ? ' active' : '');
      btn.innerHTML = `<span class="species-dot" style="background:${sp.badgeColor}"></span><span>${sp.name}</span>`;
      btn.addEventListener('click', () => {
        modalSelectedSpecies = sp.id;
        renderSpeciesPicker();
      });
      grid.appendChild(btn);
    });
  }

  function syncHabitModalFields() {
    const type = document.getElementById('hfMetricType').value;
    document.getElementById('hfUnitRow').classList.toggle('hidden', type !== 'duration');
    document.getElementById('hfThresholdRow').classList.toggle('hidden', type === 'boolean');
    const thInput = document.getElementById('hfThreshold');
    if (type === 'rating') {
      thInput.min = 1;
      thInput.max = 5;
      thInput.step = 1;
      if (Number(thInput.value) > 5) thInput.value = 3;
    } else if (type === 'duration') {
      thInput.min = 1;
      thInput.max = 300;
      thInput.step = document.getElementById('hfUnit').value === '小时' ? 0.5 : 1;
    }
  }

  function openHabitModal(existingHabit) {
    const modal = document.getElementById('habitModal');
    document.getElementById('habitModalTitle').textContent = existingHabit ? `编辑习惯 · ${existingHabit.name}` : '新增自定义习惯';
    document.getElementById('hfId').value = existingHabit ? existingHabit.id : '';
    document.getElementById('hfName').value = existingHabit ? existingHabit.name : '';
    document.getElementById('hfQuestion').value = existingHabit ? existingHabit.question : '';
    document.getElementById('hfMetricType').value = existingHabit ? existingHabit.metricType : 'duration';
    document.getElementById('hfUnit').value = (existingHabit && existingHabit.unit === '小时') ? '小时' : '分钟';
    document.getElementById('hfThreshold').value = existingHabit ? existingHabit.threshold : 20;
    modalSelectedSpecies = existingHabit ? existingHabit.species : 'cedar';

    syncHabitModalFields();
    renderSpeciesPicker();
    modal.classList.remove('hidden');
  }

  function closeHabitModal() {
    document.getElementById('habitModal').classList.add('hidden');
  }

  // =============================
  // Tabs & Global Events
  // =============================
  function switchTab(tabName) {
    AppState.activeTab = tabName;
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      const isAct = btn.dataset.tab === tabName;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
    });
    document.querySelectorAll('.tab-pane').forEach((pane) => {
      pane.classList.toggle('active', pane.id === 'pane-' + tabName);
    });
    if (tabName === 'stats') refreshStatsView();
    if (tabName === 'settings') renderManageHabits();
  }

  async function loadDemoForest() {
    const samples = Grove.Models.generateSampleEntries(AppState.habits);
    for (const e of samples) {
      await Grove.Storage.saveEntry(e);
    }
    AppState.entries = await Grove.Storage.getAllEntries();
    AppState.settings.isDemoLoaded = true;
    await Grove.Storage.saveSettings(AppState.settings);
    if (Grove.GistSync) Grove.GistSync.scheduleSync();
    refreshForestAndBadges({ fitView: true });
    renderHabitCards();
    refreshStatsView();
    showToast('已载入 14 天示例森林！试试点“时光漫步”浏览树梢祈愿木牌 ✨');
  }

  // =============================
  // Cloud Sync (GitHub Secret Gist) UI
  // =============================
  function formatSyncTime(iso) {
    if (!iso) return '尚未同步';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '刚刚';
    const hh = d.getHours() < 10 ? '0' + d.getHours() : '' + d.getHours();
    const mm = d.getMinutes() < 10 ? '0' + d.getMinutes() : '' + d.getMinutes();
    const ss = d.getSeconds() < 10 ? '0' + d.getSeconds() : '' + d.getSeconds();
    return `${d.getMonth() + 1}月${d.getDate()}日 ${hh}:${mm}:${ss}`;
  }

  function renderSyncUI(state) {
    const s = state || (Grove.GistSync ? Grove.GistSync.getState() : { configured: false, status: 'disconnected' });
    const pill = document.getElementById('btnSyncStatusPill');
    const pillText = document.getElementById('syncPillText');
    const badge = document.getElementById('syncStateBadge');
    const disBox = document.getElementById('syncDisconnectedBox');
    const conBox = document.getElementById('syncConnectedBox');
    const errBox = document.getElementById('syncErrorBox');

    if (!s.configured) {
      pill.classList.add('hidden');
      badge.textContent = '纯本地模式';
      badge.className = 'sync-badge badge-local';
      disBox.classList.remove('hidden');
      conBox.classList.add('hidden');
    } else {
      pill.classList.remove('hidden');
      pill.className = 'sync-pill-btn state-' + s.status;
      disBox.classList.add('hidden');
      conBox.classList.remove('hidden');

      if (s.status === 'syncing') {
        pillText.textContent = '同步中…';
        badge.textContent = '同步中…';
        badge.className = 'sync-badge badge-syncing';
      } else if (s.status === 'offline') {
        pillText.textContent = '离线暂存';
        badge.textContent = '离线暂存';
        badge.className = 'sync-badge badge-local';
      } else if (s.status === 'error') {
        pillText.textContent = '同步异常';
        badge.textContent = '同步异常';
        badge.className = 'sync-badge badge-error';
      } else {
        pillText.textContent = '已同步';
        badge.textContent = s.encrypted ? '已开启加密同步' : '已开启私有同步';
        badge.className = 'sync-badge badge-synced';
      }

      const who = s.username ? `@${s.username} 的私有 Gist` : '个人私有 Gist';
      document.getElementById('syncConnectedMeta').textContent =
        `${who}${s.encrypted ? ' · AES-256 端到端加密' : ''}`;
      document.getElementById('syncLastTimeText').textContent = `上次同步：${formatSyncTime(s.lastSyncedAt)}`;

      const link = document.getElementById('linkViewGist');
      if (s.gistUrl) {
        link.href = s.gistUrl;
        link.classList.remove('hidden');
      } else {
        link.classList.add('hidden');
      }
    }

    if (s.lastError) {
      errBox.textContent = s.lastError;
      errBox.classList.remove('hidden');
    } else {
      errBox.classList.add('hidden');
    }
  }

  async function reloadAllFromStorage(fitView) {
    AppState.habits = await Grove.Storage.getAllHabits();
    AppState.entries = await Grove.Storage.getAllEntries();
    AppState.settings = await Grove.Storage.getSettings();
    applyAtmosphereUI();
    updateSoundUI();
    focusTimer.setHabits(AppState.habits);
    refreshForestAndBadges({ fitView: !!fitView });
    renderHabitCards();
    renderManageHabits();
    refreshStatsView();
  }

  function bindGlobalUI() {
    // Tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Atmosphere buttons
    document.querySelectorAll('.atm-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        AppState.settings.timeAtmosphere = btn.dataset.atm;
        await Grove.Storage.saveSettings(AppState.settings);
        applyAtmosphereUI();
      });
    });

    // Sound toggle
    document.getElementById('btnSoundToggle').addEventListener('click', async () => {
      AppState.settings.soundEnabled = !AppState.settings.soundEnabled;
      await Grove.Storage.saveSettings(AppState.settings);
      updateSoundUI();
      showToast(AppState.settings.soundEnabled ? '已开启治愈音效' : '已静音');
    });

    // Fullscreen Forest Toggle
    document.getElementById('btnFullscreenToggle').addEventListener('click', () => {
      const shell = document.getElementById('appShell');
      shell.classList.toggle('forest-fullscreen');
      setTimeout(() => {
        forestRenderer.resize();
        forestRenderer.fitToForest(false);
      }, 60);
    });

    // Date navigation & free backfilling
    document.getElementById('btnPrevDay').addEventListener('click', () => {
      AppState.selectedDate = Grove.Models.shiftDate(AppState.selectedDate, -1);
      AppState.expandedHabitId = null;
      renderHabitCards();
      forestRenderer.focusDate(AppState.selectedDate);
    });

    document.getElementById('btnNextDay').addEventListener('click', () => {
      AppState.selectedDate = Grove.Models.shiftDate(AppState.selectedDate, 1);
      AppState.expandedHabitId = null;
      renderHabitCards();
      forestRenderer.focusDate(AppState.selectedDate);
    });

    document.getElementById('datePickerInput').addEventListener('change', (e) => {
      if (!e.target.value) return;
      AppState.selectedDate = e.target.value;
      AppState.expandedHabitId = null;
      renderHabitCards();
      forestRenderer.focusDate(AppState.selectedDate);
    });

    document.getElementById('btnReturnToday').addEventListener('click', () => {
      AppState.selectedDate = Grove.Models.todayStr();
      AppState.expandedHabitId = null;
      renderHabitCards();
      forestRenderer.focusDate(AppState.selectedDate);
    });

    // Forest bottom dock controls
    document.getElementById('btnLocateToday').addEventListener('click', () => {
      const found = forestRenderer.focusDate(AppState.selectedDate);
      if (!found) showToast('当前日期还没有种树，镜头已回到林地中央');
    });

    document.getElementById('btnStrollToggle').addEventListener('click', () => toggleStrollMode());
    document.getElementById('btnStrollPrev').addEventListener('click', () => {
      AppState.strollIndex--;
      focusCurrentStrollMemory();
    });
    document.getElementById('btnStrollNext').addEventListener('click', () => {
      AppState.strollIndex++;
      focusCurrentStrollMemory();
    });
    document.getElementById('btnStrollExit').addEventListener('click', () => toggleStrollMode(false));

    document.getElementById('monthHighlightSelect').addEventListener('change', (e) => {
      if (AppState.strollMode) toggleStrollMode(false);
      forestRenderer.setHighlightMonth(e.target.value || null);
    });

    document.getElementById('btnFitForest').addEventListener('click', () => {
      forestRenderer.highlightDate = null;
      forestRenderer.fitToForest(false);
    });

    document.getElementById('btnExportPostcard').addEventListener('click', () => {
      const summary = Grove.Stats.computeSummary(AppState.entries);
      const url = forestRenderer.exportPostcardDataURL(summary);
      const a = document.createElement('a');
      a.href = url;
      a.download = `森屿纪念图_${Grove.Models.todayStr()}.png`;
      a.click();
      showToast('已为你保存高清森林纪念明信片 📸');
    });

    // Tree detail card actions
    document.getElementById('btnCloseDetail').addEventListener('click', () => {
      openTreeDetailCard(null);
      forestRenderer.selectedId = null;
    });

    document.getElementById('btnEditFromDetail').addEventListener('click', () => {
      const entry = AppState.entries.find((e) => e.id === AppState.selectedEntryId);
      if (!entry) return;
      const habit = AppState.habits.find((h) => h.id === entry.habitId);
      if (!habit) {
        showToast('该习惯已归档，如需修改请先在设置中恢复习惯');
        return;
      }
      if (habit.archived) {
        showToast('该习惯已归档，请先在“习惯与备份”中恢复后再编辑');
        return;
      }
      AppState.selectedDate = entry.date;
      AppState.expandedHabitId = habit.id;
      AppState.draftByHabit[habit.id] = initDraft(habit);
      document.getElementById('appShell').classList.remove('forest-fullscreen');
      switchTab('today');
      renderHabitCards();
      setTimeout(() => forestRenderer.resize(), 60);
    });

    document.getElementById('btnFocusDayFromDetail').addEventListener('click', () => {
      const entry = AppState.entries.find((e) => e.id === AppState.selectedEntryId);
      if (!entry) return;
      if (AppState.strollMode) toggleStrollMode(false);
      forestRenderer.focusDate(entry.date);
    });

    // Stats calendar navigation & trend switch
    document.getElementById('btnCalPrev').addEventListener('click', () => {
      AppState.calMonth--;
      if (AppState.calMonth < 0) { AppState.calMonth = 11; AppState.calYear--; }
      refreshStatsView();
    });
    document.getElementById('btnCalNext').addEventListener('click', () => {
      AppState.calMonth++;
      if (AppState.calMonth > 11) { AppState.calMonth = 0; AppState.calYear++; }
      refreshStatsView();
    });
    document.querySelectorAll('#trendMetricSwitch .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        AppState.trendMetric = btn.dataset.trend;
        document.querySelectorAll('#trendMetricSwitch .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        refreshStatsView();
      });
    });

    // Habit Modal
    document.getElementById('btnAddHabit').addEventListener('click', () => openHabitModal(null));
    document.getElementById('btnCloseHabitModal').addEventListener('click', closeHabitModal);
    document.getElementById('btnCancelHabitModal').addEventListener('click', closeHabitModal);
    document.getElementById('hfMetricType').addEventListener('change', syncHabitModalFields);
    document.getElementById('hfUnit').addEventListener('change', syncHabitModalFields);

    document.getElementById('habitForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('hfId').value.trim();
      const name = document.getElementById('hfName').value.trim();
      const question = document.getElementById('hfQuestion').value.trim();
      const metricType = document.getElementById('hfMetricType').value;
      const unit = metricType === 'duration' ? document.getElementById('hfUnit').value : (metricType === 'rating' ? '档' : '');
      const threshold = metricType === 'boolean' ? 1 : Math.max(1, Number(document.getElementById('hfThreshold').value) || 20);

      const existing = id ? AppState.habits.find((h) => h.id === id) : null;
      const isHours = unit === '小时';

      const habitObj = existing
        ? Object.assign({}, existing, {
            name,
            question,
            metricType,
            unit,
            threshold,
            species: modalSelectedSpecies,
            minVal: metricType === 'duration' ? (isHours ? 4 : 5) : 1,
            maxVal: metricType === 'duration' ? (isHours ? 12 : Math.max(120, threshold * 4)) : 5,
            step: metricType === 'duration' ? (isHours ? 0.5 : 5) : 1,
            presets: metricType === 'duration'
              ? (isHours ? [6, 7, threshold, threshold + 0.5, threshold + 1] : [threshold, Math.round(threshold * 1.5), threshold * 2, threshold * 3])
              : [1, 2, 3, 4, 5]
          })
        : {
            id: Grove.Models.uuid('habit'),
            name,
            question,
            metricType,
            unit,
            threshold,
            minVal: metricType === 'duration' ? (isHours ? 4 : 5) : 1,
            maxVal: metricType === 'duration' ? (isHours ? 12 : Math.max(120, threshold * 4)) : 5,
            step: metricType === 'duration' ? (isHours ? 0.5 : 5) : 1,
            presets: metricType === 'duration'
              ? (isHours ? [6, 7, threshold, threshold + 0.5, threshold + 1] : [threshold, Math.round(threshold * 1.5), threshold * 2, threshold * 3])
              : [1, 2, 3, 4, 5],
            species: modalSelectedSpecies,
            subTags: null,
            ratingLabels: metricType === 'rating' ? ['略有起伏', '慢慢平复', '总体平和', '从容安宁', '澄明如水'] : null,
            notePlaceholder: '有感而发：记录今天做这件事的心情或收获…',
            archived: false,
            order: AppState.habits.length + 1
          };

      await Grove.Storage.saveHabit(habitObj);
      AppState.habits = await Grove.Storage.getAllHabits();
      if (Grove.GistSync) Grove.GistSync.scheduleSync();
      closeHabitModal();
      renderManageHabits();
      renderHabitCards();
      focusTimer.setHabits(AppState.habits);
      showToast(existing ? `已更新习惯「${name}」` : `已新增习惯「${name}」🌱`);
    });

    // Export / Import JSON backup
    document.getElementById('btnExportJson').addEventListener('click', async () => {
      const payload = await Grove.Storage.exportPayload();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `森屿备份_${Grove.Models.todayStr()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('已导出完整本地备份 JSON 文件');
    });

    const handleImport = async (file, mode) => {
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        await Grove.Storage.importPayload(data, mode);
        await reloadAllFromStorage(true);
        if (Grove.GistSync) Grove.GistSync.scheduleSync();
        showToast(mode === 'replace' ? '已覆盖导入备份数据 ✨' : '已合并导入备份数据 ✨');
      } catch (err) {
        showToast('导入失败：' + (err.message || '请确认文件格式'));
      }
    };

    // Cloud Sync (GitHub Secret Gist) controls
    document.getElementById('btnToggleTokenVis').addEventListener('click', () => {
      const inp = document.getElementById('syncTokenInput');
      const btn = document.getElementById('btnToggleTokenVis');
      const isPwd = inp.type === 'password';
      inp.type = isPwd ? 'text' : 'password';
      btn.textContent = isPwd ? '隐藏' : '显示';
    });

    document.getElementById('btnConnectSync').addEventListener('click', async () => {
      const token = document.getElementById('syncTokenInput').value;
      const passphrase = document.getElementById('syncPassphraseInput').value;
      const btn = document.getElementById('btnConnectSync');
      btn.disabled = true;
      btn.textContent = '正在连接并同步…';
      try {
        await Grove.GistSync.connect({ token, passphrase });
        document.getElementById('syncTokenInput').value = '';
        document.getElementById('syncPassphraseInput').value = '';
        showToast('已连接私有 GitHub Gist，多设备自动同步已开启 ✨');
      } catch (err) {
        showToast(err.message || '连接同步失败');
      } finally {
        btn.disabled = false;
        btn.textContent = '连接并开启自动云同步';
      }
    });

    const triggerManualSync = async () => {
      try {
        const res = await Grove.GistSync.syncNow('manual');
        if (res && res.dataChanged) {
          showToast('已同步完成，合并了来自其他设备的森林记录 🌿');
        } else {
          showToast('已与云端私有 Gist 同步一致 ✓');
        }
      } catch (err) {
        showToast(err.message || '同步失败');
      }
    };

    document.getElementById('btnSyncNow').addEventListener('click', triggerManualSync);
    document.getElementById('btnSyncStatusPill').addEventListener('click', triggerManualSync);

    document.getElementById('btnDisconnectSync').addEventListener('click', () => {
      if (!confirm('确定断开云同步吗？本地设备上的所有森林数据都会完整保留。')) return;
      Grove.GistSync.disconnect();
      showToast('已断开云同步，切换回纯本地模式');
    });

    document.getElementById('inputImportMerge').addEventListener('change', (e) => {
      handleImport(e.target.files[0], 'merge');
      e.target.value = '';
    });
    document.getElementById('inputImportReplace').addEventListener('change', (e) => {
      if (confirm('确定用备份文件完全覆盖当前设备上的所有森林记录吗？')) {
        handleImport(e.target.files[0], 'replace');
      }
      e.target.value = '';
    });

    // Demo loader & clear
    document.getElementById('btnLoadDemoFromStage').addEventListener('click', loadDemoForest);
    document.getElementById('btnLoadDemo').addEventListener('click', loadDemoForest);

    document.getElementById('btnClearEntries').addEventListener('click', async () => {
      if (!confirm('确定清空当前森林里的所有树木和打卡记录吗？（习惯配置会保留，建议先导出 JSON 备份）')) return;
      const nowIso = new Date().toISOString();
      if (Grove.GistSync && Grove.GistSync.isConfigured()) {
        const delMap = await Grove.Storage.getDeletedEntries();
        AppState.entries.forEach((e) => { delMap[e.id] = nowIso; });
        await Grove.Storage.saveDeletedEntries(delMap);
      }
      await Grove.Storage.clearEntriesOnly();
      AppState.entries = [];
      if (AppState.strollMode) toggleStrollMode(false);
      openTreeDetailCard(null);
      refreshForestAndBadges({ fitView: true });
      renderHabitCards();
      refreshStatsView();
      if (Grove.GistSync) Grove.GistSync.scheduleSync();
      showToast('已清空所有树木记录，林地已焕然一新');
    });

    // Keyboard shortcuts for Memory Stroll
    window.addEventListener('keydown', (e) => {
      if (!AppState.strollMode) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowLeft') {
        AppState.strollIndex--;
        focusCurrentStrollMemory();
      } else if (e.key === 'ArrowRight') {
        AppState.strollIndex++;
        focusCurrentStrollMemory();
      } else if (e.key === 'Escape') {
        toggleStrollMode(false);
      }
    });
  }

  async function bootstrap() {
    const info = await Grove.Storage.init();
    const engineLabel = document.getElementById('storageEngineLabel');
    if (engineLabel && info && info.engine) {
      engineLabel.textContent = `本地引擎：${info.engine} · 离线优先`;
    }

    AppState.habits = await Grove.Storage.getAllHabits();
    AppState.entries = await Grove.Storage.getAllEntries();
    AppState.settings = await Grove.Storage.getSettings();

    const tooltip = document.getElementById('forestTooltip');
    forestRenderer = new Grove.ForestCanvasRenderer(document.getElementById('forestCanvas'), {
      onSelectNode: (node) => {
        if (AppState.strollMode && node && node.entry.note) {
          const idx = forestRenderer.layout.memoryNodes.findIndex((m) => m.id === node.id);
          if (idx >= 0) {
            AppState.strollIndex = idx;
            forestRenderer.setStrollMode(true, node.id);
            updateStrollUI();
          }
        }
        openTreeDetailCard(node);
      },
      onHoverNode: (node, sx, sy) => {
        if (!node) {
          tooltip.classList.add('hidden');
          return;
        }
        const entry = node.entry;
        const habit = AppState.habits.find((h) => h.id === entry.habitId);
        const metric = Grove.Models.formatEntryMetric(entry, habit);
        const noteHtml = entry.note ? `<div class="tt-note">🪵 ${escapeHTML(entry.note.slice(0, 42))}${entry.note.length > 42 ? '…' : ''}</div>` : '';
        tooltip.innerHTML = `<strong>${escapeHTML(entry.habitNameSnapshot || (habit && habit.name) || '')}</strong> · ${entry.date}<br/>${escapeHTML(metric)}${noteHtml}`;
        tooltip.classList.remove('hidden');

        const stageRect = document.getElementById('forestStage').getBoundingClientRect();
        const tx = Math.min(stageRect.width - 252, Math.max(12, sx + 14));
        const ty = Math.min(stageRect.height - 96, Math.max(58, sy - 24));
        tooltip.style.left = tx + 'px';
        tooltip.style.top = ty + 'px';
      }
    });

    focusTimer = new Grove.FocusTimer({
      onPlantFromTimer: async ({ habit, value, subTag, note }) => {
        const today = Grove.Models.todayStr();
        AppState.selectedDate = today;
        const status = value >= habit.threshold ? 'completed' : 'sprout';
        await plantOrUpdateEntry({ date: today, habit, status, value, subTag, note });
        switchTab('today');
      }
    });
    focusTimer.setHabits(AppState.habits);

    bindGlobalUI();
    applyAtmosphereUI();
    updateSoundUI();
    refreshForestAndBadges({ fitView: true });
    renderHabitCards();
    refreshStatsView();

    // Wire up GitHub Secret Gist Sync listener & auto-sync hooks
    if (Grove.GistSync) {
      renderSyncUI();
      Grove.GistSync.onStatusChange(async (state) => {
        renderSyncUI(state);
        if (state.dataChanged) {
          await reloadAllFromStorage(false);
          if (state.reason === 'startup' || state.reason === 'resume') {
            showToast('已自动同步来自其他设备的森林更新 🌿');
          }
        }
      });

      if (Grove.GistSync.isConfigured()) {
        Grove.GistSync.syncNow('startup').catch(() => {});
      }

      window.addEventListener('online', () => {
        if (Grove.GistSync.isConfigured()) {
          Grove.GistSync.syncNow('resume').catch(() => {});
        }
      });

      let lastResumeSync = Date.now();
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && Grove.GistSync.isConfigured()) {
          if (Date.now() - lastResumeSync > 45000) {
            lastResumeSync = Date.now();
            Grove.GistSync.syncNow('resume').catch(() => {});
          }
        }
      });
    }

    // Register PWA Service Worker when served over http(s)
    if ('serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})();
