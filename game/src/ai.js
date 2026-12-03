// Solaris Circuit — AI rival racing controller and Time Trial ghost recorder/playback
window.Solaris = window.Solaris || {};

function createAiBrain(profile, index) {
  return {
    skill: profile.skill,
    aggro: profile.aggro,
    baseLane: profile.laneBias,
    dynamicLane: profile.laneBias,
    laneTimer: 1.5 + index * 0.45,
    overtakeOffset: 0,
    nitroCooldown: 2.0 + index * 0.7,
  };
}

function updateAiDriver(car, circuit, allCars, playerCar, dt, isAttractMode) {
  const brain = car.ai;
  if (!brain) return;

  const pts = circuit.points;
  const n = circuit.count;
  const halfW = circuit.halfWidth;

  // Periodic subtle racing-line variation so packs stay lively
  brain.laneTimer -= dt;
  if (brain.laneTimer <= 0) {
    brain.laneTimer = 1.8 + Math.random() * 2.2;
    brain.dynamicLane = brain.baseLane + (Math.random() - 0.5) * 0.24;
  }

  // Overtake detection: check if a slower car is directly ahead
  let avoidShift = 0;
  for (let i = 0; i < allCars.length; i++) {
    const other = allCars[i];
    if (other === car) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 140 || dist < 1) continue;

    const fwd = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
    const side = -dx * Math.sin(car.angle) + dy * Math.cos(car.angle);
    if (fwd > 12 && fwd < 125 && Math.abs(side) < 38) {
      avoidShift += side >= 0 ? -0.52 : 0.52;
    }
  }
  brain.overtakeOffset += (avoidShift - brain.overtakeOffset) * Math.min(1, dt * 4.5);

  // Speed-adaptive lookahead point on circuit spline
  const lookSteps = Math.max(7, Math.min(20, Math.round(7 + car.speed * 0.022)));
  const targetIdx = (car.splineIndex + lookSteps) % n;
  const farIdx = (car.splineIndex + lookSteps + 10) % n;
  const targetPt = pts[targetIdx];
  const farPt = pts[farIdx];

  // Hug apex on curved sections
  const apexBias = Math.abs(targetPt.curvature) > 0.0018
    ? Math.sign(targetPt.curvature) * 0.42
    : 0;

  const laneFrac = Math.max(-0.68, Math.min(0.68, brain.dynamicLane * 0.55 + apexBias + brain.overtakeOffset));
  const tx = targetPt.x + targetPt.nx * halfW * laneFrac;
  const ty = targetPt.y + targetPt.ny * halfW * laneFrac;

  const desiredAngle = Math.atan2(ty - car.y, tx - car.x);
  let angleErr = desiredAngle - car.angle;
  while (angleErr > Math.PI) angleErr -= Math.PI * 2;
  while (angleErr < -Math.PI) angleErr += Math.PI * 2;

  car.steer = Math.max(-1, Math.min(1, angleErr * 2.6));

  // Cornering speed target + fair rubber-banding against player
  let paceMul = brain.skill;
  if (!isAttractMode && playerCar && !playerCar.finished && !car.finished) {
    const gap = car.totalProgress - playerCar.totalProgress;
    if (gap > 0.22) paceMul *= 0.92;
    else if (gap < -0.20) paceMul *= 1.07;
  }

  const cornerSpeed = Math.min(targetPt.recommendedSpeed, farPt.recommendedSpeed * 1.06) * paceMul;
  const absAngleErr = Math.abs(angleErr);

  if (car.speed > cornerSpeed + 45 || absAngleErr > 0.72) {
    car.throttle = 0.15;
    car.brake = Math.min(1, (car.speed - cornerSpeed) / 140 + (absAngleErr > 0.8 ? 0.45 : 0));
  } else if (car.speed > cornerSpeed) {
    car.throttle = 0.62;
    car.brake = 0;
  } else {
    car.throttle = 1.0;
    car.brake = 0;
  }

  // Opportunistic drifting in tight sweepers for visual flair & speed
  car.handbrake = absAngleErr > 0.44 && car.speed > 310 && Math.abs(targetPt.curvature) > 0.0022;

  // Use nitro on straights when aligned
  brain.nitroCooldown -= dt;
  const onStraight = Math.abs(targetPt.curvature) < 0.0011 && Math.abs(farPt.curvature) < 0.0014 && absAngleErr < 0.18;
  car.nitroInput = onStraight && car.nitro > 45 && brain.nitroCooldown <= 0;
  if (car.nitroInput && car.nitro < 18) {
    brain.nitroCooldown = 4.0;
  }
}

// --- Ghost Car Recorder & Interpolated Player (Time Trial) ---
function createGhostRecorder() {
  return {
    samples: [],
    timer: 0,
    interval: 0.08, // 12.5 Hz compact samples
  };
}

function recordGhostSample(recorder, car, lapTime, dt) {
  recorder.timer += dt;
  if (recorder.samples.length === 0 || recorder.timer >= recorder.interval) {
    recorder.timer = 0;
    recorder.samples.push([
      Math.round(lapTime * 1000) / 1000,
      Math.round(car.x * 10) / 10,
      Math.round(car.y * 10) / 10,
      Math.round(car.angle * 1000) / 1000,
    ]);
  }
}

function sampleGhostAtTime(ghostSamples, lapTime) {
  if (!ghostSamples || ghostSamples.length < 2) return null;
  const last = ghostSamples[ghostSamples.length - 1];
  const t = lapTime % Math.max(0.1, last[0]);

  // Binary search bracket
  let lo = 0;
  let hi = ghostSamples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (ghostSamples[mid][0] <= t) lo = mid;
    else hi = mid;
  }

  const a = ghostSamples[lo];
  const b = ghostSamples[hi];
  const span = Math.max(0.0001, b[0] - a[0]);
  const f = Math.max(0, Math.min(1, (t - a[0]) / span));

  let da = b[3] - a[3];
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;

  return {
    x: a[1] + (b[1] - a[1]) * f,
    y: a[2] + (b[2] - a[2]) * f,
    angle: a[3] + da * f,
  };
}

window.Solaris.AI = {
  createAiBrain,
  updateAiDriver,
  createGhostRecorder,
  recordGhostSample,
  sampleGhostAtTime,
};
