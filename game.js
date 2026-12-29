(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const foundCountEl = document.getElementById("foundCount");
  const scoreValueEl = document.getElementById("scoreValue");
  const modeLabelEl = document.getElementById("modeLabel");
  const statusMessageEl = document.getElementById("statusMessage");
  const winBannerEl = document.getElementById("winBanner");
  const finalScoreEl = document.getElementById("finalScore");
  const resetBtn = document.getElementById("resetBtn");
  const playAgainBtn = document.getElementById("playAgainBtn");
  const modeButtons = Array.from(document.querySelectorAll(".mode-btn"));

  const WIDTH = canvas.width;
  const HEIGHT = canvas.height;
  const LENS_RADIUS = 88;

  const MODES = {
    visible: { label: "Visible", tint: "rgba(255, 244, 214, 0.08)", ring: "#e8cfa0" },
    uv:      { label: "UV",      tint: "rgba(110, 42, 214, 0.36)", ring: "#a855f7" },
    ir:      { label: "Infrared",tint: "rgba(165, 34, 34, 0.34)",  ring: "#ef4444" },
    xray:    { label: "X-Ray",   tint: "rgba(12, 34, 52, 0.72)",   ring: "#38bdf8" }
  };

  // Offscreen canvas stores the base fresco so we don't redraw plaster/cracks every frame
  const frescoCanvas = document.createElement("canvas");
  frescoCanvas.width = WIDTH;
  frescoCanvas.height = HEIGHT;
  const fCtx = frescoCanvas.getContext("2d");

  const state = {
    mode: "visible",
    score: 0,
    lensX: WIDTH / 2,
    lensY: HEIGHT / 2,
    targetX: WIDTH / 2,
    targetY: HEIGHT / 2,
    keys: {},
    anomalies: [],
    pulses: [],
    won: false
  };

  function generateFresco() {
    // Base warm plaster background
    const grad = fCtx.createLinearGradient(0, 0, WIDTH, HEIGHT);
    grad.addColorStop(0, "#d7c3a3");
    grad.addColorStop(0.5, "#c9b08c");
    grad.addColorStop(1, "#b49771");
    fCtx.fillStyle = grad;
    fCtx.fillRect(0, 0, WIDTH, HEIGHT);

    // Subtle fresco border arch
    fCtx.strokeStyle = "#7c5a3c";
    fCtx.lineWidth = 10;
    fCtx.strokeRect(24, 24, WIDTH - 48, HEIGHT - 48);
    fCtx.strokeStyle = "#9c7853";
    fCtx.lineWidth = 2;
    fCtx.strokeRect(38, 38, WIDTH - 76, HEIGHT - 76);

    // Classical sun/halo centerpiece
    fCtx.save();
    fCtx.translate(WIDTH / 2, HEIGHT / 2 - 20);
    fCtx.fillStyle = "rgba(180, 128, 62, 0.35)";
    fCtx.beginPath();
    fCtx.arc(0, 0, 130, 0, Math.PI * 2);
    fCtx.fill();

    // Decorative radial bands
    fCtx.strokeStyle = "rgba(116, 76, 42, 0.35)";
    fCtx.lineWidth = 2;
    for (let i = 0; i < 16; i++) {
      const a = (Math.PI * 2 * i) / 16;
      fCtx.beginPath();
      fCtx.moveTo(Math.cos(a) * 65, Math.sin(a) * 65);
      fCtx.lineTo(Math.cos(a) * 145, Math.sin(a) * 145);
      fCtx.stroke();
    }

    // Inner medallion
    fCtx.fillStyle = "rgba(86, 114, 128, 0.42)";
    fCtx.beginPath();
    fCtx.arc(0, 0, 62, 0, Math.PI * 2);
    fCtx.fill();
    fCtx.restore();

    // Left & right painted columns
    fCtx.fillStyle = "rgba(130, 96, 68, 0.28)";
    fCtx.fillRect(72, 70, 56, HEIGHT - 140);
    fCtx.fillRect(WIDTH - 128, 70, 56, HEIGHT - 140);

    // Subtle weathered speckles
    for (let i = 0; i < 1600; i++) {
      const x = Math.random() * WIDTH;
      const y = Math.random() * HEIGHT;
      const alpha = Math.random() * 0.14;
      fCtx.fillStyle = Math.random() > 0.5 ? `rgba(70,50,32,${alpha})` : `rgba(245,234,210,${alpha})`;
      fCtx.fillRect(x, y, 2, 2);
    }

    // Fine plaster cracks
    fCtx.strokeStyle = "rgba(62, 45, 29, 0.35)";
    fCtx.lineWidth = 1.2;
    for (let c = 0; c < 9; c++) {
      let cx = 60 + Math.random() * (WIDTH - 120);
      let cy = 60 + Math.random() * (HEIGHT - 120);
      fCtx.beginPath();
      fCtx.moveTo(cx, cy);
      const segments = 5 + Math.floor(Math.random() * 6);
      for (let s = 0; s < segments; s++) {
        cx += (Math.random() - 0.5) * 65;
        cy += (Math.random() - 0.5) * 55;
        fCtx.lineTo(cx, cy);
      }
      fCtx.stroke();
    }
  }

  function createAnomalies() {
    const specs = [
      { mode: "uv",   label: "Fluorescent varnish patch" },
      { mode: "uv",   label: "Later retouching pigment" },
      { mode: "ir",   label: "Carbon underdrawing sketch" },
      { mode: "ir",   label: "Hidden artist signature" },
      { mode: "xray", label: "Lead-white pentimento" },
      { mode: "xray", label: "Sealed wall cavity" }
    ];

    const anomalies = [];
    const margin = 100;
    const minDist = 115;

    for (const spec of specs) {
      let x = WIDTH / 2;
      let y = HEIGHT / 2;
      let placed = false;

      for (let attempt = 0; attempt < 80; attempt++) {
        const tx = margin + Math.random() * (WIDTH - margin * 2);
        const ty = margin + Math.random() * (HEIGHT - margin * 2);
        const tooClose = anomalies.some((a) => Math.hypot(a.x - tx, a.y - ty) < minDist);
        if (!tooClose) {
          x = tx;
          y = ty;
          placed = true;
          break;
        }
      }

      if (placed) {
        anomalies.push({
          ...spec,
          x,
          y,
          radius: 26,
          found: false
        });
      }
    }

    return anomalies;
  }

  function setMode(mode) {
    if (!MODES[mode]) return;
    state.mode = mode;
    modeLabelEl.textContent = MODES[mode].label;
    modeButtons.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mode === mode);
    });
    setMessage(`Switched to ${MODES[mode].label} spectrum. Scan the fresco for hidden clues.`);
  }

  function setMessage(text) {
    statusMessageEl.textContent = text;
  }

  function updateHud() {
    const found = state.anomalies.filter((a) => a.found).length;
    foundCountEl.textContent = `${found} / ${state.anomalies.length}`;
    scoreValueEl.textContent = state.score;
  }

  function resetGame() {
    state.score = 0;
    state.won = false;
    state.pulses = [];
    state.anomalies = createAnomalies();
    generateFresco();
    winBannerEl.classList.add("hidden");
    setMode("visible");
    updateHud();
    setMessage("New fresco loaded. Use keys 1–4 or the toolbar to switch wavelengths.");
  }

  function scanAtLens() {
    if (state.won) return;

    // Emit a scan pulse ring at the lens center
    state.pulses.push({
      x: state.lensX,
      y: state.lensY,
      radius: 12,
      maxRadius: LENS_RADIUS,
      color: MODES[state.mode].ring,
      alpha: 0.9
    });

    const hit = state.anomalies.find(
      (a) =>
        !a.found &&
        a.mode === state.mode &&
        Math.hypot(a.x - state.lensX, a.y - state.lensY) <= LENS_RADIUS * 0.85
    );

    if (hit) {
      hit.found = true;
      state.score += 100;
      updateHud();
      setMessage(`Discovered (${MODES[hit.mode].label}): ${hit.label}! +100 pts`);

      if (state.anomalies.every((a) => a.found)) {
        state.won = true;
        finalScoreEl.textContent = state.score;
        winBannerEl.classList.remove("hidden");
      }
    } else if (state.mode === "visible") {
      setMessage("Nothing hidden shows in Visible light. Try UV (2), Infrared (3), or X-Ray (4).");
    } else {
      setMessage(`No unscanned ${MODES[state.mode].label} anomaly inside the lens.`);
    }
  }

  function drawAnomaly(a) {
    ctx.save();
    ctx.translate(a.x, a.y);

    if (a.mode === "uv") {
      ctx.fillStyle = "rgba(192, 132, 252, 0.72)";
      ctx.strokeStyle = "#f3e8ff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, a.radius * 0.78, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (a.mode === "ir") {
      ctx.strokeStyle = "#fca5a5";
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-a.radius * 0.7, -a.radius * 0.7, a.radius * 1.4, a.radius * 1.4);
      ctx.beginPath();
      ctx.moveTo(-a.radius * 0.7, -a.radius * 0.7);
      ctx.lineTo(a.radius * 0.7, a.radius * 0.7);
      ctx.stroke();
    } else if (a.mode === "xray") {
      ctx.strokeStyle = "#7dd3fc";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, -a.radius * 0.9);
      ctx.lineTo(a.radius * 0.85, 0);
      ctx.lineTo(0, a.radius * 0.9);
      ctx.lineTo(-a.radius * 0.85, 0);
      ctx.closePath();
      ctx.stroke();
    }

    ctx.restore();
  }

  function update() {
    const speed = 6;
    if (state.keys["ArrowLeft"] || state.keys["a"] || state.keys["A"]) state.targetX -= speed;
    if (state.keys["ArrowRight"] || state.keys["d"] || state.keys["D"]) state.targetX += speed;
    if (state.keys["ArrowUp"] || state.keys["w"] || state.keys["W"]) state.targetY -= speed;
    if (state.keys["ArrowDown"] || state.keys["s"] || state.keys["S"]) state.targetY += speed;

    state.targetX = Math.max(0, Math.min(WIDTH, state.targetX));
    state.targetY = Math.max(0, Math.min(HEIGHT, state.targetY));

    // Smooth lens follow
    state.lensX += (state.targetX - state.lensX) * 0.25;
    state.lensY += (state.targetY - state.lensY) * 0.25;

    // Update pulse animations
    for (let i = state.pulses.length - 1; i >= 0; i--) {
      const p = state.pulses[i];
      p.radius += 3.2;
      p.alpha -= 0.03;
      if (p.alpha <= 0 || p.radius >= p.maxRadius) {
        state.pulses.splice(i, 1);
      }
    }
  }

  function render() {
    // 1. Draw base fresco
    ctx.drawImage(frescoCanvas, 0, 0);

    // 2. Mark already-discovered anomalies lightly on the canvas
    for (const a of state.anomalies) {
      if (a.found) {
        ctx.save();
        ctx.strokeStyle = MODES[a.mode].ring;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 3. Draw clipped spectroscope lens view
    ctx.save();
    ctx.beginPath();
    ctx.arc(state.lensX, state.lensY, LENS_RADIUS, 0, Math.PI * 2);
    ctx.clip();

    // Apply spectrum tint inside lens
    ctx.fillStyle = MODES[state.mode].tint;
    ctx.fillRect(state.lensX - LENS_RADIUS, state.lensY - LENS_RADIUS, LENS_RADIUS * 2, LENS_RADIUS * 2);

    // Reveal matching anomalies inside lens
    for (const a of state.anomalies) {
      if (a.mode === state.mode) {
        drawAnomaly(a);
      }
    }

    ctx.restore();

    // 4. Draw scan pulses
    for (const p of state.pulses) {
      ctx.save();
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Draw spectroscope brass ring & reticle
    ctx.save();
    ctx.strokeStyle = MODES[state.mode].ring;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(state.lensX, state.lensY, LENS_RADIUS, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(state.lensX - 10, state.lensY);
    ctx.lineTo(state.lensX + 10, state.lensY);
    ctx.moveTo(state.lensX, state.lensY - 10);
    ctx.lineTo(state.lensX, state.lensY + 10);
    ctx.stroke();
    ctx.restore();
  }

  function loop() {
    update();
    render();
    requestAnimationFrame(loop);
  }

  // Event listeners
  function updatePointer(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = WIDTH / rect.width;
    const scaleY = HEIGHT / rect.height;
    state.targetX = (clientX - rect.left) * scaleX;
    state.targetY = (clientY - rect.top) * scaleY;
  }

  canvas.addEventListener("mousemove", (e) => updatePointer(e.clientX, e.clientY));
  canvas.addEventListener("click", (e) => {
    updatePointer(e.clientX, e.clientY);
    scanAtLens();
  });

  canvas.addEventListener("touchmove", (e) => {
    e.preventDefault();
    const t = e.touches[0];
    if (t) updatePointer(t.clientX, t.clientY);
  }, { passive: false });

  canvas.addEventListener("touchstart", (e) => {
    const t = e.touches[0];
    if (t) {
      updatePointer(t.clientX, t.clientY);
      scanAtLens();
    }
  });

  modeButtons.forEach((btn) => {
    btn.addEventListener("click", () => setMode(btn.dataset.mode));
  });

  resetBtn.addEventListener("click", resetGame);
  playAgainBtn.addEventListener("click", resetGame);

  window.addEventListener("keydown", (e) => {
    state.keys[e.key] = true;
    if (e.key === "1") setMode("visible");
    if (e.key === "2") setMode("uv");
    if (e.key === "3") setMode("ir");
    if (e.key === "4") setMode("xray");
    if (e.key === " ") {
      e.preventDefault();
      scanAtLens();
    }
  });

  window.addEventListener("keyup", (e) => {
    state.keys[e.key] = false;
  });

  // Boot
  resetGame();
  loop();
})();
