const FINGER_OPTIONS = [
  { id: "index", label: "السبابة", idx: 8 },
  { id: "middle", label: "الوسطى", idx: 12 },
  { id: "thumb", label: "الإبهام", idx: 4 },
  { id: "pinky", label: "الخنصر", idx: 20 },
  { id: "pinch", label: "قرصة (pinch)", idx: -1 },
];

const HAND_OPTIONS = [
  { id: "Both", label: "أي يد" },
  { id: "Right", label: "اليمنى" },
  { id: "Left", label: "اليسرى" },
];

export function createNeonTubeSynthMode() {
  let canvas = null;
  let ctx2d = null;
  let viewW = 1280;
  let viewH = 720;

  let selectedFinger = FINGER_OPTIONS[0];
  let selectedHand = "Both";
  let strokes = [];
  let activeStrokes = new Map(); // handedness -> stroke array
  let playheadX = 0;
  let playheadSpeed = 280;
  let sparks = [];
  let audioCtx = null;
  let lastTriggerAt = new Map();

  function playNoteForY(y, key) {
    const nowMs = performance.now();
    if (nowMs - (lastTriggerAt.get(key) || 0) < 95) return;
    lastTriggerAt.set(key, nowMs);
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
      }
      if (!audioCtx) return;
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
      const norm = Math.max(0, Math.min(1, 1 - y / viewH));
      const freq = 180 + norm * 760;
      const now = audioCtx.currentTime;
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      o.connect(g).connect(audioCtx.destination);
      o.start(now);
      o.stop(now + 0.18);
    } catch {}
  }

  function resizeCanvas(width, height) {
    viewW = width;
    viewH = height;
    if (!canvas || !ctx2d) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawGlossyTube(pts) {
    if (pts.length < 2) return;
    ctx2d.save();
    ctx2d.lineCap = "round";
    ctx2d.lineJoin = "round";
    ctx2d.strokeStyle = "#84cc16";
    ctx2d.shadowColor = "#a3e635";
    ctx2d.shadowBlur = 22;
    ctx2d.lineWidth = 18;
    ctx2d.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx2d.moveTo(p.x, p.y) : ctx2d.lineTo(p.x, p.y)));
    ctx2d.stroke();

    ctx2d.shadowBlur = 0;
    ctx2d.strokeStyle = "#d9f99d";
    ctx2d.lineWidth = 8;
    ctx2d.stroke();

    ctx2d.strokeStyle = "rgba(255,255,255,0.85)";
    ctx2d.lineWidth = 2.6;
    ctx2d.stroke();
    ctx2d.restore();
  }

  function getDrawPoint(hand) {
    if (selectedFinger.id === "pinch") {
      return hand.pinch.active ? { x: hand.pinch.x, y: hand.pinch.y } : null;
    }
    const isExtended = hand.fingers[selectedFinger.id];
    if (!isExtended) return null;
    const lm = hand.landmarks[selectedFinger.idx];
    return { x: lm.x, y: lm.y };
  }

  return {
    id: "neonTubeSynth",
    name: "سينث الأنابيب",
    icon: "〰️",
    hint: "اختر الإصبع واليد من الأسفل للرسم • خط المسح الوردي يعزف موسيقى كلما لامس الخط!",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);
      strokes = [];
      activeStrokes.clear();
      playheadX = 0;
      sparks = [];

      const row1 = document.createElement("div");
      row1.className = "extras-row";
      const fStrip = document.createElement("div");
      fStrip.className = "control-strip";
      const fLbl = document.createElement("span");
      fLbl.className = "strip-label";
      fLbl.textContent = "إصبع الرسم";
      fStrip.appendChild(fLbl);
      FINGER_OPTIONS.forEach((f) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `mini-btn${f.id === selectedFinger.id ? " active" : ""}`;
        b.textContent = f.label;
        b.addEventListener("click", () => {
          selectedFinger = f;
          activeStrokes.clear();
          fStrip.querySelectorAll(".mini-btn").forEach((el) => el.classList.remove("active"));
          b.classList.add("active");
          ctx.notify(`الرسم بـ: ${f.label}`);
        });
        fStrip.appendChild(b);
      });

      const hStrip = document.createElement("div");
      hStrip.className = "control-strip";
      HAND_OPTIONS.forEach((ho) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `mini-btn${ho.id === selectedHand ? " active" : ""}`;
        b.textContent = ho.label;
        b.addEventListener("click", () => {
          selectedHand = ho.id;
          activeStrokes.clear();
          hStrip.querySelectorAll(".mini-btn").forEach((el) => el.classList.remove("active"));
          b.classList.add("active");
        });
        hStrip.appendChild(b);
      });

      const clearBtn = document.createElement("button");
      clearBtn.type = "button";
      clearBtn.className = "hud-btn active";
      clearBtn.textContent = "مسح الأنابيب";
      clearBtn.addEventListener("click", () => {
        strokes = [];
        activeStrokes.clear();
      });

      row1.append(fStrip, hStrip, clearBtn);
      ctx.extras.appendChild(row1);
    },

    deactivate() {
      if (audioCtx) {
        audioCtx.close().catch(() => {});
        audioCtx = null;
      }
      canvas = null;
      ctx2d = null;
    },

    onResize(width, height) {
      resizeCanvas(width, height);
    },

    onFrame(state) {
      if (!ctx2d) return;
      const { hands, dt } = state;
      const step = Math.min(dt || 0.016, 0.045);

      ctx2d.clearRect(0, 0, viewW, viewH);

      const seen = new Set();
      for (const h of hands) {
        if (selectedHand !== "Both" && h.handedness !== selectedHand) continue;
        const pt = getDrawPoint(h);
        if (!pt) continue;

        seen.add(h.handedness);
        let st = activeStrokes.get(h.handedness);
        if (!st) {
          st = [pt];
          activeStrokes.set(h.handedness, st);
          strokes.push(st);
        } else {
          const last = st[st.length - 1];
          if (Math.hypot(pt.x - last.x, pt.y - last.y) > 7) {
            st.push(pt);
          }
        }

        // Visual drawing cursor dot on active finger
        ctx2d.save();
        ctx2d.fillStyle = "#d9f99d";
        ctx2d.shadowColor = "#a3e635";
        ctx2d.shadowBlur = 16;
        ctx2d.beginPath();
        ctx2d.arc(pt.x, pt.y, 9, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.restore();
      }
      for (const k of Array.from(activeStrokes.keys())) {
        if (!seen.has(k)) activeStrokes.delete(k);
      }

      strokes.forEach(drawGlossyTube);

      const prevX = playheadX;
      playheadX = (playheadX + playheadSpeed * step) % viewW;

      ctx2d.save();
      ctx2d.strokeStyle = "#e879f9";
      ctx2d.shadowColor = "#e879f9";
      ctx2d.shadowBlur = 18;
      ctx2d.lineWidth = 3.2;
      ctx2d.beginPath();
      ctx2d.moveTo(playheadX, 0);
      ctx2d.lineTo(playheadX, viewH);
      ctx2d.stroke();
      ctx2d.restore();

      strokes.forEach((pts, sIdx) => {
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1];
          const b = pts[i];
          const minX = Math.min(a.x, b.x);
          const maxX = Math.max(a.x, b.x);
          if (playheadX >= minX && playheadX <= maxX && prevX <= playheadX + 20) {
            const t = maxX === minX ? 0 : (playheadX - a.x) / (b.x - a.x);
            const hitY = a.y + (b.y - a.y) * t;
            playNoteForY(hitY, `${sIdx}_${Math.floor(i / 4)}`);
            sparks.push({ x: playheadX, y: hitY, life: 0, maxLife: 0.35 });
          }
        }
      });

      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.life += step;
        if (sp.life >= sp.maxLife) { sparks.splice(i, 1); continue; }
        const a = 1 - sp.life / sp.maxLife;
        ctx2d.save();
        ctx2d.globalAlpha = a;
        ctx2d.fillStyle = "#ffffff";
        ctx2d.shadowColor = "#e879f9";
        ctx2d.shadowBlur = 28;
        ctx2d.beginPath();
        ctx2d.arc(sp.x, sp.y, 12 + (1 - a) * 18, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.restore();
      }
    },
  };
}
