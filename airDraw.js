const NEON_COLORS = [
  { label: "Cyan", hex: "#22d3ee" },
  { label: "Magenta", hex: "#e879f9" },
  { label: "Lime", hex: "#4ade80" },
  { label: "Amber", hex: "#fbbf24" },
  { label: "Rose", hex: "#fb7185" },
];

const BRUSH_TYPES = [
  { id: "neon", label: "نيون متوهج" },
  { id: "normal", label: "عادي" },
  { id: "gradient", label: "متدرج" },
];

/**
 * Lightweight 1D Low-Pass & One Euro Filter for silky-smooth, low-latency finger tracking.
 * High smoothing when the hand is steady; responsive tracking during fast sweeps.
 */
class LowPassFilter {
  constructor(alpha = 1) {
    this.alpha = alpha;
    this.y = null;
  }
  filter(value, alpha = this.alpha) {
    if (this.y === null) {
      this.y = value;
      return value;
    }
    this.y = alpha * value + (1 - alpha) * this.y;
    return this.y;
  }
  reset() {
    this.y = null;
  }
}

class OneEuroFilter {
  constructor({ minCutoff = 1.2, beta = 0.015, dCutoff = 1.0 } = {}) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.xFilter = new LowPassFilter();
    this.dxFilter = new LowPassFilter();
    this.lastTime = null;
  }

  alpha(cutoff, dt) {
    const tau = 1.0 / (2 * Math.PI * cutoff);
    return 1.0 / (1.0 + tau / dt);
  }

  filter(value, timestampMs) {
    if (this.lastTime === null) {
      this.lastTime = timestampMs;
      return this.xFilter.filter(value, 1.0);
    }
    const dt = Math.max((timestampMs - this.lastTime) / 1000, 1 / 120);
    this.lastTime = timestampMs;

    const prevX = this.xFilter.y ?? value;
    const dx = (value - prevX) / dt;
    const edx = this.dxFilter.filter(dx, this.alpha(this.dCutoff, dt));
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    return this.xFilter.filter(value, this.alpha(cutoff, dt));
  }

  reset() {
    this.xFilter.reset();
    this.dxFilter.reset();
    this.lastTime = null;
  }
}

function createPointFilter() {
  return {
    fx: new OneEuroFilter({ minCutoff: 1.1, beta: 0.018, dCutoff: 1.0 }),
    fy: new OneEuroFilter({ minCutoff: 1.1, beta: 0.018, dCutoff: 1.0 }),
    filter(x, y, t) {
      return { x: this.fx.filter(x, t), y: this.fy.filter(y, t) };
    },
    reset() {
      this.fx.reset();
      this.fy.reset();
    },
  };
}

export function createAirDrawMode() {
  let canvas = null;
  let ctx2d = null;
  let activeColor = NEON_COLORS[0].hex;
  let brushType = "neon";
  let brushSize = 7;

  // Per-hand smooth stroke state
  const handStates = new Map(); // handedness -> { filter, p0, p1, hueOffset }
  const fistStartTimes = new Map();
  let lastClearTime = 0;

  const FIST_HOLD_MS = 380;
  const CLEAR_COOLDOWN_MS = 900;
  const MAX_JUMP_PX = 420; // Higher tolerance so fast sweeps don't drop segments

  function getHandState(key) {
    if (!handStates.has(key)) {
      handStates.set(key, {
        filter: createPointFilter(),
        p0: null,
        p1: null,
        hue: key === "Left" ? 275 : 188,
      });
    }
    return handStates.get(key);
  }

  function resizeCanvas(width, height) {
    if (!canvas || !ctx2d) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    let snapshot = null;
    if (canvas.width > 0 && canvas.height > 0) {
      snapshot = document.createElement("canvas");
      snapshot.width = canvas.width;
      snapshot.height = canvas.height;
      snapshot.getContext("2d").drawImage(canvas, 0, 0);
    }

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (snapshot) {
      ctx2d.drawImage(snapshot, 0, 0, width, height);
    }
  }

  function clearCanvas(notify, showMsg = true) {
    if (!ctx2d || !canvas) return;
    ctx2d.clearRect(0, 0, window.innerWidth, window.innerHeight);
    handStates.forEach((st) => {
      st.p0 = null;
      st.p1 = null;
      st.filter.reset();
    });
    if (showMsg && notify) {
      notify("تم مسح اللوحة ✨");
    }
  }

  function drawQuadraticSegment(startX, startY, ctrlX, ctrlY, endX, endY, key, st) {
    const strokeColor =
      key === "Left" && activeColor === "#22d3ee" ? "#c084fc" : activeColor;

    ctx2d.save();
    ctx2d.lineCap = "round";
    ctx2d.lineJoin = "round";

    if (brushType === "neon") {
      // Soft outer halo
      ctx2d.strokeStyle = strokeColor;
      ctx2d.shadowColor = strokeColor;
      ctx2d.shadowBlur = brushSize * 2.4;
      ctx2d.lineWidth = brushSize * 1.45;
      ctx2d.beginPath();
      ctx2d.moveTo(startX, startY);
      ctx2d.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
      ctx2d.stroke();

      // Bright crisp core
      ctx2d.shadowBlur = 0;
      ctx2d.strokeStyle = "#ffffff";
      ctx2d.lineWidth = Math.max(1.8, brushSize * 0.36);
      ctx2d.beginPath();
      ctx2d.moveTo(startX, startY);
      ctx2d.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
      ctx2d.stroke();
    } else if (brushType === "normal") {
      ctx2d.strokeStyle = strokeColor;
      ctx2d.lineWidth = brushSize;
      ctx2d.beginPath();
      ctx2d.moveTo(startX, startY);
      ctx2d.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
      ctx2d.stroke();
    } else if (brushType === "gradient") {
      st.hue = (st.hue + 4.5) % 360;
      const gradColor = `hsl(${st.hue}, 96%, 62%)`;
      const nextColor = `hsl(${(st.hue + 28) % 360}, 98%, 68%)`;
      const grad = ctx2d.createLinearGradient(startX, startY, endX, endY);
      grad.addColorStop(0, gradColor);
      grad.addColorStop(1, nextColor);

      ctx2d.strokeStyle = grad;
      ctx2d.shadowColor = gradColor;
      ctx2d.shadowBlur = brushSize * 1.3;
      ctx2d.lineWidth = brushSize * 1.25;
      ctx2d.beginPath();
      ctx2d.moveTo(startX, startY);
      ctx2d.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
      ctx2d.stroke();
    }

    ctx2d.restore();
  }

  function buildExtras(ctx) {
    // Row 1: Brush type + thickness slider
    const row1 = document.createElement("div");
    row1.className = "extras-row";

    const brushStrip = document.createElement("div");
    brushStrip.className = "control-strip";
    const brushLabel = document.createElement("span");
    brushLabel.className = "strip-label";
    brushLabel.textContent = "الفرشاة";
    brushStrip.appendChild(brushLabel);

    for (const b of BRUSH_TYPES) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `mini-btn${b.id === brushType ? " active" : ""}`;
      btn.textContent = b.label;
      btn.addEventListener("click", () => {
        brushType = b.id;
        brushStrip.querySelectorAll(".mini-btn").forEach((el) => el.classList.remove("active"));
        btn.classList.add("active");
      });
      brushStrip.appendChild(btn);
    }

    const sizeStrip = document.createElement("div");
    sizeStrip.className = "control-strip";
    const sizeLabel = document.createElement("span");
    sizeLabel.className = "strip-label";
    sizeLabel.textContent = "السُمك";
    const slider = document.createElement("input");
    slider.type = "range";
    slider.className = "thickness-slider";
    slider.min = "2";
    slider.max = "24";
    slider.value = String(brushSize);
    const sizeValue = document.createElement("span");
    sizeValue.className = "thickness-value mono";
    sizeValue.textContent = String(brushSize);
    slider.addEventListener("input", () => {
      brushSize = Number(slider.value);
      sizeValue.textContent = String(brushSize);
    });
    sizeStrip.append(sizeLabel, slider, sizeValue);

    row1.append(brushStrip, sizeStrip);

    // Row 2: Neon color swatches + Clear button
    const row2 = document.createElement("div");
    row2.className = "extras-row";

    const bar = document.createElement("div");
    bar.className = "color-swatch-bar";
    for (const c of NEON_COLORS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `swatch-btn${c.hex === activeColor ? " active" : ""}`;
      btn.style.background = c.hex;
      btn.style.boxShadow = `0 0 10px ${c.hex}`;
      btn.title = c.label;
      btn.addEventListener("click", () => {
        activeColor = c.hex;
        bar.querySelectorAll(".swatch-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
      });
      bar.appendChild(btn);
    }

    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "hud-btn";
    clearBtn.textContent = "مسح";
    clearBtn.addEventListener("click", () => clearCanvas(ctx.notify, true));

    row2.append(bar, clearBtn);
    ctx.extras.append(row1, row2);
  }

  return {
    id: "airDraw",
    name: "رسم هوائي",
    icon: "✨",
    hint: "إشارة بالسبابة (pointing) لرسم خطوط ناعمة • قبضة يد (fist) لمسح الشاشة",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);
      handStates.clear();
      fistStartTimes.clear();
      buildExtras(ctx);
    },

    deactivate() {
      canvas = null;
      ctx2d = null;
      handStates.clear();
      fistStartTimes.clear();
    },

    onResize(width, height) {
      resizeCanvas(width, height);
    },

    onFrame(state, ctx) {
      if (!ctx2d) return;
      const { hands, timestamp } = state;
      const activePointers = new Set();
      const activeFists = new Set();

      for (const hand of hands) {
        const key = hand.handedness;

        if (hand.pointing.active) {
          activePointers.add(key);
          const st = getHandState(key);
          const smooth = st.filter.filter(hand.pointing.x, hand.pointing.y, timestamp);

          if (!st.p0) {
            st.p0 = smooth;
            st.p1 = smooth;
            // Subtle dot on initial point
            ctx2d.save();
            ctx2d.fillStyle = brushType === "gradient" ? `hsl(${st.hue}, 96%, 65%)` : activeColor;
            ctx2d.beginPath();
            ctx2d.arc(smooth.x, smooth.y, Math.max(2, brushSize * 0.48), 0, Math.PI * 2);
            ctx2d.fill();
            ctx2d.restore();
          } else {
            const dist = Math.hypot(smooth.x - st.p1.x, smooth.y - st.p1.y);
            if (dist > 0.8 && dist < MAX_JUMP_PX) {
              const midX = (st.p1.x + smooth.x) / 2;
              const midY = (st.p1.y + smooth.y) / 2;
              const prevMidX = (st.p0.x + st.p1.x) / 2;
              const prevMidY = (st.p0.y + st.p1.y) / 2;

              drawQuadraticSegment(
                prevMidX,
                prevMidY,
                st.p1.x,
                st.p1.y,
                midX,
                midY,
                key,
                st
              );

              st.p0 = st.p1;
              st.p1 = smooth;
            } else if (dist >= MAX_JUMP_PX) {
              // Reset on sudden teleport/re-entry
              st.p0 = smooth;
              st.p1 = smooth;
            }
          }
        }

        if (hand.fist) {
          activeFists.add(key);
          if (!fistStartTimes.has(key)) {
            fistStartTimes.set(key, timestamp);
          } else if (
            timestamp - fistStartTimes.get(key) >= FIST_HOLD_MS &&
            timestamp - lastClearTime >= CLEAR_COOLDOWN_MS
          ) {
            clearCanvas(ctx.notify, true);
            lastClearTime = timestamp;
            fistStartTimes.delete(key);
          }
        }
      }

      // Cleanly end strokes for hands that stopped pointing
      for (const [key, st] of handStates.entries()) {
        if (!activePointers.has(key)) {
          st.p0 = null;
          st.p1 = null;
          st.filter.reset();
        }
      }
      for (const key of Array.from(fistStartTimes.keys())) {
        if (!activeFists.has(key)) {
          fistStartTimes.delete(key);
        }
      }
    },
  };
}
