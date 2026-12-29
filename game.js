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
    visible: { label: "Visible",  tint: "rgba(255, 244, 214, 0.06)", ring: "#f2dfb3" },
    uv:      { label: "UV",       tint: "rgba(110, 42, 214, 0.36)",  ring: "#b266ff" },
    ir:      { label: "Infrared", tint: "rgba(165, 34, 34, 0.34)",   ring: "#f05252" },
    xray:    { label: "X-Ray",    tint: "rgba(10, 34, 56, 0.72)",    ring: "#4cc9f0" }
  };

  // Offscreen canvas for the static Renaissance dome architecture & timber scaffolding
  const bgCanvas = document.createElement("canvas");
  bgCanvas.width = WIDTH;
  bgCanvas.height = HEIGHT;
  const bCtx = bgCanvas.getContext("2d");

  // Puzzle areas mounted on the dome's fresco bays & scaffold decks
  const PUZZLE_ZONES = [
    { id: "oculus",   name: "Oculus Vault",        x: 450, y: 120, w: 150, h: 72,  mode: "xray", label: "Hidden gilded keystone seal" },
    { id: "leftRib",  name: "West Lunette Fresco", x: 195, y: 205, w: 128, h: 86,  mode: "uv",   label: "Fluorescent lapis retouching" },
    { id: "rightRib", name: "East Lunette Fresco", x: 705, y: 205, w: 128, h: 86,  mode: "ir",   label: "Charcoal sinopia underdrawing" },
    { id: "lowerL",   name: "Lower West Bay",      x: 245, y: 342, w: 120, h: 72,  mode: "ir",   label: "Master's hidden signature" },
    { id: "lowerC",   name: "Central Altar Arch",  x: 450, y: 325, w: 146, h: 84,  mode: "uv",   label: "Aged resin varnish seam" },
    { id: "lowerR",   name: "Lower East Bay",      x: 655, y: 342, w: 120, h: 72,  mode: "xray", label: "Sealed masonry cavity" }
  ];

  // Ambient dust motes drifting through the dome sunbeams
  const dustMotes = Array.from({ length: 42 }, () => ({
    x: Math.random() * WIDTH,
    y: Math.random() * HEIGHT,
    r: 0.9 + Math.random() * 1.9,
    vx: 0.1 + Math.random() * 0.22,
    vy: -0.05 - Math.random() * 0.16,
    alpha: 0.18 + Math.random() * 0.45
  }));

  const state = {
    mode: "visible",
    score: 0,
    lensX: WIDTH / 2,
    lensY: HEIGHT / 2,
    targetX: WIDTH / 2,
    targetY: HEIGHT / 2,
    time: 0,
    keys: {},
    anomalies: [],
    pulses: [],
    won: false
  };

  function drawDomeBackground() {
    // 1. Deep vaulted ceiling sky / warm twilight stone gradient
    const skyGrad = bCtx.createRadialGradient(WIDTH / 2, 55, 25, WIDTH / 2, 220, 560);
    skyGrad.addColorStop(0, "#4b3826");
    skyGrad.addColorStop(0.45, "#2f241b");
    skyGrad.addColorStop(1, "#18130f");
    bCtx.fillStyle = skyGrad;
    bCtx.fillRect(0, 0, WIDTH, HEIGHT);

    // 2. Concentric coffered dome interior
    bCtx.save();
    bCtx.translate(WIDTH / 2, 410);
    for (let ring = 0; ring < 4; ring++) {
      const rx = 430 - ring * 68;
      const ry = 350 - ring * 52;
      bCtx.strokeStyle = `rgba(218, 178, 108, ${0.14 + ring * 0.05})`;
      bCtx.lineWidth = ring === 0 ? 12 : 4;
      bCtx.beginPath();
      bCtx.ellipse(0, 0, rx, ry, 0, Math.PI, Math.PI * 2);
      bCtx.stroke();

      // Coffer segments
      const count = 10 - ring;
      bCtx.strokeStyle = "rgba(18, 13, 9, 0.55)";
      bCtx.lineWidth = 2;
      for (let i = 1; i < count; i++) {
        const angle = Math.PI + (Math.PI * i) / count;
        bCtx.beginPath();
        bCtx.moveTo(Math.cos(angle) * (rx - 40), Math.sin(angle) * (ry - 32));
        bCtx.lineTo(Math.cos(angle) * rx, Math.sin(angle) * ry);
        bCtx.stroke();
      }
    }
    bCtx.restore();

    // 3. Oculus window at the crown of the dome
    const oculusGrad = bCtx.createRadialGradient(WIDTH / 2, 54, 8, WIDTH / 2, 68, 92);
    oculusGrad.addColorStop(0, "rgba(255, 240, 198, 0.92)");
    oculusGrad.addColorStop(0.55, "rgba(224, 178, 102, 0.35)");
    oculusGrad.addColorStop(1, "rgba(224, 178, 102, 0)");
    bCtx.fillStyle = oculusGrad;
    bCtx.beginPath();
    bCtx.ellipse(WIDTH / 2, 66, 92, 34, 0, 0, Math.PI * 2);
    bCtx.fill();

    // Oculus gilded ring
    bCtx.strokeStyle = "#caa054";
    bCtx.lineWidth = 4;
    bCtx.beginPath();
    bCtx.ellipse(WIDTH / 2, 66, 62, 20, 0, 0, Math.PI * 2);
    bCtx.stroke();

    // 4. Lower drum wall & arched clerestory windows
    bCtx.fillStyle = "#2b2119";
    bCtx.fillRect(0, 290, WIDTH, 250);

    const windowXs = [105, 345, 555, 795];
    for (const wx of windowXs) {
      const wGrad = bCtx.createLinearGradient(wx, 200, wx, 330);
      wGrad.addColorStop(0, "rgba(252, 224, 162, 0.55)");
      wGrad.addColorStop(1, "rgba(182, 134, 72, 0.12)");
      bCtx.fillStyle = wGrad;
      bCtx.beginPath();
      bCtx.arc(wx, 250, 26, Math.PI, 0);
      bCtx.lineTo(wx + 26, 315);
      bCtx.lineTo(wx - 26, 315);
      bCtx.closePath();
      bCtx.fill();

      bCtx.strokeStyle = "#8c6d45";
      bCtx.lineWidth = 3;
      bCtx.stroke();
      // Window muntin cross
      bCtx.lineWidth = 1.5;
      bCtx.beginPath();
      bCtx.moveTo(wx, 224);
      bCtx.lineTo(wx, 315);
      bCtx.moveTo(wx - 26, 268);
      bCtx.lineTo(wx + 26, 268);
      bCtx.stroke();
    }

    // 5. Classical marble pilasters & gilded cornices
    const pilasterXs = [28, 152, 286, 614, 748, 872];
    for (const px of pilasterXs) {
      const pGrad = bCtx.createLinearGradient(px - 18, 0, px + 18, 0);
      pGrad.addColorStop(0, "#3a2d22");
      pGrad.addColorStop(0.45, "#6b5540");
      pGrad.addColorStop(1, "#2a2018");
      bCtx.fillStyle = pGrad;
      bCtx.fillRect(px - 16, 280, 32, 260);

      // Gold capital
      bCtx.fillStyle = "#c99f52";
      bCtx.fillRect(px - 21, 276, 42, 9);
      bCtx.fillStyle = "#8c6932";
      bCtx.fillRect(px - 19, 285, 38, 5);
    }

    // Horizontal gilded cornice band
    bCtx.fillStyle = "#b88d44";
    bCtx.fillRect(0, 290, WIDTH, 6);
    bCtx.fillStyle = "#5a432a";
    bCtx.fillRect(0, 296, WIDTH, 10);

    // 6. Decorative stone balustrade at bottom
    bCtx.fillStyle = "#3a2e23";
    bCtx.fillRect(0, 496, WIDTH, 44);
    bCtx.fillStyle = "#7a6144";
    bCtx.fillRect(0, 492, WIDTH, 8);
    for (let bx = 24; bx < WIDTH; bx += 38) {
      bCtx.fillStyle = "#574432";
      bCtx.fillRect(bx, 500, 12, 34);
    }

    // 7. Fresco puzzle bay frames (parchment panels with gold trim)
    for (const z of PUZZLE_ZONES) {
      const x = z.x - z.w / 2;
      const y = z.y - z.h / 2;

      const fGrad = bCtx.createLinearGradient(x, y, x + z.w, y + z.h);
      fGrad.addColorStop(0, "#d9c39e");
      fGrad.addColorStop(0.5, "#c5a97e");
      fGrad.addColorStop(1, "#a78961");
      bCtx.fillStyle = fGrad;
      bCtx.fillRect(x, y, z.w, z.h);

      // Subtle painted motif inside each fresco bay
      bCtx.save();
      bCtx.strokeStyle = "rgba(110, 74, 42, 0.32)";
      bCtx.lineWidth = 1.5;
      bCtx.beginPath();
      bCtx.arc(z.x, z.y, Math.min(z.w, z.h) * 0.32, 0, Math.PI * 2);
      bCtx.stroke();
      bCtx.restore();

      // Ornate gold border
      bCtx.strokeStyle = "#caa054";
      bCtx.lineWidth = 3;
      bCtx.strokeRect(x, y, z.w, z.h);
      bCtx.strokeStyle = "#4d3822";
      bCtx.lineWidth = 1;
      bCtx.strokeRect(x - 3, y - 3, z.w + 6, z.h + 6);
    }

    // 8. Multi-tier Renaissance timber scaffolding
    drawScaffoldStructure();

    // 9. Pulley hoist & rope on right side
    bCtx.strokeStyle = "#b89c72";
    bCtx.lineWidth = 2.5;
    bCtx.beginPath();
    bCtx.moveTo(818, 86);
    bCtx.lineTo(818, 392);
    bCtx.stroke();
    // Wooden pulley wheel
    bCtx.fillStyle = "#5c3f26";
    bCtx.beginPath();
    bCtx.arc(818, 86, 12, 0, Math.PI * 2);
    bCtx.fill();
    bCtx.strokeStyle = "#c99f52";
    bCtx.lineWidth = 2;
    bCtx.stroke();
    // Paint bucket / plaster basket
    bCtx.fillStyle = "#6e4d30";
    bCtx.fillRect(803, 392, 30, 22);
    bCtx.strokeStyle = "#2b1d12";
    bCtx.strokeRect(803, 392, 30, 22);

    // 10. Diagonal warm sunbeams from the oculus
    bCtx.save();
    bCtx.globalCompositeOperation = "screen";
    const beamGrad = bCtx.createLinearGradient(WIDTH / 2, 66, WIDTH / 2 - 140, 480);
    beamGrad.addColorStop(0, "rgba(255, 225, 165, 0.22)");
    beamGrad.addColorStop(1, "rgba(255, 225, 165, 0)");
    bCtx.fillStyle = beamGrad;
    bCtx.beginPath();
    bCtx.moveTo(WIDTH / 2 - 48, 72);
    bCtx.lineTo(WIDTH / 2 + 48, 72);
    bCtx.lineTo(WIDTH / 2 + 230, HEIGHT);
    bCtx.lineTo(WIDTH / 2 - 260, HEIGHT);
    bCtx.closePath();
    bCtx.fill();
    bCtx.restore();
  }

  function drawScaffoldStructure() {
    // Vertical timber poles
    const poles = [68, 290, 610, 832];
    bCtx.fillStyle = "#4d331d";
    for (const px of poles) {
      bCtx.fillRect(px - 6, 130, 12, 370);
      bCtx.fillStyle = "#6e4a2b";
      bCtx.fillRect(px - 2, 130, 4, 370);
      bCtx.fillStyle = "#4d331d";
    }

    // Diagonal cross-bracing
    bCtx.strokeStyle = "#5c3d22";
    bCtx.lineWidth = 4;
    const braces = [
      [68, 250, 290, 405],
      [290, 250, 68, 405],
      [610, 250, 832, 405],
      [832, 250, 610, 405]
    ];
    for (const [x1, y1, x2, y2] of braces) {
      bCtx.beginPath();
      bCtx.moveTo(x1, y1);
      bCtx.lineTo(x2, y2);
      bCtx.stroke();
    }

    // Wooden platform decks
    const decks = [
      { x: 52,  y: 256, w: 256 }, // Upper West
      { x: 592, y: 256, w: 256 }, // Upper East
      { x: 260, y: 186, w: 380 }, // High Oculus Bridge
      { x: 48,  y: 412, w: 804 }  // Main Lower Gallery Deck
    ];

    for (const d of decks) {
      // Deck plank
      bCtx.fillStyle = "#6b4829";
      bCtx.fillRect(d.x, d.y, d.w, 13);
      bCtx.fillStyle = "#8a603a";
      bCtx.fillRect(d.x, d.y, d.w, 4);
      bCtx.strokeStyle = "#2e1e11";
      bCtx.lineWidth = 1.5;
      bCtx.strokeRect(d.x, d.y, d.w, 13);

      // Guardrail
      bCtx.strokeStyle = "#593b21";
      bCtx.lineWidth = 3;
      bCtx.beginPath();
      bCtx.moveTo(d.x, d.y - 26);
      bCtx.lineTo(d.x + d.w, d.y - 26);
      bCtx.stroke();

      for (let rx = d.x + 12; rx < d.x + d.w; rx += 56) {
        bCtx.beginPath();
        bCtx.moveTo(rx, d.y - 26);
        bCtx.lineTo(rx, d.y);
        bCtx.stroke();
      }
    }

    // Ladders connecting tiers
    drawLadder(112, 256, 412);
    drawLadder(768, 256, 412);
    drawLadder(318, 186, 256);
    drawLadder(582, 186, 256);

    // Paint pots & pigment jars resting on main deck
    const jars = [
      { x: 175, c: "#3b82f6" },
      { x: 192, c: "#ef4444" },
      { x: 209, c: "#eab308" },
      { x: 705, c: "#a855f7" },
      { x: 722, c: "#14b8a6" }
    ];
    for (const j of jars) {
      bCtx.fillStyle = "#5c4a38";
      bCtx.fillRect(j.x, 398, 11, 14);
      bCtx.fillStyle = j.c;
      bCtx.fillRect(j.x + 1, 396, 9, 4);
    }
  }

  function drawLadder(x, yTop, yBottom) {
    bCtx.strokeStyle = "#7a5230";
    bCtx.lineWidth = 3.5;
    bCtx.beginPath();
    bCtx.moveTo(x - 10, yTop);
    bCtx.lineTo(x - 10, yBottom);
    bCtx.moveTo(x + 10, yTop);
    bCtx.lineTo(x + 10, yBottom);
    bCtx.stroke();

    bCtx.lineWidth = 2.2;
    for (let y = yTop + 14; y < yBottom; y += 16) {
      bCtx.beginPath();
      bCtx.moveTo(x - 10, y);
      bCtx.lineTo(x + 10, y);
      bCtx.stroke();
    }
  }

  function createAnomalies() {
    return PUZZLE_ZONES.map((z) => ({
      zoneId: z.id,
      zoneName: z.name,
      mode: z.mode,
      label: z.label,
      x: z.x + (Math.random() - 0.5) * (z.w * 0.35),
      y: z.y + (Math.random() - 0.5) * (z.h * 0.25),
      radius: 22,
      found: false
    }));
  }

  function setMode(mode) {
    if (!MODES[mode]) return;
    state.mode = mode;
    modeLabelEl.textContent = MODES[mode].label;
    modeButtons.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mode === mode);
    });
    setMessage(`Switched to ${MODES[mode].label} spectrum. Inspect the framed fresco puzzle areas.`);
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
    drawDomeBackground();
    winBannerEl.classList.add("hidden");
    setMode("visible");
    updateHud();
    setMessage("Welcome to the dome scaffold! Switch modes (1–4) and click puzzle bays to scan.");
  }

  function scanAtLens() {
    if (state.won) return;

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
      setMessage(`Solved ${hit.zoneName} (${MODES[hit.mode].label}): ${hit.label}! +100 pts`);

      if (state.anomalies.every((a) => a.found)) {
        state.won = true;
        finalScoreEl.textContent = state.score;
        winBannerEl.classList.remove("hidden");
      }
    } else if (state.mode === "visible") {
      setMessage("Nothing hidden shows in Visible light. Try UV (2), Infrared (3), or X-Ray (4).");
    } else {
      setMessage(`No unscanned ${MODES[state.mode].label} clue in this area.`);
    }
  }

  function drawAnomaly(a) {
    ctx.save();
    ctx.translate(a.x, a.y);
    const pulse = 1 + Math.sin(state.time * 4) * 0.08;
    ctx.scale(pulse, pulse);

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

  function drawHangingLanterns() {
    const lanterns = [
      { x: 245, y: 186, len: 34 },
      { x: 655, y: 186, len: 34 },
      { x: 450, y: 412, len: 24 }
    ];

    for (const l of lanterns) {
      const sway = Math.sin(state.time * 1.6 + l.x) * 3;
      const lx = l.x + sway;
      const ly = l.y + l.len;

      // Chain
      ctx.strokeStyle = "#3a2d20";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(lx, ly);
      ctx.stroke();

      // Warm flickering glow
      const flicker = 0.72 + Math.sin(state.time * 7 + l.x) * 0.12;
      const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 46);
      glow.addColorStop(0, `rgba(255, 210, 118, ${flicker})`);
      glow.addColorStop(1, "rgba(255, 165, 60, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, ly, 46, 0, Math.PI * 2);
      ctx.fill();

      // Lantern body
      ctx.fillStyle = "#ffd984";
      ctx.fillRect(lx - 4, ly - 5, 8, 10);
      ctx.strokeStyle = "#3b2c1d";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(lx - 5, ly - 6, 10, 12);
    }
  }

  function update() {
    state.time += 0.016;

    const speed = 6;
    if (state.keys["ArrowLeft"] || state.keys["a"] || state.keys["A"]) state.targetX -= speed;
    if (state.keys["ArrowRight"] || state.keys["d"] || state.keys["D"]) state.targetX += speed;
    if (state.keys["ArrowUp"] || state.keys["w"] || state.keys["W"]) state.targetY -= speed;
    if (state.keys["ArrowDown"] || state.keys["s"] || state.keys["S"]) state.targetY += speed;

    state.targetX = Math.max(0, Math.min(WIDTH, state.targetX));
    state.targetY = Math.max(0, Math.min(HEIGHT, state.targetY));

    state.lensX += (state.targetX - state.lensX) * 0.25;
    state.lensY += (state.targetY - state.lensY) * 0.25;

    // Update drifting dust motes
    for (const m of dustMotes) {
      m.x += m.vx;
      m.y += m.vy;
      if (m.x > WIDTH) m.x = 0;
      if (m.y < 0) m.y = HEIGHT;
    }

    // Update scan pulses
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
    // 1. Static Renaissance dome scaffold background
    ctx.drawImage(bgCanvas, 0, 0);

    // 2. Animated hanging lanterns
    drawHangingLanterns();

    // 3. Ambient golden dust motes
    ctx.save();
    for (const m of dustMotes) {
      ctx.fillStyle = `rgba(255, 232, 178, ${m.alpha})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 4. Mark solved puzzle areas subtly on the dome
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

    // 5. Clipped spectroscope lens view
    ctx.save();
    ctx.beginPath();
    ctx.arc(state.lensX, state.lensY, LENS_RADIUS, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = MODES[state.mode].tint;
    ctx.fillRect(state.lensX - LENS_RADIUS, state.lensY - LENS_RADIUS, LENS_RADIUS * 2, LENS_RADIUS * 2);

    for (const a of state.anomalies) {
      if (a.mode === state.mode) {
        drawAnomaly(a);
      }
    }
    ctx.restore();

    // 6. Scan pulse rings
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

    // 7. Brass spectroscope ring & reticle
    ctx.save();
    ctx.strokeStyle = MODES[state.mode].ring;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(state.lensX, state.lensY, LENS_RADIUS, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 245, 220, 0.6)";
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

  resetGame();
  loop();
})();
