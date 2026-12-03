// Solaris Circuit — Motorsport HUD, analog-digital tachometer, minimap & menu controller
window.Solaris = window.Solaris || {};

function createHudController() {
  const el = {
    hud: document.getElementById('hud'),
    pos: document.getElementById('hud-pos'),
    posSuffix: document.getElementById('hud-pos-suffix'),
    posTotal: document.getElementById('hud-pos-total'),
    lap: document.getElementById('hud-lap'),
    lapTotal: document.getElementById('hud-lap-total'),
    circuitTag: document.getElementById('hud-circuit-tag'),
    lapTime: document.getElementById('hud-lap-time'),
    bestLap: document.getElementById('hud-best-lap'),
    totalTime: document.getElementById('hud-total-time'),
    sectorPips: [
      document.getElementById('sector-pip-0'),
      document.getElementById('sector-pip-1'),
      document.getElementById('sector-pip-2'),
    ],
    deltaPill: document.getElementById('hud-delta-pill'),
    modeBadge: document.getElementById('hud-mode-badge'),
    minimapCanvas: document.getElementById('minimap-canvas'),
    tachoCanvas: document.getElementById('tacho-canvas'),
    standingsPanel: document.getElementById('hud-standings'),
    standingsList: document.getElementById('standings-list'),
    countdown: document.getElementById('hud-countdown'),
    callout: document.getElementById('hud-callout'),
    wrongWay: document.getElementById('hud-wrong-way'),

    menuOverlay: document.getElementById('menu-overlay'),
    circuitGrid: document.getElementById('circuit-grid'),
    carGrid: document.getElementById('car-grid'),
    circuitRecordLabel: document.getElementById('circuit-record-label'),

    pauseOverlay: document.getElementById('pause-overlay'),
    pauseCircuitName: document.getElementById('pause-circuit-name'),

    finishOverlay: document.getElementById('finish-overlay'),
    finishEyebrow: document.getElementById('finish-eyebrow'),
    finishHeadline: document.getElementById('finish-headline'),
    finishTrophy: document.getElementById('finish-trophy'),
    finTotalTime: document.getElementById('fin-total-time'),
    finBestLap: document.getElementById('fin-best-lap'),
    finTopSpeed: document.getElementById('fin-top-speed'),
    finDriftCount: document.getElementById('fin-drift-count'),
    finApexCount: document.getElementById('fin-apex-count'),
    finResultsBody: document.getElementById('fin-results-body'),
    finLapSplits: document.getElementById('fin-lap-splits'),
    finCupPanel: document.getElementById('fin-cup-panel'),
    finCupStandings: document.getElementById('fin-cup-standings'),
    btnNextRace: document.getElementById('btn-next-race'),
  };

  return {
    el,
    minimapCtx: el.minimapCanvas.getContext('2d'),
    tachoCtx: el.tachoCanvas.getContext('2d'),
  };
}

function buildMenuCards(hud, selectedCircuitId, selectedCarId, records, onSelectCircuit, onSelectCar) {
  const { CIRCUITS } = window.Solaris.Circuits;
  const { CAR_SPECS, formatRaceTime } = window.Solaris.Config;

  hud.el.circuitGrid.innerHTML = '';
  for (const c of CIRCUITS) {
    const btn = document.createElement('button');
    btn.className = 'circuit-card' + (c.id === selectedCircuitId ? ' active' : '');
    const best = records[c.id];
    btn.innerHTML = `
      <div class="circuit-card-top">
        <span class="circuit-name">${c.name}</span>
        <span class="circuit-diff">${c.difficulty}</span>
      </div>
      <div class="circuit-desc">${c.description}</div>
      <div class="circuit-preview-row">
        <span class="circuit-meta">${c.region}</span>
        <span class="circuit-meta">BEST ${best ? formatRaceTime(best) : '--:--.--'}</span>
      </div>
    `;
    btn.addEventListener('click', () => onSelectCircuit(c.id));
    hud.el.circuitGrid.appendChild(btn);
  }

  const selBest = records[selectedCircuitId];
  hud.el.circuitRecordLabel.textContent = `Track Best: ${selBest ? formatRaceTime(selBest) : '--:--.--'}`;

  hud.el.carGrid.innerHTML = '';
  for (const spec of CAR_SPECS) {
    const btn = document.createElement('button');
    btn.className = 'car-card' + (spec.id === selectedCarId ? ' active' : '');
    btn.innerHTML = `
      <div class="car-head">
        <span class="car-title">#${spec.number} ${spec.name}</span>
        <span class="car-swatch" style="background: linear-gradient(90deg, ${spec.primary} 65%, ${spec.secondary} 65%);"></span>
      </div>
      <div class="car-role">${spec.role}</div>
      <div class="stat-bar-row"><span class="stat-bar-label">SPD</span><div class="stat-bar-track"><div class="stat-bar-fill" style="width:${spec.stats.speed}%"></div></div></div>
      <div class="stat-bar-row"><span class="stat-bar-label">ACC</span><div class="stat-bar-track"><div class="stat-bar-fill" style="width:${spec.stats.accel}%"></div></div></div>
      <div class="stat-bar-row"><span class="stat-bar-label">GRP</span><div class="stat-bar-track"><div class="stat-bar-fill" style="width:${spec.stats.grip}%"></div></div></div>
      <div class="stat-bar-row"><span class="stat-bar-label">DRF</span><div class="stat-bar-track"><div class="stat-bar-fill" style="width:${spec.stats.drift}%"></div></div></div>
    `;
    btn.addEventListener('click', () => onSelectCar(spec.id));
    hud.el.carGrid.appendChild(btn);
  }
}

function renderMinimap(hud, circuit, cars, playerCar) {
  const ctx = hud.minimapCtx;
  const w = hud.el.minimapCanvas.width;
  const h = hud.el.minimapCanvas.height;
  ctx.clearRect(0, 0, w, h);

  const b = circuit.bounds;
  const pad = 16;
  const trackMinX = b.minX + 360;
  const trackMaxX = b.maxX - 360;
  const trackMinY = b.minY + 360;
  const trackMaxY = b.maxY - 360;
  const spanX = Math.max(1, trackMaxX - trackMinX);
  const spanY = Math.max(1, trackMaxY - trackMinY);
  const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanY);
  const offX = (w - spanX * scale) * 0.5 - trackMinX * scale;
  const offY = (h - spanY * scale) * 0.5 - trackMinY * scale;

  const mapX = (x) => x * scale + offX;
  const mapY = (y) => y * scale + offY;

  // Circuit outline
  const pts = circuit.points;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) {
    const px = mapX(pts[i].x);
    const py = mapY(pts[i].y);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Start/finish marker
  const s0 = pts[0];
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(mapX(s0.x) - 3.5, mapY(s0.y) - 3.5, 7, 7);

  // Rival car dots
  for (const car of cars) {
    if (car === playerCar) continue;
    ctx.fillStyle = car.primary;
    ctx.beginPath();
    ctx.arc(mapX(car.x), mapY(car.y), 3.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Highlighted player marker
  if (playerCar) {
    const px = mapX(playerCar.x);
    const py = mapY(playerCar.y);
    ctx.fillStyle = '#f6b73c';
    ctx.beginPath();
    ctx.arc(px, py, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
}

function renderTachometer(hud, car) {
  const ctx = hud.tachoCtx;
  const w = hud.el.tachoCanvas.width;
  const h = hud.el.tachoCanvas.height;
  ctx.clearRect(0, 0, w, h);
  if (!car) return;

  const kmh = Math.round(car.speed * window.Solaris.Config.GAME_CONFIG.kmhScale);
  const speedRatio = Math.min(1.18, car.speed / 650);
  const gear = Math.max(1, Math.min(6, Math.floor(speedRatio * 5.2) + 1));
  const gearFrac = (speedRatio * 5.2) - Math.floor(speedRatio * 5.2);
  const rpmRatio = Math.min(1, 0.16 + gearFrac * 0.72 + (car.nitroActive ? 0.16 : 0));

  // Main RPM Arc Dial
  const cx = 148;
  const cy = 92;
  const r = 64;
  const startA = Math.PI * 0.78;
  const endA = Math.PI * 2.18;
  const sweep = endA - startA;

  // Dial background arc
  ctx.beginPath();
  ctx.arc(cx, cy, r, startA, endA);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Redline zone
  ctx.beginPath();
  ctx.arc(cx, cy, r, startA + sweep * 0.80, endA);
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.36)';
  ctx.lineWidth = 11;
  ctx.stroke();

  // Active RPM arc
  const activeEnd = startA + sweep * rpmRatio;
  const grad = ctx.createLinearGradient(cx - r, cy, cx + r, cy);
  grad.addColorStop(0, '#38bdf8');
  grad.addColorStop(0.65, '#f6b73c');
  grad.addColorStop(1, '#ef4444');
  ctx.beginPath();
  ctx.arc(cx, cy, r, startA, activeEnd);
  ctx.strokeStyle = grad;
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Digital KM/H speed readout (crystal clear in screenshots!)
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 36px Bahnschrift, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(kmh), cx, cy - 2);

  ctx.fillStyle = '#9bb0c7';
  ctx.font = '800 10px Bahnschrift, Segoe UI, sans-serif';
  ctx.fillText('KM/H', cx, cy + 20);

  // Gear pill
  ctx.fillStyle = car.nitroActive ? '#38bdf8' : '#f6b73c';
  ctx.beginPath();
  ctx.roundRect(cx - 22, cy + 32, 44, 21, 5);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 12px Bahnschrift, Segoe UI, sans-serif';
  ctx.fillText(`G${gear}`, cx, cy + 43);

  // Left vertical NITRO gauge bar
  const nx = 18;
  const ny = 22;
  const nw = 18;
  const nh = 116;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.beginPath();
  ctx.roundRect(nx, ny, nw, nh, 6);
  ctx.fill();

  const fillH = Math.max(0, Math.min(nh, (car.nitro / 100) * nh));
  const nGrad = ctx.createLinearGradient(0, ny + nh, 0, ny);
  nGrad.addColorStop(0, '#0284c7');
  nGrad.addColorStop(1, '#38bdf8');
  ctx.fillStyle = car.nitroActive ? '#fde047' : nGrad;
  ctx.beginPath();
  ctx.roundRect(nx + 2, ny + nh - fillH + 2, nw - 4, Math.max(0, fillH - 4), 4);
  ctx.fill();

  ctx.fillStyle = '#7dd3fc';
  ctx.font = '800 9px Bahnschrift, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NITRO', nx + nw * 0.5, ny + nh + 13);

  // Drift Charge Tier indicator bar (bottom right under dial)
  const tierNames = ['DRIFT READY', 'TIER 1 · AMBER', 'TIER 2 · CYAN', 'TIER 3 · SOLAR'];
  const tierColors = ['#64748b', '#fbbf24', '#38bdf8', '#f472b6'];
  const tier = car.driftTier;
  ctx.fillStyle = tierColors[tier];
  ctx.font = '800 10px Bahnschrift, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(car.driftBoostTimer > 0 ? 'BOOST ACTIVE!' : tierNames[tier], cx, h - 9);
}

function updateLiveHud(hud, state) {
  const { playerCar, orderedCars, circuit, raceTime, mode, totalLaps, feel, countdownText, countdownGo } = state;
  const { formatRaceTime, ordinalSuffix } = window.Solaris.Config;

  const rank = Math.max(1, orderedCars.indexOf(playerCar) + 1);
  hud.el.pos.textContent = String(rank);
  hud.el.posSuffix.textContent = ordinalSuffix(rank);
  hud.el.posTotal.textContent = `/${orderedCars.length}`;
  hud.el.lap.textContent = String(Math.min(playerCar.lap, totalLaps));
  hud.el.lapTotal.textContent = String(totalLaps);
  hud.el.circuitTag.textContent = circuit.name;
  hud.el.modeBadge.textContent = mode === 'timetrial' ? 'TIME TRIAL' : (mode === 'grandprix' ? 'GRAND PRIX' : 'SINGLE RACE');

  hud.el.lapTime.textContent = formatRaceTime(playerCar.currentLapTime);
  hud.el.bestLap.textContent = formatRaceTime(playerCar.bestLapTime);
  hud.el.totalTime.textContent = formatRaceTime(raceTime);

  // Sector pips
  for (let i = 0; i < 3; i++) {
    const pip = hud.el.sectorPips[i];
    pip.classList.remove('done', 'best');
    if (playerCar.sectorTimes[i] !== null) {
      const isBest = playerCar.sectorTimes[i] <= playerCar.bestSectors[i] + 0.001;
      pip.classList.add(isBest ? 'best' : 'done');
    }
  }

  // Live sector delta badge
  if (feel.sectorDeltaTimer > 0 && feel.sectorDeltaText) {
    hud.el.deltaPill.textContent = feel.sectorDeltaText;
    hud.el.deltaPill.className = 'delta-pill ' + (feel.sectorDeltaFaster ? 'faster' : 'slower');
  } else {
    hud.el.deltaPill.className = 'delta-pill hidden';
  }

  // Standings panel (hidden in solo Time Trial)
  if (mode === 'timetrial') {
    hud.el.standingsPanel.classList.add('hidden');
  } else {
    hud.el.standingsPanel.classList.remove('hidden');
    const leaderProg = orderedCars[0].totalProgress;
    let html = '';
    for (let i = 0; i < orderedCars.length; i++) {
      const c = orderedCars[i];
      const gapSec = Math.max(0, (leaderProg - c.totalProgress) * circuit.parLap);
      const gapLabel = i === 0 ? 'LEADER' : `+${gapSec.toFixed(1)}s`;
      html += `
        <div class="stand-row${c.isPlayer ? ' player' : ''}">
          <span class="stand-left">
            <span class="stand-pos">${i + 1}</span>
            <span class="stand-swatch" style="background:${c.primary}"></span>
            <span>${c.isPlayer ? 'YOU' : c.name}</span>
          </span>
          <span class="stand-gap">${gapLabel}</span>
        </div>
      `;
    }
    hud.el.standingsList.innerHTML = html;
  }

  // Countdown banner
  if (countdownText) {
    hud.el.countdown.textContent = countdownText;
    hud.el.countdown.className = 'countdown-banner' + (countdownGo ? ' go' : '');
  } else {
    hud.el.countdown.className = 'countdown-banner hidden';
  }

  // Action callout banner
  if (feel.calloutTimer > 0 && feel.calloutText) {
    hud.el.callout.textContent = feel.calloutText;
    hud.el.callout.style.color = feel.calloutColor;
    hud.el.callout.classList.remove('hidden');
  } else {
    hud.el.callout.classList.add('hidden');
  }

  // Wrong-way warning
  if (playerCar.wrongWayTimer > 0.9) {
    hud.el.wrongWay.classList.remove('hidden');
  } else {
    hud.el.wrongWay.classList.add('hidden');
  }

  renderMinimap(hud, circuit, state.cars, playerCar);
  renderTachometer(hud, playerCar);
}

function showFinishModal(hud, summary) {
  const { formatRaceTime, ordinalSuffix, GAME_CONFIG } = window.Solaris.Config;
  const { circuit, playerCar, orderedCars, mode, cupStandings, hasNextCupRace } = summary;
  const rank = orderedCars.indexOf(playerCar) + 1;

  hud.el.finishEyebrow.textContent = `CHECKERED FLAG · ${circuit.name}`;
  if (mode === 'timetrial') {
    hud.el.finishHeadline.textContent = `TIME TRIAL COMPLETE — BEST ${formatRaceTime(playerCar.bestLapTime)}`;
    hud.el.finishTrophy.textContent = 'TT';
  } else {
    const verdict = rank === 1 ? 'VICTORY!' : (rank <= 3 ? 'PODIUM FINISH!' : 'RACE COMPLETE');
    hud.el.finishHeadline.textContent = `${rank}${ordinalSuffix(rank)} PLACE — ${verdict}`;
    hud.el.finishTrophy.textContent = `P${rank}`;
  }

  hud.el.finTotalTime.textContent = formatRaceTime(playerCar.finishTime);
  hud.el.finBestLap.textContent = formatRaceTime(playerCar.bestLapTime);
  hud.el.finTopSpeed.textContent = `${Math.round(playerCar.topSpeedKmh)} KM/H`;
  hud.el.finDriftCount.textContent = String(playerCar.driftBoostCount);
  hud.el.finApexCount.textContent = String(playerCar.apexCount);

  // Classification table
  const winnerTime = orderedCars[0].finishTime || playerCar.finishTime;
  let rowsHtml = '';
  orderedCars.forEach((c, idx) => {
    const pts = mode === 'grandprix' ? (GAME_CONFIG.cupPoints[idx] || 0) : '-';
    const timeStr = c.finished
      ? (idx === 0 ? formatRaceTime(c.finishTime) : `+${Math.max(0, c.finishTime - winnerTime).toFixed(2)}s`)
      : `+${Math.max(0.2, (orderedCars[0].totalProgress - c.totalProgress) * circuit.parLap).toFixed(2)}s`;
    rowsHtml += `
      <tr class="${c.isPlayer ? 'player-row' : ''}">
        <td>${idx + 1}</td>
        <td>${c.isPlayer ? 'YOU' : c.name}</td>
        <td>${c.spec.name}</td>
        <td>${timeStr}</td>
        <td>${pts}</td>
      </tr>
    `;
  });
  hud.el.finResultsBody.innerHTML = rowsHtml;

  // Lap splits
  let splitsHtml = '';
  playerCar.lapTimes.forEach((lt, idx) => {
    const isBest = lt <= playerCar.bestLapTime + 0.001;
    splitsHtml += `
      <div class="lap-split-item${isBest ? ' best' : ''}">
        <span>LAP ${idx + 1}${isBest ? ' ★ BEST' : ''}</span>
        <span>${formatRaceTime(lt)}</span>
      </div>
    `;
  });
  hud.el.finLapSplits.innerHTML = splitsHtml;

  // Grand Prix Cup standings if in championship mode
  if (mode === 'grandprix' && cupStandings) {
    hud.el.finCupPanel.classList.remove('hidden');
    let cupHtml = '';
    cupStandings.forEach((entry, i) => {
      cupHtml += `
        <div class="cup-row${entry.isPlayer ? ' player' : ''}">
          <span>${i + 1}. ${entry.isPlayer ? 'YOU' : entry.name}</span>
          <span>${entry.points} PTS</span>
        </div>
      `;
    });
    hud.el.finCupStandings.innerHTML = cupHtml;
  } else {
    hud.el.finCupPanel.classList.add('hidden');
  }

  if (hasNextCupRace) {
    hud.el.btnNextRace.classList.remove('hidden');
  } else {
    hud.el.btnNextRace.classList.add('hidden');
  }

  hud.el.finishOverlay.classList.remove('hidden');
}

window.Solaris.HUD = {
  createHudController,
  buildMenuCards,
  updateLiveHud,
  showFinishModal,
};
