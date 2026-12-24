const BALLOON_COLORS = [
  { fill: "#fb7185", glow: "#f43f5e", pts: 10 },
  { fill: "#22d3ee", glow: "#06b6d4", pts: 10 },
  { fill: "#a855f7", glow: "#9333ea", pts: 15 },
  { fill: "#4ade80", glow: "#16a34a", pts: 15 },
  { fill: "#facc15", glow: "#eab308", pts: 30, gold: true },
];

export function createBalloonPopMode() {
  let canvas = null;
  let ctx2d = null;
  let viewW = 1280;
  let viewH = 720;

  let balloons = [];
  let pops = [];
  let spawnTimer = 0.3;
  let score = 0;
  let poppedCount = 0;
  let audioCtx = null;

  function playPopSound(isGold = false) {
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
      }
      if (!audioCtx) return;
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
      const now = audioCtx.currentTime;
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(isGold ? 520 : 280, now);
      o.frequency.exponentialRampToValueAtTime(isGold ? 1200 : 680, now + 0.08);
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      o.connect(g).connect(audioCtx.destination);
      o.start(now);
      o.stop(now + 0.11);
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

  function spawnBalloon() {
    const isGold = Math.random() < 0.18;
    const meta = isGold
      ? BALLOON_COLORS[4]
      : BALLOON_COLORS[Math.floor(Math.random() * 4)];
    const r = isGold ? 30 : 34 + Math.random() * 10;
    balloons.push({
      x: r + 24 + Math.random() * Math.max(80, viewW - (r + 24) * 2),
      y: viewH * 0.78 + r,
      vy: -(95 + Math.random() * 95),
      r,
      swayPhase: Math.random() * Math.PI * 2,
      meta,
    });
  }

  return {
    id: "balloonPop",
    name: "فرقع البالونات",
    icon: "🎈",
    hint: "المس البالونات بأطراف أصابعك لفرقعتها • البالون الذهبي = +30 نقطة",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);
      balloons = [];
      pops = [];
      score = 0;
      poppedCount = 0;

      const resetBtn = document.createElement("button");
      resetBtn.type = "button";
      resetBtn.className = "hud-btn active";
      resetBtn.textContent = "تصفير النقاط";
      resetBtn.addEventListener("click", () => {
        score = 0;
        poppedCount = 0;
        balloons = [];
      });
      ctx.extras.appendChild(resetBtn);
    },

    deactivate() {
      canvas = null;
      ctx2d = null;
      if (audioCtx) {
        audioCtx.close().catch(() => {});
        audioCtx = null;
      }
    },

    onResize(width, height) {
      resizeCanvas(width, height);
    },

    onFrame(state) {
      if (!ctx2d) return;
      const { hands, dt, timestamp } = state;
      const step = Math.min(dt || 0.016, 0.05);

      ctx2d.clearRect(0, 0, viewW, viewH);

      spawnTimer -= step;
      if (spawnTimer <= 0 && balloons.length < 14) {
        spawnBalloon();
        spawnTimer = 0.55 + Math.random() * 0.45;
      }

      for (let i = balloons.length - 1; i >= 0; i--) {
        const b = balloons[i];
        b.y += b.vy * step;
        const bx = b.x + Math.sin(timestamp * 0.0025 + b.swayPhase) * 18;

        let popped = false;
        for (const h of hands) {
          for (const tipIdx of [8, 12, 4]) {
            const p = h.landmarks[tipIdx];
            if (Math.hypot(p.x - bx, p.y - b.y) < b.r + 22) {
              popped = true;
              break;
            }
          }
          if (popped) break;
        }

        if (popped) {
          score += b.meta.pts;
          poppedCount += 1;
          playPopSound(b.meta.gold);
          for (let k = 0; k < 14; k++) {
            const a = (Math.PI * 2 * k) / 14;
            const sp = 110 + Math.random() * 190;
            pops.push({
              x: bx, y: b.y,
              vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
              color: b.meta.fill, life: 0, maxLife: 0.45,
            });
          }
          balloons.splice(i, 1);
          continue;
        }

        if (b.y < -b.r - 40) {
          balloons.splice(i, 1);
          continue;
        }

        // Draw shiny balloon
        ctx2d.save();
        ctx2d.strokeStyle = "rgba(255,255,255,0.45)";
        ctx2d.lineWidth = 1.6;
        ctx2d.beginPath();
        ctx2d.moveTo(bx, b.y + b.r * 1.12);
        ctx2d.quadraticCurveTo(bx - 6, b.y + b.r + 22, bx + 2, b.y + b.r + 42);
        ctx2d.stroke();

        ctx2d.fillStyle = b.meta.fill;
        ctx2d.shadowColor = b.meta.glow;
        ctx2d.shadowBlur = 18;
        ctx2d.beginPath();
        ctx2d.ellipse(bx, b.y, b.r * 0.92, b.r * 1.12, 0, 0, Math.PI * 2);
        ctx2d.fill();

        // Specular shine highlight
        ctx2d.shadowBlur = 0;
        ctx2d.fillStyle = "rgba(255,255,255,0.42)";
        ctx2d.beginPath();
        ctx2d.ellipse(bx - b.r * 0.32, b.y - b.r * 0.35, b.r * 0.2, b.r * 0.36, -0.45, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.restore();
      }

      // Pop bursts
      for (let i = pops.length - 1; i >= 0; i--) {
        const p = pops[i];
        p.life += step;
        if (p.life >= p.maxLife) { pops.splice(i, 1); continue; }
        p.x += p.vx * step;
        p.y += p.vy * step;
        ctx2d.save();
        ctx2d.globalAlpha = 1 - p.life / p.maxLife;
        ctx2d.fillStyle = p.color;
        ctx2d.beginPath();
        ctx2d.arc(p.x, p.y, 5, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.restore();
      }

      // Score pill
      ctx2d.save();
      ctx2d.fillStyle = "rgba(8, 13, 26, 0.78)";
      ctx2d.strokeStyle = "rgba(250, 204, 21, 0.6)";
      ctx2d.lineWidth = 1.8;
      ctx2d.beginPath();
      ctx2d.roundRect(viewW / 2 - 140, 74, 280, 44, 14);
      ctx2d.fill();
      ctx2d.stroke();
      ctx2d.fillStyle = "#f8fafc";
      ctx2d.font = '700 15px "Cairo", sans-serif';
      ctx2d.textAlign = "center";
      ctx2d.textBaseline = "middle";
      ctx2d.fillText(`البالونات: ${poppedCount}  •  النقاط: ${score}`, viewW / 2, 97);
      ctx2d.restore();
    },
  };
}
