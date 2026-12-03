// Solaris Circuit — renderer.
// Draws the world top-down on a 2D canvas: patterned ground, runoff, the
// asphalt ribbon with kerbs and start gantry, trackside decoration, cars
// with shadows and spinning wheels, headlight cones on night circuits,
// plus drift smoke, skid marks and boost flames.
(function (global) {
  'use strict';

  var skidmarks = [];   // {x,y,a,alpha}
  var particles = [];   // {x,y,vx,vy,life,max,size,color}

  function addSkid(x, y, angle) {
    skidmarks.push({ x: x, y: y, a: angle, alpha: 0.5 });
    if (skidmarks.length > 900) skidmarks.splice(0, skidmarks.length - 900);
  }

  function addParticle(p) {
    particles.push(p);
    if (particles.length > 420) particles.splice(0, particles.length - 420);
  }

  function stepFx(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.96; p.vy *= 0.96;
    }
    for (var j = skidmarks.length - 1; j >= 0; j--) {
      skidmarks[j].alpha -= dt * 0.02;
      if (skidmarks[j].alpha <= 0.03) skidmarks.splice(j, 1);
    }
  }

  function clearFx() { skidmarks.length = 0; particles.length = 0; }

  function ribbonPath(ctx, circuit, halfWidth, offset) {
    var pts = circuit.points, n = circuit.count;
    ctx.beginPath();
    for (var i = 0; i <= n; i++) {
      var p = pts[i % n];
      var x = p.x + p.nx * (offset || 0);
      var y = p.y + p.ny * (offset || 0);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function drawGround(ctx, circuit, cam, view) {
    var pal = circuit.palette;
    ctx.fillStyle = pal.ground;
    ctx.fillRect(cam.x - view.w / 2 - 40, cam.y - view.h / 2 - 40, view.w + 80, view.h + 80);
    // Mow stripes / desert bands aligned to world space.
    ctx.fillStyle = pal.groundAlt;
    var stripe = 150;
    var x0 = Math.floor((cam.x - view.w / 2) / stripe) * stripe;
    for (var x = x0; x < cam.x + view.w / 2 + stripe; x += stripe * 2) {
      ctx.fillRect(x, cam.y - view.h / 2 - 40, stripe, view.h + 80);
    }
  }

  function drawTrack(ctx, circuit) {
    var pal = circuit.palette;
    var hw = circuit.roadHalfWidth;
    // Runoff apron.
    ribbonPath(ctx, circuit, hw + 20);
    ctx.lineWidth = (hw + 20) * 2;
    ctx.strokeStyle = pal.runoff;
    ctx.lineJoin = 'round';
    ctx.stroke();
    // Asphalt.
    ribbonPath(ctx, circuit, hw);
    ctx.lineWidth = hw * 2;
    ctx.strokeStyle = pal.road;
    ctx.stroke();
    // Kerbs: alternate segments along both edges.
    var pts = circuit.points, n = circuit.count;
    ctx.lineWidth = 9;
    for (var side = -1; side <= 1; side += 2) {
      for (var i = 0; i < n; i += 2) {
        var a = pts[i], b = pts[(i + 2) % n];
        ctx.beginPath();
        ctx.moveTo(a.x + a.nx * side * (hw - 2), a.y + a.ny * side * (hw - 2));
        ctx.lineTo(b.x + b.nx * side * (hw - 2), b.y + b.ny * side * (hw - 2));
        ctx.strokeStyle = (Math.floor(i / 2) % 2 === 0) ? pal.kerbA : pal.kerbB;
        ctx.stroke();
      }
    }
    // Edge lines.
    ctx.lineWidth = 3;
    ctx.strokeStyle = pal.roadEdge;
    [-1, 1].forEach(function (side) {
      ctx.beginPath();
      for (var i = 0; i <= n; i++) {
        var p = pts[i % n];
        var x = p.x + p.nx * side * (hw - 8), y = p.y + p.ny * side * (hw - 8);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    });
    // Centre dashes.
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.setLineDash([18, 22]);
    ctx.beginPath();
    for (var k = 0; k <= n; k++) {
      var q = pts[k % n];
      if (k === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    drawStartLine(ctx, circuit);
  }

  function drawStartLine(ctx, circuit) {
    var p = circuit.points[0];
    var hw = circuit.roadHalfWidth;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(p.ty, p.tx));
    var cell = 9;
    for (var row = 0; row < 3; row++) {
      for (var col = 0; col < Math.floor((hw * 2) / cell); col++) {
        ctx.fillStyle = (row + col) % 2 === 0 ? '#f4f4f4' : '#15161a';
        ctx.fillRect(-cell * 1.5 + row * cell, -hw + col * cell, cell, cell);
      }
    }
    // Gantry posts + banner.
    ctx.fillStyle = '#22252d';
    ctx.fillRect(-6, -hw - 26, 10, 26);
    ctx.fillRect(-6, hw, 10, 26);
    ctx.fillRect(-8, -hw - 8, 14, hw * 2 + 16);
    ctx.fillStyle = '#ffb52e';
    for (var d = 0; d < 9; d++) {
      ctx.beginPath();
      ctx.arc(-1, -hw + 14 + d * ((hw * 2 - 28) / 8), 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawDecor(ctx, circuit, cam, view) {
    var pal = circuit.palette;
    var list = circuit.decor;
    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      if (Math.abs(d.x - cam.x) > view.w / 2 + 120 || Math.abs(d.y - cam.y) > view.h / 2 + 120) continue;
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      ctx.scale(d.size, d.size);
      if (d.kind === 'tree' || d.kind === 'pine') {
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.beginPath(); ctx.ellipse(5, 7, 15, 11, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = pal.tree;
        ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = pal.treeTop;
        ctx.beginPath(); ctx.arc(-3, -3, 9.5, 0, Math.PI * 2); ctx.fill();
      } else if (d.kind === 'bush') {
        ctx.fillStyle = pal.treeTop;
        ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(6, 3, 6, 0, Math.PI * 2); ctx.fill();
      } else if (d.kind === 'rock' || d.kind === 'snow') {
        ctx.fillStyle = d.kind === 'snow' ? '#e8eef2' : '#8a6a4e';
        ctx.beginPath();
        ctx.moveTo(-10, 6); ctx.lineTo(-4, -8); ctx.lineTo(6, -6); ctx.lineTo(11, 5); ctx.lineTo(2, 9);
        ctx.closePath(); ctx.fill();
      } else if (d.kind === 'cactus') {
        ctx.fillStyle = '#4a7a3d';
        ctx.fillRect(-3, -12, 6, 24);
        ctx.fillRect(-10, -4, 5, 10);
        ctx.fillRect(5, 0, 5, 9);
      } else if (d.kind === 'container') {
        var colors = ['#c8432b', '#2b6ac8', '#e8862a', '#3a9a5c'];
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(-20, -6, 44, 20);
        ctx.fillStyle = colors[Math.floor(d.tint * colors.length) % colors.length];
        ctx.fillRect(-22, -9, 44, 18);
        ctx.strokeStyle = 'rgba(0,0,0,0.3)';
        for (var s = -18; s < 20; s += 6) {
          ctx.beginPath(); ctx.moveTo(s, -9); ctx.lineTo(s, 9); ctx.stroke();
        }
      } else if (d.kind === 'crate') {
        ctx.fillStyle = '#7a5c36';
        ctx.fillRect(-9, -9, 18, 18);
        ctx.strokeStyle = '#5d4526';
        ctx.strokeRect(-9, -9, 18, 18);
      } else if (d.kind === 'lamp') {
        ctx.fillStyle = '#3c4454';
        ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffe9a8';
        ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawCar(ctx, car, circuit) {
    var spec = car.spec;
    ctx.save();
    ctx.translate(car.x, car.y);
    // Headlight cone (night circuits), drawn under the car body.
    if (circuit.night) {
      ctx.save();
      ctx.rotate(car.angle);
      var grad = ctx.createLinearGradient(14, 0, 190, 0);
      grad.addColorStop(0, 'rgba(255,238,180,0.34)');
      grad.addColorStop(1, 'rgba(255,238,180,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(14, -7); ctx.lineTo(190, -52); ctx.lineTo(190, 52); ctx.lineTo(14, 7);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    roundRect(ctx, -15, -7, 32, 16, 6); ctx.fill();
    // Boost flame.
    if (car.boosting || car.boostFlash > 0) {
      ctx.fillStyle = 'rgba(87,200,255,0.85)';
      ctx.beginPath();
      ctx.moveTo(-16, -4); ctx.lineTo(-30 - Math.random() * 8, 0); ctx.lineTo(-16, 4);
      ctx.closePath(); ctx.fill();
    }
    // Wheels.
    ctx.fillStyle = '#14151a';
    var steer = car.steerVis * 0.4;
    [[9, -9, steer], [9, 9, steer], [-10, -9, 0], [-10, 9, 0]].forEach(function (w) {
      ctx.save();
      ctx.translate(w[0], w[1]);
      ctx.rotate(w[2]);
      ctx.fillRect(-4.5, -2.4, 9, 4.8);
      ctx.restore();
    });
    // Body.
    ctx.fillStyle = spec.color;
    roundRect(ctx, -16, -8.5, 33, 17, 6); ctx.fill();
    ctx.fillStyle = spec.accent;
    roundRect(ctx, -16, -8.5, 7, 17, 5); ctx.fill();       // rear wing block
    ctx.fillRect(-4, -8.5, 3.4, 17);                        // stripe
    ctx.fillStyle = 'rgba(10,14,22,0.88)';
    roundRect(ctx, 0, -6, 10, 12, 4); ctx.fill();           // cockpit
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(14.5, -6.5, 2.2, 3.4);                     // headlights
    ctx.fillRect(14.5, 3.1, 2.2, 3.4);
    ctx.restore();
    // Name tag.
    ctx.save();
    ctx.font = '700 10px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    var label = car.isPlayer ? 'YOU' : car.driver.split(' ').map(function (w) { return w[0]; }).join('');
    ctx.fillStyle = car.isPlayer ? '#ffb52e' : 'rgba(255,255,255,0.85)';
    ctx.fillText(label, car.x, car.y - 16);
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  function drawFx(ctx) {
    ctx.fillStyle = '#101114';
    for (var i = 0; i < skidmarks.length; i++) {
      var s = skidmarks[i];
      ctx.save();
      ctx.globalAlpha = s.alpha;
      ctx.translate(s.x, s.y);
      ctx.rotate(s.a);
      ctx.fillRect(-4, -1.6, 8, 3.2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    for (var j = 0; j < particles.length; j++) {
      var p = particles[j];
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.max) * 0.55;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // Main scene draw. cam = {x, y, zoom}; view = {w, h} in screen px.
  function drawScene(ctx, circuit, cars, cam, view) {
    ctx.save();
    ctx.translate(view.w / 2, view.h / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);
    var worldView = { w: view.w / cam.zoom, h: view.h / cam.zoom };
    drawGround(ctx, circuit, cam, worldView);
    drawDecor(ctx, circuit, cam, worldView);
    drawTrack(ctx, circuit);
    drawFx(ctx);
    var sorted = cars.slice().sort(function (a, b) { return a.y - b.y; });
    sorted.forEach(function (car) { drawCar(ctx, car, circuit); });
    ctx.restore();
    if (circuit.night) {
      ctx.fillStyle = 'rgba(4,8,20,0.22)';
      ctx.fillRect(0, 0, view.w, view.h);
    }
  }

  global.Solaris = global.Solaris || {};
  global.Solaris.Render = {
    drawScene: drawScene,
    addSkid: addSkid,
    addParticle: addParticle,
    stepFx: stepFx,
    clearFx: clearFx
  };
})(window);
