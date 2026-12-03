// Solaris Circuit — Hand-crafted Catmull-Rom circuits, splines, curvature, and biome props
window.Solaris = window.Solaris || {};

const CIRCUIT_DEFS = [
  {
    id: 'costa_azzurra',
    name: 'COSTA AZZURRA',
    region: 'Riviera Marina GP',
    difficulty: 'CLUB',
    parLap: 14.5,
    halfWidth: 118,
    nightMode: false,
    description: 'Sunlit coastal straight, harbor hairpin, and cypress-lined sweeping chicane.',
    palette: {
      ground: '#7fa653',
      groundAlt: '#6c9345',
      water: '#1e7898',
      waterEdge: '#d8c593',
      runoff: '#c8b68c',
      asphalt: '#333b47',
      asphaltEdge: '#485262',
      kerbA: '#dc2626',
      kerbB: '#f8fafc',
      barrier: '#e2e8f0',
      accent: '#38bdf8',
      treeA: '#2d6a3e',
      treeB: '#1f4f2d',
    },
    controlPoints: [
      [0, -680], [620, -680], [1120, -540], [1240, -140],
      [980, 260], [620, 140], [340, 380], [540, 740],
      [120, 920], [-520, 820], [-980, 520], [-1180, 60],
      [-960, -440], [-520, -640],
    ],
  },
  {
    id: 'redrock_mesa',
    name: 'REDROCK MESA',
    region: 'Canyon Sunset Bowl',
    difficulty: 'PRO',
    parLap: 16.5,
    halfWidth: 122,
    nightMode: false,
    description: 'High-speed ochre canyon sweepers, dust-rimmed runoff, and double-apex bowl.',
    palette: {
      ground: '#c97b49',
      groundAlt: '#b36637',
      water: '#9b4b2a',
      waterEdge: '#d99362',
      runoff: '#dfa472',
      asphalt: '#32353d',
      asphaltEdge: '#4c4f5a',
      kerbA: '#f59e0b',
      kerbB: '#1f2937',
      barrier: '#f4d3b0',
      accent: '#fb923c',
      treeA: '#5f7a3d',
      treeB: '#445c2a',
    },
    controlPoints: [
      [-150, -760], [620, -780], [1240, -560], [1380, -60],
      [1040, 420], [460, 360], [120, 640], [380, 980],
      [-180, 1120], [-780, 920], [-1020, 420], [-640, 60],
      [-1120, -320], [-820, -720],
    ],
  },
  {
    id: 'alpine_pass',
    name: 'ALPINE PASS',
    region: 'Glacier Switchbacks',
    difficulty: 'EXPERT',
    parLap: 18.2,
    halfWidth: 110,
    nightMode: false,
    description: 'Crisp mountain switchbacks, snow-dusted pines, and technical braking zones.',
    palette: {
      ground: '#4d646e',
      groundAlt: '#3f535c',
      water: '#2b4a5e',
      waterEdge: '#b8ced6',
      runoff: '#8a9ea8',
      asphalt: '#2c333f',
      asphaltEdge: '#444e5e',
      kerbA: '#ef4444',
      kerbB: '#f1f5f9',
      barrier: '#cbd5e1',
      accent: '#7dd3fc',
      treeA: '#234b42',
      treeB: '#17362f',
    },
    controlPoints: [
      [-100, -820], [660, -820], [1240, -620], [1180, -160],
      [680, -180], [420, 140], [960, 420], [1080, 840],
      [540, 1020], [-140, 820], [-420, 480], [-920, 740],
      [-1240, 360], [-1020, -140], [-560, -240], [-860, -660],
    ],
  },
  {
    id: 'midnight_dockyard',
    name: 'MIDNIGHT DOCKYARD',
    region: 'Floodlit Harbor Circuit',
    difficulty: 'MASTER',
    parLap: 17.6,
    halfWidth: 116,
    nightMode: true,
    description: 'Floodlit port tarmac, container chicanes, and blazing waterfront straight.',
    palette: {
      ground: '#1b2634',
      groundAlt: '#15202c',
      water: '#0c1b2a',
      waterEdge: '#2e4157',
      runoff: '#263445',
      asphalt: '#212731',
      asphaltEdge: '#394456',
      kerbA: '#f59e0b',
      kerbB: '#f8fafc',
      barrier: '#94a3b8',
      accent: '#f6b73c',
      treeA: '#334155',
      treeB: '#1e293b',
    },
    controlPoints: [
      [-200, -720], [760, -720], [1280, -640], [1340, -180],
      [920, -40], [960, 380], [1280, 660], [880, 980],
      [220, 940], [-80, 560], [-480, 860], [-1080, 760],
      [-1240, 260], [-860, -60], [-1140, -480], [-720, -720],
    ],
  },
];

function seededRandom(seed) {
  let s = seed >>> 0;
  return function nextRand() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleCatmullRomClosed(ctrl, samplesPerSeg) {
  const n = ctrl.length;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = ctrl[(i - 1 + n) % n];
    const p1 = ctrl[i];
    const p2 = ctrl[(i + 1) % n];
    const p3 = ctrl[(i + 2) % n];
    for (let s = 0; s < samplesPerSeg; s++) {
      const t = s / samplesPerSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * (
        (2 * p1[0]) +
        (-p0[0] + p2[0]) * t +
        (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
        (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3
      );
      const y = 0.5 * (
        (2 * p1[1]) +
        (-p0[1] + p2[1]) * t +
        (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
        (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3
      );
      raw.push({ x, y });
    }
  }
  return raw;
}

function buildCircuitGeometry(def) {
  const rawPts = sampleCatmullRomClosed(def.controlPoints, 24);
  const count = rawPts.length;
  const points = new Array(count);

  let totalLength = 0;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

  for (let i = 0; i < count; i++) {
    const prev = rawPts[(i - 1 + count) % count];
    const curr = rawPts[i];
    const next = rawPts[(i + 1) % count];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const tLen = Math.hypot(tx, ty) || 1;
    const ux = tx / tLen;
    const uy = ty / tLen;
    // Right-hand normal (pointing outward on clockwise track)
    const nx = -uy;
    const ny = ux;
    const angle = Math.atan2(uy, ux);

    if (i > 0) {
      totalLength += Math.hypot(curr.x - prev.x, curr.y - prev.y);
    }

    if (curr.x < minX) minX = curr.x;
    if (curr.x > maxX) maxX = curr.x;
    if (curr.y < minY) minY = curr.y;
    if (curr.y > maxY) maxY = curr.y;

    points[i] = {
      x: curr.x,
      y: curr.y,
      tx: ux,
      ty: uy,
      nx,
      ny,
      angle,
      dist: totalLength,
      curvature: 0,
      apex: false,
      recommendedSpeed: 700,
    };
  }
  totalLength += Math.hypot(rawPts[0].x - rawPts[count - 1].x, rawPts[0].y - rawPts[count - 1].y);

  // Curvature and target cornering speed profile
  for (let i = 0; i < count; i++) {
    const pPrev = points[(i - 3 + count) % count];
    const pNext = points[(i + 3) % count];
    let dAngle = pNext.angle - pPrev.angle;
    while (dAngle > Math.PI) dAngle -= Math.PI * 2;
    while (dAngle < -Math.PI) dAngle += Math.PI * 2;
    const span = Math.hypot(pNext.x - pPrev.x, pNext.y - pPrev.y) || 1;
    const kappa = dAngle / span;
    points[i].curvature = kappa;
    const absK = Math.abs(kappa);
    points[i].apex = absK > 0.0021;
    // Higher curvature -> lower corner speed target for AI
    points[i].recommendedSpeed = Math.max(255, Math.min(720, 690 / (1 + absK * 430)));
  }

  // Smooth lookahead braking profile backwards along the loop
  for (let pass = 0; pass < 2; pass++) {
    for (let i = count - 1; i >= 0; i--) {
      const next = points[(i + 1) % count];
      const segLen = Math.hypot(next.x - points[i].x, next.y - points[i].y);
      const maxApproach = Math.sqrt(next.recommendedSpeed * next.recommendedSpeed + 2 * 430 * segLen);
      if (points[i].recommendedSpeed > maxApproach) {
        points[i].recommendedSpeed = maxApproach;
      }
    }
  }

  // Generate deterministic scenery props (trees, grandstands, rocks, containers, floodlights)
  const pad = 440;
  const bounds = {
    minX: minX - pad,
    maxX: maxX + pad,
    minY: minY - pad,
    maxY: maxY + pad,
    width: (maxX - minX) + pad * 2,
    height: (maxY - minY) + pad * 2,
  };

  let hash = 1337;
  for (let i = 0; i < def.id.length; i++) hash = ((hash * 31) + def.id.charCodeAt(i)) >>> 0;
  const rng = seededRandom(hash);

  const props = [];
  const floodlights = [];
  const grandstands = [];
  const chevrons = [];

  // Place two grandstands flanking the start/finish straight
  const startPt = points[2];
  grandstands.push({
    x: startPt.x - startPt.nx * (def.halfWidth + 92),
    y: startPt.y - startPt.ny * (def.halfWidth + 92),
    angle: startPt.angle,
    length: 290,
    depth: 56,
  });
  grandstands.push({
    x: startPt.x + startPt.nx * (def.halfWidth + 96),
    y: startPt.y + startPt.ny * (def.halfWidth + 96),
    angle: startPt.angle + Math.PI,
    length: 230,
    depth: 52,
  });

  // Place corner chevron signs and floodlights along the spline
  for (let i = 0; i < count; i += 6) {
    const p = points[i];
    if (Math.abs(p.curvature) > 0.0023 && i % 12 === 0) {
      const side = p.curvature > 0 ? -1 : 1; // outside of the turn
      const distOut = def.halfWidth + 46;
      chevrons.push({
        x: p.x + p.nx * side * distOut,
        y: p.y + p.ny * side * distOut,
        angle: p.angle,
        turnSign: Math.sign(p.curvature),
      });
    }
    if (def.nightMode && i % 18 === 0) {
      const side = (i % 36 === 0) ? 1 : -1;
      floodlights.push({
        x: p.x + p.nx * side * (def.halfWidth + 68),
        y: p.y + p.ny * side * (def.halfWidth + 68),
        radius: 250,
      });
    }
  }

  // Scatter biome landmarks/trees safely away from track surface
  const minPropClearance = def.halfWidth + 82;
  const targetProps = def.id === 'midnight_dockyard' ? 75 : 155;
  let attempts = 0;
  while (props.length < targetProps && attempts < 2400) {
    attempts++;
    const px = bounds.minX + 60 + rng() * (bounds.width - 120);
    const py = bounds.minY + 60 + rng() * (bounds.height - 120);

    let tooClose = false;
    for (let i = 0; i < count; i += 3) {
      const dx = px - points[i].x;
      const dy = py - points[i].y;
      if (dx * dx + dy * dy < minPropClearance * minPropClearance) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    // Avoid overlapping grandstands
    for (let g = 0; g < grandstands.length; g++) {
      if (Math.hypot(px - grandstands[g].x, py - grandstands[g].y) < 185) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    props.push({
      x: px,
      y: py,
      radius: 16 + rng() * 22,
      angle: rng() * Math.PI * 2,
      variant: Math.floor(rng() * 3),
    });
  }

  // Sector indices (3 sectors: 0->1/3, 1/3->2/3, 2/3->Finish)
  const sectorIndices = [
    Math.floor(count / 3),
    Math.floor((count * 2) / 3),
  ];

  // 4 anti-cheat checkpoints
  const checkpoints = [
    Math.floor(count * 0.25),
    Math.floor(count * 0.50),
    Math.floor(count * 0.75),
  ];

  return {
    ...def,
    points,
    count,
    totalLength,
    bounds,
    props,
    floodlights,
    grandstands,
    chevrons,
    sectorIndices,
    checkpoints,
  };
}

// Nearest spline projection (uses hint index for O(1) tracking with full fallback)
function projectOntoCircuit(circuit, x, y, hintIndex) {
  const pts = circuit.points;
  const n = circuit.count;
  let bestIdx = 0;
  let bestDistSq = Infinity;

  if (typeof hintIndex === 'number' && hintIndex >= 0 && hintIndex < n) {
    const windowRadius = 26;
    for (let offset = -windowRadius; offset <= windowRadius; offset++) {
      const idx = (hintIndex + offset + n) % n;
      const dx = x - pts[idx].x;
      const dy = y - pts[idx].y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = idx;
      }
    }
    // If car jumped far from hint, do a full scan
    if (bestDistSq > 360 * 360) {
      for (let i = 0; i < n; i += 2) {
        const dx = x - pts[i].x;
        const dy = y - pts[i].y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = i;
        }
      }
    }
  } else {
    for (let i = 0; i < n; i++) {
      const dx = x - pts[i].x;
      const dy = y - pts[i].y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }
  }

  const pt = pts[bestIdx];
  const dx = x - pt.x;
  const dy = y - pt.y;
  const signedLateral = dx * pt.nx + dy * pt.ny;
  const absLateral = Math.abs(signedLateral);

  return {
    index: bestIdx,
    point: pt,
    dist: Math.sqrt(bestDistSq),
    signedLateral,
    absLateral,
    progress: bestIdx / n,
  };
}

function getGridSlotTransform(circuit, slotIndex) {
  const n = circuit.count;
  // Place starting grid neatly behind finish line (index 0)
  const row = Math.floor(slotIndex / 2);
  const col = slotIndex % 2; // 0 = left/inner, 1 = right/outer
  const backSteps = 5 + row * 4;
  const idx = (n - backSteps) % n;
  const pt = circuit.points[idx];
  const lateralOffset = (col === 0 ? -1 : 1) * (circuit.halfWidth * 0.36);
  return {
    x: pt.x + pt.nx * lateralOffset,
    y: pt.y + pt.ny * lateralOffset,
    angle: pt.angle,
    splineIndex: idx,
  };
}

const BUILT_CIRCUITS = CIRCUIT_DEFS.map(buildCircuitGeometry);

function getCircuitById(id) {
  return BUILT_CIRCUITS.find((c) => c.id === id) || BUILT_CIRCUITS[0];
}

window.Solaris.Circuits = {
  CIRCUITS: BUILT_CIRCUITS,
  getCircuitById,
  projectOntoCircuit,
  getGridSlotTransform,
};
