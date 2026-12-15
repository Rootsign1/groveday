(function () {
  const Grove = (window.Grove = window.Grove || {});

  const RING_CIRCUMFERENCE = 2 * Math.PI * 84; // 527.79

  class FocusTimer {
    constructor(callbacks) {
      this.callbacks = callbacks || {};
      this.mode = 'countdown'; // 'countdown' | 'stopwatch'
      this.targetSeconds = 20 * 60;
      this.elapsedSeconds = 0;
      this.running = false;
      this.tickHandle = null;
      this.lastTickMs = 0;
      this.selectedHabitId = 'reading';
      this.selectedSubTag = 'cardio';
      this.habits = [];

      this._bindDOM();
    }

    _bindDOM() {
      this.els = {
        modeBtns: document.querySelectorAll('[data-timer-mode]'),
        habitSelect: document.getElementById('timerHabitSelect'),
        subTagWrap: document.getElementById('timerSubTagWrap'),
        subTagPills: document.getElementById('timerSubTagPills'),
        presetRow: document.getElementById('timerPresetRow'),
        presetChips: document.querySelectorAll('#timerPresetRow .preset-chip'),
        ringProgress: document.getElementById('timerRingProgress'),
        display: document.getElementById('timerDisplay'),
        statusText: document.getElementById('timerStatusText'),
        btnStartPause: document.getElementById('btnTimerStartPause'),
        btnReset: document.getElementById('btnTimerReset'),
        plantBox: document.getElementById('timerPlantBox'),
        elapsedSummary: document.getElementById('timerElapsedSummary'),
        noteInput: document.getElementById('timerNoteInput'),
        btnPlantNow: document.getElementById('btnTimerPlantNow')
      };

      this.els.modeBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          if (this.running) return;
          this.mode = btn.dataset.timerMode;
          this.els.modeBtns.forEach((b) => b.classList.toggle('active', b === btn));
          this.els.presetRow.classList.toggle('hidden', this.mode !== 'countdown');
          this.reset();
        });
      });

      this.els.presetChips.forEach((chip) => {
        chip.addEventListener('click', () => {
          if (this.running) return;
          const mins = Number(chip.dataset.mins) || 20;
          this.targetSeconds = mins * 60;
          this.els.presetChips.forEach((c) => c.classList.toggle('active', c === chip));
          this.reset();
        });
      });

      this.els.habitSelect.addEventListener('change', () => {
        this.selectedHabitId = this.els.habitSelect.value;
        this._renderSubTags();
        this._updatePlantSummary();
      });

      this.els.btnStartPause.addEventListener('click', () => {
        if (this.running) this.pause();
        else this.start();
      });

      this.els.btnReset.addEventListener('click', () => this.reset());

      this.els.btnPlantNow.addEventListener('click', () => {
        const habit = this.habits.find((h) => h.id === this.selectedHabitId);
        if (!habit) return;
        const mins = Math.max(1, Math.round(this.elapsedSeconds / 60));
        const val = habit.unit === '小时' ? +(this.elapsedSeconds / 3600).toFixed(1) : mins;
        const note = this.els.noteInput.value.trim();
        this.pause();
        if (this.callbacks.onPlantFromTimer) {
          this.callbacks.onPlantFromTimer({
            habit,
            value: Math.max(habit.step || 1, val),
            subTag: habit.subTags ? this.selectedSubTag : null,
            note
          });
        }
        this.els.noteInput.value = '';
        this.reset();
      });

      this._renderDisplay();
    }

    setHabits(habits) {
      this.habits = (habits || []).filter((h) => !h.archived && h.metricType === 'duration');
      const sel = this.els.habitSelect;
      const prev = this.selectedHabitId;
      sel.innerHTML = '';
      if (!this.habits.length) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = '暂无时长类习惯';
        sel.appendChild(opt);
        return;
      }
      this.habits.forEach((h) => {
        const opt = document.createElement('option');
        opt.value = h.id;
        opt.textContent = `${h.name}（门槛 ${h.threshold} ${h.unit}）`;
        sel.appendChild(opt);
      });
      if (this.habits.some((h) => h.id === prev)) {
        sel.value = prev;
      } else {
        this.selectedHabitId = this.habits[0].id;
        sel.value = this.selectedHabitId;
      }
      this._renderSubTags();
      this._updatePlantSummary();
    }

    _renderSubTags() {
      const habit = this.habits.find((h) => h.id === this.selectedHabitId);
      if (!habit || !Array.isArray(habit.subTags) || !habit.subTags.length) {
        this.els.subTagWrap.classList.add('hidden');
        return;
      }
      this.els.subTagWrap.classList.remove('hidden');
      if (!habit.subTags.some((s) => s.id === this.selectedSubTag)) {
        this.selectedSubTag = habit.subTags[0].id;
      }
      this.els.subTagPills.innerHTML = '';
      habit.subTags.forEach((st) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'subtag-pill' + (st.id === this.selectedSubTag ? ' active' : '');
        btn.textContent = st.label;
        btn.addEventListener('click', () => {
          this.selectedSubTag = st.id;
          this._renderSubTags();
        });
        this.els.subTagPills.appendChild(btn);
      });
    }

    start() {
      if (this.running) return;
      if (this.mode === 'countdown' && this.elapsedSeconds >= this.targetSeconds) {
        this.elapsedSeconds = 0;
      }
      this.running = true;
      this.lastTickMs = Date.now();
      this.els.btnStartPause.textContent = '暂停';
      this.els.statusText.textContent = '正在安静专注中…';

      this.tickHandle = setInterval(() => {
        const now = Date.now();
        const deltaSec = (now - this.lastTickMs) / 1000;
        this.lastTickMs = now;
        this.elapsedSeconds += deltaSec;

        if (this.mode === 'countdown' && this.elapsedSeconds >= this.targetSeconds) {
          this.elapsedSeconds = this.targetSeconds;
          this.pause();
          this.els.statusText.textContent = '本次专注完成，可以种树啦！';
          Grove.Audio.playTimerComplete();
        }
        this._renderDisplay();
        this._updatePlantSummary();
      }, 250);
      this._renderDisplay();
    }

    pause() {
      this.running = false;
      if (this.tickHandle) {
        clearInterval(this.tickHandle);
        this.tickHandle = null;
      }
      this.els.btnStartPause.textContent = this.elapsedSeconds > 0 ? '继续专注' : '开始专注';
      if (this.elapsedSeconds > 0 && !(this.mode === 'countdown' && this.elapsedSeconds >= this.targetSeconds)) {
        this.els.statusText.textContent = '已暂停，可继续或直接种树';
      }
      this._updatePlantSummary();
    }

    reset() {
      this.pause();
      this.elapsedSeconds = 0;
      this.els.btnStartPause.textContent = '开始专注';
      this.els.statusText.textContent = '准备开始专注';
      this.els.plantBox.classList.add('hidden');
      this._renderDisplay();
    }

    _formatMMSS(totalSec) {
      const s = Math.max(0, Math.round(totalSec));
      const mins = Math.floor(s / 60);
      const secs = s % 60;
      return `${mins < 10 ? '0' + mins : mins}:${secs < 10 ? '0' + secs : secs}`;
    }

    _renderDisplay() {
      let shownSec = this.elapsedSeconds;
      let progress = 0;
      if (this.mode === 'countdown') {
        shownSec = Math.max(0, this.targetSeconds - this.elapsedSeconds);
        progress = Math.min(1, this.elapsedSeconds / Math.max(1, this.targetSeconds));
      } else {
        progress = Math.min(1, (this.elapsedSeconds % 3600) / 3600);
      }

      this.els.display.textContent = this._formatMMSS(shownSec);
      const offset = RING_CIRCUMFERENCE * (1 - progress);
      this.els.ringProgress.style.strokeDasharray = RING_CIRCUMFERENCE.toFixed(2);
      this.els.ringProgress.style.strokeDashoffset = offset.toFixed(2);
    }

    _updatePlantSummary() {
      if (this.elapsedSeconds < 10) {
        this.els.plantBox.classList.add('hidden');
        return;
      }
      const habit = this.habits.find((h) => h.id === this.selectedHabitId);
      if (!habit) return;
      const mins = Math.max(1, Math.round(this.elapsedSeconds / 60));
      const val = habit.unit === '小时' ? +(this.elapsedSeconds / 3600).toFixed(1) : mins;
      const reached = val >= habit.threshold;
      this.els.plantBox.classList.remove('hidden');
      this.els.elapsedSummary.textContent = reached
        ? `已专注约 ${val} ${habit.unit} · 达到门槛，将长成「${habit.name}」大树`
        : `已专注约 ${val} ${habit.unit} · 暂未满 ${habit.threshold} ${habit.unit}，可先种下鼓励嫩芽`;
    }
  }

  Grove.FocusTimer = FocusTimer;
})();
