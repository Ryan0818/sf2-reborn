import { audioEngine } from './audioEngine';

export type BgmTrack = 'none' | 'lobby' | 'countdown' | 'climax' | 'victory' | 'defeat';

function midiToFreq(m: number): number {
  return 440 * Math.pow(2, (m - 69) / 12);
}

// D Minor Military Electronic-Orchestral Progression (64 steps = 4 bars of 16th notes)
// Chords: Dm (0..15), Bb (16..31), C (32..47), A7/Dm turnaround (48..63)
const LOBBY_BASS_MIDI = [
  38, 0, 38, 38, 0, 38, 41, 0, 38, 0, 38, 45, 0, 43, 41, 0,
  34, 0, 34, 34, 0, 34, 38, 0, 34, 0, 34, 41, 0, 38, 34, 0,
  36, 0, 36, 36, 0, 36, 40, 0, 36, 0, 36, 43, 0, 40, 36, 0,
  33, 0, 33, 33, 0, 33, 37, 0, 33, 37, 40, 0, 45, 43, 40, 37,
];

const LOBBY_BRASS_MIDI = [
  62, 0, 0, 62, 0, 65, 69, 0, 67, 0, 65, 0, 62, 0, 0, 0,
  58, 0, 0, 58, 0, 62, 65, 0, 62, 0, 60, 0, 58, 0, 0, 0,
  60, 0, 0, 60, 0, 64, 67, 0, 72, 0, 71, 0, 67, 0, 0, 0,
  69, 0, 0, 69, 0, 67, 65, 0, 64, 0, 61, 0, 64, 67, 69, 0,
];

const LOBBY_PAD_CHORDS: number[][] = [
  [50, 53, 57, 62], // Dm
  [46, 50, 53, 58], // Bb
  [48, 52, 55, 60], // C
  [45, 49, 52, 57], // A
];

const CLIMAX_BASS_MIDI = [
  38, 38, 50, 38, 38, 38, 50, 41, 38, 38, 50, 38, 45, 43, 41, 40,
  34, 34, 46, 34, 34, 34, 46, 38, 36, 36, 48, 36, 40, 43, 45, 48,
];

const CLIMAX_ARP_MIDI = [
  62, 65, 69, 74, 69, 65, 62, 69, 62, 65, 69, 74, 72, 69, 67, 65,
  58, 62, 65, 70, 65, 62, 60, 64, 67, 72, 69, 67, 64, 61, 64, 69,
];

class BgmController {
  private currentTrack: BgmTrack = 'none';
  private timerId: number | null = null;
  private step = 0;
  private nextNoteTime = 0;

  public getTrack(): BgmTrack {
    return this.currentTrack;
  }

  public setTrack(track: BgmTrack): void {
    if (this.currentTrack === track && track !== 'victory' && track !== 'defeat') return;
    this.stop();
    this.currentTrack = track;
    if (track === 'none') return;

    const ctx = audioEngine.unlock();
    if (!ctx || !audioEngine.bgmGain) return;

    if (track === 'victory') {
      this.playVictoryFanfare(ctx, audioEngine.bgmGain);
      return;
    }
    if (track === 'defeat') {
      this.playDefeatSting(ctx, audioEngine.bgmGain);
      return;
    }

    this.step = 0;
    this.nextNoteTime = ctx.currentTime + 0.06;
    this.timerId = window.setInterval(() => this.scheduler(), 30);
  }

  public stop(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    this.currentTrack = 'none';
  }

  private scheduler(): void {
    const ctx = audioEngine.ctx;
    const out = audioEngine.bgmGain;
    if (!ctx || !out || ctx.state !== 'running') return;

    const bpm =
      this.currentTrack === 'lobby'
        ? 128
        : this.currentTrack === 'countdown'
        ? 138
        : 152; // climax!
    const secPer16th = 60 / bpm / 4;

    while (this.nextNoteTime < ctx.currentTime + 0.14) {
      if (this.currentTrack === 'lobby') {
        this.scheduleLobbyStep(ctx, out, this.step, this.nextNoteTime, secPer16th);
      } else if (this.currentTrack === 'countdown') {
        this.scheduleCountdownStep(ctx, out, this.step, this.nextNoteTime, secPer16th);
      } else if (this.currentTrack === 'climax') {
        this.scheduleClimaxStep(ctx, out, this.step, this.nextNoteTime, secPer16th);
      }
      this.nextNoteTime += secPer16th;
      this.step = (this.step + 1) % 64;
    }
  }

  private scheduleLobbyStep(
    ctx: AudioContext,
    out: GainNode,
    step: number,
    time: number,
    dur: number
  ): void {
    // 1) Electronic Drum Kit: Kick / Snare / Hi-Hat
    const inBar = step % 16;
    if (inBar === 0 || inBar === 6 || inBar === 8 || inBar === 14) {
      this.triggerKick(ctx, out, time, 0.52, 130, 42);
    }
    if (inBar === 4 || inBar === 12) {
      this.triggerSnare(ctx, out, time, 0.32);
    }
    if (inBar % 2 === 0 || inBar === 15) {
      this.triggerHat(ctx, out, time, inBar % 4 === 2 ? 0.12 : 0.06, inBar === 15 ? 0.09 : 0.04);
    }

    // 2) Driving Sawtooth Synth Bass
    const bassNote = LOBBY_BASS_MIDI[step];
    if (bassNote > 0) {
      this.triggerSynthBass(ctx, out, midiToFreq(bassNote), time, dur * 1.4, 0.28, 1200);
    }

    // 3) Orchestral String Pad on bar starts
    if (inBar === 0) {
      const chord = LOBBY_PAD_CHORDS[Math.floor(step / 16) % 4];
      this.triggerStringPad(ctx, out, chord, time, dur * 16, 0.075);
    }

    // 4) Bold Brass Lead Melody
    const brassNote = LOBBY_BRASS_MIDI[step];
    if (brassNote > 0) {
      this.triggerBrassLead(ctx, out, midiToFreq(brassNote), time, dur * 2.2, 0.13);
    }

    // 5) Subtle SF2 Tactical Radar Scan "bip" every 2 bars
    if (step === 0 || step === 32) {
      this.triggerRadarBlip(ctx, out, time, 1850, 0.05);
    }
  }

  private scheduleCountdownStep(
    ctx: AudioContext,
    out: GainNode,
    step: number,
    time: number,
    dur: number
  ): void {
    const inBar = step % 16;
    if (inBar % 4 === 0) {
      this.triggerKick(ctx, out, time, 0.58, 145, 38);
    }
    if (inBar % 2 === 0) {
      this.triggerSynthBass(ctx, out, midiToFreq(38 + (inBar >= 12 ? 3 : 0)), time, dur * 1.3, 0.25, 950);
    }
    if (inBar === 0 || inBar === 8) {
      this.triggerRadarBlip(ctx, out, time, inBar === 0 ? 1500 : 1200, 0.07);
    }
    if (inBar === 12 || inBar === 14) {
      this.triggerSnare(ctx, out, time, 0.22);
    }
  }

  private scheduleClimaxStep(
    ctx: AudioContext,
    out: GainNode,
    step: number,
    time: number,
    dur: number
  ): void {
    const s32 = step % 32;
    const inBar = step % 16;
    // Urgent heartbeat double-kick + rapid drums
    if (inBar === 0 || inBar === 2 || inBar === 8 || inBar === 10 || inBar === 14) {
      this.triggerKick(ctx, out, time, 0.62, 165, 36);
    }
    if (inBar === 4 || inBar === 12) {
      this.triggerSnare(ctx, out, time, 0.36);
    }
    this.triggerHat(ctx, out, time, inBar % 2 === 0 ? 0.08 : 0.045, 0.03);

    // Aggressive 16th-note pulse bass
    this.triggerSynthBass(ctx, out, midiToFreq(CLIMAX_BASS_MIDI[s32]), time, dur * 0.95, 0.29, 1750);

    // Intense tactical synth arpeggio
    this.triggerBrassLead(ctx, out, midiToFreq(CLIMAX_ARP_MIDI[s32]), time, dur * 0.9, 0.11);

    // Low heartbeat thump on quarter beats
    if (inBar === 0 || inBar === 3) {
      this.triggerSubHeartbeat(ctx, out, time, 0.35);
    }
  }

  private triggerKick(
    ctx: AudioContext,
    out: GainNode,
    t: number,
    vol: number,
    startHz: number,
    endHz: number
  ): void {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, t);
    osc.frequency.exponentialRampToValueAtTime(endHz, t + 0.11);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  private triggerSubHeartbeat(ctx: AudioContext, out: GainNode, t: number, vol: number): void {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(68, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.16);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + 0.19);
  }

  private triggerSnare(ctx: AudioContext, out: GainNode, t: number, vol: number): void {
    if (audioEngine.whiteNoiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = audioEngine.whiteNoiseBuffer;
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = 1850;
      filt.Q.value = 0.8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      src.connect(filt);
      filt.connect(g);
      g.connect(out);
      src.start(t);
      src.stop(t + 0.15);
    }
    const body = ctx.createOscillator();
    const bg = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(210, t);
    body.frequency.exponentialRampToValueAtTime(115, t + 0.08);
    bg.gain.setValueAtTime(vol * 0.6, t);
    bg.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    body.connect(bg);
    bg.connect(out);
    body.start(t);
    body.stop(t + 0.1);
  }

  private triggerHat(ctx: AudioContext, out: GainNode, t: number, vol: number, decay: number): void {
    if (!audioEngine.whiteNoiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = audioEngine.whiteNoiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + decay);
    src.connect(hp);
    hp.connect(g);
    g.connect(out);
    src.start(t);
    src.stop(t + decay + 0.01);
  }

  private triggerSynthBass(
    ctx: AudioContext,
    out: GainNode,
    freq: number,
    t: number,
    dur: number,
    vol: number,
    cutoff: number
  ): void {
    const osc = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);
    filt.type = 'lowpass';
    filt.Q.value = 3.2;
    filt.frequency.setValueAtTime(cutoff, t);
    filt.frequency.exponentialRampToValueAtTime(180, t + dur);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(filt);
    filt.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private triggerBrassLead(
    ctx: AudioContext,
    out: GainNode,
    freq: number,
    t: number,
    dur: number,
    vol: number
  ): void {
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const g = ctx.createGain();
    o1.type = 'sawtooth';
    o2.type = 'square';
    o1.frequency.setValueAtTime(freq, t);
    o2.frequency.setValueAtTime(freq * 1.004, t);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(420, t);
    filt.frequency.exponentialRampToValueAtTime(2400, t + 0.05);
    filt.frequency.exponentialRampToValueAtTime(900, t + dur);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o1.connect(filt);
    o2.connect(filt);
    filt.connect(g);
    g.connect(out);
    o1.start(t);
    o2.start(t);
    o1.stop(t + dur + 0.03);
    o2.stop(t + dur + 0.03);
  }

  private triggerStringPad(
    ctx: AudioContext,
    out: GainNode,
    midiNotes: number[],
    t: number,
    dur: number,
    vol: number
  ): void {
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 1150;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.25);
    g.gain.setValueAtTime(vol * 0.85, t + dur - 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    filt.connect(g);
    g.connect(out);
    for (const m of midiNotes) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(midiToFreq(m), t);
      osc.detune.value = (Math.random() - 0.5) * 10;
      osc.connect(filt);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    }
  }

  private triggerRadarBlip(
    ctx: AudioContext,
    out: GainNode,
    t: number,
    freq: number,
    vol: number
  ): void {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.14);
    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  private playVictoryFanfare(ctx: AudioContext, out: GainNode): void {
    const now = ctx.currentTime + 0.05;
    const notes: Array<[number, number, number]> = [
      [62, 0.0, 0.2],
      [66, 0.18, 0.2],
      [69, 0.36, 0.25],
      [74, 0.6, 0.9],
      [73, 0.6, 0.12],
      [74, 0.72, 1.3],
    ];
    for (const [m, offset, dur] of notes) {
      this.triggerBrassLead(ctx, out, midiToFreq(m), now + offset, dur, 0.2);
    }
    this.triggerStringPad(ctx, out, [50, 54, 57, 62], now + 0.6, 1.6, 0.12);
    this.triggerKick(ctx, out, now, 0.55, 130, 42);
    this.triggerKick(ctx, out, now + 0.36, 0.55, 130, 42);
    this.triggerKick(ctx, out, now + 0.6, 0.7, 150, 38);
  }

  private playDefeatSting(ctx: AudioContext, out: GainNode): void {
    const now = ctx.currentTime + 0.05;
    this.triggerStringPad(ctx, out, [50, 53, 57], now, 1.0, 0.13);
    this.triggerStringPad(ctx, out, [48, 52, 55], now + 0.85, 1.0, 0.12);
    this.triggerStringPad(ctx, out, [45, 48, 52, 57], now + 1.65, 1.6, 0.13);
    this.triggerSubHeartbeat(ctx, out, now, 0.45);
    this.triggerSubHeartbeat(ctx, out, now + 1.65, 0.4);
  }
}

export const bgm = new BgmController();
