const FRUITS = [
  { emoji: "🍉", color: "#fb7185", pts: 10 },
  { emoji: "🍊", color: "#fb923c", pts: 10 },
  { emoji: "🍎", color: "#ef4444", pts: 10 },
  { emoji: "🍋", color: "#fde047", pts: 15 },
  { emoji: "🥝", color: "#4ade80", pts: 15 },
  { emoji: "🍓", color: "#f43f5e", pts: 20 },
  { emoji: "🍍", color: "#facc15", pts: 25 },
];

export function createFruitNinjaMode() {
  let canvas = null;
  let ctx2d = null;
  let viewW = 1280;
  let viewH = 720;

  let items = [];
  let halves = [];
  let particles = [];
  let splatters = [];
  let popups = [];
  let bladeTrails = new Map();
  let spawnTimer = 0.5;

  let score = 0;
  let bestScore = Number(localStorage.getItem("gestureCore.fruitBest") || 0);
  let lives = 3;
  let gameOver = false;
  let slowMoTimer = 0;
  let comboCount = 0;
  let lastSliceAt = 0;
  let audioCtx = null;

  function playSliceSound(kind = "fruit") {
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
      }
      if (!audioCtx) return;
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      if (kind === "bomb") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.22);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      } else if (kind === "star") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(1480, now + 0.25);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      } else {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(640 + Math.min(comboCount * 70, 500), now);
        osc.frequency.exponentialRampToValueAtTime(1550, now + 0.13);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      }
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.29);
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

  function resetGame() {
    items = [];
    halves = [];
    particles = [];
    splatters = [];
    popups = [];
    score = 0;
    lives = 3;
    gameOver = false;
    slowMoTimer = 0;
    comboCount = 0;
    spawnTimer = 0.35;
  }

  function spawnItem() {
    const roll = Math.random();
    let kind = "fruit";
    if (roll < 0.14) kind = "bomb";
    else if (roll < 0.21) kind = "star"; // Freeze / slow-motion star!
    else if (roll < 0.28) kind = "gold"; // Golden bonus fruit!

    const meta =
      kind === "gold"
        ? { emoji: "👑", color: "#fde047", pts: 50 }
        : kind === "star"
        ? { emoji: "❄️", color: "#67e8f9", pts: 25 }
        : FRUITS[Math.floor(Math.random() * FRUITS.length)];

    // Spawn higher & aim arcs cleanly toward the UPPER half of the screen
    const x = viewW * 0.18 + Math.random() * viewW * 0.64;
    const targetX = viewW * 0.5 + (Math.random() - 0.5) * viewW * 0.28;
    const vx = (targetX - x) * 0.55;

    // Physics calculated so peak reaches ~14% to 32% from top of screen!
    const gravity = 560;
    const startY = viewH * 0.72; // Start high enough so you don't reach down
    const desiredPeakY = viewH * (0.12 + Math.random() * 0.18);
    const vy = -Math.sqrt(2 * gravity * Math.max(120, startY - desiredPeakY));

    items.push({
      x,
      y: startY,
      vx,
      vy,
      gravity,
      r: 38,
      rot: 0,
      vrot: (Math.random() - 0.5) * 4.2,
      kind,
      meta,
      sliced: false,
    });
  }

  function sliceItem(it, now) {
    it.sliced = true;
    playSliceSound(it.kind);

    if (it.kind === "bomb") {
      lives = Math.max(0, lives - 1);
      comboCount = 0;
      popups.push({ x: it.x, y: it.y - 20, text: "💥 قنبلة!", color: "#fb7185", life: 0, maxLife: 0.9 });
      for (let i = 0; i < 28; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 130 + Math.random() * 340;
        particles.push({
          x: it.x, y: it.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
          size: 5 + Math.random() * 7, color: i % 2 === 0 ? "#ef4444" : "#fde047",
          life: 0, maxLife: 0.65,
        });
      }
      if (lives <= 0) {
        gameOver = true;
        if (score > bestScore) {
          bestScore = score;
          localStorage.setItem("gestureCore.fruitBest", String(bestScore));
        }
      }
      return;
    }

    // Combo tracking
    if (now - lastSliceAt < 750) comboCount += 1;
    else comboCount = 1;
    lastSliceAt = now;

    if (it.kind === "star") {
      slowMoTimer = 4.0;
      popups.push({ x: it.x, y: it.y - 24, text: "❄️ تبطيء الزمن!", color: "#67e8f9", life: 0, maxLife: 1.1 });
    }

    const bonus = comboCount >= 3 ? comboCount * 5 : 0;
    const gained = it.meta.pts + bonus;
    score += gained;
    if (comboCount >= 3) {
      popups.push({
        x: it.x,
        y: it.y - 36,
        text: `COMBO x${comboCount}! +${gained}`,
        color: "#fde047",
        life: 0,
        maxLife: 1.0,
      });
    } else if (it.kind === "gold") {
      popups.push({ x: it.x, y: it.y - 28, text: `+${gained} 👑`, color: "#fde047", life: 0, maxLife: 0.95 });
    }

    // Juicy fading stain on screen
    splatters.push({ x: it.x, y: it.y, color: it.meta.color, r: 28 + Math.random() * 18, life: 0, maxLife: 1.8 });

    for (const dir of [-1, 1]) {
      halves.push({
        x: it.x + dir * 12,
        y: it.y,
        vx: it.vx + dir * 165,
        vy: it.vy - 95,
        emoji: it.meta.emoji,
        rot: dir * 0.45,
        life: 0,
        maxLife: 0.9,
      });
    }
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 90 + Math.random() * 270;
      particles.push({
        x: it.x, y: it.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        size: 4 + Math.random() * 5.5, color: it.meta.color,
        life: 0, maxLife: 0.55,
      });
    }
  }

  return {
    id: "fruitNinja",
    name: "Fruit Ninja",
    icon: "🍉",
    hint: "الفواكه ترتفع لأعلى الشاشة • قطّع بالسبابة • ❄️ تبطئ الزمن • 👑 +50 نقطة • تجنب 💣",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);
      bladeTrails.clear();
      resetGame();

      const resetBtn = document.createElement("button");
      resetBtn.type = "button";
      resetBtn.className = "hud-btn active";
      resetBtn.textContent = "إعادة اللعب";
      resetBtn.addEventListener("click", () => {
        resetGame();
        ctx.notify("تمت إعادة لعبة Fruit Ninja");
      });
      ctx.extras.appendChild(resetBtn);
    },

    deactivate() {
      canvas = null;
      ctx2d = null;
      bladeTrails.clear();
    },

    onResize(width, height) {
      resizeCanvas(width, height);
    },

    onFrame(state) {
      if (!ctx2d) return;
      const { hands, dt, timestamp } = state;
      const rawStep = Math.min(dt || 0.016, 0.045);

      if (slowMoTimer > 0) slowMoTimer = Math.max(0, slowMoTimer - rawStep);
      const timeScale = slowMoTimer > 0 ? 0.42 : 1.0;
      const step = rawStep * timeScale;

      ctx2d.clearRect(0, 0, viewW, viewH);

      // Subtle cool tint during slow-mo freeze
      if (slowMoTimer > 0) {
        ctx2d.save();
        ctx2d.fillStyle = "rgba(56, 189, 248, 0.12)";
        ctx2d.fillRect(0, 0, viewW, viewH);
        ctx2d.restore();
      }

      // Fading juice splatters
      for (let i = splatters.length - 1; i >= 0; i--) {
        const sp = splatters[i];
        sp.life += rawStep;
        if (sp.life >= sp.maxLife) {
          splatters.splice(i, 1);
          continue;
        }
        ctx2d.save();
        ctx2d.globalAlpha = (1 - sp.life / sp.maxLife) * 0.25;
        ctx2d.fillStyle = sp.color;
        ctx2d.beginPath();
        ctx2d.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.restore();
      }

      // Neon katana blade trail from index tip + generous slice hitbox
      const activeHands = new Set();
      for (const h of hands) {
        const k = h.handedness;
        activeHands.add(k);
        const tip = h.landmarks[8];
        if (!bladeTrails.has(k)) bladeTrails.set(k, []);
        bladeTrails.get(k).push({ x: tip.x, y: tip.y, age: 0 });

        if (!gameOver) {
          for (const it of items) {
            if (it.sliced) continue;
            if (Math.hypot(tip.x - it.x, tip.y - it.y) < it.r + 32) {
              sliceItem(it, timestamp);
            }
          }
        }
      }

      for (const [k, trail] of bladeTrails.entries()) {
        for (let i = trail.length - 1; i >= 0; i--) {
          trail[i].age += rawStep;
          if (trail[i].age > 0.22) trail.splice(i, 1);
        }
        if (trail.length > 1) {
          ctx2d.save();
          ctx2d.lineCap = "round";
          for (let i = 1; i < trail.length; i++) {
            const life = Math.max(0, 1 - trail[i].age / 0.22);
            ctx2d.strokeStyle = slowMoTimer > 0
              ? `rgba(186, 230, 253, ${life})`
              : `rgba(103, 232, 249, ${life})`;
            ctx2d.shadowColor = "#22d3ee";
            ctx2d.shadowBlur = 18;
            ctx2d.lineWidth = 11 * life;
            ctx2d.beginPath();
            ctx2d.moveTo(trail[i - 1].x, trail[i - 1].y);
            ctx2d.lineTo(trail[i].x, trail[i].y);
            ctx2d.stroke();
          }
          ctx2d.restore();
        }
        if (!activeHands.has(k) && trail.length === 0) bladeTrails.delete(k);
      }

      // Spawn waves
      if (!gameOver) {
        spawnTimer -= step;
        if (spawnTimer <= 0) {
          const burst = Math.random() < 0.45 ? 3 : Math.random() < 0.75 ? 2 : 1;
          for (let i = 0; i < burst; i++) spawnItem();
          spawnTimer = 0.75 + Math.random() * 0.55;
        }
      }

      // Items
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.vy += it.gravity * step;
        it.x += it.vx * step;
        it.y += it.vy * step;
        it.rot += it.vrot * step;

        if (it.sliced || it.y > viewH * 0.85) {
          items.splice(i, 1);
          continue;
        }
        ctx2d.save();
        ctx2d.translate(it.x, it.y);
        ctx2d.rotate(it.rot);
        if (it.kind === "gold" || it.kind === "star") {
          ctx2d.shadowColor = it.meta.color;
          ctx2d.shadowBlur = 22;
        }
        ctx2d.font = "60px system-ui, sans-serif";
        ctx2d.textAlign = "center";
        ctx2d.textBaseline = "middle";
        ctx2d.fillText(it.kind === "bomb" ? "💣" : it.meta.emoji, 0, 0);
        ctx2d.restore();
      }

      // Sliced halves
      for (let i = halves.length - 1; i >= 0; i--) {
        const h = halves[i];
        h.life += step;
        if (h.life >= h.maxLife) {
          halves.splice(i, 1);
          continue;
        }
        h.vy += 650 * step;
        h.x += h.vx * step;
        h.y += h.vy * step;
        ctx2d.save();
        ctx2d.globalAlpha = 1 - h.life / h.maxLife;
        ctx2d.translate(h.x, h.y);
        ctx2d.rotate(h.rot);
        ctx2d.font = "40px system-ui, sans-serif";
        ctx2d.textAlign = "center";
        ctx2d.textBaseline = "middle";
        ctx2d.fillText(h.emoji, 0, 0);
        ctx2d.restore();
      }

      // Particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += step;
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        p.vy += 380 * step;
        p.x += p.vx * step;
        p.y += p.vy * step;
        ctx2d.save();
        ctx2d.globalAlpha = 1 - p.life / p.maxLife;
        ctx2d.fillStyle = p.color;
        ctx2d.beginPath();
        ctx2d.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.restore();
      }

      // Combo & power-up popups
      for (let i = popups.length - 1; i >= 0; i--) {
        const pp = popups[i];
        pp.life += rawStep;
        if (pp.life >= pp.maxLife) {
          popups.splice(i, 1);
          continue;
        }
        pp.y -= 55 * rawStep;
        ctx2d.save();
        ctx2d.globalAlpha = 1 - pp.life / pp.maxLife;
        ctx2d.textAlign = "center";
        ctx2d.font = '700 24px "Cairo", sans-serif';
        ctx2d.shadowColor = pp.color;
        ctx2d.shadowBlur = 14;
        ctx2d.fillStyle = "#ffffff";
        ctx2d.fillText(pp.text, pp.x, pp.y);
        ctx2d.restore();
      }

      // HUD pill
      ctx2d.save();
      const pw = 310;
      const px = viewW / 2 - pw / 2;
      ctx2d.fillStyle = "rgba(8, 13, 26, 0.8)";
      ctx2d.strokeStyle = slowMoTimer > 0 ? "#67e8f9" : "rgba(251, 146, 60, 0.65)";
      ctx2d.lineWidth = 1.8;
      ctx2d.beginPath();
      ctx2d.roundRect(px, 76, pw, 46, 14);
      ctx2d.fill();
      ctx2d.stroke();
      ctx2d.textAlign = "center";
      ctx2d.textBaseline = "middle";
      ctx2d.fillStyle = "#f8fafc";
      ctx2d.font = '700 15px "Cairo", sans-serif';
      ctx2d.fillText(
        `النقاط: ${score}  •  أفضل: ${bestScore}  •  ${"❤️".repeat(lives)}`,
        viewW / 2,
        100
      );

      if (gameOver) {
        ctx2d.fillStyle = "rgba(8, 13, 26, 0.88)";
        ctx2d.strokeStyle = "#fb7185";
        ctx2d.lineWidth = 2.5;
        ctx2d.beginPath();
        ctx2d.roundRect(viewW / 2 - 170, viewH / 2 - 50, 340, 100, 20);
        ctx2d.fill();
        ctx2d.stroke();
        ctx2d.fillStyle = "#fecdd3";
        ctx2d.font = '700 22px "Cairo", sans-serif';
        ctx2d.fillText(`انتهت اللعبة • النقاط: ${score}`, viewW / 2, viewH / 2 - 10);
        ctx2d.fillStyle = "#e2e8f0";
        ctx2d.font = '600 14px "Cairo", sans-serif';
        ctx2d.fillText("اضغط «إعادة اللعب» بالأسفل", viewW / 2, viewH / 2 + 24);
      }
      ctx2d.restore();
    },
  };
}
