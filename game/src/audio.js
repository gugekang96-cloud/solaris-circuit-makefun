// Solaris Circuit — Zero-asset procedural Web Audio motorsport synthesizer
window.Solaris = window.Solaris || {};

function createAudioEngine() {
  return {
    ctx: null,
    muted: false,
    started: false,
    masterGain: null,
    engineOscA: null,
    engineOscB: null,
    engineGain: null,
    screechGain: null,
    screechFilter: null,
    nitroGain: null,
  };
}

function initAudioContext(audio) {
  if (audio.started) {
    if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
    return;
  }
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    audio.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = audio.muted ? 0 : 0.34;
    master.connect(ctx.destination);
    audio.masterGain = master;

    // Dual-oscillator RPM engine synth
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 520;

    const engGain = ctx.createGain();
    engGain.gain.value = 0.0;

    const oscA = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.value = 68;

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = 136;

    oscA.connect(engFilter);
    oscB.connect(engFilter);
    engFilter.connect(engGain);
    engGain.connect(master);
    oscA.start();
    oscB.start();

    audio.engineOscA = oscA;
    audio.engineOscB = oscB;
    audio.engineGain = engGain;

    // Filtered noise buffer for tire screech & nitro rush
    const bufLen = ctx.sampleRate * 1.5;
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;

    const screechSrc = ctx.createBufferSource();
    screechSrc.buffer = noiseBuf;
    screechSrc.loop = true;

    const screechFilter = ctx.createBiquadFilter();
    screechFilter.type = 'bandpass';
    screechFilter.frequency.value = 1450;
    screechFilter.Q.value = 4.5;

    const screechGain = ctx.createGain();
    screechGain.gain.value = 0.0;

    screechSrc.connect(screechFilter);
    screechFilter.connect(screechGain);
    screechGain.connect(master);
    screechSrc.start();

    audio.screechFilter = screechFilter;
    audio.screechGain = screechGain;

    // Nitro turbine rush
    const nitroSrc = ctx.createBufferSource();
    nitroSrc.buffer = noiseBuf;
    nitroSrc.loop = true;

    const nitroFilter = ctx.createBiquadFilter();
    nitroFilter.type = 'bandpass';
    nitroFilter.frequency.value = 620;
    nitroFilter.Q.value = 1.4;

    const nitroGain = ctx.createGain();
    nitroGain.gain.value = 0.0;

    nitroSrc.connect(nitroFilter);
    nitroFilter.connect(nitroGain);
    nitroGain.connect(master);
    nitroSrc.start();
    audio.nitroGain = nitroGain;

    audio.started = true;
  } catch (_err) {
    // Audio unavailable in headless or restricted contexts; fail silently
  }
}

function toggleAudioMute(audio) {
  audio.muted = !audio.muted;
  if (audio.masterGain && audio.ctx) {
    audio.masterGain.gain.setTargetAtTime(audio.muted ? 0 : 0.34, audio.ctx.currentTime, 0.03);
  }
  return audio.muted;
}

function updateEngineAudio(audio, car, active) {
  if (!audio.started || !audio.ctx || !car) return;
  const now = audio.ctx.currentTime;

  if (!active || audio.muted) {
    audio.engineGain.gain.setTargetAtTime(0, now, 0.08);
    audio.screechGain.gain.setTargetAtTime(0, now, 0.06);
    audio.nitroGain.gain.setTargetAtTime(0, now, 0.06);
    return;
  }

  // Simulated 6-gear RPM curve for authentic pitch drop on upshifts
  const speedRatio = Math.min(1.15, car.speed / 650);
  const gearFloat = speedRatio * 5.2;
  const gearFrac = gearFloat - Math.floor(gearFloat);
  const rpmNorm = 0.28 + gearFrac * 0.62 + speedRatio * 0.25;
  const baseFreq = 58 + rpmNorm * 145 + (car.nitroActive ? 26 : 0);

  audio.engineOscA.frequency.setTargetAtTime(baseFreq, now, 0.04);
  audio.engineOscB.frequency.setTargetAtTime(baseFreq * 1.99, now, 0.04);
  audio.engineGain.gain.setTargetAtTime(0.11 + car.throttle * 0.09, now, 0.05);

  const slipNorm = car.drifting
    ? Math.min(1, Math.abs(car.lateralSpeed) / 145)
    : Math.max(0, (Math.abs(car.lateralSpeed) - 90) / 160);
  const targetScreech = car.surface === 'offtrack' ? slipNorm * 0.04 : slipNorm * 0.11;
  audio.screechGain.gain.setTargetAtTime(targetScreech, now, 0.04);
  audio.screechFilter.frequency.setTargetAtTime(1250 + slipNorm * 620, now, 0.05);

  const boostAmt = car.nitroActive ? 0.16 : (car.driftBoostTimer > 0 ? 0.11 : 0);
  audio.nitroGain.gain.setTargetAtTime(boostAmt, now, 0.05);
}

function playToneBeep(audio, freq, duration, type, gainVal) {
  if (!audio.started || !audio.ctx || audio.muted) return;
  const now = audio.ctx.currentTime;
  const osc = audio.ctx.createOscillator();
  const g = audio.ctx.createGain();
  osc.type = type || 'triangle';
  osc.frequency.setValueAtTime(freq, now);
  g.gain.setValueAtTime(gainVal || 0.2, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(g);
  g.connect(audio.masterGain);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function playCountdownBeep(audio, isGo) {
  playToneBeep(audio, isGo ? 880 : 440, isGo ? 0.34 : 0.16, 'triangle', 0.28);
}

function playDriftBoostSfx(audio, tier) {
  if (!audio.started || !audio.ctx || audio.muted) return;
  const freqs = [0, 520, 660, 840];
  playToneBeep(audio, freqs[tier] || 520, 0.18, 'sawtooth', 0.16);
  setTimeout(() => playToneBeep(audio, (freqs[tier] || 520) * 1.25, 0.22, 'triangle', 0.15), 55);
}

function playCollisionSfx(audio, intensity) {
  const vol = Math.min(0.32, 0.08 + intensity / 450);
  playToneBeep(audio, 95 + Math.random() * 35, 0.14, 'sawtooth', vol);
}

function playApexChime(audio) {
  playToneBeep(audio, 740, 0.11, 'sine', 0.14);
}

function playLapChime(audio, isFinalLap) {
  playToneBeep(audio, 587, 0.14, 'triangle', 0.22);
  setTimeout(() => playToneBeep(audio, isFinalLap ? 988 : 784, 0.24, 'triangle', 0.22), 110);
}

function playFinishFanfare(audio, isVictory) {
  const notes = isVictory ? [523, 659, 784, 1046] : [440, 523, 659];
  notes.forEach((n, idx) => {
    setTimeout(() => playToneBeep(audio, n, 0.28, 'triangle', 0.22), idx * 120);
  });
}

window.Solaris.Audio = {
  createAudioEngine,
  initAudioContext,
  toggleAudioMute,
  updateEngineAudio,
  playCountdownBeep,
  playDriftBoostSfx,
  playCollisionSfx,
  playApexChime,
  playLapChime,
  playFinishFanfare,
};
