const PARTICLE_STYLES = [
  { id: "neon", label: "نيون", colors: ["#22d3ee", "#e879f9", "#4ade80", "#fde047"] },
  { id: "fire", label: "نار", colors: ["#fef08a", "#fb923c", "#ef4444", "#dc2626"] },
  { id: "ice", label: "ثلج", colors: ["#ffffff", "#bae6fd", "#38bdf8", "#7dd3fc"] },
  { id: "lightning", label: "برق", colors: ["#e0f2fe", "#7dd3fc", "#a855f7", "#fef08a"] },
  { id: "pixels", label: "بكسلات", colors: ["#a3e635", "#22d3ee", "#fb7185", "#fbbf24"] },
  { id: "stars", label: "نجوم", colors: ["#fde047", "#fef08a", "#4ade80", "#ffffff"] },
];

class SoundFX {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }
  ensure() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx?.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }
  shatter() {
    const ctx = this.ensure();
    if (!ctx) return;
    const len = ctx.sampleRate * 0.28;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 1800;
    const gain = ctx.createGain();
    gain.gain.value = 0.25;
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
  }
  laser() {
    const ctx = this.ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(1100, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + 0.16);
    gain.gain.setValueAtTime(0.11, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.19);
  }
  thunder() {
    const ctx = this.ensure();
    if (!ctx) return;
    const len = ctx.sampleRate * 0.55;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.4);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 260;
    const gain = ctx.createGain();
    gain.gain.value = 0.22;
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
  }
  shockwave() {
    const ctx = this.ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(160, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(34, ctx.currentTime + 0.35);
    gain.gain.setValueAtTime(0.28, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.38);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
  }
}

export function createGestureReactionsMode() {
  let canvas = null;
  let ctx2d = null;
  let viewW = 1280;
  let viewH = 720;

  let activeStyle = PARTICLE_STYLES[0];
  const sfx = new SoundFX();

  let particles = [];
  let floatingTexts = [];
  let glassCracks = [];
  let shockwaves = [];
  let lasers = [];
  let cometTrails = new Map();
  let lastTriggers = new Map();
  let prevHandDist = null;
  let shakeMag = 0;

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

  function cooldown(key, now, ms) {
    if (now - (lastTriggers.get(key) || 0) < ms) return false;
    lastTriggers.set(key, now);
    return true;
  }

  function spawnParticles(x, y, count = 24, customColors = null, speed = 260, shapeOverride = null) {
    const colors = customColors || activeStyle.colors;
    const shape = shapeOverride || activeStyle.id;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const mag = speed * (0.35 + Math.random() * 0.85);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * mag,
        vy: Math.sin(a) * mag - (shape === "fire" ? 130 : 40),
        size: 3 + Math.random() * 5.5,
        color: colors[i % colors.length],
        life: 0,
        maxLife: 0.6 + Math.random() * 0.6,
        shape,
      });
    }
  }

  function spawnGlassShatter(x, y) {
    const lines = [];
    const spokes = 11 + Math.floor(Math.random() * 5);
    for (let i = 0; i < spokes; i++) {
      const angle = (Math.PI * 2 * i) / spokes + (Math.random() - 0.5) * 0.35;
      const len = 70 + Math.random() * 140;
      const pts = [{ x, y }];
      let cx = x;
      let cy = y;
      for (let s = 1; s <= 3; s++) {
        cx += Math.cos(angle + (Math.random() - 0.5) * 0.28) * (len / 3);
        cy += Math.sin(angle + (Math.random() - 0.5) * 0.28) * (len / 3);
        pts.push({ x: cx, y: cy });
      }
      lines.push(pts);
    }
    glassCracks.push({ x, y, lines, life: 0, maxLife: 2.2 });
    spawnParticles(x, y, 26, ["#ffffff", "#e0f2fe", "#bae6fd", "#67e8f9"], 360, "pixels");
    shakeMag = 14;
    sfx.shatter();
  }

  function drawMagicShield(x, y, radius, time) {
    ctx2d.save();
    ctx2d.translate(x, y);
    const rot = time * 0.0024;
    ctx2d.shadowColor = "#fb923c";
    ctx2d.shadowBlur = 22;

    ctx2d.save();
    ctx2d.rotate(rot);
    ctx2d.strokeStyle = "#fb923c";
    ctx2d.lineWidth = 3.2;
    ctx2d.beginPath();
    ctx2d.arc(0, 0, radius, 0, Math.PI * 2);
    ctx2d.stroke();

    const sq = radius * 1.18;
    ctx2d.strokeStyle = "rgba(253, 224, 71, 0.85)";
    ctx2d.lineWidth = 2;
    ctx2d.strokeRect(-sq / 2, -sq / 2, sq, sq);
    ctx2d.rotate(Math.PI / 4);
    ctx2d.strokeStyle = "rgba(251, 146, 60, 0.9)";
    ctx2d.strokeRect(-sq / 2, -sq / 2, sq, sq);
    ctx2d.restore();

    ctx2d.save();
    ctx2d.rotate(-rot * 1.6);
    ctx2d.strokeStyle = "#fff7ed";
    ctx2d.lineWidth = 2;
    ctx2d.beginPath();
    ctx2d.arc(0, 0, radius * 0.44, 0, Math.PI * 2);
    ctx2d.stroke();
    ctx2d.restore();

    ctx2d.restore();
  }

  function drawTimePortal(x, y, radius, time) {
    ctx2d.save();
    ctx2d.translate(x, y);
    for (let i = 0; i < 4; i++) {
      ctx2d.save();
      ctx2d.rotate(time * 0.005 * (i % 2 === 0 ? 1 : -1) + i);
      ctx2d.strokeStyle = i % 2 === 0 ? "#22d3ee" : "#a855f7";
      ctx2d.shadowColor = ctx2d.strokeStyle;
      ctx2d.shadowBlur = 16;
      ctx2d.lineWidth = 3;
      ctx2d.setLineDash([16, 10]);
      ctx2d.beginPath();
      ctx2d.arc(0, 0, radius * (0.4 + i * 0.2), 0, Math.PI * 2);
      ctx2d.stroke();
      ctx2d.restore();
    }
    ctx2d.restore();
  }

  function drawCrown(x, y) {
    ctx2d.save();
    ctx2d.translate(x, y);
    ctx2d.shadowColor = "#fde047";
    ctx2d.shadowBlur = 22;
    ctx2d.fillStyle = "#facc15";
    ctx2d.strokeStyle = "#fef9c3";
    ctx2d.lineWidth = 2.5;
    ctx2d.beginPath();
    ctx2d.moveTo(-28, 14);
    ctx2d.lineTo(-34, -14);
    ctx2d.lineTo(-12, 0);
    ctx2d.lineTo(0, -24);
    ctx2d.lineTo(12, 0);
    ctx2d.lineTo(34, -14);
    ctx2d.lineTo(28, 14);
    ctx2d.closePath();
    ctx2d.fill();
    ctx2d.stroke();
    ctx2d.restore();
  }

  function drawStormAndLightning(x, y, time) {
    ctx2d.save();
    // Dark cloud
    ctx2d.fillStyle = "rgba(30, 41, 59, 0.88)";
    ctx2d.beginPath();
    ctx2d.arc(x - 28, y - 55, 24, 0, Math.PI * 2);
    ctx2d.arc(x, y - 66, 32, 0, Math.PI * 2);
    ctx2d.arc(x + 28, y - 55, 24, 0, Math.PI * 2);
    ctx2d.fill();

    // Jagged lightning bolt
    if (Math.sin(time * 0.03) > 0.2) {
      ctx2d.strokeStyle = "#fef08a";
      ctx2d.shadowColor = "#7dd3fc";
      ctx2d.shadowBlur = 22;
      ctx2d.lineWidth = 4;
      ctx2d.beginPath();
      ctx2d.moveTo(x, y - 40);
      ctx2d.lineTo(x - 14, y - 10);
      ctx2d.lineTo(x + 12, y - 6);
      ctx2d.lineTo(x - 8, y + 36);
      ctx2d.stroke();
    }
    ctx2d.restore();
  }

  function drawHeart(x, y, size, color) {
    ctx2d.save();
    ctx2d.translate(x, y);
    ctx2d.fillStyle = color;
    ctx2d.beginPath();
    const s = size * 0.55;
    ctx2d.moveTo(0, s);
    ctx2d.bezierCurveTo(s * 2, -s * 0.3, s * 1.4, -s * 2, 0, -s * 0.7);
    ctx2d.bezierCurveTo(-s * 1.4, -s * 2, -s * 2, -s * 0.3, 0, s);
    ctx2d.fill();
    ctx2d.restore();
  }

  function drawStar(x, y, r, color) {
    ctx2d.save();
    ctx2d.translate(x, y);
    ctx2d.fillStyle = color;
    ctx2d.beginPath();
    for (let i = 0; i < 5; i++) {
      const outer = ((i * 72 - 90) * Math.PI) / 180;
      const inner = ((i * 72 - 54) * Math.PI) / 180;
      if (i === 0) ctx2d.moveTo(Math.cos(outer) * r, Math.sin(outer) * r);
      else ctx2d.lineTo(Math.cos(outer) * r, Math.sin(outer) * r);
      ctx2d.lineTo(Math.cos(inner) * r * 0.45, Math.sin(inner) * r * 0.45);
    }
    ctx2d.closePath();
    ctx2d.fill();
    ctx2d.restore();
  }

  function buildExtras(ctx) {
    const row = document.createElement("div");
    row.className = "extras-row";

    const strip = document.createElement("div");
    strip.className = "control-strip";
    const lbl = document.createElement("span");
    lbl.className = "strip-label";
    lbl.textContent = "نوع الجزيئات";
    strip.appendChild(lbl);

    for (const st of PARTICLE_STYLES) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `mini-btn${st.id === activeStyle.id ? " active" : ""}`;
      btn.textContent = st.label;
      btn.addEventListener("click", () => {
        activeStyle = st;
        strip.querySelectorAll(".mini-btn").forEach((el) => el.classList.remove("active"));
        btn.classList.add("active");
        ctx.notify(`مؤثر الجزيئات: ${st.label}`);
      });
      strip.appendChild(btn);
    }

    const soundBtn = document.createElement("button");
    soundBtn.type = "button";
    soundBtn.className = `hud-btn${sfx.enabled ? " active" : ""}`;
    soundBtn.textContent = sfx.enabled ? "🔊 الصوت" : "🔇 صامت";
    soundBtn.addEventListener("click", () => {
      sfx.enabled = !sfx.enabled;
      soundBtn.classList.toggle("active", sfx.enabled);
      soundBtn.textContent = sfx.enabled ? "🔊 الصوت" : "🔇 صامت";
    });

    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "hud-btn";
    clearBtn.textContent = "تنظيف";
    clearBtn.addEventListener("click", () => {
      particles = [];
      floatingTexts = [];
      glassCracks = [];
      shockwaves = [];
      lasers = [];
      cometTrails.clear();
    });

    row.append(strip, soundBtn, clearBtn);
    ctx.extras.appendChild(row);
  }

  return {
    id: "gestureReactions",
    name: "تأثيرات سحرية",
    icon: "🪄",
    hint: "✋ درع سحري • لكمة سريعة تكسير زجاج • 👍 تاج ونجوم • 👎 رعد • 🤘 نار • 👌 بوابة • 👉 ليزر • تصفيق موجة صدمة",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);
      particles = [];
      floatingTexts = [];
      glassCracks = [];
      shockwaves = [];
      lasers = [];
      cometTrails.clear();
      prevHandDist = null;
      buildExtras(ctx);
    },

    deactivate() {
      canvas = null;
      ctx2d = null;
      particles = [];
      floatingTexts = [];
      glassCracks = [];
      shockwaves = [];
      lasers = [];
      cometTrails.clear();
    },

    onResize(width, height) {
      resizeCanvas(width, height);
    },

    onFrame(state) {
      if (!ctx2d) return;
      const { hands, dt, timestamp } = state;
      const step = Math.min(dt || 0.016, 0.05);

      ctx2d.save();
      if (shakeMag > 0.4) {
        ctx2d.translate(
          (Math.random() - 0.5) * shakeMag,
          (Math.random() - 0.5) * shakeMag
        );
        shakeMag *= 0.86;
      } else {
        shakeMag = 0;
      }
      ctx2d.clearRect(-20, -20, viewW + 40, viewH + 40);

      // Two-hand Clap Shockwave & Heart detection
      if (hands.length >= 2) {
        const [a, b] = hands;
        const d = Math.hypot(a.center.x - b.center.x, a.center.y - b.center.y);
        const midX = (a.center.x + b.center.x) / 2;
        const midY = (a.center.y + b.center.y) / 2;

        // Clap shockwave
        if (prevHandDist !== null && prevHandDist - d > 75 && d < 170) {
          if (cooldown("shockwave", timestamp, 700)) {
            shockwaves.push({ x: midX, y: midY, r: 20, life: 0, maxLife: 0.7 });
            shakeMag = 16;
            sfx.shockwave();
            // Blast existing particles outward
            for (const p of particles) {
              const ang = Math.atan2(p.y - midY, p.x - midX);
              p.vx += Math.cos(ang) * 420;
              p.vy += Math.sin(ang) * 420;
            }
          }
        }
        prevHandDist = d;

        // Two-hand Heart (thumbs & index tips close together)
        const thumbClose =
          Math.hypot(a.landmarks[4].x - b.landmarks[4].x, a.landmarks[4].y - b.landmarks[4].y) < 95;
        const indexClose =
          Math.hypot(a.landmarks[8].x - b.landmarks[8].x, a.landmarks[8].y - b.landmarks[8].y) < 95;
        if (thumbClose && indexClose && cooldown("heart", timestamp, 500)) {
          spawnParticles(midX, midY, 16, ["#fb7185", "#f43f5e", "#f9a8d4", "#fda4af"], 220, "heart");
          floatingTexts.push({ x: midX, y: midY - 40, text: "💖", color: "#fb7185", life: 0, maxLife: 1.2 });
        }
      } else {
        prevHandDist = null;
      }

      for (const h of hands) {
        const key = h.handedness;

        // Open palm -> Dr. Strange shield
        if (h.openPalm) {
          drawMagicShield(
            h.center.x,
            h.center.y,
            Math.max(68, Math.min(220, h.palmSize * viewW * 0.72)),
            timestamp
          );
        }

        // Fast punch (fist + high speed) -> Glass shatter
        if (h.fist && h.velocity.speed > 560 && cooldown(`${key}_punch`, timestamp, 700)) {
          spawnGlassShatter(h.center.x, h.center.y);
        }

        // Thumbs up -> Golden crown + star rain
        if (h.thumbsUp) {
          drawCrown(h.center.x, h.center.y - 95);
          if (cooldown(`${key}_up`, timestamp, 500)) {
            spawnParticles(h.landmarks[4].x, h.landmarks[4].y - 18, 22, ["#fde047", "#4ade80", "#ffffff"], 260, "stars");
          }
        }

        // Thumbs down -> Storm cloud + lightning
        if (h.thumbsDown) {
          drawStormAndLightning(h.center.x, h.center.y, timestamp);
          if (cooldown(`${key}_down`, timestamp, 950)) {
            sfx.thunder();
            spawnParticles(h.center.x, h.center.y - 30, 14, ["#7dd3fc", "#fef08a", "#94a3b8"], 220, "lightning");
          }
        }

        // Two fingers -> Fireworks / confetti
        if (h.twoFingers.active && cooldown(`${key}_peace`, timestamp, 620)) {
          spawnParticles(h.twoFingers.x, h.twoFingers.y - 20, 30, null, 330);
          floatingTexts.push({ x: h.twoFingers.x, y: h.twoFingers.y - 45, text: "✌️ PEACE!", color: "#e879f9", life: 0, maxLife: 1.15 });
        }

        // Rock on -> Flames from index & pinky fingertips
        if (h.rockOn.active && cooldown(`${key}_rock`, timestamp, 65)) {
          spawnParticles(h.rockOn.indexTip.x, h.rockOn.indexTip.y, 4, ["#fef08a", "#fb923c", "#ef4444"], 140, "fire");
          spawnParticles(h.rockOn.pinkyTip.x, h.rockOn.pinkyTip.y, 4, ["#fef08a", "#fb923c", "#ef4444"], 140, "fire");
        }

        // OK sign -> Time vortex portal between thumb & index
        if (h.okSign.active) {
          drawTimePortal(h.okSign.x, h.okSign.y, h.okSign.radius, timestamp);
        }

        // Finger gun -> Neon laser beam
        if (h.fingerGun.active && cooldown(`${key}_gun`, timestamp, 240)) {
          const tx = h.fingerGun.tip.x;
          const ty = h.fingerGun.tip.y;
          lasers.push({
            x1: tx,
            y1: ty,
            x2: tx + h.fingerGun.dirX * Math.max(viewW, viewH),
            y2: ty + h.fingerGun.dirY * Math.max(viewW, viewH),
            life: 0,
            maxLife: 0.22,
          });
          sfx.laser();
        }

        // Pointing -> Comet trail
        if (h.pointing.active) {
          if (!cometTrails.has(key)) cometTrails.set(key, []);
          cometTrails.get(key).push({ x: h.pointing.x, y: h.pointing.y, age: 0 });
        }
      }

      // Render glass cracks
      for (let i = glassCracks.length - 1; i >= 0; i--) {
        const g = glassCracks[i];
        g.life += step;
        if (g.life >= g.maxLife) {
          glassCracks.splice(i, 1);
          continue;
        }
        ctx2d.save();
        ctx2d.globalAlpha = 1 - g.life / g.maxLife;
        ctx2d.strokeStyle = "#e0f2fe";
        ctx2d.shadowColor = "#67e8f9";
        ctx2d.shadowBlur = 10;
        ctx2d.lineWidth = 2.2;
        for (const pts of g.lines) {
          ctx2d.beginPath();
          pts.forEach((p, idx) => (idx === 0 ? ctx2d.moveTo(p.x, p.y) : ctx2d.lineTo(p.x, p.y)));
          ctx2d.stroke();
        }
        ctx2d.restore();
      }

      // Render shockwaves
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i];
        sw.life += step;
        if (sw.life >= sw.maxLife) {
          shockwaves.splice(i, 1);
          continue;
        }
        sw.r += 780 * step;
        ctx2d.save();
        ctx2d.globalAlpha = 1 - sw.life / sw.maxLife;
        ctx2d.strokeStyle = "#22d3ee";
        ctx2d.shadowColor = "#22d3ee";
        ctx2d.shadowBlur = 24;
        ctx2d.lineWidth = 6 * (1 - sw.life / sw.maxLife);
        ctx2d.beginPath();
        ctx2d.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
        ctx2d.stroke();
        ctx2d.restore();
      }

      // Render lasers
      for (let i = lasers.length - 1; i >= 0; i--) {
        const l = lasers[i];
        l.life += step;
        if (l.life >= l.maxLife) {
          lasers.splice(i, 1);
          continue;
        }
        const a = 1 - l.life / l.maxLife;
        ctx2d.save();
        ctx2d.globalAlpha = a;
        ctx2d.strokeStyle = "#e879f9";
        ctx2d.shadowColor = "#e879f9";
        ctx2d.shadowBlur = 22;
        ctx2d.lineWidth = 8 * a;
        ctx2d.beginPath();
        ctx2d.moveTo(l.x1, l.y1);
        ctx2d.lineTo(l.x2, l.y2);
        ctx2d.stroke();
        ctx2d.strokeStyle = "#ffffff";
        ctx2d.lineWidth = 2.5 * a;
        ctx2d.stroke();
        ctx2d.restore();
      }

      // Render comet trails
      for (const [key, trail] of cometTrails.entries()) {
        for (let i = trail.length - 1; i >= 0; i--) {
          trail[i].age += step;
          if (trail[i].age > 0.45) trail.splice(i, 1);
        }
        if (trail.length > 1) {
          ctx2d.save();
          ctx2d.lineCap = "round";
          for (let i = 1; i < trail.length; i++) {
            const life = Math.max(0, 1 - trail[i].age / 0.45);
            ctx2d.strokeStyle = `rgba(34, 211, 238, ${life * 0.9})`;
            ctx2d.lineWidth = 12 * life;
            ctx2d.beginPath();
            ctx2d.moveTo(trail[i - 1].x, trail[i - 1].y);
            ctx2d.lineTo(trail[i].x, trail[i].y);
            ctx2d.stroke();
          }
          ctx2d.restore();
        }
        if (trail.length === 0) cometTrails.delete(key);
      }

      // Render particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += step;
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * step;
        p.y += p.vy * step;
        p.vy += (p.shape === "fire" ? -120 : p.shape === "ice" ? 60 : 250) * step;
        ctx2d.save();
        ctx2d.globalAlpha = 1 - p.life / p.maxLife;
        ctx2d.shadowColor = p.color;
        ctx2d.shadowBlur = 10;
        if (p.shape === "stars") {
          drawStar(p.x, p.y, p.size * 1.4, p.color);
        } else if (p.shape === "heart") {
          drawHeart(p.x, p.y, p.size * 2.2, p.color);
        } else if (p.shape === "pixels") {
          ctx2d.fillStyle = p.color;
          ctx2d.fillRect(p.x, p.y, p.size * 1.5, p.size * 1.5);
        } else {
          ctx2d.fillStyle = p.color;
          ctx2d.beginPath();
          ctx2d.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx2d.fill();
        }
        ctx2d.restore();
      }

      // Floating texts
      for (let i = floatingTexts.length - 1; i >= 0; i--) {
        const ft = floatingTexts[i];
        ft.life += step;
        if (ft.life >= ft.maxLife) {
          floatingTexts.splice(i, 1);
          continue;
        }
        ft.y -= 55 * step;
        ctx2d.save();
        ctx2d.globalAlpha = 1 - ft.life / ft.maxLife;
        ctx2d.textAlign = "center";
        ctx2d.font = '700 30px "Cairo", sans-serif';
        ctx2d.shadowColor = ft.color;
        ctx2d.shadowBlur = 18;
        ctx2d.fillStyle = "#ffffff";
        ctx2d.fillText(ft.text, ft.x, ft.y);
        ctx2d.restore();
      }

      ctx2d.restore();
    },
  };
}
