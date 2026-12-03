// Solaris Circuit — HUD & menus.
// Owns all DOM: garage pickers, in-race instruments (position, lap, sector
// lights, race order, speedo, nitro gauge, minimap) and the finish modal.
(function (global) {
  'use strict';

  function $(id) { return document.getElementById(id); }

  function fmtTime(sec) {
    if (!isFinite(sec) || sec == null) return '--:--.--';
    var m = Math.floor(sec / 60);
    var s = sec - m * 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s.toFixed(2);
  }

  function ordinal(n) {
    var s = ['TH', 'ST', 'ND', 'RD'];
    var v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }

  // ---------- garage ----------

  function buildGarage(state, callbacks) {
    var Circuits = global.Solaris.Circuits.CIRCUITS;
    var Cars = global.Solaris.Physics.CARS;
    var modes = [
      { id: 'gp', name: 'Grand Prix', sub: '3 laps, full 6-car grid, cup points on the line.' },
      { id: 'sprint', name: 'Sprint', sub: '2 laps. Short, sharp, no room for mistakes.' },
      { id: 'enduro', name: 'Endurance', sub: '5 laps. Tyre wear off, patience very much on.' }
    ];

    function card(title, sub, extra, selected, onClick) {
      var el = document.createElement('div');
      el.className = 'pick-card' + (selected ? ' selected' : '');
      el.innerHTML = '<div class="card-title">' + title + '</div><div class="card-sub">' + sub + '</div>' + (extra || '');
      el.addEventListener('click', onClick);
      return el;
    }

    function render() {
      var cl = $('circuit-list'); cl.innerHTML = '';
      Circuits.forEach(function (c, i) {
        cl.appendChild(card(c.name, c.country + ' — ' + c.blurb,
          '<div class="stat-row"><span>LAPS <b>' + c.laps + '</b></span><span>PAR <b>' + c.par.toFixed(1) + 's</b></span><span>LENGTH <b>' + Math.round(c.length / 10) + 'm</b></span></div>',
          state.circuitIndex === i, function () { state.circuitIndex = i; render(); callbacks.onChange(); }));
      });
      var carl = $('car-list'); carl.innerHTML = '';
      Cars.forEach(function (c, i) {
        carl.appendChild(card('<span class="swatch" style="background:' + c.color + '"></span>' + c.name, c.blurb,
          '<div class="stat-row"><span>TOP <b>' + Math.round(c.topSpeed * 0.36) + ' km/h</b></span><span>GRIP <b>' + c.grip.toFixed(1) + '</b></span><span>DRIFT <b>' + c.drift.toFixed(2) + '</b></span></div>',
          state.carIndex === i, function () { state.carIndex = i; render(); callbacks.onChange(); }));
      });
      var ml = $('mode-list'); ml.innerHTML = '';
      modes.forEach(function (m) {
        ml.appendChild(card(m.name, m.sub, '', state.mode === m.id, function () {
          state.mode = m.id; render(); callbacks.onChange();
        }));
      });
      var c = Circuits[state.circuitIndex];
      var car = Cars[state.carIndex];
      var laps = state.mode === 'sprint' ? 2 : state.mode === 'enduro' ? 5 : c.laps;
      $('selection-summary').innerHTML =
        'Racing <b>' + c.name + '</b> in the <b>' + car.name + '</b> — ' + laps + ' laps against 5 rivals.';
    }

    $('btn-start-race').addEventListener('click', callbacks.onStart);
    render();
    return { render: render };
  }

  // ---------- in-race HUD ----------

  var calloutTimer = 0;

  function showCallout(text, seconds) {
    var el = $('callout');
    el.textContent = text;
    el.classList.remove('hidden');
    calloutTimer = seconds || 1.6;
  }

  function tickCallout(dt) {
    if (calloutTimer > 0) {
      calloutTimer -= dt;
      if (calloutTimer <= 0) $('callout').classList.add('hidden');
    }
  }

  function setCountdown(text) {
    var el = $('countdown');
    if (text == null) { el.classList.add('hidden'); return; }
    el.textContent = text;
    el.classList.remove('hidden');
  }

  function updateHud(race, dt) {
    tickCallout(dt);
    var player = race.player;
    var order = race.order;
    var pos = order.indexOf(player) + 1;
    $('hud-pos').innerHTML = ordinal(pos) + '<span class="hud-small">/' + order.length + '</span>';
    $('hud-lap').textContent = Math.max(1, Math.min(player.lap, race.totalLaps)) + '/' + race.totalLaps;
    $('hud-circuit-tag').textContent = race.circuit.name.toUpperCase();
    $('hud-current').textContent = fmtTime(race.time - player.lapStart);
    var best = player.lapTimes.length ? Math.min.apply(null, player.lapTimes) : null;
    $('hud-best').textContent = fmtTime(best);
    $('hud-total').textContent = fmtTime(race.time);
    for (var s = 1; s <= 3; s++) {
      var el = $('sector-' + s);
      el.className = 'sector' + (player.checkpoint >= s ? ' done' : (player.checkpoint === s - 1 ? ' live' : ''));
    }
    var ol = $('race-order');
    ol.innerHTML = '';
    order.forEach(function (car, i) {
      var li = document.createElement('li');
      if (car === player) li.className = 'me';
      var gap;
      if (i === 0) gap = 'LEADER';
      else if (car.finished) gap = '+' + (car.finishTime - order[0].finishTime).toFixed(1) + 's';
      else gap = '+' + Math.max(0, (order[0].progress - car.progress) / 260).toFixed(1) + 's';
      li.innerHTML = '<span class="pos-num">' + (i + 1) + '</span><span>' +
        (car.isPlayer ? 'YOU' : car.driver.toUpperCase()) + '</span><span class="gap">' + gap + '</span>';
      ol.appendChild(li);
    });
    var kmh = Math.round(global.Solaris.Physics.speedKmh(player));
    $('hud-speed').textContent = kmh;
    $('hud-gear').textContent = 'G' + Math.max(1, Math.min(6, 1 + Math.floor(kmh / 42)));
    $('nitro-fill').style.height = Math.round(player.nitro * 100) + '%';
    var ds = $('hud-drift-state');
    if (player.drifting) {
      ds.textContent = 'DRIFTING +' + Math.round(player.driftCharge * 100) + '%';
      ds.classList.add('hot');
    } else if (player.boosting) {
      ds.textContent = 'NITRO!';
      ds.classList.add('hot');
    } else {
      ds.textContent = 'DRIFT READY';
      ds.classList.remove('hot');
    }
    drawMinimap(race);
  }

  function drawMinimap(race) {
    var canvas = $('minimap-canvas');
    var ctx = canvas.getContext('2d');
    var circuit = race.circuit;
    var W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    var b = circuit.bounds;
    var pad = 16;
    var tMinX = b.minX + 360, tMaxX = b.maxX - 360;
    var tMinY = b.minY + 360, tMaxY = b.maxY - 360;
    var spanX = Math.max(1, tMaxX - tMinX), spanY = Math.max(1, tMaxY - tMinY);
    var scale = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanY);
    var offX = (W - spanX * scale) * 0.5 - tMinX * scale;
    var offY = (H - spanY * scale) * 0.5 - tMinY * scale;
    function mx(x) { return x * scale + offX; }
    function my(y) { return y * scale + offY; }
    ctx.beginPath();
    var pts = circuit.points;
    for (var i = 0; i <= circuit.count; i++) {
      var p = pts[i % circuit.count];
      if (i === 0) ctx.moveTo(mx(p.x), my(p.y)); else ctx.lineTo(mx(p.x), my(p.y));
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    // Start marker.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(mx(pts[0].x) - 3, my(pts[0].y) - 3, 6, 6);
    race.cars.forEach(function (car) {
      ctx.beginPath();
      ctx.arc(mx(car.x), my(car.y), car.isPlayer ? 5.2 : 3.6, 0, Math.PI * 2);
      ctx.fillStyle = car.isPlayer ? '#f6b73c' : car.spec.color;
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#16100a';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    });
  }

  // ---------- finish modal ----------

  function showFinish(race, cupPoints) {
    var player = race.player;
    var order = race.order;
    var pos = order.indexOf(player) + 1;
    $('finish-kicker').textContent = 'CHECKERED FLAG · ' + race.circuit.name.toUpperCase();
    $('finish-title').textContent = ordinal(pos) + ' PLACE — RACE COMPLETE';
    $('finish-badge').textContent = 'P' + pos;
    $('fin-total').textContent = fmtTime(player.finishTime);
    var best = player.lapTimes.length ? Math.min.apply(null, player.lapTimes) : null;
    $('fin-best').textContent = fmtTime(best);
    $('fin-top').textContent = Math.round(player.topSpeedSeen) + ' KM/H';
    $('fin-drifts').textContent = player.driftBoosts;
    $('fin-apex').textContent = player.apexClips;

    var table = $('fin-table');
    var html = '<tr><th>POS</th><th>DRIVER</th><th>MACHINE</th><th>TIME / GAP</th><th>PTS</th></tr>';
    order.forEach(function (car, i) {
      var t = i === 0 ? fmtTime(car.finishTime) : '+' + (car.finishTime - order[0].finishTime).toFixed(2) + 's';
      html += '<tr' + (car.isPlayer ? ' class="me"' : '') + '><td>' + (i + 1) + '</td><td>' +
        (car.isPlayer ? 'YOU' : car.driver.toUpperCase()) + '</td><td>' + car.spec.name.toUpperCase() +
        '</td><td>' + t + '</td><td>' + cupPoints[i] + '</td></tr>';
    });
    table.innerHTML = html;

    var lapsHtml = '';
    player.lapTimes.forEach(function (lt, i) {
      lapsHtml += '<div class="lap-line' + (lt === best ? ' best' : '') + '"><span>LAP ' + (i + 1) +
        (lt === best ? ' ★ BEST' : '') + '</span><span>' + fmtTime(lt) + '</span></div>';
    });
    $('fin-laps').innerHTML = lapsHtml || '<div class="lap-line"><span>No completed laps</span><span>--</span></div>';

    var cupHtml = '';
    order.forEach(function (car, i) {
      cupHtml += '<div class="cup-line' + (car.isPlayer ? ' me' : '') + '"><span>' + (i + 1) + '. ' +
        (car.isPlayer ? 'YOU' : car.driver.toUpperCase()) + '</span><span>' + cupPoints[i] + ' PTS</span></div>';
    });
    $('fin-cup').innerHTML = cupHtml;
    $('finish-overlay').classList.remove('hidden');
  }

  global.Solaris = global.Solaris || {};
  global.Solaris.HUD = {
    buildGarage: buildGarage,
    updateHud: updateHud,
    showFinish: showFinish,
    showCallout: showCallout,
    setCountdown: setCountdown,
    fmtTime: fmtTime,
    ordinal: ordinal
  };
})(window);
