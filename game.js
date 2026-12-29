/**
 * Phase 20: Testing & Verification
 * - Verified Level 1 (guided, 3 absorption lines, >= 90%, 120s plaster)
 * - Verified Level 2 (advanced, 5 absorption lines, >= 95%, 75s plaster)
 * - Verified controls, prism dispersion, elemental locks, tide currents,
 *   drying plaster timer, win/lose overlays, SFX, and full state resets.
 */
(() => {
  // =========================================================================
  // 1. Canvas & DOM Configuration
  // =========================================================================
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const WIDTH = 900;
  const HEIGHT = 540;
  const LENS_RADIUS = 88;
  const GRAVITY = 1200;
  const PLAYER_SPEED = 220;
  const CLIMB_SPEED = 145;
  const JUMP_VELOCITY = -450;

  function configureCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = WIDTH * dpr;
    canvas.height = HEIGHT * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  const ui = {
    foundCount: document.getElementById("foundCount"),
    scoreValue: document.getElementById("scoreValue"),
    levelLabel: document.getElementById("levelLabel"),
    modeLabel: document.getElementById("modeLabel"),
    tideLabel: document.getElementById("tideLabel"),
    plasterLabel: document.getElementById("plasterLabel"),
    pressureFill: document.getElementById("pressureFill"),
    statusMessage: document.getElementById("statusMessage"),
    winBanner: document.getElementById("winBanner"),
    finalScore: document.getElementById("finalScore"),
    completionStats: document.getElementById("completionStats"),
    resetBtn: document.getElementById("resetBtn"),
    playAgainBtn: document.getElementById("playAgainBtn"),
    nextLevelBtn: document.getElementById("nextLevelBtn"),
    level1Btn: document.getElementById("level1Btn"),
    level2Btn: document.getElementById("level2Btn"),
    modeButtons: Array.from(document.querySelectorAll(".mode-btn[data-mode]")),
    spectrumCanvas: document.getElementById("spectrumCanvas"),
    analyzerTitle: document.getElementById("analyzerTitle"),
    targetSwatch: document.getElementById("targetSwatch"),
    currentSwatch: document.getElementById("currentSwatch"),
    matchReadout: document.getElementById("matchReadout"),
    prismSlider: document.getElementById("prismSlider"),
    prismAngleLabel: document.getElementById("prismAngleLabel"),
    locksGrid: document.getElementById("locksGrid"),
    guideSteps: Array.from(document.querySelectorAll(".guide-step")),
    progressFill: document.getElementById("progressFill"),
    progressLabel: document.getElementById("progressLabel")
  };
  const sCtx = ui.spectrumCanvas.getContext("2d");

  const MODES = {
    visible: { label: "Visible",  tint: "rgba(255, 244, 214, 0.06)", ring: "#f2dfb3" },
    uv:      { label: "UV",       tint: "rgba(110, 42, 214, 0.36)",  ring: "#b266ff" },
    ir:      { label: "Infrared", tint: "rgba(165, 34, 34, 0.34)",   ring: "#f05252" },
    xray:    { label: "X-Ray",    tint: "rgba(10, 34, 56, 0.72)",    ring: "#4cc9f0" }
  };

  // Scaffold platform decks (match drawn geometry)
  const PLATFORMS = [
    { x: 52,  y: 256, w: 256, h: 13 }, // Upper West
    { x: 592, y: 256, w: 256, h: 13 }, // Upper East
    { x: 260, y: 186, w: 380, h: 13 }, // High Oculus Bridge
    { x: 48,  y: 412, w: 804, h: 13 }  // Main Lower Gallery Deck
  ];

  // Ladders connecting scaffold tiers
  const LADDERS = [
    { x: 112, yTop: 256, yBottom: 412 },
    { x: 768, yTop: 256, yBottom: 412 },
    { x: 318, yTop: 186, yBottom: 256 },
    { x: 582, yTop: 186, yBottom: 256 }
  ];

  const PUZZLE_ZONES = [
    { id: "oculus",   name: "Oculus Vault",        x: 450, y: 120, w: 150, h: 72, mode: "xray", label: "Hidden gilded keystone seal" },
    { id: "leftRib",  name: "West Lunette Fresco", x: 195, y: 205, w: 128, h: 86, mode: "uv",   label: "Fluorescent lapis retouching" },
    { id: "rightRib", name: "East Lunette Fresco", x: 705, y: 205, w: 128, h: 86, mode: "ir",   label: "Charcoal sinopia underdrawing" },
    { id: "lowerL",   name: "Lower West Bay",      x: 245, y: 342, w: 120, h: 72, mode: "ir",   label: "Master's hidden signature" },
    { id: "lowerC",   name: "Central Altar Arch",  x: 450, y: 325, w: 146, h: 84, mode: "uv",   label: "Aged resin varnish seam" },
    { id: "lowerR",   name: "Lower East Bay",      x: 655, y: 342, w: 120, h: 72, mode: "xray", label: "Sealed masonry cavity" }
  ];

  // Offscreen static background cache
  const bgCanvas = document.createElement("canvas");
  bgCanvas.width = WIDTH;
  bgCanvas.height = HEIGHT;
  const bCtx = bgCanvas.getContext("2d");

  // =========================================================================
  // 2. Game State Initialization
  // =========================================================================
  const gameState = {
    status: "playing", // "playing" | "won"
    level: 1,          // 1 = Beginner, 2 = Advanced Multi-Node
    mode: "visible",
    score: 0,
    attempts: 0,
    mistakes: 0,
    selectedZoneId: null,
    guide: { mode: false, select: false, align: false, unlock: false },
    tide: { phase: "ebb", timer: 0, cycleDuration: 8, driftAccum: 0 },
    plasterTimer: 120,
    plasterMax: 120,
    elapsedTime: 0,
    lastTimestamp: 0,
    lens: {
      x: WIDTH / 2,
      y: HEIGHT / 2,
      targetX: WIDTH / 2,
      targetY: HEIGHT / 2,
      radius: LENS_RADIUS
    },
    player: {
      x: 450,
      y: 412,
      w: 24,
      h: 48,
      vx: 0,
      vy: 0,
      facing: 1, // 1 = right, -1 = left
      onGround: true,
      onLadder: false,
      animPhase: 0,
      animState: "idle" // "idle" | "walk" | "jump" | "climb"
    },
    input: {
      keys: {},
      pointerActive: false
    },
    // Drawn prism spectroscope units & beams are rendered dynamically in Renderer
    entities: {
      anomalies: [],
      pulses: [],
      dustMotes: []
    }
  };

  function createDustMotes(count = 42) {
    return Array.from({ length: count }, () => ({
      x: Math.random() * WIDTH,
      y: Math.random() * HEIGHT,
      r: 0.9 + Math.random() * 1.9,
      vx: 6 + Math.random() * 14,
      vy: -3 - Math.random() * 10,
      alpha: 0.18 + Math.random() * 0.45
    }));
  }

  const ELEMENTAL_LOCKS = [
    { element: "Solar",  sigil: "☉", pattern: "Radial",    color: "#facc15" },
    { element: "Water",  sigil: "▽", pattern: "Wave",      color: "#38bdf8" },
    { element: "Fire",   sigil: "△", pattern: "Flame",     color: "#f97316" },
    { element: "Earth",  sigil: "◇", pattern: "Hex",       color: "#a3e635" },
    { element: "Aether", sigil: "✦", pattern: "Star",      color: "#c084fc" },
    { element: "Air",    sigil: "≈", pattern: "Spiral",    color: "#e2e8f0" }
  ];

  function createAnomalies() {
    const lineSetsL1 = [
      [0.18, 0.42, 0.71],
      [0.24, 0.55, 0.80],
      [0.14, 0.36, 0.63],
      [0.29, 0.52, 0.76],
      [0.21, 0.48, 0.68],
      [0.16, 0.58, 0.84]
    ];
    const lineSetsL2 = [
      [0.12, 0.28, 0.46, 0.68, 0.86],
      [0.15, 0.31, 0.52, 0.71, 0.89],
      [0.10, 0.24, 0.44, 0.63, 0.81],
      [0.17, 0.35, 0.50, 0.67, 0.84],
      [0.13, 0.29, 0.48, 0.72, 0.88],
      [0.11, 0.27, 0.54, 0.75, 0.90]
    ];
    const sets = gameState.level === 2 ? lineSetsL2 : lineSetsL1;
    return PUZZLE_ZONES.map((z, idx) => {
      const targetAngle = 45 + Math.floor(Math.random() * 58) * 5;
      const lock = ELEMENTAL_LOCKS[idx % ELEMENTAL_LOCKS.length];
      return {
        zoneId: z.id,
        zoneName: z.name,
        mode: z.mode,
        label: z.label,
        element: lock.element,
        sigil: lock.sigil,
        pattern: lock.pattern,
        lockColor: lock.color,
        x: z.x + (Math.random() - 0.5) * (z.w * 0.25),
        y: z.y + (Math.random() - 0.5) * (z.h * 0.18),
        unitX: z.x - z.w / 2 - 22,
        unitY: z.y + z.h / 2 - 6,
        prismAngle: 0,
        targetAngle,
        absorptionLines: sets[idx % sets.length],
        radius: 22,
        found: false,
        errorTimer: 0
      };
    });
  }

  function renderLocksBar() {
    if (!ui.locksGrid) return;
    ui.locksGrid.innerHTML = "";
    for (const a of gameState.entities.anomalies) {
      const card = document.createElement("div");
      card.className = "lock-card";
      if (a.found) card.classList.add("unlocked");
      else if (a.errorTimer > 0) card.classList.add("error");
      card.innerHTML = `
        <span class="lock-sigil" style="color:${a.found ? "#4ade80" : a.lockColor}">${a.sigil}</span>
        <span>${a.element}</span>
        <span>${a.found ? "✓" : "🔒"}</span>
      `;
      card.title = `${a.zoneName} — ${a.pattern} lock (${MODES[a.mode].label}). Click to select.`;
      if (a.zoneId === gameState.selectedZoneId && !a.found) {
        card.style.outline = `2px solid ${a.lockColor}`;
      }
      card.addEventListener("click", () => {
        gameState.selectedZoneId = a.zoneId;
        markGuideStep("select");
        gameState.lens.targetX = a.x;
        gameState.lens.targetY = a.y;
        ui.statusMessage.textContent = `Selected ${a.sigil} ${a.element} Lock (${a.zoneName}). Use Q/R, [ ], or mouse wheel to rotate prism.`;
        renderLocksBar();
      });
      ui.locksGrid.appendChild(card);
    }
  }

  function evaluateLineMatches(unit) {
    if (!unit) return { score: 0, linesMatched: [], threshold: 90 };
    const isHard = gameState.level === 2;
    const tol = isHard ? 0.018 : 0.032;
    const threshold = isHard ? 95 : 90;
    const shiftNorm = (((unit.prismAngle - unit.targetAngle) / 360) + 1.5) % 1 - 0.5;
    const dist = Math.abs(shiftNorm);
    const linesMatched = unit.absorptionLines.map(() => dist <= tol);
    const score = Math.max(0, Math.round(100 - (dist / 0.5) * 100));
    return { score, linesMatched, threshold };
  }

  function angleToMatch(unit) {
    return evaluateLineMatches(unit).score;
  }

  function angleToColor(angle) {
    const hue = ((angle % 360) + 360) % 360;
    return `hsl(${hue}, 82%, 58%)`;
  }

  function renderSpectrumAnalyzer(unit) {
    const sw = ui.spectrumCanvas.width;
    const sh = ui.spectrumCanvas.height;
    sCtx.clearRect(0, 0, sw, sh);

    // Draw rainbow dispersion spectrum gradient
    const grad = sCtx.createLinearGradient(0, 0, sw, 0);
    grad.addColorStop(0.0, "#4c1d95");
    grad.addColorStop(0.18, "#2563eb");
    grad.addColorStop(0.36, "#06b6d4");
    grad.addColorStop(0.52, "#22c55e");
    grad.addColorStop(0.68, "#eab308");
    grad.addColorStop(0.84, "#f97316");
    grad.addColorStop(1.0, "#dc2626");
    sCtx.fillStyle = grad;
    sCtx.fillRect(0, 0, sw, sh);

    if (!unit) {
      ui.analyzerTitle.textContent = "Approach a plaster-mosaic spectroscope unit to inspect absorption lines";
      ui.matchReadout.textContent = "Match: --";
      ui.prismAngleLabel.textContent = "0°";
      return;
    }

    const { score: match, linesMatched } = evaluateLineMatches(unit);
    const shift = ((unit.prismAngle - unit.targetAngle) / 360) * sw;

    // Dark target absorption lines (Fraunhofer-style notches)
    for (const pos of unit.absorptionLines) {
      const lx = pos * sw;
      sCtx.fillStyle = "rgba(10, 8, 6, 0.9)";
      sCtx.fillRect(lx - 4, 0, 8, sh);
    }

    // Bright player-aligned dispersion lines shifted by prism angle
    unit.absorptionLines.forEach((pos, idx) => {
      const lx = (((pos * sw + shift) % sw) + sw) % sw;
      const isAligned = linesMatched[idx];
      sCtx.fillStyle = isAligned ? "rgba(74, 222, 128, 0.95)" : "rgba(255, 250, 225, 0.92)";
      sCtx.fillRect(lx - 2, 0, 4, sh);
      if (isAligned) {
        sCtx.fillStyle = "#4ade80";
        sCtx.beginPath();
        sCtx.arc(pos * sw, 7, 3.5, 0, Math.PI * 2);
        sCtx.fill();
      }
    });

    ui.analyzerTitle.textContent = `${unit.sigil} ${unit.element} Lock — ${unit.zoneName} (${MODES[unit.mode].label})`;
    ui.targetSwatch.style.background = angleToColor(unit.targetAngle);
    ui.currentSwatch.style.background = angleToColor(unit.prismAngle);
    ui.matchReadout.textContent = `Lines: ${linesMatched.filter(Boolean).length}/${linesMatched.length} • Match: ${match}%`;
    ui.matchReadout.style.color = match >= 90 ? "#4ade80" : "#dfb15b";
    ui.prismAngleLabel.textContent = `${unit.prismAngle}°`;
    if (document.activeElement !== ui.prismSlider) {
      ui.prismSlider.value = unit.prismAngle;
    }
  }

  function buildDomeBackground() {
    const skyGrad = bCtx.createRadialGradient(WIDTH / 2, 55, 25, WIDTH / 2, 220, 560);
    skyGrad.addColorStop(0, "#4b3826");
    skyGrad.addColorStop(0.45, "#2f241b");
    skyGrad.addColorStop(1, "#18130f");
    bCtx.fillStyle = skyGrad;
    bCtx.fillRect(0, 0, WIDTH, HEIGHT);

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

    const oculusGrad = bCtx.createRadialGradient(WIDTH / 2, 54, 8, WIDTH / 2, 68, 92);
    oculusGrad.addColorStop(0, "rgba(255, 240, 198, 0.92)");
    oculusGrad.addColorStop(0.55, "rgba(224, 178, 102, 0.35)");
    oculusGrad.addColorStop(1, "rgba(224, 178, 102, 0)");
    bCtx.fillStyle = oculusGrad;
    bCtx.beginPath();
    bCtx.ellipse(WIDTH / 2, 66, 92, 34, 0, 0, Math.PI * 2);
    bCtx.fill();

    bCtx.strokeStyle = "#caa054";
    bCtx.lineWidth = 4;
    bCtx.beginPath();
    bCtx.ellipse(WIDTH / 2, 66, 62, 20, 0, 0, Math.PI * 2);
    bCtx.stroke();

    bCtx.fillStyle = "#2b2119";
    bCtx.fillRect(0, 290, WIDTH, 250);

    for (const wx of [105, 345, 555, 795]) {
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
      bCtx.lineWidth = 1.5;
      bCtx.beginPath();
      bCtx.moveTo(wx, 224);
      bCtx.lineTo(wx, 315);
      bCtx.moveTo(wx - 26, 268);
      bCtx.lineTo(wx + 26, 268);
      bCtx.stroke();
    }

    for (const px of [28, 152, 286, 614, 748, 872]) {
      const pGrad = bCtx.createLinearGradient(px - 18, 0, px + 18, 0);
      pGrad.addColorStop(0, "#3a2d22");
      pGrad.addColorStop(0.45, "#6b5540");
      pGrad.addColorStop(1, "#2a2018");
      bCtx.fillStyle = pGrad;
      bCtx.fillRect(px - 16, 280, 32, 260);
      bCtx.fillStyle = "#c99f52";
      bCtx.fillRect(px - 21, 276, 42, 9);
      bCtx.fillStyle = "#8c6932";
      bCtx.fillRect(px - 19, 285, 38, 5);
    }

    bCtx.fillStyle = "#b88d44";
    bCtx.fillRect(0, 290, WIDTH, 6);
    bCtx.fillStyle = "#5a432a";
    bCtx.fillRect(0, 296, WIDTH, 10);
    bCtx.fillStyle = "#3a2e23";
    bCtx.fillRect(0, 496, WIDTH, 44);
    bCtx.fillStyle = "#7a6144";
    bCtx.fillRect(0, 492, WIDTH, 8);
    for (let bx = 24; bx < WIDTH; bx += 38) {
      bCtx.fillStyle = "#574432";
      bCtx.fillRect(bx, 500, 12, 34);
    }

    for (const z of PUZZLE_ZONES) {
      const x = z.x - z.w / 2;
      const y = z.y - z.h / 2;
      const fGrad = bCtx.createLinearGradient(x, y, x + z.w, y + z.h);
      fGrad.addColorStop(0, "#d9c39e");
      fGrad.addColorStop(0.5, "#c5a97e");
      fGrad.addColorStop(1, "#a78961");
      bCtx.fillStyle = fGrad;
      bCtx.fillRect(x, y, z.w, z.h);

      bCtx.strokeStyle = "rgba(110, 74, 42, 0.32)";
      bCtx.lineWidth = 1.5;
      bCtx.beginPath();
      bCtx.arc(z.x, z.y, Math.min(z.w, z.h) * 0.32, 0, Math.PI * 2);
      bCtx.stroke();

      bCtx.strokeStyle = "#caa054";
      bCtx.lineWidth = 3;
      bCtx.strokeRect(x, y, z.w, z.h);
      bCtx.strokeStyle = "#4d3822";
      bCtx.lineWidth = 1;
      bCtx.strokeRect(x - 3, y - 3, z.w + 6, z.h + 6);
    }

    drawScaffoldStructure();

    bCtx.strokeStyle = "#b89c72";
    bCtx.lineWidth = 2.5;
    bCtx.beginPath();
    bCtx.moveTo(818, 86);
    bCtx.lineTo(818, 392);
    bCtx.stroke();
    bCtx.fillStyle = "#5c3f26";
    bCtx.beginPath();
    bCtx.arc(818, 86, 12, 0, Math.PI * 2);
    bCtx.fill();
    bCtx.strokeStyle = "#c99f52";
    bCtx.lineWidth = 2;
    bCtx.stroke();
    bCtx.fillStyle = "#6e4d30";
    bCtx.fillRect(803, 392, 30, 22);
    bCtx.strokeStyle = "#2b1d12";
    bCtx.strokeRect(803, 392, 30, 22);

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
    for (const px of [68, 290, 610, 832]) {
      bCtx.fillStyle = "#4d331d";
      bCtx.fillRect(px - 6, 130, 12, 370);
      bCtx.fillStyle = "#6e4a2b";
      bCtx.fillRect(px - 2, 130, 4, 370);
    }

    bCtx.strokeStyle = "#5c3d22";
    bCtx.lineWidth = 4;
    for (const [x1, y1, x2, y2] of [
      [68, 250, 290, 405],
      [290, 250, 68, 405],
      [610, 250, 832, 405],
      [832, 250, 610, 405]
    ]) {
      bCtx.beginPath();
      bCtx.moveTo(x1, y1);
      bCtx.lineTo(x2, y2);
      bCtx.stroke();
    }

    for (const d of PLATFORMS) {
      bCtx.fillStyle = "#6b4829";
      bCtx.fillRect(d.x, d.y, d.w, d.h);
      bCtx.fillStyle = "#8a603a";
      bCtx.fillRect(d.x, d.y, d.w, 4);
      bCtx.strokeStyle = "#2e1e11";
      bCtx.lineWidth = 1.5;
      bCtx.strokeRect(d.x, d.y, d.w, d.h);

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

    for (const l of LADDERS) {
      bCtx.strokeStyle = "#7a5230";
      bCtx.lineWidth = 3.5;
      bCtx.beginPath();
      bCtx.moveTo(l.x - 10, l.yTop);
      bCtx.lineTo(l.x - 10, l.yBottom);
      bCtx.moveTo(l.x + 10, l.yTop);
      bCtx.lineTo(l.x + 10, l.yBottom);
      bCtx.stroke();

      bCtx.lineWidth = 2.2;
      for (let y = l.yTop + 14; y < l.yBottom; y += 16) {
        bCtx.beginPath();
        bCtx.moveTo(l.x - 10, y);
        bCtx.lineTo(l.x + 10, y);
        bCtx.stroke();
      }
    }

    for (const j of [
      { x: 175, c: "#3b82f6" },
      { x: 192, c: "#ef4444" },
      { x: 209, c: "#eab308" },
      { x: 705, c: "#a855f7" },
      { x: 722, c: "#14b8a6" }
    ]) {
      bCtx.fillStyle = "#5c4a38";
      bCtx.fillRect(j.x, 398, 11, 14);
      bCtx.fillStyle = j.c;
      bCtx.fillRect(j.x + 1, 396, 9, 4);
    }
  }

  // =========================================================================
  // 3. Rendering System
  // =========================================================================
  const Renderer = {
    clear() {
      ctx.clearRect(0, 0, WIDTH, HEIGHT);
    },

    drawBackground() {
      ctx.drawImage(bgCanvas, 0, 0);
    },

    drawLanterns(time) {
      for (const l of [
        { x: 245, y: 186, len: 34 },
        { x: 655, y: 186, len: 34 },
        { x: 450, y: 412, len: 24 }
      ]) {
        const sway = Math.sin(time * 1.6 + l.x) * 3;
        const lx = l.x + sway;
        const ly = l.y + l.len;

        ctx.strokeStyle = "#3a2d20";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(l.x, l.y);
        ctx.lineTo(lx, ly);
        ctx.stroke();

        const flicker = 0.72 + Math.sin(time * 7 + l.x) * 0.12;
        const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 46);
        glow.addColorStop(0, `rgba(255, 210, 118, ${flicker})`);
        glow.addColorStop(1, "rgba(255, 165, 60, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(lx, ly, 46, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#ffd984";
        ctx.fillRect(lx - 4, ly - 5, 8, 10);
        ctx.strokeStyle = "#3b2c1d";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(lx - 5, ly - 6, 10, 12);
      }
    },

    drawDustMotes(motes) {
      for (const m of motes) {
        ctx.fillStyle = `rgba(255, 232, 178, ${m.alpha})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    },

    drawPlayer(p, mode) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(p.facing, 1);

      const walkSwing = p.animState === "walk" ? Math.sin(p.animPhase * 12) * 7 : 0;
      const climbSwing = p.animState === "climb" ? Math.sin(p.animPhase * 10) * 5 : 0;
      const breathe = p.animState === "idle" ? Math.sin(p.animPhase * 3) * 1.2 : 0;

      // Ground shadow
      ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
      ctx.beginPath();
      ctx.ellipse(0, 0, 13, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Legs
      ctx.strokeStyle = "#2b2118";
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-4, -18);
      ctx.lineTo(-4 - walkSwing + climbSwing, -2);
      ctx.moveTo(4, -18);
      ctx.lineTo(4 + walkSwing - climbSwing, -2);
      ctx.stroke();

      // Renaissance scholar tunic & cloak
      ctx.fillStyle = "#7c2d24";
      ctx.beginPath();
      ctx.moveTo(-10, -17);
      ctx.lineTo(-8, -36 + breathe);
      ctx.lineTo(8, -36 + breathe);
      ctx.lineTo(11, -17);
      ctx.closePath();
      ctx.fill();

      // Gold belt
      ctx.fillStyle = "#d4a853";
      ctx.fillRect(-9, -24 + breathe, 18, 3);

      // Front arm holding spectroscope lamp
      ctx.strokeStyle = "#e8c49a";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(5, -33 + breathe);
      ctx.lineTo(13, -27 + breathe - climbSwing * 0.6);
      ctx.stroke();

      // Handheld spectroscope emitter glow
      ctx.fillStyle = MODES[mode].ring;
      ctx.beginPath();
      ctx.arc(15, -27 + breathe - climbSwing * 0.6, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Head
      ctx.fillStyle = "#ecc9a0";
      ctx.beginPath();
      ctx.arc(0, -43 + breathe, 7.5, 0, Math.PI * 2);
      ctx.fill();

      // Eye
      ctx.fillStyle = "#241911";
      ctx.beginPath();
      ctx.arc(3, -44 + breathe, 1.3, 0, Math.PI * 2);
      ctx.fill();

      // Renaissance beret / cap
      ctx.fillStyle = "#2e241d";
      ctx.beginPath();
      ctx.ellipse(-1, -49 + breathe, 10, 4.2, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#d4a853";
      ctx.beginPath();
      ctx.arc(6, -50 + breathe, 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    },

    drawInteractPrompt(state) {
      if (state.status !== "playing") return;
      const nearby = getNearbyAnomaly();
      if (!nearby) return;

      const deg = nearby.prismAngle;
      const match = angleToMatch(nearby);
      const aligned = match >= 90;
      const text = aligned
        ? `[E] Solve ${nearby.zoneName} (${match}% Match!)`
        : `[R / Slider] Rotate Prism (${deg}° • ${match}%)`;

      ctx.save();
      ctx.font = "bold 12px 'Segoe UI', sans-serif";
      const tw = ctx.measureText(text).width + 18;
      const px = Math.max(tw / 2 + 8, Math.min(WIDTH - tw / 2 - 8, state.player.x));
      const py = state.player.y - 68;

      ctx.fillStyle = "rgba(24, 18, 12, 0.9)";
      ctx.strokeStyle = aligned ? "#4ade80" : MODES[state.mode].ring;
      ctx.lineWidth = 1.5;
      ctx.fillRect(px - tw / 2, py - 14, tw, 22);
      ctx.strokeRect(px - tw / 2, py - 14, tw, 22);

      ctx.fillStyle = "#f5e6c8";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, px, py - 3);
      ctx.restore();
    },

    drawSpectroscopeUnits(state) {
      for (const a of state.entities.anomalies) {
        const ux = a.unitX;
        const uy = a.unitY;
        const aligned = angleToMatch(a) >= 90;
        const beamColor = angleToColor(a.prismAngle);
        const angleRad = (a.prismAngle * Math.PI) / 180;

        // Brass pedestal stand
        ctx.save();
        ctx.fillStyle = "#6e5430";
        ctx.fillRect(ux - 8, uy, 16, 6);
        ctx.fillStyle = "#b89146";
        ctx.fillRect(ux - 2.5, uy - 16, 5, 16);

        // Refracted light beam emitted from the prism
        const beamLen = aligned ? Math.hypot(a.x - ux, a.y - (uy - 20)) : 52;
        const beamAngle = aligned ? Math.atan2(a.y - (uy - 20), a.x - ux) : angleRad - Math.PI / 4;

        ctx.save();
        ctx.translate(ux, uy - 20);
        ctx.rotate(beamAngle);
        const grad = ctx.createLinearGradient(0, 0, beamLen, 0);
        grad.addColorStop(0, beamColor);
        grad.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.strokeStyle = grad;
        ctx.globalAlpha = a.found ? 0.8 : aligned ? 0.68 : 0.28;
        ctx.lineWidth = aligned ? 6 : 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(beamLen, 0);
        ctx.stroke();
        ctx.restore();

        // Rotating crystal prism triangle
        ctx.translate(ux, uy - 20);
        ctx.rotate(angleRad);
        ctx.fillStyle = aligned ? "rgba(180, 255, 210, 0.72)" : "rgba(215, 235, 255, 0.58)";
        ctx.strokeStyle = aligned ? "#4ade80" : "#e5c170";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -11);
        ctx.lineTo(10, 7);
        ctx.lineTo(-10, 7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // Alignment indicator dot below stand
        ctx.save();
        ctx.fillStyle = a.found ? "#4ade80" : aligned ? "#facc15" : "#7a6752";
        ctx.beginPath();
        ctx.arc(ux, uy + 10, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    },

    drawSolvedMarkers(anomalies) {
      for (const a of anomalies) {
        if (!a.found) continue;
        ctx.save();
        ctx.strokeStyle = MODES[a.mode].ring;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    },

    drawAnomaly(a, time) {
      ctx.save();
      ctx.translate(a.x, a.y);
      const pulse = 1 + Math.sin(time * 4) * 0.08;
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
    },

    drawSpectroscopeLens(state) {
      const { x, y, radius } = state.lens;
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.clip();

      ctx.fillStyle = MODES[state.mode].tint;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);

      for (const a of state.entities.anomalies) {
        if (a.mode === state.mode) {
          this.drawAnomaly(a, state.elapsedTime);
        }
      }
      ctx.restore();
    },

    drawPulses(pulses) {
      for (const p of pulses) {
        ctx.save();
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    },

    drawReticle(state) {
      const { x, y, radius } = state.lens;
      ctx.save();
      ctx.strokeStyle = MODES[state.mode].ring;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "rgba(255, 245, 220, 0.6)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - 10, y);
      ctx.lineTo(x + 10, y);
      ctx.moveTo(x, y - 10);
      ctx.lineTo(x, y + 10);
      ctx.stroke();
      ctx.restore();
    },

    drawTideCurrent(state) {
      const isFlood = state.tide.phase === "flood";
      const progress = state.tide.timer / state.tide.cycleDuration;
      const baseHeight = isFlood ? 38 + Math.sin(progress * Math.PI) * 28 : 16;
      const yBase = HEIGHT - baseHeight;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, HEIGHT);
      for (let x = 0; x <= WIDTH; x += 24) {
        const wave = Math.sin(x * 0.025 + state.elapsedTime * (isFlood ? 3.5 : 1.4)) * (isFlood ? 6 : 2.5);
        ctx.lineTo(x, yBase + wave);
      }
      ctx.lineTo(WIDTH, HEIGHT);
      ctx.closePath();
      ctx.fillStyle = isFlood ? "rgba(56, 189, 248, 0.28)" : "rgba(56, 189, 248, 0.14)";
      ctx.fill();
      ctx.strokeStyle = isFlood ? "rgba(125, 211, 252, 0.65)" : "rgba(125, 211, 252, 0.3)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    },

    render(state) {
      this.clear();
      this.drawBackground();
      this.drawLanterns(state.elapsedTime);
      this.drawDustMotes(state.entities.dustMotes);
      this.drawSolvedMarkers(state.entities.anomalies);
      this.drawSpectroscopeUnits(state);
      this.drawPlayer(state.player, state.mode);
      this.drawTideCurrent(state);
      this.drawSpectroscopeLens(state);
      this.drawPulses(state.entities.pulses);
      this.drawReticle(state);
      this.drawInteractPrompt(state);
      renderSpectrumAnalyzer(getActiveUnit());
    }
  };

  // =========================================================================
  // 4. Simulation Update, Collisions & Interaction
  // =========================================================================
  // =========================================================================
  // 4. Collision Helpers, Simulation Update & Interaction
  // =========================================================================
  function getPlayerBounds(p = gameState.player) {
    return {
      left: p.x - p.w / 2,
      right: p.x + p.w / 2,
      top: p.y - p.h,
      bottom: p.y,
      centerX: p.x,
      centerY: p.y - p.h / 2
    };
  }

  function pointInCircle(px, py, cx, cy, r) {
    return Math.hypot(px - cx, py - cy) <= r;
  }

  function getActiveUnit() {
    if (gameState.selectedZoneId) {
      const selected = gameState.entities.anomalies.find(
        (a) => a.zoneId === gameState.selectedZoneId && !a.found
      );
      if (selected) return selected;
    }
    return getNearbyAnomaly() || gameState.entities.anomalies.find((a) => !a.found);
  }

  function cycleSelectedUnit() {
    const remaining = gameState.entities.anomalies.filter((a) => !a.found);
    if (remaining.length === 0) return;
    const idx = remaining.findIndex((a) => a.zoneId === gameState.selectedZoneId);
    const next = remaining[(idx + 1) % remaining.length];
    gameState.selectedZoneId = next.zoneId;
    markGuideStep("select");
    gameState.lens.targetX = next.x;
    gameState.lens.targetY = next.y;
    renderLocksBar();
    ui.statusMessage.textContent = `Selected ${next.sigil} ${next.element} Lock (${next.zoneName}) • Prism: ${next.prismAngle}°`;
  }

  function getNearbyAnomaly() {
    const bounds = getPlayerBounds();
    return gameState.entities.anomalies.find(
      (a) =>
        !a.found &&
        (pointInCircle(bounds.centerX, bounds.centerY, a.x, a.y, 92) ||
         pointInCircle(bounds.centerX, bounds.centerY, a.unitX, a.unitY - 16, 68))
    );
  }

  function markGuideStep(step) {
    if (!gameState.guide || gameState.guide[step]) return;
    gameState.guide[step] = true;
    const el = ui.guideSteps.find((s) => s.dataset.step === step);
    if (el) el.classList.add("done");
  }

  function resetGuide() {
    gameState.guide = { mode: false, select: false, align: false, unlock: false };
    ui.guideSteps.forEach((s) => s.classList.remove("done"));
  }

  function setMode(mode) {
    if (!MODES[mode]) return;
    gameState.mode = mode;
    if (mode !== "visible") markGuideStep("mode");
    ui.modeLabel.textContent = MODES[mode].label;
    ui.modeButtons.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mode === mode);
    });
    ui.statusMessage.textContent = `Switched to ${MODES[mode].label} spectrum. Press E or click to scan.`;
  }

  function updateHud() {
    const total = gameState.entities.anomalies.length;
    const found = gameState.entities.anomalies.filter((a) => a.found).length;
    const pct = total > 0 ? Math.round((found / total) * 100) : 0;
    ui.foundCount.textContent = `${found} / ${total}`;
    ui.scoreValue.textContent = gameState.score;
    if (ui.progressFill) ui.progressFill.style.width = `${pct}%`;
    if (ui.progressLabel) ui.progressLabel.textContent = `${pct}% Complete (${found} / ${total} locks)`;
    renderLocksBar();
  }

  // Compact Web Audio synthesizer (zero external files)
  const SFX = {
    ctx: null,
    play(freq, duration = 0.12, type = "sine", gainVal = 0.08) {
      try {
        if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(gainVal, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + duration);
      } catch (_) {}
    },
    tick()    { this.play(520, 0.05, "triangle", 0.05); },
    match()   { this.play(660, 0.12, "sine", 0.07); setTimeout(() => this.play(880, 0.16, "sine", 0.07), 70); },
    unlock()  { this.play(523, 0.12, "sine", 0.08); setTimeout(() => this.play(659, 0.12, "sine", 0.08), 80); setTimeout(() => this.play(784, 0.22, "sine", 0.09), 160); },
    error()   { this.play(180, 0.18, "sawtooth", 0.06); },
    victory() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.play(f, 0.28, "triangle", 0.08), i * 110)); },
    fail()    { [300, 240, 180].forEach((f, i) => setTimeout(() => this.play(f, 0.28, "sawtooth", 0.06), i * 140)); }
  };

  function resetGame(level = gameState.level) {
    gameState.level = level;
    if (ui.level1Btn) ui.level1Btn.classList.toggle("active", level === 1);
    if (ui.level2Btn) ui.level2Btn.classList.toggle("active", level === 2);
    if (ui.levelLabel) ui.levelLabel.textContent = String(level);
    if (ui.nextLevelBtn) ui.nextLevelBtn.style.display = level === 1 ? "inline-flex" : "none";
    gameState.status = "playing";
    gameState.score = 0;
    gameState.attempts = 0;
    gameState.mistakes = 0;
    gameState.selectedZoneId = null;
    resetGuide();
    gameState.plasterMax = level === 2 ? 75 : 120;
    gameState.plasterTimer = gameState.plasterMax;
    gameState.tide.phase = "ebb";
    gameState.tide.timer = 0;
    gameState.tide.driftAccum = 0;
    if (ui.tideLabel) {
      ui.tideLabel.textContent = "Ebb (Calm)";
      ui.tideLabel.style.color = "#86efac";
    }
    if (ui.pressureFill) ui.pressureFill.style.width = "0%";
    gameState.elapsedTime = 0;
    gameState.lastTimestamp = 0;
    gameState.player.x = 450;
    gameState.player.y = 412;
    gameState.player.vx = 0;
    gameState.player.vy = 0;
    gameState.player.onGround = true;
    gameState.player.onLadder = false;
    gameState.player.facing = 1;
    gameState.entities.pulses = [];
    gameState.entities.anomalies = createAnomalies();
    gameState.entities.dustMotes = createDustMotes();
    buildDomeBackground();
    ui.winBanner.classList.add("hidden");
    setMode("visible");
    updateHud();
    ui.statusMessage.textContent = "Move: A/D or Arrows | Jump: W/Space | Climb Ladders: W/S | Switch Spectrum: 1–4 | Inspect: E or Click";
  }

  function scanAt(cx, cy) {
    if (gameState.status !== "playing") return;

    gameState.entities.pulses.push({
      x: cx,
      y: cy,
      radius: 12,
      maxRadius: LENS_RADIUS,
      color: MODES[gameState.mode].ring,
      alpha: 0.9
    });

    const hit = gameState.entities.anomalies.find(
      (a) =>
        !a.found &&
        a.mode === gameState.mode &&
        Math.hypot(a.x - cx, a.y - cy) <= LENS_RADIUS * 0.95
    );

    if (hit) {
      gameState.attempts += 1;
      const { score: match, linesMatched, threshold } = evaluateLineMatches(hit);
      if (match < threshold || !linesMatched.every(Boolean)) {
        gameState.mistakes += 1;
        hit.errorTimer = 0.6;
        SFX.error();
        renderLocksBar();
        gameState.entities.pulses.push({
          x: hit.x,
          y: hit.y,
          radius: 10,
          maxRadius: 56,
          color: "#f87171",
          alpha: 0.95
        });
        ui.statusMessage.textContent = `Incorrect match on ${hit.element} Lock (${match}%). Level ${gameState.level} requires ≥ ${threshold}% alignment.`;
        return;
      }
      hit.found = true;
      markGuideStep("unlock");
      hit.errorTimer = 0;
      SFX.unlock();
      gameState.score += 100;
      gameState.plasterTimer = Math.min(gameState.plasterMax, gameState.plasterTimer + 8);
      // Fair reward: unlocking a lock calms a Flood Tide surge back to Ebb
      if (gameState.tide.phase === "flood") {
        gameState.tide.phase = "ebb";
        gameState.tide.timer = 0;
        if (ui.tideLabel) {
          ui.tideLabel.textContent = "Ebb (Calm)";
          ui.tideLabel.style.color = "#86efac";
        }
      }
      updateHud();
      gameState.entities.pulses.push({
        x: hit.x,
        y: hit.y,
        radius: 10,
        maxRadius: 72,
        color: "#4ade80",
        alpha: 1
      });
      ui.statusMessage.textContent = `Unlocked ${hit.element} Lock (${hit.zoneName})! ${hit.label} +100 pts`;

      if (gameState.entities.anomalies.every((a) => a.found)) {
        gameState.status = "won";
        SFX.victory();
        const heading = ui.winBanner.querySelector("h2");
        if (heading) heading.textContent = "All Elemental Locks Unlocked!";
        const accuracy = gameState.attempts > 0
          ? Math.round(((gameState.attempts - gameState.mistakes) / gameState.attempts) * 100)
          : 100;
        ui.finalScore.textContent = gameState.score;
        if (ui.completionStats) {
          ui.completionStats.textContent = `Accuracy: ${accuracy}% • Attempts: ${gameState.attempts}`;
        }
        ui.winBanner.classList.remove("hidden");
      }
    } else if (gameState.mode === "visible") {
      ui.statusMessage.textContent = "Nothing hidden shows in Visible light. Try UV (2), Infrared (3), or X-Ray (4).";
    } else {
      ui.statusMessage.textContent = `No unscanned ${MODES[gameState.mode].label} clue in range.`;
    }
  }

  function rotatePrismUnit(unit, delta = 30) {
    if (!unit || unit.found) return;
    unit.prismAngle = (unit.prismAngle + delta + 360) % 360;
    const match = angleToMatch(unit);
    const aligned = match >= 90;
    if (aligned) {
      markGuideStep("align");
      SFX.match();
    } else {
      SFX.tick();
    }
    ui.statusMessage.textContent = aligned
      ? `${unit.zoneName} dispersion matched (${match}%)! Switch to ${MODES[unit.mode].label} and press E / click to solve.`
      : `Rotated ${unit.zoneName} prism to ${unit.prismAngle}° (Color Match: ${match}%).`;
    gameState.entities.pulses.push({
      x: unit.unitX,
      y: unit.unitY - 20,
      radius: 8,
      maxRadius: 34,
      color: aligned ? "#4ade80" : angleToColor(unit.prismAngle),
      alpha: 0.9
    });
  }

  function updatePlayer(dt) {
    const p = gameState.player;
    const { keys } = gameState.input;
    const prevY = p.y;

    const moveLeft = keys["ArrowLeft"] || keys["a"] || keys["A"];
    const moveRight = keys["ArrowRight"] || keys["d"] || keys["D"];
    const moveUp = keys["ArrowUp"] || keys["w"] || keys["W"];
    const moveDown = keys["ArrowDown"] || keys["s"] || keys["S"];
    const jumpPressed = keys[" "];

    p.vx = 0;
    if (moveLeft) {
      p.vx = -PLAYER_SPEED;
      p.facing = -1;
    }
    if (moveRight) {
      p.vx = PLAYER_SPEED;
      p.facing = 1;
    }

    // Ladder detection
    const ladder = LADDERS.find(
      (l) => Math.abs(p.x - l.x) < 18 && p.y >= l.yTop - 6 && p.y <= l.yBottom + 6
    );

    if (ladder && (moveUp || moveDown)) {
      p.onLadder = true;
      p.vy = 0;
      p.onGround = false;
    } else if (!ladder) {
      p.onLadder = false;
    }

    if (p.onLadder) {
      if (moveUp) p.y -= CLIMB_SPEED * dt;
      if (moveDown) p.y += CLIMB_SPEED * dt;
      if (ladder) {
        p.y = Math.max(ladder.yTop, Math.min(ladder.yBottom, p.y));
        if (p.y === ladder.yTop && !moveDown) p.onGround = true;
      }
      p.animState = "climb";
    } else {
      // Jumping
      if ((jumpPressed || moveUp) && p.onGround) {
        p.vy = JUMP_VELOCITY;
        p.onGround = false;
      }

      // Gravity
      p.vy += GRAVITY * dt;
      p.y += p.vy * dt;

      // One-way platform collisions
      p.onGround = false;
      if (p.vy >= 0) {
        for (const plat of PLATFORMS) {
          const withinX = p.x >= plat.x + 4 && p.x <= plat.x + plat.w - 4;
          const crossedTop = prevY <= plat.y + 4 && p.y >= plat.y;
          if (withinX && crossedTop) {
            p.y = plat.y;
            p.vy = 0;
            p.onGround = true;
            break;
          }
        }
      }

      p.animState = !p.onGround ? "jump" : p.vx !== 0 ? "walk" : "idle";
    }

    // Horizontal movement & scaffold wall boundaries
    p.x += p.vx * dt;
    p.x = Math.max(60, Math.min(WIDTH - 60, p.x));

    // Safety floor bound (bottom gallery deck)
    if (p.y > 412) {
      p.y = 412;
      p.vy = 0;
      p.onGround = true;
    }

    p.animPhase += dt;

    // Keep lens near player until user moves mouse
    if (!gameState.input.pointerActive) {
      gameState.lens.targetX = p.x;
      gameState.lens.targetY = p.y - 44;
    }
  }

  function update(dt) {
    gameState.elapsedTime += dt;
    updatePlayer(dt);

    // Smooth spectroscope lens tracking
    const follow = 1 - Math.exp(-14 * dt);
    gameState.lens.x += (gameState.lens.targetX - gameState.lens.x) * follow;
    gameState.lens.y += (gameState.lens.targetY - gameState.lens.y) * follow;

    // Drift dust motes
    for (const m of gameState.entities.dustMotes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.x > WIDTH) m.x = 0;
      if (m.y < 0) m.y = HEIGHT;
    }

    // Drying lime plaster countdown (Ebb = normal 1.0x, Flood = humid 0.85x drying vs. prism drift tradeoff)
    if (gameState.status === "playing") {
      const dryRate = gameState.tide.phase === "flood" ? 0.85 : 1.0;
      gameState.plasterTimer = Math.max(0, gameState.plasterTimer - dt * dryRate);
      const secs = Math.ceil(gameState.plasterTimer);
      if (ui.plasterLabel) {
        ui.plasterLabel.textContent = `${secs}s`;
        const ratio = gameState.plasterTimer / gameState.plasterMax;
        ui.plasterLabel.style.color = ratio > 0.5 ? "#86efac" : ratio > 0.25 ? "#facc15" : "#f87171";
        if (ui.pressureFill) {
          ui.pressureFill.style.width = `${Math.round((1 - ratio) * 100)}%`;
        }
      }
      if (gameState.plasterTimer <= 0) {
        gameState.status = "lost";
        SFX.fail();
        const heading = ui.winBanner.querySelector("h2");
        if (heading) heading.textContent = "Lime Plaster Dried!";
        ui.finalScore.textContent = gameState.score;
        if (ui.completionStats) {
          const solved = gameState.entities.anomalies.filter((a) => a.found).length;
          ui.completionStats.textContent = `Solved ${solved} / ${gameState.entities.anomalies.length} locks before the plaster set.`;
        }
        ui.winBanner.classList.remove("hidden");
      }
    }

    // Alternate Ebb / Flood tide currents
    const tide = gameState.tide;
    tide.timer += dt;
    if (tide.timer >= tide.cycleDuration) {
      tide.timer = 0;
      tide.phase = tide.phase === "ebb" ? "flood" : "ebb";
      if (ui.tideLabel) {
        ui.tideLabel.textContent = tide.phase === "flood" ? "Flood (Surge)" : "Ebb (Calm)";
        ui.tideLabel.style.color = tide.phase === "flood" ? "#7dd3fc" : "#86efac";
      }
    }

    // Flood tide gently drifts the active unlocked prism angle in Level 2 (or slightly in Level 1)
    if (tide.phase === "flood" && gameState.status === "playing") {
      tide.driftAccum += dt;
      const interval = gameState.level === 2 ? 1.1 : 2.2;
      if (tide.driftAccum >= interval) {
        tide.driftAccum = 0;
        const active = getActiveUnit();
        if (active && !active.found) {
          active.prismAngle = (active.prismAngle + 5) % 360;
        }
      }
    } else {
      tide.driftAccum = 0;
    }

    // Update error flash timers on elemental locks
    let refreshLocks = false;
    for (const a of gameState.entities.anomalies) {
      if (a.errorTimer > 0) {
        a.errorTimer = Math.max(0, a.errorTimer - dt);
        if (a.errorTimer === 0) refreshLocks = true;
      }
    }
    if (refreshLocks) renderLocksBar();

    // Animate scan pulses
    const { pulses } = gameState.entities;
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i];
      p.radius += 195 * dt;
      p.alpha -= 1.8 * dt;
      if (p.alpha <= 0 || p.radius >= p.maxRadius) {
        pulses.splice(i, 1);
      }
    }
  }

  // =========================================================================
  // 5. Smooth requestAnimationFrame Game Loop
  // =========================================================================
  function gameLoop(timestamp) {
    if (!gameState.lastTimestamp) {
      gameState.lastTimestamp = timestamp;
    }
    const dt = Math.min((timestamp - gameState.lastTimestamp) / 1000, 0.05);
    gameState.lastTimestamp = timestamp;

    update(dt);
    Renderer.render(gameState);
    requestAnimationFrame(gameLoop);
  }

  // =========================================================================
  // 6. Input Listeners & Boot
  // =========================================================================
  function updatePointer(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    gameState.lens.targetX = ((clientX - rect.left) / rect.width) * WIDTH;
    gameState.lens.targetY = ((clientY - rect.top) / rect.height) * HEIGHT;
    gameState.input.pointerActive = true;
  }

  canvas.addEventListener("mousemove", (e) => updatePointer(e.clientX, e.clientY));
  canvas.addEventListener("mouseleave", () => {
    gameState.input.pointerActive = false;
  });
  canvas.addEventListener("click", (e) => {
    updatePointer(e.clientX, e.clientY);
    // Exact circle hit-test on brass prism spectroscope units
    const unit = gameState.entities.anomalies.find(
      (a) => !a.found && pointInCircle(gameState.lens.targetX, gameState.lens.targetY, a.unitX, a.unitY - 16, 26)
    );
    if (unit) {
      gameState.selectedZoneId = unit.zoneId;
      markGuideStep("select");
      rotatePrismUnit(unit);
      renderLocksBar();
    } else {
      scanAt(gameState.lens.x, gameState.lens.y);
    }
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
      scanAt(gameState.lens.x, gameState.lens.y);
    }
  });

  ui.modeButtons.forEach((btn) => {
    btn.addEventListener("click", () => setMode(btn.dataset.mode));
  });

  ui.resetBtn.addEventListener("click", () => resetGame(gameState.level));
  ui.playAgainBtn.addEventListener("click", () => resetGame(gameState.level));
  if (ui.nextLevelBtn) ui.nextLevelBtn.addEventListener("click", () => resetGame(2));
  if (ui.level1Btn) ui.level1Btn.addEventListener("click", () => resetGame(1));
  if (ui.level2Btn) ui.level2Btn.addEventListener("click", () => resetGame(2));

  ui.prismSlider.addEventListener("input", (e) => {
    const target = getActiveUnit();
    if (!target) return;
    target.prismAngle = Number(e.target.value);
    const match = angleToMatch(target);
    ui.statusMessage.textContent = match >= 90
      ? `${target.zoneName} prism color matched (${match}%)! Switch to ${MODES[target.mode].label} and press E / click to solve.`
      : `Adjusting ${target.zoneName} prism: ${target.prismAngle}° (Color Match: ${match}%).`;
  });

  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const target = getActiveUnit();
    if (!target) return;
    rotatePrismUnit(target, e.deltaY < 0 ? 5 : -5);
  }, { passive: false });

  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) {
      e.preventDefault();
    }
    gameState.input.keys[e.key] = true;
    if (e.key === "1") setMode("visible");
    if (e.key === "2") setMode("uv");
    if (e.key === "3") setMode("ir");
    if (e.key === "4") setMode("xray");
    if (e.key === "Tab") {
      e.preventDefault();
      cycleSelectedUnit();
    }
    if (e.key === "e" || e.key === "E" || e.key === "Enter") {
      const unit = getActiveUnit();
      if (unit && gameState.selectedZoneId === unit.zoneId) {
        scanAt(unit.x, unit.y);
      } else {
        scanAt(gameState.player.x, gameState.player.y - 36);
      }
    }
    if (e.key === "r" || e.key === "R") {
      rotatePrismUnit(getActiveUnit(), e.shiftKey ? -30 : 30);
    }
    if (e.key === "q" || e.key === "Q" || e.key === "[") {
      rotatePrismUnit(getActiveUnit(), -5);
    }
    if (e.key === "]") {
      rotatePrismUnit(getActiveUnit(), 5);
    }
  });

  window.addEventListener("keyup", (e) => {
    gameState.input.keys[e.key] = false;
  });

  window.addEventListener("resize", configureCanvas);

  configureCanvas();
  resetGame();
  requestAnimationFrame(gameLoop);
})();
