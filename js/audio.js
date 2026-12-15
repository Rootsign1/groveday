(function () {
  const Grove = (window.Grove = window.Grove || {});

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.enabled = true;
    }

    setEnabled(flag) {
      this.enabled = !!flag;
    }

    _getCtx() {
      if (!this.enabled) return null;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    _tone(freq, startOffset, duration, type, peakGain) {
      const ctx = this._getCtx();
      if (!ctx) return;
      const now = ctx.currentTime + startOffset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(peakGain || 0.08, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.03);
    }

    // Warm pentatonic kalimba arpeggio when a tree grows
    playPlantTree(growthLevel) {
      const notes = [392.0, 493.88, 587.33]; // G4, B4, D5
      if (growthLevel >= 1.5) notes.push(783.99); // G5
      if (growthLevel >= 1.9) notes.push(987.77); // B5
      notes.forEach((f, idx) => {
        this._tone(f, idx * 0.075, 0.52, 'triangle', 0.065);
        this._tone(f * 2, idx * 0.075 + 0.01, 0.28, 'sine', 0.018);
      });
    }

    // Gentle dewdrop chime when a tiny sprout appears
    playPlantSprout() {
      this._tone(523.25, 0, 0.34, 'sine', 0.06);
      this._tone(659.25, 0.09, 0.42, 'triangle', 0.055);
    }

    // Subtle wooden chime tap for wish-tags & Memory Stroll
    playWoodTag() {
      this._tone(698.46, 0, 0.16, 'triangle', 0.045);
      this._tone(1046.5, 0.05, 0.24, 'sine', 0.022);
    }

    // Serene bell cadence when focus timer finishes
    playTimerComplete() {
      const chord = [440, 554.37, 659.25, 880];
      chord.forEach((f, i) => {
        this._tone(f, i * 0.14, 1.15, 'sine', 0.06);
      });
    }
  }

  Grove.Audio = new SoundEngine();
})();
