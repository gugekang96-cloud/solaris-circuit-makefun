// Solaris Circuit — Persistent tire skidmarks & high-energy motorsport particle system
window.Solaris = window.Solaris || {};

function createParticleSystem() {
  return {
    particles: [],
    skidMarks: [],
    confetti: [],
    maxParticles: 420,
    maxSkids: 900,
  };
}

function clearParticles(sys) {
  sys.particles.length = 0;
  sys.skidMarks.length = 0;
  sys.confetti.length = 0;
}

function spawnParticle(sys, p) {
  if (sys.particles.length >= sys.maxParticles) {
    sys.particles.shift();
  }
  sys.particles.push(p);
}

function addSkidMark(sys, x1, y1, x2, y2, alpha, width, color) {
  if (sys.skidMarks.length >= sys.maxSkids) {
    sys.skidMarks.shift();
  }
  sys.skidMarks.push({ x1, y1, x2, y2, alpha, width, color });
}

function emitCarEffects(sys, car, dt) {
  const cosA = Math.cos(car.angle);
  const sinA = Math.sin(car.angle);

  // Rear wheel world coordinates
  const rearDist = -14;
  const trackHalf = 9;
  const rxL = car.x + cosA * rearDist - sinA * trackHalf;
  const ryL = car.y + sinA * rearDist + cosA * trackHalf;
  const rxR = car.x + cosA * rearDist + sinA * trackHalf;
  const ryR = car.y + sinA * rearDist - cosA * trackHalf;

  const slip = Math.abs(car.lateralSpeed);
  const isSkidding = (car.drifting || slip > 95 || (car.brake > 0.7 && car.speed > 260)) && car.speed > 110;

  if (isSkidding && car._prevRearL) {
    const skidColor = car.surface === 'offtrack' ? 'rgba(92, 70, 42, 0.38)' : 'rgba(18, 22, 28, 0.42)';
    const distMoved = Math.hypot(rxL - car._prevRearL.x, ryL - car._prevRearL.y);
    if (distMoved < 60) {
      addSkidMark(sys, car._prevRearL.x, car._prevRearL.y, rxL, ryL, 0.45, 3.2, skidColor);
      addSkidMark(sys, car._prevRearR.x, car._prevRearR.y, rxR, ryR, 0.45, 3.2, skidColor);
    }
  }
  car._prevRearL = { x: rxL, y: ryL };
  car._prevRearR = { x: rxR, y: ryR };

  // Drift tire smoke & tier sparks
  if (car.drifting && car.speed > 160) {
    if (Math.random() < 0.85) {
      for (const wheel of [{ x: rxL, y: ryL }, { x: rxR, y: ryR }]) {
        spawnParticle(sys, {
          kind: 'smoke',
          x: wheel.x + (Math.random() - 0.5) * 4,
          y: wheel.y + (Math.random() - 0.5) * 4,
          vx: -car.vx * 0.14 + (Math.random() - 0.5) * 32,
          vy: -car.vy * 0.14 + (Math.random() - 0.5) * 32,
          radius: 4.5 + Math.random() * 4,
          grow: 16,
          life: 0.45 + Math.random() * 0.25,
          maxLife: 0.65,
          color: car.surface === 'offtrack' ? 'rgba(196, 165, 118, 0.48)' : 'rgba(232, 238, 246, 0.42)',
        });
      }
    }

    // 3-tier colored drift charge sparks
    if (car.driftTier > 0) {
      const sparkPalette = ['', '#fbbf24', '#38bdf8', '#f472b6'];
      const sparkColor = sparkPalette[car.driftTier];
      const count = car.driftTier + 1;
      for (let i = 0; i < count; i++) {
        const w = i % 2 === 0 ? { x: rxL, y: ryL } : { x: rxR, y: ryR };
        const spread = (Math.random() - 0.5) * 1.1;
        const backAng = car.angle + Math.PI + spread;
        const spd = 95 + Math.random() * 140;
        spawnParticle(sys, {
          kind: 'spark',
          x: w.x,
          y: w.y,
          vx: Math.cos(backAng) * spd + car.vx * 0.2,
          vy: Math.sin(backAng) * spd + car.vy * 0.2,
          radius: 2.0 + car.driftTier * 0.5,
          grow: -2,
          life: 0.22 + Math.random() * 0.16,
          maxLife: 0.36,
          color: sparkColor,
        });
      }
    }
  }

  // Off-track dust / grass spray
  if (car.surface === 'offtrack' && car.speed > 90 && Math.random() < 0.7) {
    spawnParticle(sys, {
      kind: 'smoke',
      x: (rxL + rxR) * 0.5 + (Math.random() - 0.5) * 12,
      y: (ryL + ryR) * 0.5 + (Math.random() - 0.5) * 12,
      vx: -car.vx * 0.22 + (Math.random() - 0.5) * 55,
      vy: -car.vy * 0.22 + (Math.random() - 0.5) * 55,
      radius: 4 + Math.random() * 4,
      grow: 14,
      life: 0.38 + Math.random() * 0.22,
      maxLife: 0.58,
      color: 'rgba(186, 152, 102, 0.55)',
    });
  }

  // Nitro & Drift-Boost exhaust flames
  if (car.nitroActive || car.driftBoostTimer > 0) {
    const exX = car.x - cosA * 21;
    const exY = car.y - sinA * 21;
    for (let i = 0; i < 2; i++) {
      const offset = (i === 0 ? -4.5 : 4.5);
      const px = exX - sinA * offset;
      const py = exY + cosA * offset;
      spawnParticle(sys, {
        kind: 'flame',
        x: px,
        y: py,
        vx: -cosA * (160 + Math.random() * 90) + (Math.random() - 0.5) * 28,
        vy: -sinA * (160 + Math.random() * 90) + (Math.random() - 0.5) * 28,
        radius: car.nitroActive ? 5.2 : 4.4,
        grow: -10,
        life: 0.16 + Math.random() * 0.09,
        maxLife: 0.24,
        color: car.nitroActive ? '#38bdf8' : '#fb923c',
      });
    }
  }

  // Slipstream airflow streaks
  if (car.slipstreamCharge > 0.25 && Math.random() < 0.55) {
    const sideOff = (Math.random() - 0.5) * 24;
    spawnParticle(sys, {
      kind: 'wind',
      x: car.x + cosA * 18 - sinA * sideOff,
      y: car.y + sinA * 18 + cosA * sideOff,
      vx: -cosA * 320,
      vy: -sinA * 320,
      radius: 1.8,
      grow: 0,
      life: 0.22,
      maxLife: 0.22,
      color: 'rgba(186, 230, 253, 0.72)',
    });
  }
}

function emitCollisionSparks(sys, x, y, intensity) {
  const count = Math.min(20, Math.max(6, Math.floor(intensity / 18)));
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 80 + Math.random() * 210;
    spawnParticle(sys, {
      kind: 'spark',
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      radius: 2.2 + Math.random() * 1.4,
      grow: -3,
      life: 0.24 + Math.random() * 0.22,
      maxLife: 0.44,
      color: i % 2 === 0 ? '#fde047' : '#fb923c',
    });
  }
}

function emitFinishConfetti(sys, x, y) {
  const colors = ['#f6b73c', '#38bdf8', '#f43f5e', '#4ade80', '#ffffff', '#a855f7'];
  for (let i = 0; i < 65; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 60 + Math.random() * 240;
    sys.confetti.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 12,
      w: 5 + Math.random() * 5,
      h: 3 + Math.random() * 3,
      color: colors[i % colors.length],
      life: 2.4 + Math.random() * 1.2,
      maxLife: 3.4,
    });
  }
}

function updateParticles(sys, dt) {
  for (let i = sys.particles.length - 1; i >= 0; i--) {
    const p = sys.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      sys.particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - dt * 2.2;
    p.vy *= 1 - dt * 2.2;
    p.radius = Math.max(0.6, p.radius + p.grow * dt);
  }

  for (let i = sys.confetti.length - 1; i >= 0; i--) {
    const c = sys.confetti[i];
    c.life -= dt;
    if (c.life <= 0) {
      sys.confetti.splice(i, 1);
      continue;
    }
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vx *= 1 - dt * 1.6;
    c.vy *= 1 - dt * 1.6;
    c.rot += c.vrot * dt;
  }
}

window.Solaris.Particles = {
  createParticleSystem,
  clearParticles,
  emitCarEffects,
  emitCollisionSparks,
  emitFinishConfetti,
  updateParticles,
};
