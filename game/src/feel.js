// Solaris Circuit — Camera lookahead, dynamic zoom, screen shake, and motorsport callouts
window.Solaris = window.Solaris || {};

function createGameFeel() {
  return {
    camX: 0,
    camY: 0,
    camZoom: 0.92,
    zoomMode: 0, // 0: Dynamic, 1: Close, 2: Wide
    shakeMag: 0,
    shakeX: 0,
    shakeY: 0,
    boostPulse: 0,
    calloutText: '',
    calloutColor: '#fde68a',
    calloutTimer: 0,
    sectorDeltaText: '',
    sectorDeltaFaster: true,
    sectorDeltaTimer: 0,
  };
}

function snapCameraToCar(feel, car) {
  feel.camX = car.x;
  feel.camY = car.y;
  feel.camZoom = 0.94;
}

function triggerScreenShake(feel, amount) {
  feel.shakeMag = Math.min(18, Math.max(feel.shakeMag, amount));
}

function triggerCallout(feel, text, color) {
  feel.calloutText = text;
  feel.calloutColor = color || '#fde68a';
  feel.calloutTimer = 1.45;
}

function triggerSectorDelta(feel, deltaSec) {
  if (deltaSec === null || !Number.isFinite(deltaSec)) return;
  const faster = deltaSec <= 0;
  const sign = faster ? '-' : '+';
  feel.sectorDeltaText = `${sign}${Math.abs(deltaSec).toFixed(2)}s`;
  feel.sectorDeltaFaster = faster;
  feel.sectorDeltaTimer = 2.6;
}

function cycleCameraMode(feel) {
  feel.zoomMode = (feel.zoomMode + 1) % 3;
  return ['DYN', 'CLOSE', 'WIDE'][feel.zoomMode];
}

function updateGameFeel(feel, targetCar, dt) {
  if (!targetCar) return;

  // Velocity-projected camera lookahead so upcoming corners stay clearly visible
  const lookAhead = 0.28;
  const desiredX = targetCar.x + targetCar.vx * lookAhead;
  const desiredY = targetCar.y + targetCar.vy * lookAhead;

  const smooth = 1 - Math.exp(-7.5 * dt);
  feel.camX += (desiredX - feel.camX) * smooth;
  feel.camY += (desiredY - feel.camY) * smooth;

  // Dynamic speed-responsive zoom
  const speedRatio = Math.min(1.2, targetCar.speed / 650);
  let targetZoom;
  if (feel.zoomMode === 1) {
    targetZoom = 1.08 - speedRatio * 0.14;
  } else if (feel.zoomMode === 2) {
    targetZoom = 0.72 - speedRatio * 0.08;
  } else {
    targetZoom = 0.98 - speedRatio * 0.21;
  }

  if (targetCar.nitroActive || targetCar.driftBoostTimer > 0) {
    targetZoom -= 0.045;
    feel.boostPulse = Math.min(1, feel.boostPulse + dt * 5);
  } else {
    feel.boostPulse = Math.max(0, feel.boostPulse - dt * 3.2);
  }
  feel.camZoom += (targetZoom - feel.camZoom) * Math.min(1, dt * 4.5);

  // Subtle kerb vibration + decaying impact shake
  let microRumble = 0;
  if (targetCar.surface === 'kerb' && targetCar.speed > 180) microRumble = 1.6;
  else if (targetCar.surface === 'offtrack' && targetCar.speed > 120) microRumble = 2.2;

  const totalShake = feel.shakeMag + microRumble;
  if (totalShake > 0.05) {
    const ang = Math.random() * Math.PI * 2;
    feel.shakeX = Math.cos(ang) * totalShake;
    feel.shakeY = Math.sin(ang) * totalShake;
  } else {
    feel.shakeX = 0;
    feel.shakeY = 0;
  }
  feel.shakeMag = Math.max(0, feel.shakeMag - dt * 26);

  if (feel.calloutTimer > 0) feel.calloutTimer = Math.max(0, feel.calloutTimer - dt);
  if (feel.sectorDeltaTimer > 0) feel.sectorDeltaTimer = Math.max(0, feel.sectorDeltaTimer - dt);
}

window.Solaris.Feel = {
  createGameFeel,
  snapCameraToCar,
  triggerScreenShake,
  triggerCallout,
  triggerSectorDelta,
  cycleCameraMode,
  updateGameFeel,
};
