// Solaris Circuit — track geometry.
// Each circuit is a closed Catmull-Rom spline through hand-placed control
// points. We resample it into an even polyline and precompute, for every
// sample, the tangent, normal, curvature and a recommended cornering speed
// so both the AI drivers and the race logic can read the road cheaply.
(function (global) {
  'use strict';

  var SAMPLES_PER_SEGMENT = 24;
  var ROAD_HALF_WIDTH = 46;

  // Deterministic PRNG (mulberry32) so decoration is identical every load.
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function catmull(p0, p1, p2, p3, t) {
    var t2 = t * t, t3 = t2 * t;
    return {
      x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
      y: 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3)
    };
  }

  function buildCircuit(def) {
    var ctrl = def.control;
    var n = ctrl.length;
    var raw = [];
    for (var i = 0; i < n; i++) {
      var p0 = ctrl[(i - 1 + n) % n], p1 = ctrl[i], p2 = ctrl[(i + 1) % n], p3 = ctrl[(i + 2) % n];
      for (var s = 0; s < SAMPLES_PER_SEGMENT; s++) {
        raw.push(catmull(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
      }
    }
    var count = raw.length;
    var points = [];
    var length = 0;
    for (var j = 0; j < count; j++) {
      var cur = raw[j], nxt = raw[(j + 1) % count];
      length += Math.hypot(nxt.x - cur.x, nxt.y - cur.y);
      points.push({ x: cur.x, y: cur.y, dist: length });
    }
    // Tangents, normals, curvature, recommended speed.
    for (var k = 0; k < count; k++) {
      var prev = points[(k - 3 + count) % count];
      var here = points[k];
      var next = points[(k + 3) % count];
      var tx = next.x - prev.x, ty = next.y - prev.y;
      var tl = Math.hypot(tx, ty) || 1;
      here.tx = tx / tl; here.ty = ty / tl;
      here.nx = -here.ty; here.ny = here.tx;
      var ax = here.x - prev.x, ay = here.y - prev.y;
      var bx = next.x - here.x, by = next.y - here.y;
      var cross = ax * by - ay * bx;
      var dot = ax * bx + ay * by;
      here.curvature = Math.atan2(cross, dot) / Math.max(8, Math.hypot(ax, ay) + Math.hypot(bx, by));
    }
    // Smooth the speed profile backwards so braking zones exist before corners.
    var topSpeed = 660;
    for (var m = 0; m < count; m++) {
      var c = Math.abs(points[m].curvature);
      points[m].recommendedSpeed = Math.max(150, Math.min(topSpeed, 26 / Math.sqrt(c + 0.00012)));
    }
    for (var pass = 0; pass < 3; pass++) {
      for (var q = count - 1; q >= 0; q--) {
        var ahead = points[(q + 1) % count].recommendedSpeed;
        var allowed = ahead + 26;
        if (points[q].recommendedSpeed > allowed) points[q].recommendedSpeed = allowed;
      }
    }
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    points.forEach(function (p) {
      if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
    });
    var circuit = {
      id: def.id,
      name: def.name,
      country: def.country,
      blurb: def.blurb,
      laps: def.laps,
      par: def.par,
      palette: def.palette,
      night: !!def.night,
      points: points,
      count: count,
      length: length,
      roadHalfWidth: ROAD_HALF_WIDTH,
      bounds: { minX: minX - 360, minY: minY - 360, maxX: maxX + 360, maxY: maxY + 360 },
      decor: []
    };
    scatterDecor(circuit, def.seed);
    return circuit;
  }

  function scatterDecor(circuit, seed) {
    var rand = rng(seed);
    var b = circuit.bounds;
    var kinds = circuit.palette.decor;
    var placed = 0, guard = 0;
    while (placed < 340 && guard < 6000) {
      guard++;
      var x = b.minX + rand() * (b.maxX - b.minX);
      var y = b.minY + rand() * (b.maxY - b.minY);
      var proj = projectOntoCircuit(circuit, x, y, 0);
      if (proj.distance < circuit.roadHalfWidth + 26) continue;
      circuit.decor.push({
        x: x, y: y,
        kind: kinds[Math.floor(rand() * kinds.length)],
        size: 0.7 + rand() * 0.9,
        rot: rand() * Math.PI * 2,
        tint: rand()
      });
      placed++;
    }
  }

  // Nearest spline sample to a world position. `hint` is the last known index
  // for this car; we search a window around it first, then fall back to a
  // coarse-to-fine global search (used at spawn and after resets).
  function projectOntoCircuit(circuit, x, y, hint) {
    var pts = circuit.points, count = circuit.count;
    var best = -1, bestD2 = Infinity;
    function scan(i) {
      var dx = pts[i].x - x, dy = pts[i].y - y;
      var d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
    if (hint >= 0) {
      for (var o = -40; o <= 90; o++) scan(((hint + o) % count + count) % count);
      if (bestD2 < 260 * 260) return finish(circuit, best, x, y);
    }
    best = -1; bestD2 = Infinity;
    for (var i = 0; i < count; i += 6) scan(i);
    var center = best;
    for (var j = -8; j <= 8; j++) scan(((center + j) % count + count) % count);
    return finish(circuit, best, x, y);
  }

  function finish(circuit, index, x, y) {
    var p = circuit.points[index];
    var dx = x - p.x, dy = y - p.y;
    return {
      index: index,
      distance: Math.hypot(dx, dy),
      lateral: dx * p.nx + dy * p.ny,
      point: p
    };
  }

  var DEFS = [
    {
      id: 'costa',
      name: 'Costa Azzurra',
      country: 'Riviera Coast',
      blurb: 'Fast seaside sweeps, a tight hairpin and long straights under the grandstands.',
      laps: 3, par: 18.5, seed: 1207,
      control: [
        { x: -900, y: -420 }, { x: -420, y: -560 }, { x: 180, y: -540 }, { x: 760, y: -430 },
        { x: 1040, y: -140 }, { x: 880, y: 180 }, { x: 430, y: 150 }, { x: 240, y: 420 },
        { x: -160, y: 520 }, { x: -640, y: 430 }, { x: -980, y: 120 }, { x: -1020, y: -180 }
      ],
      palette: {
        ground: '#69a84f', groundAlt: '#5f9c46', road: '#3c414d', roadEdge: '#e8e4da',
        kerbA: '#d8402e', kerbB: '#f2efe6', runoff: '#cbb98d', decor: ['tree', 'bush', 'rock'],
        tree: '#2e6b2f', treeTop: '#3f8a3d'
      }
    },
    {
      id: 'redrock',
      name: 'Redrock Mesa',
      country: 'High Desert',
      blurb: 'Canyon switchbacks and dusty runoff. Brake late, slide early, mind the edges.',
      laps: 3, par: 21.0, seed: 4311,
      control: [
        { x: -820, y: -380 }, { x: -300, y: -520 }, { x: 260, y: -460 }, { x: 820, y: -520 },
        { x: 1080, y: -200 }, { x: 760, y: 60 }, { x: 900, y: 380 }, { x: 420, y: 520 },
        { x: -60, y: 340 }, { x: -420, y: 520 }, { x: -920, y: 300 }, { x: -1040, y: -60 }
      ],
      palette: {
        ground: '#c17a45', groundAlt: '#b56f3d', road: '#41414a', roadEdge: '#e5d9bd',
        kerbA: '#2b2b31', kerbB: '#f0b51e', runoff: '#d9a05f', decor: ['cactus', 'rock', 'bush'],
        tree: '#5d7a3a', treeTop: '#75934a'
      }
    },
    {
      id: 'alpine',
      name: 'Alpine Pass',
      country: 'High Alps',
      blurb: 'Hairpins above the treeline. Cold tyres, big drops, bigger rewards for patience.',
      laps: 3, par: 23.5, seed: 9021,
      control: [
        { x: -860, y: -300 }, { x: -380, y: -540 }, { x: 120, y: -380 }, { x: 560, y: -560 },
        { x: 1020, y: -320 }, { x: 880, y: 40 }, { x: 480, y: -60 }, { x: 300, y: 300 },
        { x: -120, y: 480 }, { x: -560, y: 260 }, { x: -980, y: 320 }, { x: -1060, y: -40 }
      ],
      palette: {
        ground: '#8fa8a0', groundAlt: '#829c93', road: '#3a4048', roadEdge: '#eef1f2',
        kerbA: '#2050a0', kerbB: '#f2f4f6', runoff: '#cfd6d2', decor: ['pine', 'rock', 'snow'],
        tree: '#274d3d', treeTop: '#35654f'
      }
    },
    {
      id: 'midnight',
      name: 'Midnight Dockyard',
      country: 'Port District',
      blurb: 'Floodlit container canyons and blind apexes. Headlights on, elbows out.',
      laps: 3, par: 20.0, seed: 777, night: true,
      control: [
        { x: -880, y: -420 }, { x: -340, y: -500 }, { x: 220, y: -560 }, { x: 800, y: -420 },
        { x: 1060, y: -60 }, { x: 820, y: 260 }, { x: 380, y: 180 }, { x: 160, y: 460 },
        { x: -300, y: 520 }, { x: -760, y: 380 }, { x: -1020, y: 60 }, { x: -980, y: -220 }
      ],
      palette: {
        ground: '#232a36', groundAlt: '#1f2631', road: '#2e3440', roadEdge: '#d8dde6',
        kerbA: '#e8862a', kerbB: '#eef0f4', runoff: '#39414f', decor: ['container', 'crate', 'lamp'],
        tree: '#2c4a3a', treeTop: '#3a5f4a'
      }
    }
  ];

  var CIRCUITS = DEFS.map(buildCircuit);

  global.Solaris = global.Solaris || {};
  global.Solaris.Circuits = {
    CIRCUITS: CIRCUITS,
    projectOntoCircuit: projectOntoCircuit,
    rng: rng
  };
})(window);
