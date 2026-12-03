// Solaris Circuit — 2D arcade-sim slip-angle physics, drift boost tiers, drafting & collisions
window.Solaris = window.Solaris || {};

function createCarEntity(options) {
  const spec = options.spec;
  return {
    id: options.id,
    name: options.name,
    isPlayer: Boolean(options.isPlayer),
    spec,
    primary: options.primary || spec.primary,
    secondary: options.secondary || spec.secondary,
    trim: spec.trim,
    number: options.number || spec.number,
    shape: spec.shape,

    // Transform & kinematics
    x: options.x,
    y: options.y,
    vx: 0,
    vy: 0,
    angle: options.angle,
    angularVel: 0,
    speed: 0,
    forwardSpeed: 0,
    lateralSpeed: 0,
    steerVisual: 0,
    radius: 17,

    // Controls state
    throttle: 0,
    brake: 0,
    steer: 0,
    handbrake: false,
    nitroInput: false,

    // Drift & Boost mechanics
    drifting: false,
    driftTime: 0,
    driftTier: 0, // 0, 1 (Amber), 2 (Cyan), 3 (Solar)
    driftBoostTimer: 0,
    driftBoostStrength: 0,
    nitro: 55, // 0..100
    nitroActive: false,
    slipstreamCharge: 0, // 0..1 when drafting behind rival
    draftingTarget: null,

    // Track state
    splineIndex: options.splineIndex || 0,
    surface: 'asphalt', // asphalt | kerb | offtrack
    lap: 1,
    nextCheckpoint: 0,
    lapStartTime: 0,
    currentLapTime: 0,
    bestLapTime: Infinity,
    lapTimes: [],
    sectorTimes: [null, null, null],
    bestSectors: [Infinity, Infinity, Infinity],
    lastSectorIdx: 0,
    sectorStartTime: 0,
    totalProgress: 0,
    finished: false,
    finishTime: 0,
    wrongWayTimer: 0,

    // Telemetry
    topSpeedKmh: 0,
    driftBoostCount: 0,
    apexCount: 0,
    apexCooldown: 0,
    hitFlash: 0,
    ai: options.ai || null,
  };
}

function stepCarPhysics(car, circuit, dt, raceTime, callbacks) {
  const spec = car.spec;
  const proj = window.Solaris.Circuits.projectOntoCircuit(circuit, car.x, car.y, car.splineIndex);
  car.splineIndex = proj.index;

  const halfW = circuit.halfWidth;
  const onKerb = proj.absLateral > halfW * 0.86 && proj.absLateral <= halfW * 1.04;
  const offTrack = proj.absLateral > halfW * 1.04;
  car.surface = offTrack ? 'offtrack' : onKerb ? 'kerb' : 'asphalt';

  const cosA = Math.cos(car.angle);
  const sinA = Math.sin(car.angle);

  // Decompose velocity into local car frame
  let forwardVel = car.vx * cosA + car.vy * sinA;
  let lateralVel = -car.vx * sinA + car.vy * cosA;
  const absSpeed = Math.hypot(car.vx, car.vy);

  // Visual wheel steer smoothing
  car.steerVisual += (car.steer - car.steerVisual) * Math.min(1, dt * 14);

  // Drift initiation & sustain
  const wantDrift = car.handbrake && forwardVel > 195 && (Math.abs(car.steer) > 0.14 || Math.abs(lateralVel) > 55);
  if (wantDrift && !offTrack) {
    car.drifting = true;
    car.driftTime += dt * (0.85 + Math.min(0.65, Math.abs(lateralVel) / 190));
    car.nitro = Math.min(100, car.nitro + dt * 13.5);
    const prevTier = car.driftTier;
    if (car.driftTime >= 1.65) car.driftTier = 3;
    else if (car.driftTime >= 0.92) car.driftTier = 2;
    else if (car.driftTime >= 0.36) car.driftTier = 1;
    if (car.driftTier > prevTier && callbacks && callbacks.onDriftTierUp) {
      callbacks.onDriftTierUp(car, car.driftTier);
    }
  } else {
    if (car.drifting && car.driftTier > 0) {
      // Release drift boost surge!
      const tierPower = [0, 92, 148, 210][car.driftTier] * spec.driftBoostPower;
      const tierDur = [0, 0.55, 0.92, 1.35][car.driftTier];
      car.driftBoostStrength = Math.max(car.driftBoostStrength, tierPower);
      car.driftBoostTimer = Math.max(car.driftBoostTimer, tierDur);
      car.driftBoostCount += 1;
      if (callbacks && callbacks.onDriftRelease) {
        callbacks.onDriftRelease(car, car.driftTier);
      }
    }
    car.drifting = false;
    car.driftTime = 0;
    car.driftTier = 0;
  }

  // Nitro overdrive
  const useNitro = car.nitroInput && car.nitro > 4 && car.throttle > 0.1;
  car.nitroActive = useNitro;
  if (useNitro) {
    car.nitro = Math.max(0, car.nitro - dt * 31);
  } else {
    car.nitro = Math.min(100, car.nitro + dt * 2.4);
  }

  if (car.driftBoostTimer > 0) {
    car.driftBoostTimer = Math.max(0, car.driftBoostTimer - dt);
    if (car.driftBoostTimer <= 0) car.driftBoostStrength = 0;
  }

  // Speed ceiling & acceleration modifiers
  let speedCap = spec.topSpeed;
  let accelForce = spec.accel;

  if (offTrack) {
    speedCap *= 0.62;
    accelForce *= 0.68;
  } else if (onKerb) {
    speedCap *= 0.96;
  }

  if (car.slipstreamCharge > 0.15) {
    speedCap += 58 * car.slipstreamCharge;
    accelForce += 95 * car.slipstreamCharge;
    car.nitro = Math.min(100, car.nitro + dt * 8.5 * car.slipstreamCharge);
  }
  if (car.driftBoostTimer > 0) {
    speedCap += car.driftBoostStrength;
    accelForce += car.driftBoostStrength * 2.2;
  }
  if (car.nitroActive) {
    speedCap += 155;
    accelForce += 290;
  }

  // Longitudinal forces
  if (car.throttle > 0) {
    // Torque curve tapers smoothly near top speed
    const speedRatio = Math.max(0, forwardVel / speedCap);
    const torqueMul = Math.max(0.18, 1.15 - speedRatio * 0.85);
    forwardVel += car.throttle * accelForce * torqueMul * dt;
  }
  if (car.brake > 0) {
    if (forwardVel > 25) {
      forwardVel -= car.brake * spec.brake * dt;
    } else {
      forwardVel -= car.brake * 240 * dt;
      if (forwardVel < -160) forwardVel = -160;
    }
  }

  // Rolling & aerodynamic drag
  const baseDrag = offTrack ? 2.45 : (car.drifting ? 0.58 : 0.42);
  forwardVel -= forwardVel * baseDrag * dt;
  if (forwardVel > speedCap) {
    forwardVel += (speedCap - forwardVel) * Math.min(1, dt * 4.5);
  }

  // Steering dynamics
  const speedFactor = Math.min(1.0, absSpeed / 145);
  const highSpeedDamp = 1.0 - Math.min(0.28, (absSpeed / 900) * 0.28);
  const driftTurnBonus = car.drifting ? 1.24 : 1.0;
  const reverseSign = forwardVel >= -12 ? 1 : -1;
  const targetAngVel = car.steer * spec.turnRate * speedFactor * highSpeedDamp * driftTurnBonus * reverseSign;
  car.angularVel += (targetAngVel - car.angularVel) * Math.min(1, dt * 13);
  car.angle += car.angularVel * dt;

  // Lateral grip & drift slip decay
  const lateralGrip = offTrack ? 3.2 : (car.drifting ? spec.driftGrip : spec.grip);
  const newCos = Math.cos(car.angle);
  const newSin = Math.sin(car.angle);

  // Re-project existing velocity onto new heading to create natural slip angle
  const rotForward = car.vx * newCos + car.vy * newSin;
  const rotLateral = -car.vx * newSin + car.vy * newCos;
  // Blend forward velocity smoothly with newly accelerated forwardVel
  const blendedForward = forwardVel * 0.92 + rotForward * 0.08;
  const dampedLateral = rotLateral * Math.exp(-lateralGrip * dt);

  car.vx = newCos * blendedForward - newSin * dampedLateral;
  car.vy = newSin * blendedForward + newCos * dampedLateral;

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Guardrail boundary enforcement (smooth slide along outer wall, never stuck)
  const postProj = window.Solaris.Circuits.projectOntoCircuit(circuit, car.x, car.y, car.splineIndex);
  car.splineIndex = postProj.index;
  const wallLimit = halfW * 1.48;
  if (postProj.absLateral > wallLimit) {
    const sign = Math.sign(postProj.signedLateral) || 1;
    const pt = postProj.point;
    car.x = pt.x + pt.nx * sign * wallLimit;
    car.y = pt.y + pt.ny * sign * wallLimit;

    // Remove outward normal velocity component and dampen speed slightly
    const vn = car.vx * pt.nx + car.vy * pt.ny;
    if (vn * sign > 0) {
      car.vx -= pt.nx * vn * 1.22;
      car.vy -= pt.ny * vn * 1.22;
      car.vx *= 0.84;
      car.vy *= 0.84;
      if (Math.abs(vn) > 70 && callbacks && callbacks.onWallHit) {
        callbacks.onWallHit(car, Math.abs(vn));
      }
    }
  }

  car.speed = Math.hypot(car.vx, car.vy);
  car.forwardSpeed = car.vx * newCos + car.vy * newSin;
  car.lateralSpeed = -car.vx * newSin + car.vy * newCos;

  const kmh = car.speed * window.Solaris.Config.GAME_CONFIG.kmhScale;
  if (kmh > car.topSpeedKmh) car.topSpeedKmh = kmh;
  if (car.hitFlash > 0) car.hitFlash = Math.max(0, car.hitFlash - dt);

  // Apex clipping detection (inside edge of sharp corner at high speed)
  if (car.apexCooldown > 0) car.apexCooldown -= dt;
  const ptNow = postProj.point;
  if (ptNow.apex && car.apexCooldown <= 0 && car.speed > 280) {
    const insideSign = Math.sign(ptNow.curvature); // curvature > 0 bends toward +normal
    if (postProj.signedLateral * insideSign > halfW * 0.48 && postProj.absLateral <= halfW * 1.05) {
      car.apexCooldown = 2.0;
      car.apexCount += 1;
      car.nitro = Math.min(100, car.nitro + 12);
      if (callbacks && callbacks.onApexClip) {
        callbacks.onApexClip(car);
      }
    }
  }

  // Wrong-way detection
  const headingDot = newCos * ptNow.tx + newSin * ptNow.ty;
  if (car.speed > 85 && headingDot < -0.35) {
    car.wrongWayTimer += dt;
  } else {
    car.wrongWayTimer = Math.max(0, car.wrongWayTimer - dt * 2.5);
  }

  // Sector & anti-cheat lap progression
  updateCheckpointsAndLaps(car, circuit, raceTime, callbacks);
}

function updateCheckpointsAndLaps(car, circuit, raceTime, callbacks) {
  if (car.finished) return;
  const idx = car.splineIndex;
  const n = circuit.count;
  const cps = circuit.checkpoints;

  // Advance ordered checkpoints
  if (car.nextCheckpoint < cps.length) {
    const cpIdx = cps[car.nextCheckpoint];
    const diff = (idx - cpIdx + n) % n;
    if (diff < 22) {
      car.nextCheckpoint += 1;
    }
  }

  // Sector splits (S1 and S2)
  const sIdx0 = circuit.sectorIndices[0];
  const sIdx1 = circuit.sectorIndices[1];
  if (car.lastSectorIdx === 0 && ((idx - sIdx0 + n) % n) < 20 && car.nextCheckpoint >= 1) {
    const secTime = raceTime - car.sectorStartTime;
    car.sectorTimes[0] = secTime;
    const delta = Number.isFinite(car.bestSectors[0]) ? secTime - car.bestSectors[0] : null;
    if (secTime < car.bestSectors[0]) car.bestSectors[0] = secTime;
    car.lastSectorIdx = 1;
    car.sectorStartTime = raceTime;
    if (callbacks && callbacks.onSector) callbacks.onSector(car, 0, secTime, delta);
  } else if (car.lastSectorIdx === 1 && ((idx - sIdx1 + n) % n) < 20 && car.nextCheckpoint >= 2) {
    const secTime = raceTime - car.sectorStartTime;
    car.sectorTimes[1] = secTime;
    const delta = Number.isFinite(car.bestSectors[1]) ? secTime - car.bestSectors[1] : null;
    if (secTime < car.bestSectors[1]) car.bestSectors[1] = secTime;
    car.lastSectorIdx = 2;
    car.sectorStartTime = raceTime;
    if (callbacks && callbacks.onSector) callbacks.onSector(car, 1, secTime, delta);
  }

  // Finish line crossing (must have cleared all 3 checkpoints)
  if (car.nextCheckpoint === cps.length && idx < 22) {
    const lapTime = raceTime - car.lapStartTime;
    const sec3 = raceTime - car.sectorStartTime;
    car.sectorTimes[2] = sec3;
    if (sec3 < car.bestSectors[2]) car.bestSectors[2] = sec3;

    car.lapTimes.push(lapTime);
    const isBest = lapTime < car.bestLapTime;
    if (isBest) car.bestLapTime = lapTime;

    car.nextCheckpoint = 0;
    car.lastSectorIdx = 0;
    car.sectorTimes = [null, null, null];
    car.lapStartTime = raceTime;
    car.sectorStartTime = raceTime;
    car.lap += 1;

    if (callbacks && callbacks.onLapComplete) {
      callbacks.onLapComplete(car, lapTime, isBest);
    }
  }

  car.currentLapTime = Math.max(0, raceTime - car.lapStartTime);

  // Continuous race progress for live standings
  // Handle starting grid sitting slightly behind index 0
  let normalizedProg = idx / n;
  if (car.lap === 1 && car.nextCheckpoint === 0 && idx > n - 45) {
    normalizedProg = (idx - n) / n;
  }
  car.totalProgress = (car.lap - 1) + normalizedProg;
}

function updateSlipstreamAndCollisions(cars, dt, callbacks) {
  // Reset drafting flags
  for (let i = 0; i < cars.length; i++) {
    cars[i].draftingTarget = null;
  }

  for (let i = 0; i < cars.length; i++) {
    const a = cars[i];
    const ax = Math.cos(a.angle);
    const ay = Math.sin(a.angle);
    let bestDraft = 0;

    for (let j = 0; j < cars.length; j++) {
      if (i === j) continue;
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);

      // Slipstream cone check (ahead of car A, within 48..215 px, narrow lateral alignment)
      if (a.speed > 260 && dist > 45 && dist < 215) {
        const ahead = dx * ax + dy * ay;
        const side = Math.abs(-dx * ay + dy * ax);
        if (ahead > 42 && side < 34) {
          const strength = (1 - (dist - 45) / 170) * (1 - side / 34);
          if (strength > bestDraft) {
            bestDraft = strength;
            a.draftingTarget = b;
          }
        }
      }

      // Elastic car-to-car collision resolution (only process each pair once)
      if (j > i) {
        const minDist = a.radius + b.radius;
        if (dist > 0.001 && dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = minDist - dist;
          a.x -= nx * overlap * 0.52;
          a.y -= ny * overlap * 0.52;
          b.x += nx * overlap * 0.52;
          b.y += ny * overlap * 0.52;

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const relNormal = rvx * nx + rvy * ny;
          if (relNormal < 0) {
            const impulse = -relNormal * 0.72;
            a.vx -= nx * impulse;
            a.vy -= ny * impulse;
            b.vx += nx * impulse;
            b.vy += ny * impulse;
            a.hitFlash = 0.16;
            b.hitFlash = 0.16;
            if (Math.abs(relNormal) > 45 && callbacks && callbacks.onCarCollision) {
              callbacks.onCarCollision(a, b, (a.x + b.x) * 0.5, (a.y + b.y) * 0.5, Math.abs(relNormal));
            }
          }
        }
      }
    }

    // Smooth slipstream charge
    if (bestDraft > 0.12) {
      a.slipstreamCharge = Math.min(1, a.slipstreamCharge + dt * 1.9);
    } else {
      a.slipstreamCharge = Math.max(0, a.slipstreamCharge - dt * 2.4);
    }
  }
}

window.Solaris.Physics = {
  createCarEntity,
  stepCarPhysics,
  updateSlipstreamAndCollisions,
};
