// Solaris Circuit — vehicle model.
// Arcade bicycle-ish model: velocity is split into forward and lateral
// components; grip kills lateral slide unless the driver holds the drift
// button, which trades grip for rotation and charges the nitro tank.
(function (global) {
  'use strict';

  var CARS = [
    { id: 'valkyrie', name: 'Valkyrie GT-7', color: '#e8443a', accent: '#ffb52e',
      blurb: 'Balanced grand tourer. Forgiving, quick everywhere.',
      topSpeed: 640, accel: 330, grip: 8.6, turn: 3.15, drift: 1.0 },
    { id: 'zephyr', name: 'Zephyr RS', color: '#2ea8e0', accent: '#dff6ff',
      blurb: 'Featherweight aero special. Highest top speed, nervous rear end.',
      topSpeed: 690, accel: 345, grip: 7.6, turn: 3.35, drift: 0.92 },
    { id: 'titan', name: 'Titan V10', color: '#f07d1a', accent: '#2b2b31',
      blurb: 'Big-power bruiser. Slow to turn, unstoppable on straights.',
      topSpeed: 665, accel: 360, grip: 8.0, turn: 2.85, drift: 0.88 },
    { id: 'kestrel', name: 'Kestrel Drift', color: '#8b4fd8', accent: '#ffd76a',
      blurb: 'Built sideways. Charges boost faster than anything else.',
      topSpeed: 620, accel: 325, grip: 8.2, turn: 3.3, drift: 1.35 }
  ];

  function createCar(spec, driverName, isPlayer) {
    return {
      spec: spec,
      driver: driverName,
      isPlayer: !!isPlayer,
      x: 0, y: 0, angle: 0,
      vx: 0, vy: 0,
      speed: 0,          // signed forward speed (world units / s)
      steerVis: 0,       // smoothed steering for rendering
      drifting: false,
      driftCharge: 0,    // 0..1 while drifting
      nitro: 0.45,       // 0..1 tank
      boosting: false,
      offroad: false,
      // race state
      splineIndex: 0,
      lap: 1,
      checkpoint: 0,     // 0,1,2 sector gates passed this lap
      progress: 0,       // monotonic race distance for ranking
      lapStart: 0,
      lapTimes: [],
      finished: false,
      finishTime: 0,
      topSpeedSeen: 0,
      driftBoosts: 0,
      apexClips: 0,
      wrongWay: false,
      // ai state
      ai: { skill: 0.9, aggression: 0.5, laneOffset: 0, wobble: Math.random() * 10 }
    };
  }

  // input: { throttle: -1..1, steer: -1..1, drift: bool, nitro: bool }
  function stepCar(car, input, dt, surface) {
    var spec = car.spec;
    var fx = Math.cos(car.angle), fy = Math.sin(car.angle);
    var rx = -fy, ry = fx;
    var fwd = car.vx * fx + car.vy * fy;
    var lat = car.vx * rx + car.vy * ry;

    var wantDrift = input.drift && Math.abs(fwd) > 120 && Math.abs(input.steer) > 0.15;
    car.drifting = wantDrift;

    // Steering: yaw rate scales with speed so the car is calm at a crawl
    // and rotates eagerly at racing speed; drifting adds extra rotation.
    var speedFactor = Math.min(1, Math.abs(fwd) / 260);
    var yaw = input.steer * spec.turn * (0.35 + 0.65 * speedFactor) * (car.drifting ? 1.45 : 1);
    if (fwd < 0) yaw = -yaw;
    car.angle += yaw * dt;
    car.steerVis += (input.steer - car.steerVis) * Math.min(1, dt * 10);

    // Recompute axes after rotation.
    fx = Math.cos(car.angle); fy = Math.sin(car.angle);
    rx = -fy; ry = fx;
    fwd = car.vx * fx + car.vy * fy;
    lat = car.vx * rx + car.vy * ry;

    // Grip: lateral velocity decays; drifting keeps much more of it.
    var grip = spec.grip * (car.drifting ? 0.32 : 1) * (surface === 'offroad' ? 0.72 : 1);
    lat *= Math.exp(-grip * dt);

    // Longitudinal forces.
    var topSpeed = spec.topSpeed * (surface === 'offroad' ? 0.62 : 1);
    car.boosting = false;
    if (input.throttle > 0) {
      var room = Math.max(0, 1 - fwd / topSpeed);
      fwd += input.throttle * spec.accel * (0.35 + 0.65 * room) * dt;
      if (input.nitro && car.nitro > 0.02 && fwd > 60) {
        car.boosting = true;
        car.nitro = Math.max(0, car.nitro - dt * 0.34);
        fwd += 300 * dt;
      }
    } else if (input.throttle < 0) {
      if (fwd > 12) {
        fwd += input.throttle * 520 * dt; // braking
      } else {
        fwd += input.throttle * 190 * dt; // reverse
        if (fwd < -130) fwd = -130;
      }
    }
    // Drag + rolling resistance; offroad is draggy.
    var drag = surface === 'offroad' ? 0.55 : 0.16;
    fwd -= fwd * drag * dt;
    if (car.drifting) fwd -= fwd * 0.22 * dt;
    if (Math.abs(fwd) < 4 && input.throttle === 0) fwd = 0;

    // Drift charge -> nitro on release.
    if (car.drifting) {
      car.driftCharge = Math.min(1, car.driftCharge + dt * 0.55 * spec.drift);
    } else if (car.driftCharge > 0) {
      if (car.driftCharge > 0.22) {
        car.nitro = Math.min(1, car.nitro + car.driftCharge * 0.55);
        car.driftBoosts++;
        car.boostFlash = 0.5;
      }
      car.driftCharge = 0;
    }
    if (car.boostFlash > 0) car.boostFlash -= dt;

    car.vx = fx * fwd + rx * lat;
    car.vy = fy * fwd + ry * lat;
    car.x += car.vx * dt;
    car.y += car.vy * dt;
    car.speed = fwd;
    car.offroad = surface === 'offroad';
    var kmh = Math.abs(fwd) * 0.36;
    if (kmh > car.topSpeedSeen) car.topSpeedSeen = kmh;
    return car;
  }

  function speedKmh(car) {
    return Math.abs(car.speed) * 0.36;
  }

  global.Solaris = global.Solaris || {};
  global.Solaris.Physics = {
    CARS: CARS,
    createCar: createCar,
    stepCar: stepCar,
    speedKmh: speedKmh
  };
})(window);
