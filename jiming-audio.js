(function (global) {
  'use strict';

  class JimingAudioEngine {
    constructor(audioConfig) {
      this.config = Object.assign(
        {
          bgmSrc: 'assets/media/bgm.m4a',
          bgmTitle: 'Rain - Differences',
          bgmEnabled: true,
          bgmVolume: 0.36,
          sfxEnabled: true,
          zenNoiseDefault: false
        },
        audioConfig || {}
      );
      this.ctx = null;
      this.sfxEnabled = this.config.sfxEnabled !== false;
      this.bgmEnabled = this.config.bgmEnabled !== false;
      this.bgmEl = null;
      this.bgmPlaying = false;
      this.zenActive = false;
      this.zenNodes = null;
      this.zenBellTimer = null;
      this.onStateChange = null;
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    _resolveBgmSrc(src) {
      if (!src || src === 'assets/media/bgm.ogg') return 'assets/media/bgm.m4a';
      return src;
    }

    updateConfig(nextConfig) {
      if (!nextConfig) return;
      const prevSrc = this._resolveBgmSrc(this.config.bgmSrc);
      this.config = Object.assign({}, this.config, nextConfig);
      this.config.bgmSrc = this._resolveBgmSrc(this.config.bgmSrc);
      this.sfxEnabled = this.config.sfxEnabled !== false;
      if (this.bgmEl) {
        this.bgmEl.volume = Math.max(0, Math.min(1, Number(this.config.bgmVolume || 0.36)));
        if (this.config.bgmSrc !== prevSrc) {
          const wasPlaying = this.bgmPlaying;
          this.bgmEl.src = this.config.bgmSrc;
          if (wasPlaying && this.bgmEnabled) {
            this.bgmEl.play().catch(() => {});
          }
        }
      }
      this._notify();
    }

    _notify() {
      if (typeof this.onStateChange === 'function') {
        this.onStateChange({
          bgmPlaying: this.bgmPlaying,
          bgmEnabled: this.bgmEnabled,
          sfxEnabled: this.sfxEnabled,
          zenActive: this.zenActive
        });
      }
    }

    // ---------------------------------------------------------
    // 1. 青铜风铃声（非谐波金属泛音列 [1, 2.756, 5.404, 8.933]）
    // ---------------------------------------------------------
    playBronzeBell(pitch = 1.0, volumeScale = 1.0) {
      if (!this.sfxEnabled) return;
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const baseFreq = 528 * Math.max(0.5, Math.min(2.2, pitch));
      const ratios = [1, 2.756, 5.404, 8.933];
      const amps = [0.22, 0.11, 0.055, 0.028];
      const decays = [3.6, 2.4, 1.45, 0.85];

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.9 * volumeScale, now);
      master.connect(ctx.destination);

      // 撞击瞬间轻微金属敲击感
      const strikeOsc = ctx.createOscillator();
      const strikeGain = ctx.createGain();
      strikeOsc.type = 'triangle';
      strikeOsc.frequency.setValueAtTime(baseFreq * 4.2, now);
      strikeOsc.frequency.exponentialRampToValueAtTime(baseFreq * 1.8, now + 0.025);
      strikeGain.gain.setValueAtTime(0.14 * volumeScale, now);
      strikeGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.045);
      strikeOsc.connect(strikeGain);
      strikeGain.connect(master);
      strikeOsc.start(now);
      strikeOsc.stop(now + 0.05);

      // 泛音与余音颤音 (vibrato)
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(3.8, now);
      lfoGain.gain.setValueAtTime(2.6, now);
      lfo.connect(lfoGain);
      lfo.start(now);
      lfo.stop(now + 3.8);

      ratios.forEach((ratio, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(baseFreq * ratio, now);
        if (idx <= 1) {
          lfoGain.connect(osc.frequency);
        }
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(amps[idx] * volumeScale, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + decays[idx]);
        osc.connect(gain);
        gain.connect(master);
        osc.start(now);
        osc.stop(now + decays[idx] + 0.06);
      });
    }

    // ---------------------------------------------------------
    // 2. 点亮药师塔心灯（温暖五声音阶涌动 + 轻铃）
    // ---------------------------------------------------------
    playLanternIgnite(tierIndex = 1) {
      if (!this.sfxEnabled) return;
      const ctx = this.ensureContext();
      if (!ctx) return;

      // 宫商角徵羽五声音阶递增 (C5, D5, E5, G5, A5, C6, E6)
      const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1318.51];
      const idx = Math.max(0, Math.min(pentatonic.length - 1, Number(tierIndex) - 1));
      const root = pentatonic[idx];
      const now = ctx.currentTime;

      // 暖光火苗涌动声 (Filtered Soft Noise)
      const bufSize = Math.floor(ctx.sampleRate * 0.45);
      const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.16));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(420, now);
      filter.frequency.exponentialRampToValueAtTime(1600, now + 0.35);
      filter.Q.setValueAtTime(1.5, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.08, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);

      // 暖金色谐波余韵
      [1, 1.5, 2].forEach((mult, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = i === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(root * mult, now + i * 0.035);
        g.gain.setValueAtTime(0.0001, now + i * 0.035);
        g.gain.linearRampToValueAtTime(0.11 / (i + 1), now + i * 0.035 + 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.65);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + i * 0.035);
        osc.stop(now + 1.72);
      });

      // 檐角铜铃轻微和鸣
      this.playBronzeBell(root / 528, 0.55);
    }

    // ---------------------------------------------------------
    // 3. 加盖 [愿] 字印章声（厚重印泥落纸 + 纸页回弹）
    // ---------------------------------------------------------
    playSealStamp() {
      if (!this.sfxEnabled) return;
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      // 印章厚重低频落桌
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);

      // 印泥宣纸摩擦短噪声
      const len = Math.floor(ctx.sampleRate * 0.08);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.025));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1250, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.18, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(ctx.destination);
      src.start(now);

      // 回响揭示清音
      setTimeout(() => {
        this.playBronzeBell(1.25, 0.45);
      }, 220);
    }

    // ---------------------------------------------------------
    // 4. 竹筒摇签与出签声
    // ---------------------------------------------------------
    playBambooShake() {
      if (!this.sfxEnabled) return;
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const hits = [0, 0.09, 0.17, 0.27, 0.35, 0.46];
      hits.forEach((offset, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        const base = 780 + (i % 3) * 190 + Math.random() * 80;
        osc.frequency.setValueAtTime(base, now + offset);
        osc.frequency.exponentialRampToValueAtTime(base * 0.62, now + offset + 0.035);
        g.gain.setValueAtTime(0.14, now + offset);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.045);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.05);
      });
    }

    playFortuneReveal() {
      if (!this.sfxEnabled) return;
      this.playBronzeBell(1.5, 0.65);
      setTimeout(() => this.playBronzeBell(2.0, 0.45), 140);
    }

    // ---------------------------------------------------------
    // 5. 古寺听风白噪音（微风细雨 + 偶发远处风铃）
    // ---------------------------------------------------------
    startZenNoise() {
      if (this.zenActive) return;
      const ctx = this.ensureContext();
      if (!ctx) return;

      const len = ctx.sampleRate * 3;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.035 * white) / 1.035;
        data[i] = lastOut * 2.4;
      }

      const source = ctx.createBufferSource();
      source.buffer = buf;
      source.loop = true;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(520, ctx.currentTime);

      // 微风呼吸起伏
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.14, ctx.currentTime);
      lfoGain.gain.setValueAtTime(240, ctx.currentTime);
      lfo.connect(lfoGain);
      lfoGain.connect(lp.frequency);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.001, ctx.currentTime);
      masterGain.gain.linearRampToValueAtTime(0.18, ctx.currentTime + 1.2);

      source.connect(lp);
      lp.connect(masterGain);
      masterGain.connect(ctx.destination);

      source.start();
      lfo.start();
      this.zenNodes = { source, lfo, masterGain };
      this.zenActive = true;

      // 每隔几秒偶发远处一声清越风铃
      this.zenBellTimer = global.setInterval(() => {
        if (!this.zenActive) return;
        const pitches = [0.88, 1.0, 1.18, 1.33];
        const p = pitches[Math.floor(Math.random() * pitches.length)];
        this.playBronzeBell(p, 0.3);
      }, 5200);

      this._notify();
    }

    stopZenNoise() {
      if (!this.zenActive) return;
      this.zenActive = false;
      if (this.zenBellTimer) {
        global.clearInterval(this.zenBellTimer);
        this.zenBellTimer = null;
      }
      if (this.zenNodes) {
        try {
          const ctx = this.ctx;
          if (ctx) {
            this.zenNodes.masterGain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
          }
          setTimeout(() => {
            try { this.zenNodes.source.stop(); } catch (_) {}
            try { this.zenNodes.lfo.stop(); } catch (_) {}
            this.zenNodes = null;
          }, 400);
        } catch (_) {
          this.zenNodes = null;
        }
      }
      this._notify();
    }

    toggleZenNoise() {
      if (this.zenActive) {
        this.stopZenNoise();
      } else {
        this.startZenNoise();
      }
      return this.zenActive;
    }

    // ---------------------------------------------------------
    // 6. 背景音乐管理
    // ---------------------------------------------------------
    _ensureBgmEl() {
      if (!this.bgmEl) {
        const audio = new Audio();
        audio.loop = true;
        audio.preload = 'auto';
        audio.src = this._resolveBgmSrc(this.config.bgmSrc);
        audio.volume = Math.max(0, Math.min(1, Number(this.config.bgmVolume || 0.36)));
        audio.addEventListener('play', () => {
          this.bgmPlaying = true;
          this._notify();
        });
        audio.addEventListener('pause', () => {
          this.bgmPlaying = false;
          this._notify();
        });
        this.bgmEl = audio;
      }
      return this.bgmEl;
    }

    tryAutoStartBgm() {
      if (!this.bgmEnabled || this.bgmPlaying) return;
      const src = this._resolveBgmSrc(this.config.bgmSrc);
      if (!src) return;
      const el = this._ensureBgmEl();
      el.volume = Math.max(0, Math.min(1, Number(this.config.bgmVolume || 0.36)));
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          this.bgmPlaying = false;
          this._notify();
        });
      }
    }

    isBgmPlaying() {
      return Boolean(this.bgmPlaying);
    }

    toggleBgm() {
      const el = this._ensureBgmEl();
      const currentlyActive = this.bgmPlaying || (!el.paused && !el.ended);
      if (currentlyActive) {
        this.bgmEnabled = false;
        this.bgmPlaying = false;
        el.pause();
        this._notify();
        return false;
      }
      this.bgmEnabled = true;
      this.bgmPlaying = true;
      this._notify();
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          this.bgmPlaying = false;
          this.bgmEnabled = false;
          this._notify();
        });
      }
      return true;
    }

    toggleSfx() {
      this.sfxEnabled = !this.sfxEnabled;
      this._notify();
      return this.sfxEnabled;
    }
  }

  global.JimingAudioEngine = JimingAudioEngine;
})(window);
