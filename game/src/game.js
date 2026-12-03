// Solaris Circuit — Main race loop, state machine, input controller & persistence
window.Solaris = window.Solaris || {};

(function bootSolarisCircuit() {
  const { GAME_CONFIG, AI_RIVALS, getCarSpecById, formatRaceTime } = window.Solaris.Config;
  const { CIRCUITS, getCircuitById, getGridSlotTransform } = window.Solaris.Circuits;
  const { createCarEntity, stepCarPhysics, updateSlipstreamAndCollisions } = window.Solaris.Physics;
  const { createAiBrain, updateAiDriver, createGhostRecorder, recordGhostSample, sampleGhostAtTime } = window.Solaris.AI;
  const { createParticleSystem, clearParticles, emitCarEffects, emitCollisionSparks, emitFinishConfetti, updateParticles } = window.Solaris.Particles;
  const { createGameFeel, snapCameraToCar, triggerScreenShake, triggerCallout, triggerSectorDelta, cycleCameraMode, updateGameFeel } = window.Solaris.Feel;
  const { createAudioEngine, initAudioContext, toggleAudioMute, updateEngineAudio, playCountdownBeep, playDriftBoostSfx, playCollisionSfx, playApexChime, playLapChime, playFinishFanfare } = window.Solaris.Audio;
  const { createTrackRenderer, renderWorldFrame } = window.Solaris.Renderer;
  const { createHudController, buildMenuCards, updateLiveHud, showFinishModal } = window.Solaris.HUD;

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const renderer = createTrackRenderer();
  const particles = createParticleSystem();
  const feel = createGameFeel();
  const audio = createAudioEngine();
  const hud = createHudController();

  // Persistent personal records & ghost laps
  let records = {};
  let savedGhosts = {};
  try {
    records = JSON.parse(localStorage.getItem(GAME_CONFIG.storageKeyRecords) || '{}');
    savedGhosts = JSON.parse(localStorage.getItem(GAME_CONFIG.storageKeyGhosts) || '{}');
  } catch (_err) {
    records = {};
    savedGhosts = {};
  }

  function saveRecords() {
    try {
      localStorage.setItem(GAME_CONFIG.storageKeyRecords, JSON.stringify(records));
      localStorage.setItem(GAME_CONFIG.storageKeyGhosts, JSON.stringify(savedGhosts));
    } catch (_err) {
      // Ignore storage quota errors in private browsing
    }
  }

  // Application state
  const app = {
    phase: 'menu', // menu | countdown | racing | paused | finished
    mode: 'grandprix', // grandprix | quickrace | timetrial
    selectedCircuitId: CIRCUITS[0].id,
    selectedCarId: 'valkyrie',
    circuit: CIRCUITS[0],
    cars: [],
    playerCar: null,
    raceTime: 0,
    countdownTimer: 0,
    lastCountdownInt: 4,
    goBannerTimer: 0,
    cupIndex: 0,
    cupPointsMap: {},
    ghostRecorder: createGhostRecorder(),
    activeGhostSamples: null,
    mouseSteerEnabled: false,
    mouseX: 0,
    mouseDown: false,
  };

  // Keyboard & mouse state
  const keys = Object.create(null);

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    initAudioContext(audio);

    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (app.phase === 'racing' || app.phase === 'countdown') pauseRace();
      else if (app.phase === 'paused') resumeRace();
    } else if (e.code === 'KeyR' && (app.phase === 'racing' || app.phase === 'paused' || app.phase === 'finished')) {
      startRace(app.selectedCircuitId, false);
    } else if (e.code === 'KeyM') {
      const muted = toggleAudioMute(audio);
      document.getElementById('btn-mute').textContent = muted ? 'SFX OFF' : 'SFX ON';
    } else if (e.code === 'KeyC') {
      const label = cycleCameraMode(feel);
      document.getElementById('btn-cam').textContent = `CAM: ${label}`;
    } else if (e.code === 'KeyV') {
      toggleMouseSteer();
    }
  });

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    app.mouseX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
  });

  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) {
      app.mouseDown = true;
      initAudioContext(audio);
    }
  });

  window.addEventListener('mouseup', () => {
    app.mouseDown = false;
  });

  function toggleMouseSteer() {
    app.mouseSteerEnabled = !app.mouseSteerEnabled;
    const btn = document.getElementById('btn-mouse');
    btn.textContent = app.mouseSteerEnabled ? 'MOUSE: ON' : 'MOUSE: OFF';
    btn.classList.toggle('active', app.mouseSteerEnabled);
  }

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  function getOrderedCars() {
    return app.cars.slice().sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
  }

  function setupAttractBackground(circuitId) {
    app.circuit = getCircuitById(circuitId);
    clearParticles(particles);
    app.cars = [];
    app.playerCar = null;

    for (let i = 0; i < 6; i++) {
      const rival = AI_RIVALS[i % AI_RIVALS.length];
      const spec = getCarSpecById(rival.carId);
      const slot = getGridSlotTransform(app.circuit, i);
      const car = createCarEntity({
        id: `demo_${i}`,
        name: rival.name,
        isPlayer: false,
        spec,
        primary: i === 0 ? '#e63946' : rival.primary,
        secondary: i === 0 ? '#ffd166' : rival.secondary,
        number: rival.number,
        x: slot.x,
        y: slot.y,
        angle: slot.angle,
        splineIndex: slot.splineIndex,
        ai: createAiBrain({ ...rival, skill: 0.96 - i * 0.015 }, i),
      });
      app.cars.push(car);
    }
    snapCameraToCar(feel, app.cars[0]);
  }

  function startRace(circuitId, resetCup) {
    initAudioContext(audio);
    app.selectedCircuitId = circuitId;
    app.circuit = getCircuitById(circuitId);
    clearParticles(particles);
    app.cars = [];
    app.raceTime = 0;
    app.countdownTimer = 2.6;
    app.lastCountdownInt = 4;
    app.goBannerTimer = 0;
    app.ghostRecorder = createGhostRecorder();
    app.activeGhostSamples = savedGhosts[circuitId] || null;

    if (resetCup) {
      app.cupIndex = CIRCUITS.findIndex((c) => c.id === circuitId);
      if (app.cupIndex < 0) app.cupIndex = 0;
      app.cupPointsMap = { player: 0 };
      AI_RIVALS.forEach((r, idx) => { app.cupPointsMap[`ai_${idx}`] = 0; });
    }

    const playerSpec = getCarSpecById(app.selectedCarId);
    if (app.mode === 'timetrial') {
      const slot = getGridSlotTransform(app.circuit, 0);
      app.playerCar = createCarEntity({
        id: 'player',
        name: 'YOU',
        isPlayer: true,
        spec: playerSpec,
        x: slot.x,
        y: slot.y,
        angle: slot.angle,
        splineIndex: slot.splineIndex,
      });
      app.cars.push(app.playerCar);
    } else {
      // 5 AI rivals ahead (slots 0..4), player starts P6 (slot 5) for thrilling overtakes!
      for (let i = 0; i < AI_RIVALS.length; i++) {
        const rival = AI_RIVALS[i];
        const spec = getCarSpecById(rival.carId);
        const slot = getGridSlotTransform(app.circuit, i);
        app.cars.push(createCarEntity({
          id: `ai_${i}`,
          name: rival.name,
          isPlayer: false,
          spec,
          primary: rival.primary,
          secondary: rival.secondary,
          number: rival.number,
          x: slot.x,
          y: slot.y,
          angle: slot.angle,
          splineIndex: slot.splineIndex,
          ai: createAiBrain(rival, i),
        }));
      }
      const pSlot = getGridSlotTransform(app.circuit, 5);
      app.playerCar = createCarEntity({
        id: 'player',
        name: 'YOU',
        isPlayer: true,
        spec: playerSpec,
        x: pSlot.x,
        y: pSlot.y,
        angle: pSlot.angle,
        splineIndex: pSlot.splineIndex,
      });
      app.cars.push(app.playerCar);
    }

    snapCameraToCar(feel, app.playerCar);
    app.phase = 'countdown';

    hud.el.menuOverlay.classList.add('hidden');
    hud.el.pauseOverlay.classList.add('hidden');
    hud.el.finishOverlay.classList.add('hidden');
    hud.el.hud.classList.remove('hidden');
  }

  function pauseRace() {
    app.phase = 'paused';
    hud.el.pauseCircuitName.textContent = app.circuit.name;
    hud.el.pauseOverlay.classList.remove('hidden');
    updateEngineAudio(audio, app.playerCar, false);
  }

  function resumeRace() {
    app.phase = 'racing';
    hud.el.pauseOverlay.classList.add('hidden');
  }

  function returnToGarage() {
    app.phase = 'menu';
    hud.el.hud.classList.add('hidden');
    hud.el.pauseOverlay.classList.add('hidden');
    hud.el.finishOverlay.classList.add('hidden');
    hud.el.menuOverlay.classList.remove('hidden');
    updateEngineAudio(audio, app.playerCar, false);
    refreshMenuUI();
    setupAttractBackground(app.selectedCircuitId);
  }

  function finishRaceForPlayer() {
    app.phase = 'finished';
    const ordered = getOrderedCars();
    const rank = ordered.indexOf(app.playerCar) + 1;

    emitFinishConfetti(particles, app.playerCar.x, app.playerCar.y);
    playFinishFanfare(audio, rank === 1);
    updateEngineAudio(audio, app.playerCar, false);

    // Save personal record
    const cid = app.circuit.id;
    if (Number.isFinite(app.playerCar.bestLapTime)) {
      if (!records[cid] || app.playerCar.bestLapTime < records[cid]) {
        records[cid] = app.playerCar.bestLapTime;
        saveRecords();
      }
    }

    // Award Grand Prix Cup points
    let cupStandings = null;
    let hasNextCupRace = false;
    if (app.mode === 'grandprix') {
      ordered.forEach((c, idx) => {
        const pts = GAME_CONFIG.cupPoints[idx] || 0;
        app.cupPointsMap[c.id] = (app.cupPointsMap[c.id] || 0) + pts;
      });
      cupStandings = app.cars.map((c) => ({
        id: c.id,
        name: c.name,
        isPlayer: c.isPlayer,
        points: app.cupPointsMap[c.id] || 0,
      })).sort((a, b) => b.points - a.points);
      hasNextCupRace = app.cupIndex < CIRCUITS.length - 1;
    }

    showFinishModal(hud, {
      circuit: app.circuit,
      playerCar: app.playerCar,
      orderedCars: ordered,
      mode: app.mode,
      cupStandings,
      hasNextCupRace,
    });
  }

  const physicsCallbacks = {
    onDriftTierUp(car, tier) {
      if (!car.isPlayer) return;
      const labels = ['', 'DRIFT TIER 1', 'DRIFT TIER 2', 'SOLAR DRIFT MAX!'];
      const colors = ['', '#fbbf24', '#38bdf8', '#f472b6'];
      triggerCallout(feel, labels[tier], colors[tier]);
    },
    onDriftRelease(car, tier) {
      if (!car.isPlayer) return;
      const labels = ['', 'TURBO SURGE!', 'SUPER BOOST!', 'SOLAR OVERDRIVE!'];
      const colors = ['', '#fbbf24', '#38bdf8', '#f472b6'];
      triggerCallout(feel, labels[tier], colors[tier]);
      triggerScreenShake(feel, 3 + tier * 1.8);
      playDriftBoostSfx(audio, tier);
    },
    onApexClip(car) {
      if (!car.isPlayer) return;
      triggerCallout(feel, 'PERFECT APEX! +NITRO', '#6ee7b7');
      playApexChime(audio);
    },
    onWallHit(car, impact) {
      emitCollisionSparks(particles, car.x, car.y, impact);
      if (car.isPlayer) {
        triggerScreenShake(feel, Math.min(10, impact / 32));
        playCollisionSfx(audio, impact);
      }
    },
    onCarCollision(a, b, mx, my, impact) {
      emitCollisionSparks(particles, mx, my, impact);
      if (a.isPlayer || b.isPlayer) {
        triggerScreenShake(feel, Math.min(11, impact / 26));
        playCollisionSfx(audio, impact);
      }
    },
    onSector(car, sectorIdx, _secTime, delta) {
      if (!car.isPlayer) return;
      if (delta !== null) triggerSectorDelta(feel, delta);
    },
    onLapComplete(car, lapTime, isBest) {
      if (car.isPlayer) {
        // Save ghost recording if best lap on this track
        if (isBest && app.ghostRecorder.samples.length > 10) {
          savedGhosts[app.circuit.id] = app.ghostRecorder.samples.slice();
          app.activeGhostSamples = savedGhosts[app.circuit.id];
          saveRecords();
        }
        app.ghostRecorder = createGhostRecorder();
      }

      if (car.lap > GAME_CONFIG.totalLaps) {
        car.finished = true;
        car.finishTime = app.raceTime;
        if (car.isPlayer) {
          finishRaceForPlayer();
        }
      } else if (car.isPlayer) {
        const isFinal = car.lap === GAME_CONFIG.totalLaps;
        playLapChime(audio, isFinal);
        triggerCallout(
          feel,
          isFinal ? 'FINAL LAP!' : (isBest ? `FASTEST LAP · ${formatRaceTime(lapTime)}` : `LAP ${car.lap} / ${GAME_CONFIG.totalLaps}`),
          isFinal ? '#f87171' : '#fde68a'
        );
      }
    },
  };

  function applyPlayerInputs(car) {
    const accel = keys.KeyW || keys.ArrowUp || (app.mouseSteerEnabled && app.mouseDown) ? 1 : 0;
    const brake = keys.KeyS || keys.ArrowDown ? 1 : 0;
    let steer = 0;
    if (keys.KeyA || keys.ArrowLeft) steer -= 1;
    if (keys.KeyD || keys.ArrowRight) steer += 1;

    if (steer === 0 && app.mouseSteerEnabled) {
      steer = Math.max(-1, Math.min(1, app.mouseX * 1.45));
      if (Math.abs(steer) < 0.08) steer = 0;
    }

    car.throttle = accel;
    car.brake = brake;
    car.steer = steer;
    car.handbrake = Boolean(keys.Space);
    car.nitroInput = Boolean(keys.ShiftLeft || keys.ShiftRight || keys.KeyE);
  }

  function stepSimulation(dt) {
    if (app.phase === 'menu') {
      // Live background attract-mode race!
      for (const car of app.cars) {
        updateAiDriver(car, app.circuit, app.cars, null, dt, true);
        stepCarPhysics(car, app.circuit, dt, app.raceTime, null);
        emitCarEffects(particles, car, dt);
      }
      updateSlipstreamAndCollisions(app.cars, dt, null);
      updateParticles(particles, dt);
      updateGameFeel(feel, app.cars[0], dt);
      return;
    }

    if (app.phase === 'paused') return;

    if (app.phase === 'countdown') {
      app.countdownTimer -= dt;
      const sec = Math.ceil(app.countdownTimer);
      if (sec < app.lastCountdownInt && sec >= 1 && sec <= 3) {
        app.lastCountdownInt = sec;
        playCountdownBeep(audio, false);
      }
      if (app.countdownTimer <= 0) {
        app.phase = 'racing';
        app.goBannerTimer = 0.85;
        playCountdownBeep(audio, true);
      }
      updateGameFeel(feel, app.playerCar, dt);
      return;
    }

    if (app.phase === 'racing') {
      app.raceTime += dt;
      if (app.goBannerTimer > 0) app.goBannerTimer = Math.max(0, app.goBannerTimer - dt);

      for (const car of app.cars) {
        if (car.isPlayer) {
          applyPlayerInputs(car);
        } else {
          updateAiDriver(car, app.circuit, app.cars, app.playerCar, dt, false);
        }
        stepCarPhysics(car, app.circuit, dt, app.raceTime, physicsCallbacks);
        emitCarEffects(particles, car, dt);
      }

      updateSlipstreamAndCollisions(app.cars, dt, physicsCallbacks);
      if (app.playerCar) {
        recordGhostSample(app.ghostRecorder, app.playerCar, app.playerCar.currentLapTime, dt);
        updateEngineAudio(audio, app.playerCar, true);
      }
      updateParticles(particles, dt);
      updateGameFeel(feel, app.playerCar, dt);
      return;
    }

    if (app.phase === 'finished') {
      // Let cars coast & confetti settle smoothly after finish
      for (const car of app.cars) {
        if (car.isPlayer) {
          car.throttle = 0;
          car.brake = 0.22;
          car.steer = 0;
          car.handbrake = false;
          car.nitroInput = false;
        } else {
          updateAiDriver(car, app.circuit, app.cars, null, dt, true);
          car.throttle *= 0.6;
        }
        stepCarPhysics(car, app.circuit, dt, app.raceTime, null);
        emitCarEffects(particles, car, dt);
      }
      updateParticles(particles, dt);
      updateGameFeel(feel, app.playerCar, dt);
    }
  }

  function refreshMenuUI() {
    buildMenuCards(
      hud,
      app.selectedCircuitId,
      app.selectedCarId,
      records,
      (cid) => {
        app.selectedCircuitId = cid;
        refreshMenuUI();
        setupAttractBackground(cid);
      },
      (carId) => {
        app.selectedCarId = carId;
        refreshMenuUI();
      }
    );
  }

  // Bind UI buttons
  document.querySelectorAll('#mode-selector .mode-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      app.mode = btn.dataset.mode;
      document.querySelectorAll('#mode-selector .mode-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  document.getElementById('btn-start-race').addEventListener('click', () => {
    startRace(app.selectedCircuitId, true);
  });
  document.getElementById('btn-resume').addEventListener('click', resumeRace);
  document.getElementById('btn-restart-pause').addEventListener('click', () => startRace(app.selectedCircuitId, false));
  document.getElementById('btn-quit-menu').addEventListener('click', returnToGarage);
  document.getElementById('btn-race-again').addEventListener('click', () => startRace(app.selectedCircuitId, false));
  document.getElementById('btn-finish-garage').addEventListener('click', returnToGarage);
  document.getElementById('btn-next-race').addEventListener('click', () => {
    app.cupIndex = Math.min(CIRCUITS.length - 1, app.cupIndex + 1);
    startRace(CIRCUITS[app.cupIndex].id, false);
  });

  document.getElementById('btn-mute').addEventListener('click', () => {
    initAudioContext(audio);
    const muted = toggleAudioMute(audio);
    document.getElementById('btn-mute').textContent = muted ? 'SFX OFF' : 'SFX ON';
  });
  document.getElementById('btn-cam').addEventListener('click', () => {
    const label = cycleCameraMode(feel);
    document.getElementById('btn-cam').textContent = `CAM: ${label}`;
  });
  document.getElementById('btn-mouse').addEventListener('click', toggleMouseSteer);
  document.getElementById('btn-pause').addEventListener('click', () => {
    if (app.phase === 'racing' || app.phase === 'countdown') pauseRace();
    else if (app.phase === 'paused') resumeRace();
  });

  // Boot initial state
  refreshMenuUI();
  setupAttractBackground(app.selectedCircuitId);

  // Main fixed-timestep RAF loop
  let lastTs = performance.now();
  let accumulator = 0;

  function loop(now) {
    const frameDt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    accumulator += frameDt;

    const step = GAME_CONFIG.fixedDt;
    while (accumulator >= step) {
      stepSimulation(step);
      accumulator -= step;
    }

    const ordered = getOrderedCars();
    let countdownText = '';
    let countdownGo = false;
    let countdownStage = 0;
    if (app.phase === 'countdown') {
      const n = Math.max(1, Math.min(3, Math.ceil(app.countdownTimer)));
      countdownText = String(n);
      countdownStage = n;
    } else if (app.phase === 'racing' && app.goBannerTimer > 0) {
      countdownText = 'GO!';
      countdownGo = true;
      countdownStage = 'GO';
    }

    const ghostPose = (app.phase === 'racing' && app.mode === 'timetrial' && app.activeGhostSamples && app.playerCar)
      ? sampleGhostAtTime(app.activeGhostSamples, app.playerCar.currentLapTime)
      : null;

    renderWorldFrame(renderer, ctx, window.innerWidth, window.innerHeight, {
      circuit: app.circuit,
      cars: app.cars,
      orderedCars: ordered,
      particles,
      feel,
      ghostPose,
      countdownStage,
      showBadges: app.phase !== 'menu',
    });

    if (app.phase !== 'menu' && app.playerCar) {
      updateLiveHud(hud, {
        playerCar: app.playerCar,
        cars: app.cars,
        orderedCars: ordered,
        circuit: app.circuit,
        raceTime: app.raceTime,
        mode: app.mode,
        totalLaps: GAME_CONFIG.totalLaps,
        feel,
        countdownText,
        countdownGo,
      });
    }

    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();
