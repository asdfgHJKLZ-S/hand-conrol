const PALETTES = [
  { id: "galaxy", label: "مجرة", colors: ["#22d3ee", "#a855f7", "#e879f9", "#60a5fa"] },
  { id: "solar", label: "شمسي", colors: ["#fef08a", "#fbbf24", "#fb923c", "#ef4444"] },
  { id: "emerald", label: "زمردي", colors: ["#4ade80", "#34d399", "#2dd4bf", "#a7f3d0"] },
  { id: "cyber", label: "Cyber", colors: ["#f43f5e", "#22d3ee", "#fde047", "#ffffff"] },
];

export function createGravityParticlesMode() {
  let canvas = null;
  let ctx2d = null;
  let viewW = 1280;
  let viewH = 720;

  let activePalette = PALETTES[0];
  let particles = [];
  const COUNT = 320;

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

  function seedParticles() {
    particles = [];
    for (let i = 0; i < COUNT; i++) {
      particles.push({
        x: Math.random() * viewW,
        y: Math.random() * viewH,
        vx: (Math.random() - 0.5) * 60,
        vy: (Math.random() - 0.5) * 60,
        r: 1.8 + Math.random() * 3.4,
        color: activePalette.colors[i % activePalette.colors.length],
      });
    }
  }

  function recolor() {
    particles.forEach((p, i) => {
      p.color = activePalette.colors[i % activePalette.colors.length];
    });
  }

  return {
    id: "gravityParticles",
    name: "جاذبية وجزيئات",
    icon: "🌌",
    hint: "قرصة (pinch) لعمل ثقب أسود يسحب الجزيئات • كف مفتوح (open_palm) لموجة طرد • سبابة لرش النجوم",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);
      seedParticles();

      const strip = document.createElement("div");
      strip.className = "control-strip";
      for (const pal of PALETTES) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `mini-btn${pal.id === activePalette.id ? " active" : ""}`;
        btn.textContent = pal.label;
        btn.addEventListener("click", () => {
          activePalette = pal;
          recolor();
          strip.querySelectorAll(".mini-btn").forEach((el) => el.classList.remove("active"));
          btn.classList.add("active");
        });
        strip.appendChild(btn);
      }

      const resetBtn = document.createElement("button");
      resetBtn.type = "button";
      resetBtn.className = "hud-btn";
      resetBtn.textContent = "نثر عشوائي";
      resetBtn.addEventListener("click", seedParticles);

      ctx.extras.append(strip, resetBtn);
    },

    deactivate() {
      canvas = null;
      ctx2d = null;
      particles = [];
    },

    onResize(width, height) {
      resizeCanvas(width, height);
    },

    onFrame(state) {
      if (!ctx2d) return;
      const { hands, dt, timestamp } = state;
      const step = Math.min(dt || 0.016, 0.04);

      ctx2d.clearRect(0, 0, viewW, viewH);

      // Draw hand wells / force fields
      for (const h of hands) {
        if (h.pinch.active) {
          ctx2d.save();
          ctx2d.strokeStyle = "#a855f7";
          ctx2d.shadowColor = "#a855f7";
          ctx2d.shadowBlur = 24;
          ctx2d.lineWidth = 3;
          ctx2d.beginPath();
          ctx2d.arc(h.pinch.x, h.pinch.y, 26 + Math.sin(timestamp * 0.01) * 5, 0, Math.PI * 2);
          ctx2d.stroke();
          ctx2d.restore();
        } else if (h.openPalm) {
          ctx2d.save();
          ctx2d.strokeStyle = "#22d3ee";
          ctx2d.shadowColor = "#22d3ee";
          ctx2d.shadowBlur = 24;
          ctx2d.lineWidth = 3;
          ctx2d.beginPath();
          ctx2d.arc(h.center.x, h.center.y, 58 + Math.sin(timestamp * 0.012) * 8, 0, Math.PI * 2);
          ctx2d.stroke();
          ctx2d.restore();
        } else if (h.pointing.active) {
          // Spawn stardust gently at fingertip
          const p = particles[Math.floor(Math.random() * particles.length)];
          p.x = h.pointing.x + (Math.random() - 0.5) * 18;
          p.y = h.pointing.y + (Math.random() - 0.5) * 18;
          p.vx = h.velocity.vx * 0.25 + (Math.random() - 0.5) * 90;
          p.vy = h.velocity.vy * 0.25 + (Math.random() - 0.5) * 90;
        }
      }

      // Physics step for all particles
      for (const p of particles) {
        for (const h of hands) {
          if (h.pinch.active) {
            const dx = h.pinch.x - p.x;
            const dy = h.pinch.y - p.y;
            const d2 = Math.max(900, dx * dx + dy * dy);
            const d = Math.sqrt(d2);
            const pull = 360000 / d2;
            // Slight swirl orbit component
            p.vx += ((dx / d) * pull - (dy / d) * 45) * step;
            p.vy += ((dy / d) * pull + (dx / d) * 45) * step;
          } else if (h.openPalm) {
            const dx = p.x - h.center.x;
            const dy = p.y - h.center.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < 320 * 320 && d2 > 1) {
              const d = Math.sqrt(d2);
              const push = (1 - d / 320) * 1400;
              p.vx += (dx / d) * push * step;
              p.vy += (dy / d) * push * step;
            }
          }
        }

        // Gentle drag & wrap-around
        p.vx *= 0.985;
        p.vy *= 0.985;
        p.x += p.vx * step;
        p.y += p.vy * step;

        if (p.x < 0) p.x = viewW;
        if (p.x > viewW) p.x = 0;
        if (p.y < 0) p.y = viewH;
        if (p.y > viewH) p.y = 0;

        ctx2d.fillStyle = p.color;
        ctx2d.beginPath();
        ctx2d.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx2d.fill();
      }
    },
  };
}
