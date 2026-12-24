(function () {
  'use strict';

  var PALETTES = [
    { rim: '255, 126, 138', body: '185, 26, 47', core: '58, 5, 14', glow: '255, 59, 79' },
    { rim: '255, 186, 134', body: '206, 68, 40', core: '70, 17, 8', glow: '255, 138, 92' },
    { rim: '255, 221, 208', body: '230, 101, 118', core: '80, 14, 27', glow: '255, 170, 160' }
  ];

  var REDUCED = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : { matches: false };

  var hero = document.querySelector('[data-hero]');
  var canvas = document.getElementById('pulse-canvas');
  var statusEl = document.getElementById('pulse-status');
  var playBtn = document.getElementById('play-toggle');
  var rigBtn = document.getElementById('rig-toggle');
  var speedBtns = Array.prototype.slice.call(document.querySelectorAll('[data-speed]'));

  setupHeader();
  setupReveal();
  setupCopy();

  var data = window.BLOOD_PULSE;

  if (!isValid(data)) {
    fail('No se encontraron datos de la simulación. Ejecuta blood run y recarga esta página.');
    return;
  }

  updateMetrics(data);

  if (!canvas) {
    fail('Esta página no tiene un canvas para dibujar el torrente; el texto y el código siguen disponibles.');
    return;
  }

  var ctx = canvas.getContext('2d');

  if (!ctx) {
    fail('Este navegador no puede dibujar el canvas; el texto y el código siguen disponibles.');
    return;
  }

  if (typeof window.requestAnimationFrame !== 'function') {
    fail('Este navegador no puede animar el canvas; el texto y el código siguen disponibles.');
    return;
  }

  enableControls();

  try {
    startAnimation(data, ctx);
  } catch (error) {
    fail('No se pudo iniciar la animación: ' + (error && error.message ? error.message : 'error desconocido') + '.');
  }

  /* ---------- static page behaviour ---------- */

  function setupHeader() {
    var header = document.querySelector('[data-header]');

    if (!header) return;

    function update() {
      header.classList.toggle('is-scrolled', window.scrollY > 24);
    }

    window.addEventListener('scroll', update, { passive: true });
    update();
  }

  function setupReveal() {
    var nodes = Array.prototype.slice.call(document.querySelectorAll('.reveal'));

    if (!nodes.length) return;

    function show(node) {
      node.classList.add('is-visible');
    }

    if (REDUCED.matches || typeof window.IntersectionObserver !== 'function') {
      nodes.forEach(show);
      return;
    }

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          show(entry.target);
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });

    nodes.forEach(function (node) {
      observer.observe(node);
    });
  }

  function setupCopy() {
    var buttons = Array.prototype.slice.call(document.querySelectorAll('[data-copy]'));

    buttons.forEach(function (button) {
      var original = button.textContent.trim();
      var timer = 0;

      button.addEventListener('click', function () {
        var text = button.getAttribute('data-copy') || '';

        copyText(text).then(function () {
          button.textContent = 'Copiado';
          button.classList.add('is-copied');
        }).catch(function () {
          button.textContent = 'No se pudo';
        }).then(function () {
          window.clearTimeout(timer);
          timer = window.setTimeout(function () {
            button.textContent = original;
            button.classList.remove('is-copied');
          }, 1600);
        });
      });
    });
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () {
        return legacyCopy(text);
      });
    }

    return legacyCopy(text);
  }

  function legacyCopy(text) {
    return new Promise(function (resolve, reject) {
      var area = document.createElement('textarea');

      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '-1000px';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();

      var ok = false;

      try {
        ok = document.execCommand('copy');
      } catch (error) {
        ok = false;
      }

      document.body.removeChild(area);

      if (ok) {
        resolve();
      } else {
        reject(new Error('copy unavailable'));
      }
    });
  }

  /* ---------- data helpers ---------- */

  function isValid(d) {
    if (!d || typeof d !== 'object') return false;

    var numbers = ['width', 'height', 'bpm', 'frame_ms', 'frames', 'duration_ms', 'loop_x', 'margin', 'lane_gap', 'vessel_half_width', 'cell_count'];

    for (var i = 0; i < numbers.length; i += 1) {
      if (typeof d[numbers[i]] !== 'number' || !isFinite(d[numbers[i]]) || d[numbers[i]] <= 0) return false;
    }

    if (!Array.isArray(d.cells) || !Array.isArray(d.positions) || !Array.isArray(d.track) || !Array.isArray(d.pulse) || !Array.isArray(d.ecg)) return false;
    if (!(d.bpm > 0)) return false;
    if (d.cells.length !== d.cell_count) return false;
    if (d.positions.length !== d.frames * d.cell_count * 2) return false;
    if (d.track.length < 2) return false;
    if (d.pulse.length !== d.frames) return false;
    if (d.ecg.length < 2) return false;

    for (var k = 0; k < d.track.length; k += 1) {
      if (!d.track[k] || typeof d.track[k].x !== 'number' || typeof d.track[k].y !== 'number') return false;
    }

    for (var c = 0; c < d.cells.length; c += 1) {
      var cell = d.cells[c];
      if (!cell || typeof cell.radius !== 'number' || typeof cell.tone !== 'number') return false;
    }

    return true;
  }

  function updateMetrics(d) {
    var values = {
      cells: d.cells.length,
      bpm: d.bpm,
      frames: d.frames,
      ecg: d.ecg.length,
      positions: d.positions.length
    };

    var nodes = Array.prototype.slice.call(document.querySelectorAll('[data-metric]'));

    nodes.forEach(function (node) {
      var key = node.getAttribute('data-metric');
      if (Object.prototype.hasOwnProperty.call(values, key)) {
        node.textContent = formatInt(values[key]);
      }
    });
  }

  function formatInt(value) {
    var text = String(Math.round(Number(value) || 0));
    return text.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
  }

  function setStatus(message) {
    if (!statusEl) return;
    statusEl.hidden = false;
    statusEl.textContent = message;
  }

  function fail(message) {
    setStatus(message);
    disableControls();
    var nodes = Array.prototype.slice.call(document.querySelectorAll('[data-metric]'));

    nodes.forEach(function (node) {
      node.textContent = '\u2014';
    });
  }

  function enableControls() {
    [playBtn, rigBtn].concat(speedBtns).forEach(function (button) {
      if (button) button.disabled = false;
    });
  }

  function disableControls() {
    [playBtn, rigBtn].concat(speedBtns).forEach(function (button) {
      if (button) button.disabled = true;
    });
  }

  /* ---------- animation ---------- */

  function startAnimation(d, context) {
    var W = d.width;
    var H = d.height;
    var FRAMES = d.frames;
    var FRAME_MS = d.frame_ms;
    var DURATION = d.duration_ms;
    var LOOP_X = d.loop_x;
    var CELL_COUNT = d.cell_count;
    var TRACK = d.track;
    var POSITIONS = d.positions;
    var PULSE = d.pulse;
    var ECG = d.ecg;
    var CELLS = d.cells;
    var BEAT_MS = 60000 / d.bpm;
    var ECG_COUNT = ECG.length;
    var TRACK_COUNT = TRACK.length;
    var HALF = d.vessel_half_width;

    var bodySprites = PALETTES.map(makeBodySprite);
    var glowSprites = PALETTES.map(makeGlowSprite);

    var dpr = 1;
    var cssW = 1;
    var cssH = 1;
    var scale = 1;
    var offsetX = 0;
    var offsetY = 0;
    var needsDraw = true;
    var playing = !REDUCED.matches;
    var speed = 1;
    var elapsedMs = REDUCED.matches ? 1000 : 0;
    var lastTs = 0;
    var heroVisible = true;

    if (playBtn) {
      playBtn.addEventListener('click', function () {
        playing = !playing;
        lastTs = 0;
        needsDraw = true;
        updatePlayLabel();
      });
    }

    if (rigBtn && hero) {
      rigBtn.addEventListener('click', function () {
        var on = rigBtn.getAttribute('aria-pressed') !== 'true';
        rigBtn.setAttribute('aria-pressed', String(on));
        hero.classList.toggle('is-radiography', on);
      });
    }

    speedBtns.forEach(function (button) {
      button.addEventListener('click', function () {
        var value = parseFloat(button.getAttribute('data-speed'));

        if (!(value > 0)) return;

        speed = value;
        speedBtns.forEach(function (other) {
          other.setAttribute('aria-pressed', String(other === button));
        });
        needsDraw = true;
      });
    });

    if (REDUCED && typeof REDUCED.addEventListener === 'function') {
      REDUCED.addEventListener('change', function (event) {
        if (event.matches) {
          playing = false;
          updatePlayLabel();
        }
      });
    }

    if (typeof window.IntersectionObserver === 'function' && hero) {
      var heroObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          heroVisible = entry.isIntersecting;
          if (heroVisible) needsDraw = true;
        });
      }, { threshold: 0.01 });

      heroObserver.observe(hero);
    }

    function resize() {
      var rect = canvas.getBoundingClientRect();
      var nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      var pixelW = Math.max(1, Math.round(rect.width * nextDpr));
      var pixelH = Math.max(1, Math.round(rect.height * nextDpr));

      if (canvas.width !== pixelW || canvas.height !== pixelH) {
        canvas.width = pixelW;
        canvas.height = pixelH;
      }

      dpr = nextDpr;
      cssW = Math.max(1, rect.width);
      cssH = Math.max(1, rect.height);
      scale = Math.max(cssW / W, cssH / H);
      offsetX = (cssW - W * scale) / 2;
      offsetY = (cssH - H * scale) / 2;
      needsDraw = true;
    }

    function updatePlayLabel() {
      if (!playBtn) return;

      var label = playBtn.querySelector('[data-play-label]');

      playBtn.classList.toggle('is-paused', !playing);
      if (label) label.textContent = playing ? 'Pausar' : 'Reanudar';
      playBtn.setAttribute('aria-label', playing ? 'Pausar animación' : 'Reanudar animación');
    }

    function centerYAt(x) {
      if (x <= TRACK[0].x) return TRACK[0].y;

      for (var k = 1; k < TRACK_COUNT; k += 1) {
        if (x <= TRACK[k].x) {
          var a = TRACK[k - 1];
          var b = TRACK[k];
          var span = b.x - a.x;
          var f = span === 0 ? 0 : (x - a.x) / span;
          return a.y + (b.y - a.y) * f;
        }
      }

      return TRACK[TRACK_COUNT - 1].y;
    }

    function tracePath(yOffset) {
      context.beginPath();
      context.moveTo(TRACK[0].x, TRACK[0].y + yOffset);

      for (var k = 1; k < TRACK_COUNT - 1; k += 1) {
        var p = TRACK[k];
        var q = TRACK[k + 1];
        context.quadraticCurveTo(p.x, p.y + yOffset, (p.x + q.x) / 2, (p.y + q.y) / 2 + yOffset);
      }

      var last = TRACK[TRACK_COUNT - 1];
      context.lineTo(last.x, last.y + yOffset);
    }

    function draw(now) {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offsetX, dpr * offsetY);

      drawVessel(now);
      drawPulseWave(now);
      drawEcg(now);
      drawCells(now);
    }

    function drawVessel(now) {
      context.save();
      context.lineCap = 'round';
      context.lineJoin = 'round';

      var band = context.createLinearGradient(0, 0, 0, H);
      band.addColorStop(0, 'rgba(62, 14, 22, 0)');
      band.addColorStop(0.15, 'rgba(112, 19, 34, 0.10)');
      band.addColorStop(0.5, 'rgba(120, 18, 34, 0.24)');
      band.addColorStop(0.85, 'rgba(112, 19, 34, 0.10)');
      band.addColorStop(1, 'rgba(62, 14, 22, 0)');

      tracePath(0);
      context.lineWidth = HALF * 2;
      context.strokeStyle = band;
      context.stroke();

      tracePath(0);
      context.lineWidth = HALF * 1.06;
      context.strokeStyle = 'rgba(255, 90, 100, 0.035)';
      context.stroke();

      [-1, 1].forEach(function (sign) {
        tracePath(sign * HALF);
        context.lineWidth = 1.4;
        context.strokeStyle = 'rgba(255, 186, 160, 0.15)';
        context.stroke();
      });

      tracePath(0);
      context.lineWidth = 1;
      context.strokeStyle = 'rgba(255, 205, 188, 0.09)';
      context.stroke();

      context.restore();
    }

    function drawPulseWave(now) {
      var beatPhase = (now % BEAT_MS) / BEAT_MS;
      var waveX = -d.margin + beatPhase * LOOP_X;
      var waveY = centerYAt(waveX);
      var frameIndex = Math.floor((now / FRAME_MS) % FRAMES);
      var level = (PULSE[frameIndex] || 0) / 1000;
      var glow = context.createRadialGradient(waveX, waveY, 4, waveX, waveY, 310);

      glow.addColorStop(0, 'rgba(255, 179, 156, ' + (0.24 + 0.14 * level).toFixed(3) + ')');
      glow.addColorStop(0.35, 'rgba(255, 90, 104, ' + (0.10 + 0.06 * level).toFixed(3) + ')');
      glow.addColorStop(1, 'rgba(255, 90, 104, 0)');

      context.save();
      context.globalCompositeOperation = 'lighter';
      context.fillStyle = glow;
      context.fillRect(waveX - 340, waveY - 340, 680, 680);
      context.restore();
    }

    function drawEcg(now) {
      context.save();
      context.lineWidth = 1.35;
      context.strokeStyle = 'rgba(255, 183, 170, 0.46)';
      context.shadowColor = 'rgba(255, 80, 100, 0.55)';
      context.shadowBlur = 12;
      context.beginPath();

      for (var k = 0; k < ECG_COUNT; k += 1) {
        var x = (k / (ECG_COUNT - 1)) * W;
        var y = 820 - ECG[k] * 0.14;

        if (k === 0) {
          context.moveTo(x, y);
        } else {
          context.lineTo(x, y);
        }
      }

      context.stroke();
      context.restore();

      var index = Math.min(ECG_COUNT - 1, Math.max(0, Math.floor(((now % DURATION) / DURATION) * (ECG_COUNT - 1))));
      var dotX = (index / (ECG_COUNT - 1)) * W;
      var dotY = 820 - ECG[index] * 0.14;

      context.save();
      context.beginPath();
      context.arc(dotX, dotY, 2.1, 0, Math.PI * 2);
      context.fillStyle = '#ffe0cf';
      context.shadowColor = 'rgba(255, 100, 110, 0.8)';
      context.shadowBlur = 10;
      context.fill();
      context.restore();
    }

    function drawCells(now) {
      var framePos = ((now / FRAME_MS) % FRAMES + FRAMES) % FRAMES;
      var frameA = Math.floor(framePos);
      var frameB = (frameA + 1) % FRAMES;
      var fraction = framePos - frameA;
      var level = (PULSE[frameA] || 0) / 1000;
      var i;

      context.save();
      context.globalCompositeOperation = 'lighter';

      for (i = 0; i < CELL_COUNT; i += 1) {
        var glowCell = cellAt(i, frameA, frameB, fraction);

        if (!glowCell) continue;

        var glowR = clamp(glowCell.radius, 6, 22);
        var glowTone = Math.abs(Math.round(glowCell.tone)) % PALETTES.length;

        context.globalAlpha = 0.22 + 0.22 * level;
        context.drawImage(glowSprites[glowTone], glowCell.x - glowR * 2.7, glowCell.y - glowR * 2.7, glowR * 5.4, glowR * 5.4);
      }

      context.globalCompositeOperation = 'source-over';
      context.globalAlpha = 0.96;

      for (i = 0; i < CELL_COUNT; i += 1) {
        var bodyCell = cellAt(i, frameA, frameB, fraction);

        if (!bodyCell) continue;

        var radius = clamp(bodyCell.radius, 6, 22);
        var tone = Math.abs(Math.round(bodyCell.tone)) % PALETTES.length;
        var size = radius * 2.56;

        context.drawImage(bodySprites[tone], bodyCell.x - size / 2, bodyCell.y - size * 0.46, size, size * 0.92);
      }

      context.restore();
    }

    function cellAt(index, frameA, frameB, fraction) {
      if (index < 0 || index >= CELL_COUNT) return null;

      var baseA = (frameA * CELL_COUNT + index) * 2;
      var baseB = (frameB * CELL_COUNT + index) * 2;
      var x0 = POSITIONS[baseA];
      var y0 = POSITIONS[baseA + 1];
      var x1 = POSITIONS[baseB];
      var y1 = POSITIONS[baseB + 1];
      var x;

      if (typeof x0 !== 'number' || typeof y0 !== 'number' || typeof x1 !== 'number' || typeof y1 !== 'number') return null;
      if (Math.abs(x1 - x0) > LOOP_X * 0.5) {
        x = x0;
      } else {
        x = x0 + (x1 - x0) * fraction;
      }

      return {
        x: x,
        y: y0 + (y1 - y0) * fraction,
        radius: CELLS[index].radius,
        tone: CELLS[index].tone
      };
    }

    function tick(ts) {
      if (!lastTs) lastTs = ts;

      var delta = Math.min(ts - lastTs, 100);

      lastTs = ts;

      if (playing && heroVisible) {
        elapsedMs = (elapsedMs + delta * speed) % DURATION;
        needsDraw = true;
      }

      if (needsDraw) {
        draw(elapsedMs);
        needsDraw = false;
      }

      window.requestAnimationFrame(tick);
    }

    updatePlayLabel();
    resize();
    window.addEventListener('resize', resize);

    if (typeof window.ResizeObserver === 'function') {
      new ResizeObserver(function () {
        resize();
      }).observe(canvas);
    }

    draw(elapsedMs);
    window.requestAnimationFrame(tick);
  }

  /* ---------- sprites ---------- */

  function makeBodySprite(palette) {
    var size = 128;
    var sprite = document.createElement('canvas');
    var g = sprite.getContext('2d');

    sprite.width = size;
    sprite.height = size;
    g = sprite.getContext('2d');

    var gradient = g.createRadialGradient(64, 64, 3, 64, 64, 50);

    gradient.addColorStop(0, 'rgba(' + palette.core + ', 0.96)');
    gradient.addColorStop(0.34, 'rgba(' + palette.core + ', 0.86)');
    gradient.addColorStop(0.5, 'rgba(' + palette.body + ', 1)');
    gradient.addColorStop(0.78, 'rgba(' + palette.rim + ', 0.96)');
    gradient.addColorStop(0.93, 'rgba(' + palette.body + ', 0.88)');
    gradient.addColorStop(1, 'rgba(' + palette.body + ', 0)');

    g.beginPath();
    g.arc(64, 64, 50, 0, Math.PI * 2);
    g.fillStyle = gradient;
    g.fill();

    g.beginPath();
    g.arc(64, 64, 44, Math.PI * 1.03, Math.PI * 1.52);
    g.lineWidth = 2;
    g.strokeStyle = 'rgba(255, 246, 236, 0.26)';
    g.stroke();

    g.beginPath();
    g.ellipse(51, 47, 10, 6, -0.7, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255, 246, 236, 0.32)';
    g.fill();

    return sprite;
  }

  function makeGlowSprite(palette) {
    var size = 128;
    var sprite = document.createElement('canvas');
    var g = sprite.getContext('2d');

    sprite.width = size;
    sprite.height = size;
    g = sprite.getContext('2d');

    var gradient = g.createRadialGradient(64, 64, 0, 64, 64, 64);

    gradient.addColorStop(0, 'rgba(' + palette.glow + ', 0.55)');
    gradient.addColorStop(0.32, 'rgba(' + palette.glow + ', 0.18)');
    gradient.addColorStop(1, 'rgba(' + palette.glow + ', 0)');

    g.fillStyle = gradient;
    g.fillRect(0, 0, size, size);

    return sprite;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }
})();
