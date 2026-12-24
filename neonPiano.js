const KEYS = [
  { note: "C4", freq: 261.63, color: "#fb7185" },
  { note: "D4", freq: 293.66, color: "#fb923c" },
  { note: "E4", freq: 329.63, color: "#facc15" },
  { note: "F4", freq: 349.23, color: "#4ade80" },
  { note: "G4", freq: 392.0, color: "#22d3ee" },
  { note: "A4", freq: 440.0, color: "#60a5fa" },
  { note: "B4", freq: 493.88, color: "#a855f7" },
  { note: "C5", freq: 523.25, color: "#e879f9" },
];

export function createNeonPianoMode() {
  let canvas = null;
  let ctx2d = null;
  let viewW = 1280;
  let viewH = 720;

  let audioCtx = null;
  let keyActive = new Array(KEYS.length).fill(0); // glow decay 0..1
  let prevTouching = new Set();
  let sparkles = [];

  function playNote(freq) {
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
      }
      if (!audioCtx) return;
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const osc2 = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      osc2.type = "sine";
      osc.frequency.value = freq;
      osc2.frequency.value = freq * 2;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      osc.connect(gain);
      osc2.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc2.start(now);
      osc.stop(now + 0.75);
      osc2.stop(now + 0.75);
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

  return {
    id: "neonPiano",
    name: "بيانو هوائي",
    icon: "🎹",
    hint: "المس المفاتيح العائمة بأطراف أصابعك في الهواء لعزف الألحان",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);
      keyActive.fill(0);
      prevTouching.clear();
      sparkles = [];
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
      const step = Math.min(dt || 0.016, 0.05);

      ctx2d.clearRect(0, 0, viewW, viewH);

      // Placed comfortably in UPPER-MIDDLE of screen so tilted cameras reach easily!
      const deckW = Math.min(820, viewW - 64);
      const deckH = 155;
      const startX = (viewW - deckW) / 2;
      const startY = Math.round(viewH * 0.24);
      const keyW = deckW / KEYS.length;

      const nowTouching = new Set();
      for (const h of hands) {
        // Track index (8), middle (12), ring (16) fingertips
        for (const tipIdx of [8, 12, 16]) {
          const p = h.landmarks[tipIdx];
          if (p.x >= startX && p.x <= startX + deckW && p.y >= startY && p.y <= startY + deckH) {
            const idx = Math.min(KEYS.length - 1, Math.max(0, Math.floor((p.x - startX) / keyW)));
            const hitKey = `${h.handedness}_${tipIdx}_${idx}`;
            nowTouching.add(hitKey);
            if (!prevTouching.has(hitKey)) {
              playNote(KEYS[idx].freq);
              keyActive[idx] = 1.0;
              for (let i = 0; i < 8; i++) {
                sparkles.push({
                  x: p.x,
                  y: p.y,
                  vx: (Math.random() - 0.5) * 140,
                  vy: -80 - Math.random() * 140,
                  color: KEYS[idx].color,
                  life: 0,
                  maxLife: 0.55,
                });
              }
            }
          }
        }
      }
      prevTouching = nowTouching;

      // Draw glowing floating piano keys
      KEYS.forEach((k, i) => {
        keyActive[i] = Math.max(0, keyActive[i] - step * 2.4);
        const x = startX + i * keyW + 5;
        const w = keyW - 10;
        const glow = keyActive[i];

        ctx2d.save();
        ctx2d.fillStyle = glow > 0.05 ? k.color : "rgba(10, 15, 28, 0.58)";
        ctx2d.globalAlpha = glow > 0.05 ? 0.85 : 1;
        ctx2d.strokeStyle = k.color;
        ctx2d.shadowColor = k.color;
        ctx2d.shadowBlur = glow * 26 + 4;
        ctx2d.lineWidth = 2.2;
        ctx2d.beginPath();
        ctx2d.roundRect(x, startY + glow * 8, w, deckH, 16);
        ctx2d.fill();
        ctx2d.stroke();

        ctx2d.shadowBlur = 0;
        ctx2d.fillStyle = "#ffffff";
        ctx2d.font = '700 18px "JetBrains Mono", monospace';
        ctx2d.textAlign = "center";
        ctx2d.fillText(k.note, x + w / 2, startY + deckH - 22 + glow * 8);
        ctx2d.restore();
      });

      // Sparkles rising off played keys
      for (let i = sparkles.length - 1; i >= 0; i--) {
        const s = sparkles[i];
        s.life += step;
        if (s.life >= s.maxLife) {
          sparkles.splice(i, 1);
          continue;
        }
        s.x += s.vx * step;
        s.y += s.vy * step;
        ctx2d.save();
        ctx2d.globalAlpha = 1 - s.life / s.maxLife;
        ctx2d.fillStyle = s.color;
        ctx2d.beginPath();
        ctx2d.arc(s.x, s.y, 5, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.restore();
      }
    },
  };
}
