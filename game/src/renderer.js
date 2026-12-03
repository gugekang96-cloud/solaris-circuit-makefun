// Solaris Circuit — Layered 2D canvas renderer with pre-baked biome circuits & sculpted vehicles
window.Solaris = window.Solaris || {};

function createTrackRenderer() {
  return {
    bakedCircuitId: null,
    bakedCanvas: null,
    bakedScale: 1,
    originX: 0,
    originY: 0,
  };
}

function traceClosedSpline(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y);
  }
  ctx.closePath();
}

function drawBiomeBackdrop(ctx, circuit) {
  const b = circuit.bounds;
  const pal = circuit.palette;

  // Base terrain fill
  ctx.fillStyle = pal.ground;
  ctx.fillRect(b.minX, b.minY, b.width, b.height);

  // Subtle mowed-turf / canyon-strata / slate bands
  ctx.save();
  ctx.fillStyle = pal.groundAlt;
  const stripeW = 90;
  for (let x = b.minX - b.height; x < b.maxX + b.height; x += stripeW * 2) {
    ctx.beginPath();
    ctx.moveTo(x, b.minY);
    ctx.lineTo(x + stripeW, b.minY);
    ctx.lineTo(x + stripeW + b.height * 0.35, b.maxY);
    ctx.lineTo(x + b.height * 0.35, b.maxY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Signature biome water / coast / dock features outside the track footprint
  if (circuit.id === 'costa_azzurra') {
    // Mediterranean bay along the southern coast
    ctx.save();
    ctx.fillStyle = pal.waterEdge;
    ctx.beginPath();
    ctx.moveTo(b.minX, b.maxY - 360);
    ctx.bezierCurveTo(-400, b.maxY - 260, 400, b.maxY - 430, b.maxX, b.maxY - 300);
    ctx.lineTo(b.maxX, b.maxY);
    ctx.lineTo(b.minX, b.maxY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = pal.water;
    ctx.beginPath();
    ctx.moveTo(b.minX, b.maxY - 310);
    ctx.bezierCurveTo(-400, b.maxY - 210, 400, b.maxY - 380, b.maxX, b.maxY - 250);
    ctx.lineTo(b.maxX, b.maxY);
    ctx.lineTo(b.minX, b.maxY);
    ctx.closePath();
    ctx.fill();

    // Subtle coastal wave lines & moored white yachts
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 14; i++) {
      const wx = b.minX + 180 + i * 240;
      const wy = b.maxY - 170 + (i % 3) * 42;
      ctx.beginPath();
      ctx.moveTo(wx - 40, wy);
      ctx.quadraticCurveTo(wx, wy - 10, wx + 40, wy);
      ctx.stroke();
    }
    for (let yIdx = 0; yIdx < 5; yIdx++) {
      const yx = -850 + yIdx * 420;
      const yy = b.maxY - 120 + (yIdx % 2) * 35;
      ctx.save();
      ctx.translate(yx, yy);
      ctx.rotate(-0.2 + yIdx * 0.12);
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(0, 0, 26, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(-10, -4, 16, 8);
      ctx.restore();
    }
    ctx.restore();
  } else if (circuit.id === 'midnight_dockyard') {
    // Deep harbor basin along top & left edges
    ctx.save();
    ctx.fillStyle = pal.water;
    ctx.fillRect(b.minX, b.minY, b.width, 290);
    ctx.fillStyle = pal.waterEdge;
    ctx.fillRect(b.minX, b.minY + 286, b.width, 16);
    ctx.restore();
  } else if (circuit.id === 'alpine_pass') {
    // Crisp snow ridges in upper corners
    ctx.save();
    ctx.fillStyle = 'rgba(226, 240, 248, 0.28)';
    for (const [cx, cy, r] of [[b.minX + 260, b.minY + 240, 320], [b.maxX - 240, b.minY + 260, 340], [b.minX + 260, b.maxY - 220, 280]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawSceneryProp(ctx, circuit, prop) {
  const pal = circuit.palette;
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.rotate(prop.angle);

  if (circuit.id === 'midnight_dockyard') {
    // Port shipping containers with corrugated ribs
    const colors = ['#b91c1c', '#1d4ed8', '#d97706', '#047857'];
    const w = prop.radius * 2.2;
    const h = prop.radius * 0.95;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fillRect(-w * 0.5 + 6, -h * 0.5 + 6, w, h);
    ctx.fillStyle = colors[prop.variant % colors.length];
    ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1.5;
    for (let x = -w * 0.42; x < w * 0.45; x += 8) {
      ctx.beginPath();
      ctx.moveTo(x, -h * 0.45);
      ctx.lineTo(x, h * 0.45);
      ctx.stroke();
    }
  } else if (circuit.id === 'redrock_mesa') {
    // Layered terracotta canyon boulders & desert scrub
    if (prop.variant === 0) {
      ctx.fillStyle = 'rgba(60, 24, 10, 0.32)';
      ctx.beginPath();
      ctx.ellipse(5, 6, prop.radius * 1.15, prop.radius * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#9a4626';
      ctx.beginPath();
      ctx.ellipse(0, 0, prop.radius * 1.1, prop.radius * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#bc5c33';
      ctx.beginPath();
      ctx.ellipse(-3, -3, prop.radius * 0.72, prop.radius * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.beginPath();
      ctx.arc(4, 5, prop.radius * 0.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.treeA;
      ctx.beginPath();
      ctx.arc(0, 0, prop.radius * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Layered stylized cypress / alpine pines with drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.arc(6, 7, prop.radius * 0.92, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = pal.treeB;
    ctx.beginPath();
    ctx.arc(0, 0, prop.radius * 0.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = pal.treeA;
    ctx.beginPath();
    ctx.arc(-3, -3, prop.radius * 0.68, 0, Math.PI * 2);
    ctx.fill();

    if (circuit.id === 'alpine_pass') {
      ctx.fillStyle = 'rgba(241, 248, 255, 0.65)';
      ctx.beginPath();
      ctx.arc(-4, -4, prop.radius * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawGrandstand(ctx, gs) {
  ctx.save();
  ctx.translate(gs.x, gs.y);
  ctx.rotate(gs.angle);

  // Drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(-gs.length * 0.5 + 8, -gs.depth * 0.5 + 8, gs.length, gs.depth);

  // Concrete base
  ctx.fillStyle = '#334155';
  ctx.fillRect(-gs.length * 0.5, -gs.depth * 0.5, gs.length, gs.depth);

  // Tiered bleacher rows with colorful crowd dots
  const rows = 4;
  const crowdColors = ['#f6b73c', '#ef4444', '#38bdf8', '#f8fafc', '#22c55e', '#fb923c'];
  for (let r = 0; r < rows; r++) {
    const ry = -gs.depth * 0.38 + r * (gs.depth * 0.24);
    ctx.fillStyle = r % 2 === 0 ? '#475569' : '#3e4c5e';
    ctx.fillRect(-gs.length * 0.47, ry - 4, gs.length * 0.94, 8);
    for (let x = -gs.length * 0.44; x <= gs.length * 0.44; x += 11) {
      const idx = Math.abs(Math.floor(x * 3 + r * 7)) % crowdColors.length;
      ctx.fillStyle = crowdColors[idx];
      ctx.beginPath();
      ctx.arc(x, ry, 2.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Sun-awning roof edge
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(-gs.length * 0.5, gs.depth * 0.22, gs.length, gs.depth * 0.28);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(-gs.length * 0.5, gs.depth * 0.18, gs.length, 4);

  ctx.restore();
}

function drawCurvedKerbs(ctx, circuit) {
  const pts = circuit.points;
  const n = circuit.count;
  const hw = circuit.halfWidth;
  const pal = circuit.palette;

  for (let i = 0; i < n; i++) {
    const p0 = pts[i];
    const p1 = pts[(i + 1) % n];
    if (Math.abs(p0.curvature) < 0.00145) continue;

    // Paint FIA apex kerbs on both edges in tight corners
    for (const side of [-1, 1]) {
      const inner = hw - 3;
      const outer = hw + 13;
      ctx.fillStyle = (i % 2 === 0) ? pal.kerbA : pal.kerbB;
      ctx.beginPath();
      ctx.moveTo(p0.x + p0.nx * side * inner, p0.y + p0.ny * side * inner);
      ctx.lineTo(p0.x + p0.nx * side * outer, p0.y + p0.ny * side * outer);
      ctx.lineTo(p1.x + p1.nx * side * outer, p1.y + p1.ny * side * outer);
      ctx.lineTo(p1.x + p1.nx * side * inner, p1.y + p1.ny * side * inner);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawStartFinishRoadMarkings(ctx, circuit) {
  const pt = circuit.points[0];
  const hw = circuit.halfWidth;

  ctx.save();
  ctx.translate(pt.x, pt.y);
  ctx.rotate(pt.angle);

  // Bold 2-column black & white checkered finish line
  const cols = 2;
  const sq = 16;
  const rows = Math.ceil((hw * 2) / sq);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#0f172a';
      ctx.fillRect(-cols * sq * 0.5 + c * sq, -hw + r * sq, sq, Math.min(sq, hw * 2 - r * sq));
    }
  }

  // Gold timing sensor stripe
  ctx.fillStyle = '#f6b73c';
  ctx.fillRect(cols * sq * 0.5 + 2, -hw, 4, hw * 2);
  ctx.restore();

  // Painted F1/GT starting grid boxes behind start line
  for (let slot = 0; slot < 6; slot++) {
    const tf = window.Solaris.Circuits.getGridSlotTransform(circuit, slot);
    ctx.save();
    ctx.translate(tf.x, tf.y);
    ctx.rotate(tf.angle);
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.65)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(16, -15);
    ctx.lineTo(24, -15);
    ctx.lineTo(24, 15);
    ctx.lineTo(16, 15);
    ctx.stroke();
    ctx.restore();
  }
}

function drawSectorLines(ctx, circuit) {
  const hw = circuit.halfWidth;
  circuit.sectorIndices.forEach((sIdx, i) => {
    const pt = circuit.points[sIdx];
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.angle);
    ctx.strokeStyle = i === 0 ? 'rgba(56, 189, 248, 0.55)' : 'rgba(251, 146, 60, 0.55)';
    ctx.lineWidth = 4;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(0, -hw + 6);
    ctx.lineTo(0, hw - 6);
    ctx.stroke();
    ctx.restore();
  });
}

function bakeCircuitLayer(renderer, circuit) {
  if (renderer.bakedCircuitId === circuit.id && renderer.bakedCanvas) return;

  const b = circuit.bounds;
  // Cap offscreen texture cleanly around ~2200px wide for silky GPU blitting
  const scale = Math.min(0.82, 2200 / Math.max(b.width, b.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(b.width * scale);
  canvas.height = Math.ceil(b.height * scale);

  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(-b.minX, -b.minY);

  // 1. Biome landscape
  drawBiomeBackdrop(ctx, circuit);

  const hw = circuit.halfWidth;
  const pal = circuit.palette;
  const pts = circuit.points;

  // 2. Outer safety barrier & runoff trap
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  traceClosedSpline(ctx, pts);
  ctx.strokeStyle = pal.barrier;
  ctx.lineWidth = hw * 3.04;
  ctx.stroke();

  traceClosedSpline(ctx, pts);
  ctx.strokeStyle = pal.runoff;
  ctx.lineWidth = hw * 2.86;
  ctx.stroke();

  // 3. Outer asphalt shoulder & main tarmac roadbed
  traceClosedSpline(ctx, pts);
  ctx.strokeStyle = pal.asphaltEdge;
  ctx.lineWidth = hw * 2.12;
  ctx.stroke();

  traceClosedSpline(ctx, pts);
  ctx.strokeStyle = pal.asphalt;
  ctx.lineWidth = hw * 1.98;
  ctx.stroke();

  // 4. Rubberized dark racing groove along the fast line
  traceClosedSpline(ctx, pts);
  ctx.strokeStyle = 'rgba(10, 14, 20, 0.24)';
  ctx.lineWidth = hw * 0.72;
  ctx.stroke();

  // 5. Crisp white track boundary lines
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const ex = p.x + p.nx * side * (hw - 4);
      const ey = p.y + p.ny * side * (hw - 4);
      if (i === 0) ctx.moveTo(ex, ey);
      else ctx.lineTo(ex, ey);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
    ctx.lineWidth = 3.2;
    ctx.stroke();
  }

  // Subtle dashed centerline guide
  traceClosedSpline(ctx, pts);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([22, 26]);
  ctx.stroke();
  ctx.setLineDash([]);

  // 6. Apex FIA kerbs, sector lines, and Start/Finish markings
  drawCurvedKerbs(ctx, circuit);
  drawSectorLines(ctx, circuit);
  drawStartFinishRoadMarkings(ctx, circuit);

  // 7. Corner directional chevron signs
  for (const ch of circuit.chevrons) {
    ctx.save();
    ctx.translate(ch.x, ch.y);
    ctx.rotate(ch.angle);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-14, -7, 28, 14);
    ctx.strokeStyle = '#f6b73c';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-6, -4);
    ctx.lineTo(4, 0);
    ctx.lineTo(-6, 4);
    ctx.stroke();
    ctx.restore();
  }

  // 8. Grandstands & biome props
  for (const gs of circuit.grandstands) drawGrandstand(ctx, gs);
  for (const prop of circuit.props) drawSceneryProp(ctx, circuit, prop);

  // 9. Floodlight ground pools on night circuit
  if (circuit.nightMode) {
    for (const fl of circuit.floodlights) {
      const grad = ctx.createRadialGradient(fl.x, fl.y, 12, fl.x, fl.y, fl.radius);
      grad.addColorStop(0, 'rgba(255, 224, 150, 0.28)');
      grad.addColorStop(0.55, 'rgba(255, 210, 120, 0.08)');
      grad.addColorStop(1, 'rgba(255, 210, 120, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(fl.x, fl.y, fl.radius, 0, Math.PI * 2);
      ctx.fill();

      // Tower mast dot
      ctx.fillStyle = '#fffbeb';
      ctx.beginPath();
      ctx.arc(fl.x, fl.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();

  renderer.bakedCircuitId = circuit.id;
  renderer.bakedCanvas = canvas;
  renderer.bakedScale = scale;
  renderer.originX = b.minX;
  renderer.originY = b.minY;
}

function drawStartGantryOverhead(ctx, circuit, countdownStage) {
  const pt = circuit.points[0];
  const hw = circuit.halfWidth;

  ctx.save();
  ctx.translate(pt.x, pt.y);
  ctx.rotate(pt.angle);

  // Ground shadow of overhead bridge
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.fillRect(-10, -hw - 20, 26, (hw + 20) * 2);

  // Support pylons outside track edges
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-14, -hw - 30, 28, 24);
  ctx.fillRect(-14, hw + 6, 28, 24);

  // Main overhead arch deck
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-13, -hw - 16, 26, (hw + 16) * 2);

  // Solaris gold trim bars
  ctx.fillStyle = '#f6b73c';
  ctx.fillRect(-13, -hw - 16, 4, (hw + 16) * 2);
  ctx.fillRect(9, -hw - 16, 4, (hw + 16) * 2);

  // Overhead starting light pods (reflect live countdown!)
  const podYs = [-52, -26, 0, 26, 52];
  for (let i = 0; i < podYs.length; i++) {
    let lightColor = '#334155';
    if (countdownStage === 'GO') {
      lightColor = '#22c55e';
    } else if (typeof countdownStage === 'number' && countdownStage > 0) {
      const litCount = 4 - countdownStage; // 3->1 lit, 2->3 lit, 1->5 lit
      if (i < litCount * 2 - 1) lightColor = '#ef4444';
    } else {
      lightColor = '#f6b73c';
    }
    ctx.fillStyle = lightColor;
    ctx.beginPath();
    ctx.arc(0, podYs[i], 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawRaceCar(ctx, car, nightMode, rankNumber) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);

  // Volumetric headlight beams at night
  if (nightMode) {
    const grad = ctx.createRadialGradient(20, 0, 6, 125, 0, 155);
    grad.addColorStop(0, 'rgba(255, 248, 214, 0.34)');
    grad.addColorStop(1, 'rgba(255, 248, 214, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(16, -9);
    ctx.lineTo(185, -52);
    ctx.lineTo(185, 52);
    ctx.lineTo(16, 9);
    ctx.closePath();
    ctx.fill();
  }

  // Soft drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.beginPath();
  ctx.roundRect(-21, -10, 44, 24, 7);
  ctx.fill();

  // 4 tires (front tires visually turn with steering!)
  const wheelCoords = [
    { x: 12, y: -11.5, steer: car.steerVisual * 0.42 },
    { x: 12, y: 11.5, steer: car.steerVisual * 0.42 },
    { x: -12, y: -12, steer: 0 },
    { x: -12, y: 12, steer: 0 },
  ];
  ctx.fillStyle = '#0f172a';
  for (const w of wheelCoords) {
    ctx.save();
    ctx.translate(w.x, w.y);
    ctx.rotate(w.steer);
    ctx.beginPath();
    ctx.roundRect(-5, -2.8, 10, 5.6, 1.5);
    ctx.fill();
    ctx.restore();
  }

  // Front splitter & rear diffuser
  ctx.fillStyle = car.trim || '#111827';
  ctx.beginPath();
  ctx.roundRect(-22, -10.5, 45, 21, 6);
  ctx.fill();

  // Sculpted main body
  ctx.fillStyle = car.hitFlash > 0 ? '#ffffff' : car.primary;
  ctx.beginPath();
  if (car.shape === 'aero') {
    ctx.moveTo(22, -6);
    ctx.quadraticCurveTo(25, 0, 22, 6);
    ctx.lineTo(8, 11);
    ctx.lineTo(-19, 10.5);
    ctx.lineTo(-21, -10.5);
    ctx.lineTo(8, -11);
  } else {
    ctx.roundRect(-20, -10.5, 42, 21, [6, 9, 9, 6]);
  }
  ctx.closePath();
  ctx.fill();

  // Twin racing stripes / secondary livery accent
  ctx.fillStyle = car.secondary;
  ctx.fillRect(-19, -2.5, 40, 5);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.fillRect(6, -8.5, 11, 2.2);
  ctx.fillRect(6, 6.3, 11, 2.2);

  // Cockpit canopy glass
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(-9, -6.4, 16, 12.8, [4, 6, 6, 4]);
  ctx.fill();
  ctx.fillStyle = 'rgba(186, 230, 253, 0.35)';
  ctx.beginPath();
  ctx.roundRect(-2, -4.8, 7, 9.6, 3);
  ctx.fill();

  // Rear carbon GT wing spoiler
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-21.5, -11.5, 5.2, 23);
  ctx.fillStyle = car.secondary;
  ctx.fillRect(-21.5, -11.5, 5.2, 2.5);
  ctx.fillRect(-21.5, 9, 5.2, 2.5);

  // Headlight lenses
  ctx.fillStyle = '#fef9c3';
  ctx.fillRect(19, -8.5, 2.5, 4);
  ctx.fillRect(19, 4.5, 2.5, 4);

  // Glowing brake / drift tail lights
  const braking = car.brake > 0.1 || car.drifting;
  ctx.fillStyle = braking ? '#ff2a44' : '#7f1d1d';
  ctx.fillRect(-21.5, -8.5, 2.2, 4.5);
  ctx.fillRect(-21.5, 4.0, 2.2, 4.5);
  if (braking) {
    ctx.fillStyle = 'rgba(255, 42, 68, 0.45)';
    ctx.beginPath();
    ctx.arc(-22, -6.2, 6, 0, Math.PI * 2);
    ctx.arc(-22, 6.2, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Player golden roof highlight ring
  if (car.isPlayer) {
    ctx.strokeStyle = 'rgba(246, 183, 60, 0.9)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-23.5, -13.5, 48, 27, 8);
    ctx.stroke();
  }

  ctx.restore();

  // Floating compact position pill above cars
  if (rankNumber) {
    ctx.save();
    ctx.translate(car.x, car.y - 26);
    const label = car.isPlayer ? `P${rankNumber} · YOU` : `P${rankNumber}`;
    ctx.font = '800 10px Bahnschrift, Segoe UI, sans-serif';
    const w = ctx.measureText(label).width + 10;
    ctx.fillStyle = car.isPlayer ? 'rgba(246, 183, 60, 0.92)' : 'rgba(13, 19, 28, 0.78)';
    ctx.beginPath();
    ctx.roundRect(-w * 0.5, -8, w, 15, 4);
    ctx.fill();
    ctx.fillStyle = car.isPlayer ? '#141008' : '#e2e8f0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, -0.5);
    ctx.restore();
  }
}

function drawGhostCar(ctx, ghostPose) {
  if (!ghostPose) return;
  ctx.save();
  ctx.translate(ghostPose.x, ghostPose.y);
  ctx.rotate(ghostPose.angle);
  ctx.globalAlpha = 0.46;
  ctx.fillStyle = '#fde047';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-20, -10.5, 42, 21, 7);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function renderWorldFrame(renderer, ctx, width, height, state) {
  const { circuit, cars, orderedCars, particles, feel, ghostPose, countdownStage } = state;
  bakeCircuitLayer(renderer, circuit);

  ctx.save();
  ctx.fillStyle = circuit.palette.ground;
  ctx.fillRect(0, 0, width, height);

  // Apply dynamic camera transform
  ctx.translate(width * 0.5 + feel.shakeX, height * 0.5 + feel.shakeY);
  ctx.scale(feel.camZoom, feel.camZoom);
  ctx.translate(-feel.camX, -feel.camY);

  // 1. Pre-baked terrain, asphalt, kerbs, grandstands & scenery
  const invScale = 1 / renderer.bakedScale;
  ctx.drawImage(
    renderer.bakedCanvas,
    renderer.originX,
    renderer.originY,
    renderer.bakedCanvas.width * invScale,
    renderer.bakedCanvas.height * invScale
  );

  // 2. Persistent tire skidmarks
  ctx.lineCap = 'round';
  for (let i = 0; i < particles.skidMarks.length; i++) {
    const s = particles.skidMarks[i];
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }

  // 3. Smoke & exhaust particles under/around cars
  for (let i = 0; i < particles.particles.length; i++) {
    const p = particles.particles[i];
    const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.save();
    ctx.globalAlpha = alpha;
    if (p.kind === 'wind') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05);
      ctx.stroke();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 4. Time Trial ghost car
  if (ghostPose) drawGhostCar(ctx, ghostPose);

  // 5. All race cars with rank badges
  const rankMap = new Map();
  for (let i = 0; i < orderedCars.length; i++) rankMap.set(orderedCars[i].id, i + 1);
  for (let i = 0; i < cars.length; i++) {
    const car = cars[i];
    drawRaceCar(ctx, car, circuit.nightMode, state.showBadges ? rankMap.get(car.id) : 0);
  }

  // 6. Overhead Start/Finish Gantry Arch (drawn AFTER cars so cars pass underneath!)
  drawStartGantryOverhead(ctx, circuit, countdownStage);

  // 7. Checkered-flag confetti
  for (let i = 0; i < particles.confetti.length; i++) {
    const c = particles.confetti[i];
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, c.life / c.maxLife));
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.w * 0.5, -c.h * 0.5, c.w, c.h);
    ctx.restore();
  }

  ctx.restore();

  // 8. Screen-space speed / boost vignette
  if (feel.boostPulse > 0.04) {
    const grad = ctx.createRadialGradient(
      width * 0.5, height * 0.5, Math.min(width, height) * 0.34,
      width * 0.5, height * 0.5, Math.max(width, height) * 0.68
    );
    grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
    grad.addColorStop(1, `rgba(246, 183, 60, ${feel.boostPulse * 0.22})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }
}

window.Solaris.Renderer = {
  createTrackRenderer,
  bakeCircuitLayer,
  renderWorldFrame,
};
