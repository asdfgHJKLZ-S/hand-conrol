export function createLaserDeflectMode() {
  let canvas = null;
  let ctx2d = null;
  let viewW = 1280;
  let viewH = 720;

  let orbs = [];
  let sparks = [];
  let spawnTimer = 0.6;
  let score = 0;
  let deflected = 0;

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

  function spawnOrb() {
    const fromLeft = Math.random() < 0.5;
    const targetX = viewW / 2;
    const targetY = viewH * 0.36;
    const x = fromLeft ? -30 : viewW + 30;
    const y = viewH * (0.12 + Math.random() * 0.42);
    const dx = targetX - x;
    const dy = targetY - y;
    const len = Math.hypot(dx, dy) || 1;
    const speed = 260 + Math.random() * 140;
    orbs.push({
      x,
      y,
      vx: (dx / len) * speed,
      vy: (dy / len) * speed,
      r: 22,
      color: Math.random() < 0.5 ? "#fb7185" : "#e879f9",
      reflected: false,
    });
  }

  return {
    id: "laserDeflect",
    name: "صد الليزر",
    icon: "🛡️",
    hint: "افتح كفك (open_palm) لصد الكرات المضيئة كدرع • أو اصدمها بإصبعك لتعكسها!",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);
      orbs = [];
      sparks = [];
      score = 0;
      deflected = 0;
    },

    deactivate() {
      canvas = null;
      ctx2d = null;
    },

    onResize(width, height) {
      resizeCanvas(width, height);
    },

    onFrame(state) {
      if (!ctx2d) return;
      const { hands, dt, timestamp } = state;
      const step = Math.min(dt || 0.016, 0.045);

      ctx2d.clearRect(0, 0, viewW, viewH);

      spawnTimer -= step;
      if (spawnTimer <= 0) {
        spawnOrb();
        spawnTimer = 0.72 + Math.random() * 0.55;
      }

      // Draw energy shields / saber palms
      for (const h of hands) {
        const shieldR = h.openPalm ? 76 : 42;
        ctx2d.save();
        ctx2d.strokeStyle = h.openPalm ? "#22d3ee" : "#a855f7";
        ctx2d.shadowColor = ctx2d.strokeStyle;
        ctx2d.shadowBlur = 22;
        ctx2d.lineWidth = 4;
        ctx2d.beginPath();
        ctx2d.arc(h.center.x, h.center.y, shieldR + Math.sin(timestamp * 0.01) * 4, 0, Math.PI * 2);
        ctx2d.stroke();
        ctx2d.restore();
      }

      // Orbs update & collision
      for (let i = orbs.length - 1; i >= 0; i--) {
        const o = orbs[i];
        o.x += o.vx * step;
        o.y += o.vy * step;

        if (!o.reflected) {
          for (const h of hands) {
            const shieldR = h.openPalm ? 76 : 44;
            if (Math.hypot(o.x - h.center.x, o.y - h.center.y) < shieldR + o.r) {
              o.reflected = true;
              o.vx = -o.vx * 1.65;
              o.vy = -o.vy * 1.35 + (Math.random() - 0.5) * 140;
              o.color = "#4ade80";
              score += 50;
              deflected += 1;
              for (let s = 0; s < 14; s++) {
                const a = Math.random() * Math.PI * 2;
                const sp = 100 + Math.random() * 240;
                sparks.push({ x: o.x, y: o.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, maxLife: 0.4 });
              }
              break;
            }
          }
        }

        if (o.x < -80 || o.x > viewW + 80 || o.y < -80 || o.y > viewH + 80) {
          orbs.splice(i, 1);
          continue;
        }

        ctx2d.save();
        ctx2d.fillStyle = o.color;
        ctx2d.shadowColor = o.color;
        ctx2d.shadowBlur = 22;
        ctx2d.beginPath();
        ctx2d.arc(o.x, o.y, o.r, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.fillStyle = "#ffffff";
        ctx2d.beginPath();
        ctx2d.arc(o.x, o.y, o.r * 0.42, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.restore();
      }

      // Sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life += step;
        if (s.life >= s.maxLife) { sparks.splice(i, 1); continue; }
        s.x += s.vx * step;
        s.y += s.vy * step;
        ctx2d.save();
        ctx2d.globalAlpha = 1 - s.life / s.maxLife;
        ctx2d.fillStyle = "#4ade80";
        ctx2d.beginPath();
        ctx2d.arc(s.x, s.y, 4, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.restore();
      }

      // Score HUD
      ctx2d.save();
      ctx2d.fillStyle = "rgba(8, 13, 26, 0.78)";
      ctx2d.strokeStyle = "rgba(34, 211, 238, 0.6)";
      ctx2d.lineWidth = 1.8;
      ctx2d.beginPath();
      ctx2d.roundRect(viewW / 2 - 145, 76, 290, 44, 14);
      ctx2d.fill();
      ctx2d.stroke();
      ctx2d.fillStyle = "#f8fafc";
      ctx2d.font = '700 15px "Cairo", sans-serif';
      ctx2d.textAlign = "center";
      ctx2d.textBaseline = "middle";
      ctx2d.fillText(`صد: ${deflected}  •  النقاط: ${score}`, viewW / 2, 99);
      ctx2d.restore();
    },
  };
}
