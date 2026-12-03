// Solaris Circuit — AI drivers.
// Each rival follows the spline racing line with a personal lane offset,
// brakes to the precomputed corner speeds, drifts the tight ones when it
// pays, and rubber-bands gently so the pack stays a race, not a parade.
(function (global) {
  'use strict';

  var Circuits = global.Solaris.Circuits;

  var DRIVERS = [
    { name: 'K. Takahashi', car: 1, skill: 0.985, aggression: 0.62 },
    { name: 'L. Moretti', car: 2, skill: 0.965, aggression: 0.55 },
    { name: 'S. Lindqvist', car: 3, skill: 0.95, aggression: 0.48 },
    { name: 'M. Delgado', car: 0, skill: 0.935, aggression: 0.58 },
    { name: 'R. Voss', car: 2, skill: 0.915, aggression: 0.42 }
  ];

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  // Returns an input object for Physics.stepCar.
  function drive(car, circuit, dt, raceTime, playerProgress) {
    var pts = circuit.points;
    var count = circuit.count;
    var idx = car.splineIndex;
    var speed = Math.abs(car.speed);

    // Lookahead grows with speed; aim at a point on the racing line offset
    // by this driver's preferred lane, wandering slowly for variety.
    var look = Math.round(10 + speed * 0.045);
    var target = pts[(idx + look) % count];
    car.ai.wobble += dt * 0.35;
    var lane = car.ai.laneOffset + Math.sin(car.ai.wobble) * 6;
    var tx = target.x + target.nx * lane;
    var ty = target.y + target.ny * lane;

    var desired = Math.atan2(ty - car.y, tx - car.x);
    var err = wrapAngle(desired - car.angle);
    var steer = Math.max(-1, Math.min(1, err * 2.6));

    // Corner speed: take the minimum recommendation over the braking zone.
    var zone = Math.round(16 + speed * 0.05);
    var rec = Infinity;
    for (var i = 0; i < zone; i += 3) {
      var r = pts[(idx + i) % count].recommendedSpeed;
      if (r < rec) rec = r;
    }
    rec *= car.ai.skill;
    // Gentle rubber banding around the player's progress.
    var gap = car.progress - playerProgress;
    if (gap > 900) rec *= 0.94;
    else if (gap < -900) rec *= 1.05;

    var throttle = 1;
    if (speed > rec + 40) throttle = -0.85;
    else if (speed > rec) throttle = 0;
    if (Math.abs(err) > 1.15 && speed > 150) throttle = -0.5;

    // Drift the tight corners when carrying real speed.
    var curv = Math.abs(target.curvature);
    var drift = curv > 0.0021 && speed > 320 && Math.abs(err) > 0.22 && car.ai.aggression > 0.45;

    // Nitro on straights when the tank is healthy.
    var nitro = curv < 0.001 && speed > 330 && car.nitro > 0.35 && Math.abs(err) < 0.18;

    // Stuck recovery: if barely moving and not at the start, reverse out.
    if (speed < 18 && raceTime > 4) {
      car.ai.stuckTime = (car.ai.stuckTime || 0) + dt;
    } else {
      car.ai.stuckTime = 0;
    }
    if (car.ai.stuckTime > 1.4) {
      return { throttle: -1, steer: -steer, drift: false, nitro: false };
    }

    return { throttle: throttle, steer: steer, drift: drift, nitro: nitro };
  }

  // Simple car-to-car separation so rivals don't stack into one sprite.
  function separate(cars) {
    for (var i = 0; i < cars.length; i++) {
      for (var j = i + 1; j < cars.length; j++) {
        var a = cars[i], b = cars[j];
        var dx = b.x - a.x, dy = b.y - a.y;
        var d2 = dx * dx + dy * dy;
        var min = 30;
        if (d2 < min * min && d2 > 0.01) {
          var d = Math.sqrt(d2);
          var push = (min - d) * 0.5;
          var nx = dx / d, ny = dy / d;
          a.x -= nx * push; a.y -= ny * push;
          b.x += nx * push; b.y += ny * push;
          var rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (rel < 0) {
            a.vx += nx * rel * 0.5; a.vy += ny * rel * 0.5;
            b.vx -= nx * rel * 0.5; b.vy -= ny * rel * 0.5;
          }
        }
      }
    }
  }

  global.Solaris = global.Solaris || {};
  global.Solaris.AI = {
    DRIVERS: DRIVERS,
    drive: drive,
    separate: separate
  };
})(window);
