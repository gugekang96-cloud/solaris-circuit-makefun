// Solaris Circuit — sound.
// Tiny WebAudio synth: engine hum tied to speed, countdown beeps, a drift
// squeal and a finish jingle. Everything is generated; no audio files.
(function (global) {
  'use strict';

  var ctx = null;
  var engineOsc = null, engineGain = null, engineFilter = null;
  var enabled = true;

  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {
      return false;
    }
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
    return true;
  }

  function setEngine(speedRatio, boosting, active) {
    if (!ctx || !enabled) return;
    var t = ctx.currentTime;
    var freq = 55 + speedRatio * 165 + (boosting ? 28 : 0);
    engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    engineFilter.frequency.setTargetAtTime(320 + speedRatio * 900, t, 0.08);
    engineGain.gain.setTargetAtTime(active ? 0.035 + speedRatio * 0.03 : 0, t, 0.09);
  }

  function beep(freq, dur, gain) {
    if (!ensure() || !enabled) return;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain || 0.06, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(g); g.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }

  function countBeep(final) {
    beep(final ? 880 : 440, final ? 0.42 : 0.16, 0.07);
  }

  function finishJingle() {
    if (!enabled) return;
    var notes = [523, 659, 784, 1046];
    notes.forEach(function (f, i) {
      setTimeout(function () { beep(f, 0.24, 0.06); }, i * 130);
    });
  }

  function toggle() {
    enabled = !enabled;
    if (!enabled && ctx) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    return enabled;
  }

  global.Solaris = global.Solaris || {};
  global.Solaris.Audio = {
    ensure: ensure,
    setEngine: setEngine,
    countBeep: countBeep,
    finishJingle: finishJingle,
    toggle: toggle,
    isEnabled: function () { return enabled; }
  };
})(window);
