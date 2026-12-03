// Solaris Circuit — game orchestration.
// Owns the state machine (garage attract mode -> countdown -> race ->
// finish), keyboard input, the chase camera, lap/sector bookkeeping and
// the fixed-timestep simulation loop that ties physics, AI, rendering
// and the HUD together.
(function (global) {
  'use strict';

  var Circuits = global.Solaris.Circuits;
  var Physics = global.Solaris.Physics;
  var AI = global.Solaris.AI;
  var Render = global.Solaris.Render;
  var HUD = global.Solaris.HUD;
  var AudioSys = global.Solaris.Audio;

  var VIEW = { w: 1280, h: 720 };
  var CUP_POINTS = [25, 18, 15, 12, 10, 8];
  var STEP = 1 / 60;

  var canvas = document.getElementById('game-canvas');
  var ctx = canvas.getContext('2d');

  var selection = { circuitIndex: 0, carIndex: 0, mode: 'gp' };

  var game = {
    state: 'menu', // menu | countdown | race | pause | finish
    race: null,
    attract: null,
    camMode: 'dyn',
    keys: {},
    countdownT: 0,
    lastCountShown: -1
  };

  // ---------- race setup ----------

  function totalLapsFor(circuit) {
    if (selection.mode === 'sprint') return 2;
    if (selection.mode === 'enduro') return 5;
    return circuit.laps;
  }

  function placeOnGrid(cars, circuit) {
    var start = circuit.points[0];
    cars.forEach(function (car, i) {
      var row = Math.floor(i / 2);
      var col = i % 2 === 0 ? -1 : 1;
      var back = 26 + row * 34;
      var idx = ((circuit.count - Math.round(back / 14)) % circuit.count + circuit.count) % circuit.count;
      var p = circuit.points[idx];
      car.x = p.x + p.nx * col * 17;
      car.y = p.y + p.ny * col * 17;
      car.angle = Math.atan2(p.ty, p.tx);
      car.vx = 0; car.vy = 0; car.speed = 0;
      car.splineIndex = idx;
      car.progress = -(row * 34 + 26);
      car.lap = 0; // first crossing of the line starts lap 1
      car.checkpoint = 0;
      car.lapStart = 0;
      car.lapTimes = [];
      car.finished = false;
      car.finishTime = 0;
      car.topSpeedSeen = 0;
      car.driftBoosts = 0;
      car.apexClips = 0;
      car.nitro = 0.45;
      car.driftCharge = 0;
      car.ai.laneOffset = (i % 3 - 1) * 11;
    });
    void start;
  }

  function buildRace(circuit, playerCarSpec, includePlayer) {
    var cars = [];
    var player = null;
    if (includePlayer) {
      player = Physics.createCar(playerCarSpec, 'You', true);
      cars.push(player);
    }
    AI.DRIVERS.forEach(function (d) {
      var car = Physics.createCar(Physics.CARS[d.car], d.name, false);
      car.ai.skill = d.skill;
      car.ai.aggression = d.aggression;
      cars.push(car);
    });
    // Grid order: rivals ahead, player at the back for a proper fight.
    var grid = cars.slice();
    if (player) {
      grid = cars.filter(function (c) { return c !== player; });
      grid.push(player);
    }
    placeOnGrid(grid, circuit);
    return {
      circuit: circuit,
      cars: cars,
      player: player,
      order: grid.slice(),
      time: 0,
      totalLaps: totalLapsFor(circuit),
      finishedCount: 0
    };
  }

  function startAttract() {
    var circuit = Circuits.CIRCUITS[selection.circuitIndex];
    game.attract = buildRace(circuit, null, false);
    game.attract.time = 0;
  }

  function startRace() {
    AudioSys.ensure();
    var circuit = Circuits.CIRCUITS[selection.circuitIndex];
    game.race = buildRace(circuit, Physics.CARS[selection.carIndex], true);
    Render.clearFx();
    document.getElementById('menu').classList.add('hidden');
    document.getElementById('finish-overlay').classList.add('hidden');
    document.getElementById('pause-overlay').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    game.state = 'countdown';
    game.countdownT = 3.4;
    game.lastCountShown = -1;
  }

  function toGarage() {
    game.state = 'menu';
    game.race = null;
    document.getElementById('hud').classList.add('hidden');
    document.getElementById('finish-overlay').classList.add('hidden');
    document.getElementById('pause-overlay').classList.add('hidden');
    document.getElementById('menu').classList.remove('hidden');
    HUD.setCountdown(null);
    startAttract();
  }

  // ---------- input ----------

  function playerInput() {
    var k = game.keys;
    var throttle = 0, steer = 0;
    if (k['KeyW'] || k['ArrowUp']) throttle += 1;
    if (k['KeyS'] || k['ArrowDown']) throttle -= 1;
    if (k['KeyA'] || k['ArrowLeft']) steer -= 1;
    if (k['KeyD'] || k['ArrowRight']) steer += 1;
    return {
      throttle: throttle,
      steer: steer,
      drift: !!k['Space'],
      nitro: !!(k['ShiftLeft'] || k['ShiftRight'] || k['KeyE'])
    };
  }

  window.addEventListener('keydown', function (e) {
    game.keys[e.code] = true;
    if (e.code === 'Space' || e.code.indexOf('Arrow') === 0) e.preventDefault();
    if (e.code === 'Escape') {
      if (game.state === 'race') pauseRace();
      else if (game.state === 'pause') resumeRace();
    }
    if (e.code === 'KeyR' && game.state === 'race' && game.race) {
      resetToTrack(game.race.player, game.race.circuit);
    }
  });
  window.addEventListener('keyup', function (e) { game.keys[e.code] = false; });

  function resetToTrack(car, circuit) {
    var p = circuit.points[car.splineIndex];
    car.x = p.x; car.y = p.y;
    car.angle = Math.atan2(p.ty, p.tx);
    car.vx = 0; car.vy = 0; car.speed = 0;
  }

  // ---------- race logic ----------

  function surfaceFor(car, circuit) {
    var proj = Circuits.projectOntoCircuit(circuit, car.x, car.y, car.splineIndex);
    car.splineIndex = proj.index;
    car.lateral = proj.lateral;
    return proj.distance <= circuit.roadHalfWidth + 6 ? 'road' : 'offroad';
  }

  function updateProgress(car, circuit, race) {
    var count = circuit.count;
    var idx = car.splineIndex;
    var prev = car._prevIndex == null ? idx : car._prevIndex;
    var delta = idx - prev;
    if (delta < -count / 2) delta += count;
    if (delta > count / 2) delta -= count;
    car._prevIndex = idx;
    // Convert sample delta to world units using local segment length.
    var p = circuit.points[idx];
    var q = circuit.points[(idx + 1) % count];
    car.progress += delta * Math.hypot(q.x - p.x, q.y - p.y);
    car.wrongWay = delta < -2 && Math.abs(car.speed) > 60;

    // Sector gates at 1/3 and 2/3 of the lap, start/finish at index 0.
    var sector = Math.floor((idx / count) * 3);
    if (sector > car.checkpoint) car.checkpoint = sector;
    if (prev > count * 0.75 && idx < count * 0.25) {
      // Crossed the line.
      if (car.lap === 0) {
        car.lap = 1;
        car.lapStart = race.time;
        car.checkpoint = 0;
      } else if (car.checkpoint >= 2 || race.time < 5) {
        var lapTime = race.time - car.lapStart;
        car.lapTimes.push(lapTime);
        car.lapStart = race.time;
        car.lap++;
        car.checkpoint = 0;
        if (car.isPlayer && car.lap <= race.totalLaps) {
          HUD.showCallout(car.lap === race.totalLaps ? 'FINAL LAP' : 'LAP ' + car.lap, 1.5);
        }
        if (car.lap > race.totalLaps && !car.finished) {
          car.finished = true;
          car.finishTime = race.time;
          race.finishedCount++;
        }
      }
    }
    // Apex clips: passing close to the inside kerb at a corner apex.
    if (Math.abs(car.lateral || 0) > circuit.roadHalfWidth - 12 &&
        Math.abs(p.curvature) > 0.0022 && Math.abs(car.speed) > 260) {
      if (!car._apexCool || race.time - car._apexCool > 2.5) {
        car.apexClips++;
        car._apexCool = race.time;
      }
    }
  }

  function rankCars(race) {
    race.order = race.cars.slice().sort(function (a, b) {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
  }

  function emitFx(car, dt) {
    if (car.drifting && Math.abs(car.speed) > 140) {
      var bx = car.x - Math.cos(car.angle) * 12;
      var by = car.y - Math.sin(car.angle) * 12;
      Render.addSkid(bx, by, car.angle);
      Render.addParticle({
        x: bx, y: by,
        vx: -car.vx * 0.12 + (Math.random() - 0.5) * 30,
        vy: -car.vy * 0.12 + (Math.random() - 0.5) * 30,
        life: 0.7, max: 0.7, size: 5 + Math.random() * 5, color: '#cfd6de'
      });
    }
    if (car.offroad && Math.abs(car.speed) > 160) {
      Render.addParticle({
        x: car.x, y: car.y,
        vx: -car.vx * 0.08, vy: -car.vy * 0.08,
        life: 0.5, max: 0.5, size: 4 + Math.random() * 4, color: '#b99a6b'
      });
    }
    void dt;
  }

  function simulate(race, dt, withPlayer) {
    race.time += dt;
    var playerProgress = race.player ? race.player.progress : race.cars[0].progress;
    race.cars.forEach(function (car) {
      var surface = surfaceFor(car, race.circuit);
      var input;
      if (car.finished) {
        input = { throttle: 0.4, steer: 0, drift: false, nitro: false };
        // Finished cars cruise the racing line.
        input = AI.drive(car, race.circuit, dt, race.time, playerProgress);
        input.throttle = Math.min(input.throttle, 0.5);
      } else if (car.isPlayer && withPlayer) {
        input = playerInput();
      } else {
        input = AI.drive(car, race.circuit, dt, race.time, playerProgress);
      }
      Physics.stepCar(car, input, dt, surface);
      updateProgress(car, race.circuit, race);
      emitFx(car, dt);
    });
    AI.separate(race.cars);
    rankCars(race);
  }

  // ---------- camera ----------

  var cam = { x: 0, y: 0, zoom: 1 };

  function updateCamera(target, dt, snap) {
    var lead = game.camMode === 'dyn' ? 0.35 : 0.12;
    var tx = target.x + target.vx * lead;
    var ty = target.y + target.vy * lead;
    var speedRatio = Math.min(1, Math.abs(target.speed) / 640);
    var targetZoom = game.camMode === 'dyn' ? 1.12 - speedRatio * 0.22 : 0.95;
    if (snap) {
      cam.x = tx; cam.y = ty; cam.zoom = targetZoom;
      return;
    }
    var k = Math.min(1, dt * 4.5);
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
    cam.zoom += (targetZoom - cam.zoom) * Math.min(1, dt * 2.2);
  }

  // ---------- pause / finish ----------

  function pauseRace() {
    game.state = 'pause';
    document.getElementById('pause-overlay').classList.remove('hidden');
    AudioSys.setEngine(0, false, false);
  }

  function resumeRace() {
    game.state = 'race';
    document.getElementById('pause-overlay').classList.add('hidden');
  }

  function finishRace() {
    game.state = 'finish';
    AudioSys.finishJingle();
    AudioSys.setEngine(0, false, false);
    HUD.showFinish(game.race, CUP_POINTS);
  }

  // ---------- main loop ----------

  var lastTs = 0;
  var accumulator = 0;

  function frame(ts) {
    requestAnimationFrame(frame);
    if (!lastTs) lastTs = ts;
    var frameDt = Math.min(0.1, (ts - lastTs) / 1000);
    lastTs = ts;

    if (game.state === 'menu') {
      if (!game.attract) startAttract();
      accumulator += frameDt;
      while (accumulator >= STEP) {
        simulate(game.attract, STEP, false);
        accumulator -= STEP;
      }
      var lead = game.attract.order[0];
      updateCamera(lead, frameDt, false);
      Render.stepFx(frameDt);
      Render.drawScene(ctx, game.attract.circuit, game.attract.cars, cam, VIEW);
      return;
    }

    var race = game.race;
    if (!race) return;

    if (game.state === 'countdown') {
      game.countdownT -= frameDt;
      var shown = Math.ceil(game.countdownT - 0.4);
      if (shown !== game.lastCountShown && shown >= 0) {
        game.lastCountShown = shown;
        HUD.setCountdown(shown === 0 ? 'GO!' : String(shown));
        AudioSys.countBeep(shown === 0);
      }
      if (game.countdownT <= 0) {
        game.state = 'race';
        HUD.setCountdown(null);
        HUD.showCallout('GO!', 1.1);
      }
      updateCamera(race.player, frameDt, true);
      Render.drawScene(ctx, race.circuit, race.cars, cam, VIEW);
      HUD.updateHud(race, frameDt);
      return;
    }

    if (game.state === 'race') {
      accumulator += frameDt;
      var steps = 0;
      while (accumulator >= STEP && steps < 5) {
        simulate(race, STEP, true);
        accumulator -= STEP;
        steps++;
      }
      if (steps === 5) accumulator = 0;
      updateCamera(race.player, frameDt, false);
      Render.stepFx(frameDt);
      Render.drawScene(ctx, race.circuit, race.cars, cam, VIEW);
      HUD.updateHud(race, frameDt);
      AudioSys.setEngine(Math.min(1, Math.abs(race.player.speed) / 640), race.player.boosting, true);
      if (race.player.finished) finishRace();
      return;
    }

    if (game.state === 'pause' || game.state === 'finish') {
      Render.drawScene(ctx, race.circuit, race.cars, cam, VIEW);
      if (game.state === 'finish') HUD.updateHud(race, frameDt);
    }
  }

  // ---------- wiring ----------

  function bindButtons() {
    document.getElementById('btn-resume').addEventListener('click', resumeRace);
    document.getElementById('btn-restart').addEventListener('click', function () {
      document.getElementById('pause-overlay').classList.add('hidden');
      startRace();
    });
    document.getElementById('btn-quit-menu').addEventListener('click', toGarage);
    document.getElementById('btn-finish-garage').addEventListener('click', toGarage);
    document.getElementById('btn-race-again').addEventListener('click', startRace);
    document.getElementById('btn-next-circuit').addEventListener('click', function () {
      selection.circuitIndex = (selection.circuitIndex + 1) % Circuits.CIRCUITS.length;
      startRace();
    });
    document.getElementById('btn-pause').addEventListener('click', function () {
      if (game.state === 'race') pauseRace();
    });
    document.getElementById('btn-sfx').addEventListener('click', function (e) {
      var on = AudioSys.toggle();
      e.target.textContent = on ? 'SFX ON' : 'SFX OFF';
    });
    document.getElementById('btn-cam').addEventListener('click', function (e) {
      game.camMode = game.camMode === 'dyn' ? 'fixed' : 'dyn';
      e.target.textContent = 'CAM: ' + (game.camMode === 'dyn' ? 'DYN' : 'FIX');
    });
  }

  HUD.buildGarage(selection, {
    onStart: startRace,
    onChange: function () {
      if (game.state === 'menu') startAttract();
    }
  });
  bindButtons();
  startAttract();
  requestAnimationFrame(frame);

  global.Solaris = global.Solaris || {};
  global.Solaris.Game = {
    startRace: startRace,
    toGarage: toGarage,
    selection: selection,
    state: function () { return game.state; },
    race: function () { return game.race; }
  };
})(window);
