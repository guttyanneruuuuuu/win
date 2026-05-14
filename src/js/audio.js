// 軽量サウンド (Web Audio API で完全合成 - ファイル不要)
class AudioSys {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.master = null;
    this._initialized = false;
  }

  _ensure() {
    if (this._initialized) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { this.enabled = false; return; }
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.25;
      this.master.connect(this.ctx.destination);
      this._initialized = true;
    } catch(e) {
      this.enabled = false;
    }
  }

  // ユーザーアクション時に呼ぶ(モバイルブラウザ対策)
  unlock() {
    this._ensure();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  setMuted(m) {
    this.enabled = !m;
    if (this.master) this.master.gain.value = m ? 0 : 0.25;
  }

  _tone({ freq = 440, type = 'sine', dur = 0.1, vol = 0.3, slide = 0, delay = 0 }) {
    if (!this.enabled) return;
    this._ensure();
    if (!this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slide) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), now + dur);
    }
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.05);
  }

  _noise({ dur = 0.1, vol = 0.3, freq = 800, q = 1, delay = 0 }) {
    if (!this.enabled) return;
    this._ensure();
    if (!this.ctx) return;
    const now = this.ctx.currentTime + delay;
    // 短いノイズバッファ
    const buf = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter); filter.connect(g); g.connect(this.master);
    src.start(now);
    src.stop(now + dur);
  }

  shot()        { this._tone({ freq: 880, type: 'square', dur: 0.06, vol: 0.18, slide: -300 }); }
  chargeShot()  {
    this._tone({ freq: 220, type: 'sawtooth', dur: 0.22, vol: 0.25, slide: 600 });
    this._noise({ dur: 0.18, vol: 0.12, freq: 800, q: 3 });
  }
  hit()         { this._noise({ dur: 0.08, vol: 0.22, freq: 600, q: 2 }); }
  hitMe()       { this._tone({ freq: 180, type: 'square', dur: 0.18, vol: 0.25, slide: -100 }); }
  ko()          {
    this._noise({ dur: 0.3, vol: 0.3, freq: 400, q: 1 });
    this._tone({ freq: 600, type: 'triangle', dur: 0.3, vol: 0.2, slide: -400 });
  }
  dash()        { this._tone({ freq: 400, type: 'triangle', dur: 0.15, vol: 0.18, slide: 400 }); }
  respawn()     {
    this._tone({ freq: 440, type: 'sine', dur: 0.1, vol: 0.18 });
    this._tone({ freq: 660, type: 'sine', dur: 0.12, vol: 0.18, delay: 0.08 });
    this._tone({ freq: 880, type: 'sine', dur: 0.15, vol: 0.18, delay: 0.18 });
  }
  win()         {
    this._tone({ freq: 523, type: 'triangle', dur: 0.18, vol: 0.25 });
    this._tone({ freq: 659, type: 'triangle', dur: 0.18, vol: 0.25, delay: 0.18 });
    this._tone({ freq: 784, type: 'triangle', dur: 0.18, vol: 0.25, delay: 0.36 });
    this._tone({ freq: 1046, type: 'triangle', dur: 0.32, vol: 0.28, delay: 0.54 });
  }
  lose()        {
    this._tone({ freq: 392, type: 'triangle', dur: 0.18, vol: 0.25 });
    this._tone({ freq: 311, type: 'triangle', dur: 0.18, vol: 0.25, delay: 0.18 });
    this._tone({ freq: 261, type: 'triangle', dur: 0.4, vol: 0.28, delay: 0.36 });
  }
  countdown(n)  {
    if (n > 0) this._tone({ freq: 660, type: 'sine', dur: 0.12, vol: 0.22 });
    else this._tone({ freq: 990, type: 'sine', dur: 0.25, vol: 0.28 });
  }
  click()       { this._tone({ freq: 600, type: 'sine', dur: 0.05, vol: 0.15 }); }
}

export const audio = new AudioSys();
