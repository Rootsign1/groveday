(function () {
  const Grove = (window.Grove = window.Grove || {});

  function computeSummary(entries) {
    let totalTrees = 0;
    let totalSprouts = 0;
    let memoryCount = 0;
    let totalReadingMins = 0;
    let totalExerciseMins = 0;
    const activeDates = new Set();

    (entries || []).forEach((e) => {
      activeDates.add(e.date);
      if (e.status === 'sprout') totalSprouts++;
      else totalTrees++;
      if (e.note && e.note.trim().length > 0) memoryCount++;
      if (e.habitId === 'reading') totalReadingMins += Number(e.value) || 0;
      if (e.habitId === 'exercise') totalExerciseMins += Number(e.value) || 0;
    });

    // Compute gentle streak (counts consecutive days up to today, or up to yesterday if today not yet logged)
    const today = Grove.Models.todayStr();
    const yesterday = Grove.Models.shiftDate(today, -1);
    let streak = 0;
    let cursor = activeDates.has(today) ? today : (activeDates.has(yesterday) ? yesterday : null);
    while (cursor && activeDates.has(cursor)) {
      streak++;
      cursor = Grove.Models.shiftDate(cursor, -1);
    }

    return {
      totalTrees,
      totalSprouts,
      memoryCount,
      streak,
      totalDays: activeDates.size,
      totalReadingMins,
      totalExerciseMins
    };
  }

  function renderKPIs(container, summary) {
    const readHours = (summary.totalReadingMins / 60).toFixed(1);
    const exHours = (summary.totalExerciseMins / 60).toFixed(1);
    container.innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">连续陪伴</div>
        <div class="kpi-value">${summary.streak} <small style="font-size:13px;font-weight:500">天</small></div>
        <div class="kpi-sub">累计已记录 ${summary.totalDays} 天</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">森林规模</div>
        <div class="kpi-value">${summary.totalTrees} <small style="font-size:13px;font-weight:500">棵树</small></div>
        <div class="kpi-sub">${summary.totalSprouts} 棵嫩芽 · ${summary.memoryCount} 枚木牌</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">累计阅读</div>
        <div class="kpi-value">${summary.totalReadingMins} <small style="font-size:12px;font-weight:500">分钟</small></div>
        <div class="kpi-sub">约 ${readHours} 小时静心阅读</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">累计运动</div>
        <div class="kpi-value">${summary.totalExerciseMins} <small style="font-size:12px;font-weight:500">分钟</small></div>
        <div class="kpi-sub">约 ${exHours} 小时活力锻炼</div>
      </div>
    `;
  }

  function renderCalendarHeatmap(gridEl, titleEl, year, monthZeroBased, entries, selectedDate, onPickDate) {
    titleEl.textContent = `${year}年${monthZeroBased + 1}月`;

    const dayMap = new Map();
    (entries || []).forEach((e) => {
      if (!dayMap.has(e.date)) dayMap.set(e.date, { trees: 0, sprouts: 0, hasNote: false });
      const rec = dayMap.get(e.date);
      if (e.status === 'sprout') rec.sprouts++;
      else rec.trees++;
      if (e.note && e.note.trim()) rec.hasNote = true;
    });

    const firstDay = new Date(year, monthZeroBased, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(year, monthZeroBased + 1, 0).getDate();
    const today = Grove.Models.todayStr();

    gridEl.innerHTML = '';

    for (let i = 0; i < startOffset; i++) {
      const blank = document.createElement('div');
      blank.className = 'cal-cell empty';
      gridEl.appendChild(blank);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const mm = monthZeroBased + 1 < 10 ? '0' + (monthZeroBased + 1) : '' + (monthZeroBased + 1);
      const dd = day < 10 ? '0' + day : '' + day;
      const dateStr = `${year}-${mm}-${dd}`;
      const info = dayMap.get(dateStr);

      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cal-cell';
      if (info) {
        const score = info.trees + info.sprouts * 0.6;
        const lvl = score >= 3.5 ? 4 : (score >= 2.2 ? 3 : (score >= 1.2 ? 2 : 1));
        cell.classList.add('lvl-' + lvl);
        cell.title = `${dateStr}：${info.trees}棵树，${info.sprouts}棵嫩芽${info.hasNote ? '（含木牌小记）' : ''}`;
      } else {
        cell.title = `${dateStr}：点击补签`;
      }
      if (dateStr === today) cell.classList.add('is-today');
      if (dateStr === selectedDate) cell.classList.add('is-selected');

      cell.textContent = day;
      if (info && info.hasNote) {
        const dot = document.createElement('span');
        dot.className = 'tag-dot';
        cell.appendChild(dot);
      }

      cell.addEventListener('click', () => {
        if (onPickDate) onPickDate(dateStr);
      });
      gridEl.appendChild(cell);
    }
  }

  function renderTrendChart(container, entries, habits, metricHabitId) {
    const habit = (habits || []).find((h) => h.id === metricHabitId) || Grove.Models.DEFAULT_HABITS[0];
    const today = Grove.Models.todayStr();
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const d = Grove.Models.shiftDate(today, -i);
      const entry = (entries || []).find((e) => e.date === d && e.habitId === habit.id);
      days.push({
        date: d,
        short: d.slice(8),
        val: entry ? Number(entry.value) || 0 : 0,
        status: entry ? entry.status : null
      });
    }

    const w = 360;
    const h = 160;
    const padL = 28;
    const padR = 10;
    const padT = 24;
    const padB = 24;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const isLine = habit.metricType === 'rating' || habit.unit === '小时';
    const maxData = Math.max(...days.map((d) => d.val), habit.threshold * 1.25);
    const maxY = habit.metricType === 'rating' ? 5 : (habit.unit === '小时' ? Math.max(10, Math.ceil(maxData)) : Math.max(60, Math.ceil(maxData / 15) * 15));
    const yPos = (v) => padT + plotH - (Math.min(maxY, v) / maxY) * plotH;
    const threshY = yPos(habit.threshold);

    let svgBody = '';

    // Horizontal subtle guides
    [0, 0.5, 1].forEach((f) => {
      const gy = padT + plotH * (1 - f);
      const gv = Math.round(maxY * f);
      svgBody += `<line x1="${padL}" y1="${gy}" x2="${w - padR}" y2="${gy}" stroke="rgba(90,115,92,0.12)" stroke-width="1"/>`;
      svgBody += `<text x="${padL - 5}" y="${gy + 3}" text-anchor="end" font-size="9.5" fill="#8a968b">${gv}</text>`;
    });

    // Threshold dashed line + clear top legend badge (never overlaps tall bars)
    svgBody += `<line x1="${padL}" y1="${threshY}" x2="${w - padR}" y2="${threshY}" stroke="#c99248" stroke-dasharray="4 3" stroke-width="1.2"/>`;
    svgBody += `<line x1="${w - 94}" y1="10" x2="${w - 78}" y2="10" stroke="#c99248" stroke-dasharray="3 2" stroke-width="1.5"/>`;
    svgBody += `<text x="${w - padR}" y="13" text-anchor="end" font-size="10" fill="#a87028" font-weight="600">目标 ${habit.threshold}${habit.unit}</text>`;

    const stepX = plotW / days.length;

    if (isLine) {
      const validPts = [];
      days.forEach((d, idx) => {
        const cx = padL + idx * stepX + stepX / 2;
        if (d.status) {
          validPts.push({ x: cx, y: yPos(d.val), d });
        }
        if (idx % 2 === 0 || idx === days.length - 1) {
          svgBody += `<text x="${cx}" y="${h - 6}" text-anchor="middle" font-size="9.5" fill="#8a968b">${d.short}</text>`;
        }
      });

      if (validPts.length >= 2) {
        const pathD = validPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
        const areaD = `${pathD} L ${validPts[validPts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${validPts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;
        svgBody += `<path d="${areaD}" fill="rgba(78, 128, 91, 0.12)"/>`;
        svgBody += `<path d="${pathD}" fill="none" stroke="#4e805b" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;
      }

      validPts.forEach((p) => {
        const col = p.d.status === 'sprout' ? '#85be62' : '#4e805b';
        svgBody += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.6" fill="${col}" stroke="#fffdf8" stroke-width="1.5"><title>${p.d.date}: ${p.d.val}${habit.unit}</title></circle>`;
      });
    } else {
      const barW = Math.max(8, stepX * 0.56);
      days.forEach((d, idx) => {
        const cx = padL + idx * stepX + stepX / 2;
        if (d.val > 0) {
          const y = yPos(d.val);
          const bh = Math.max(3, padT + plotH - y);
          const col = d.status === 'sprout' ? '#98cb76' : (habit.id === 'reading' ? '#dfa839' : '#4e845c');
          svgBody += `<rect x="${(cx - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="3.5" fill="${col}"><title>${d.date}: ${d.val}${habit.unit}</title></rect>`;
        } else {
          svgBody += `<rect x="${(cx - barW / 2).toFixed(1)}" y="${(padT + plotH - 2).toFixed(1)}" width="${barW.toFixed(1)}" height="2" rx="1" fill="rgba(90,115,92,0.16)"/>`;
        }
        if (idx % 2 === 0 || idx === days.length - 1) {
          svgBody += `<text x="${cx}" y="${h - 6}" text-anchor="middle" font-size="9.5" fill="#8a968b">${d.short}</text>`;
        }
      });
    }

    container.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="100%" height="156" role="img" aria-label="${habit.name}近14天趋势图">${svgBody}</svg>`;
  }

  Grove.Stats = {
    computeSummary,
    renderKPIs,
    renderCalendarHeatmap,
    renderTrendChart
  };
})();
