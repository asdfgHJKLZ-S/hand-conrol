const BIRD_TYPES = [
  { id: "red", label: "🔴 عادي", color: "#ef4444", power: 1.0, radius: 28 },
  { id: "yellow", label: "🟡 سريع", color: "#facc15", power: 1.45, radius: 26 },
  { id: "bomb", label: "💣 متفجر", color: "#334155", power: 1.2, radius: 30 },
];

export function createAngryHandMode() {
  let canvas = null;
  let ctx2d = null;
  let viewW = 1280;
  let viewH = 720;

  let arena = { x: 80, y: 80, w: 920, h: 520 };
  let sling = { x: 240, y: 440 };
  let groundY = 560;

  let bird = null;
  let birdType = BIRD_TYPES[0];
  let blocks = [];
  let pigs = [];
  let tnts = [];
  let particles = [];
  let popups = [];
  let lasers = [];
  let meteors = [];

  let score = 0;
  let level = 1;
  let shotsLeft = 4;
  let isGrabbed = false;
  let grabbedByHand = null;
  let pointerDragging = false;
  let stageClear = false;
  let stageClearAt = 0;
  let shakeMag = 0;
  let lastMagicAt = 0;
  let lastLaserAt = 0;

  const GRAVITY = 860;
  const MAX_PULL = 135;
  const LAUNCH_POWER = 6.3;

  function resizeCanvas(width, height) {
    viewW = width;
    viewH = height;
    const maxW = Math.min(width - 48, 920);
    const maxH = Math.min(height - 190, 560);
    arena = {
      x: Math.round((width - maxW) / 2),
      y: Math.round(Math.max(76, (height - maxH - 28) / 2)),
      w: Math.round(maxW),
      h: Math.round(maxH),
    };
    groundY = arena.y + arena.h - 24;
    sling = {
      x: Math.round(arena.x + arena.w * 0.23),
      y: Math.round(groundY - 128),
    };

    if (!canvas || !ctx2d) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (bird && !bird.launched && !isGrabbed && !pointerDragging) {
      bird.x = sling.x;
      bird.y = sling.y;
    }
  }

  function addPopup(x, y, text, color = "#fde047") {
    popups.push({ x, y, text, color, life: 0, maxLife: 1.05 });
  }

  function spawnDebris(x, y, color, count = 16) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 90 + Math.random() * 310;
      particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 120,
        size: 5 + Math.random() * 7,
        color,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.45,
      });
    }
  }

  function explodeAt(cx, cy, radius = 135, label = "💥 BOOM!") {
    shakeMag = 18;
    spawnDebris(cx, cy, "#fb923c", 28);
    spawnDebris(cx, cy, "#fef08a", 16);
    addPopup(cx, cy - 35, label, "#fb923c");

    for (const b of blocks) {
      if (!b.alive) continue;
      if (Math.hypot(b.x - cx, b.y - cy) < radius) {
        b.alive = false;
        score += 110;
        spawnDebris(b.x, b.y, b.type === "glass" ? "#67e8f9" : "#f59e0b", 10);
      }
    }
    for (const p of pigs) {
      if (!p.alive) continue;
      if (Math.hypot(p.x - cx, p.y - cy) < radius) {
        p.alive = false;
        score += 300;
        spawnDebris(p.x, p.y, "#4ade80", 20);
      }
    }
    for (const t of tnts) {
      if (!t.alive) continue;
      if (Math.hypot(t.x - cx, t.y - cy) < radius) {
        t.alive = false;
        score += 150;
        explodeAt(t.x, t.y, 145, "🧨 انفجار متسلسل!");
      }
    }
  }

  function resetBird() {
    bird = {
      x: sling.x,
      y: sling.y,
      vx: 0,
      vy: 0,
      r: birdType.radius,
      type: birdType.id,
      launched: false,
      restTimer: 0,
    };
    isGrabbed = false;
    grabbedByHand = null;
    pointerDragging = false;
  }

  function generateLevel(nextLevel = false) {
    if (nextLevel) level += 1;
    shotsLeft = 4;
    stageClear = false;
    blocks = [];
    pigs = [];
    tnts = [];
    particles = [];
    popups = [];
    lasers = [];
    meteors = [];
    resetBird();

    const baseX = Math.round(arena.x + arena.w * 0.61);
    const pattern = (level - 1) % 3;
    const cols = pattern === 2 ? 3 : 2;
    const gap = pattern === 2 ? 98 : 116;

    for (let c = 0; c < cols; c++) {
      const cx = baseX + c * gap;
      const tiers = pattern === 1 ? 3 : 2;
      for (let r = 0; r < tiers; r++) {
        const isGlass = (c + r + level) % 2 === 0;
        blocks.push({
          x: cx - 32, y: groundY - 40 - r * 86, w: 24, h: 78,
          type: isGlass ? "glass" : "wood", hp: isGlass ? 1 : 2, alive: true,
        });
        blocks.push({
          x: cx + 32, y: groundY - 40 - r * 86, w: 24, h: 78,
          type: isGlass ? "glass" : "wood", hp: isGlass ? 1 : 2, alive: true,
        });
        blocks.push({
          x: cx, y: groundY - 82 - r * 86, w: 98, h: 18,
          type: r === 0 ? "wood" : "glass", hp: r === 0 ? 2 : 1, alive: true,
        });
      }

      // Add TNT explosive barrel in fun spots!
      if (c === 0) {
        tnts.push({ x: cx, y: groundY - 26, w: 38, h: 42, alive: true });
      } else {
        pigs.push({ x: cx, y: groundY - 27, r: 25, alive: true, wobble: Math.random() * Math.PI * 2 });
      }

      // Upper pigs
      pigs.push({
        x: cx,
        y: groundY - 114 - (tiers === 3 ? 86 : 0),
        r: 24,
        alive: true,
        wobble: Math.random() * Math.PI * 2,
      });
    }
  }

  function launchBird() {
    if (!bird || bird.launched) return;
    const dx = sling.x - bird.x;
    const dy = sling.y - bird.y;
    if (Math.hypot(dx, dy) < 18) {
      resetBird();
      return;
    }
    bird.vx = dx * LAUNCH_POWER * birdType.power;
    bird.vy = dy * LAUNCH_POWER * birdType.power;
    bird.launched = true;
    isGrabbed = false;
    grabbedByHand = null;
    pointerDragging = false;
    shotsLeft = Math.max(0, shotsLeft - 1);
  }

  function drawArenaFrame() {
    ctx2d.save();
    ctx2d.fillStyle = "rgba(8, 13, 26, 0.16)";
    ctx2d.strokeStyle = "rgba(255, 255, 255, 0.18)";
    ctx2d.lineWidth = 2;
    ctx2d.beginPath();
    ctx2d.roundRect(arena.x, arena.y, arena.w, arena.h, 22);
    ctx2d.fill();
    ctx2d.stroke();

    const grass = ctx2d.createLinearGradient(0, groundY, 0, arena.y + arena.h);
    grass.addColorStop(0, "#10b981");
    grass.addColorStop(1, "#064e3b");
    ctx2d.fillStyle = grass;
    ctx2d.beginPath();
    ctx2d.roundRect(arena.x + 8, groundY, arena.w - 16, 20, 10);
    ctx2d.fill();
    ctx2d.restore();
  }

  function drawSlingshot() {
    ctx2d.save();
    if (bird && !bird.launched) {
      ctx2d.strokeStyle = "#451a03";
      ctx2d.lineWidth = 7;
      ctx2d.lineCap = "round";
      ctx2d.beginPath();
      ctx2d.moveTo(sling.x - 20, sling.y - 2);
      ctx2d.lineTo(bird.x, bird.y);
      ctx2d.stroke();
    }
    ctx2d.strokeStyle = "#78350f";
    ctx2d.lineWidth = 14;
    ctx2d.lineCap = "round";
    ctx2d.beginPath();
    ctx2d.moveTo(sling.x, groundY + 4);
    ctx2d.lineTo(sling.x, sling.y + 44);
    ctx2d.moveTo(sling.x, sling.y + 44);
    ctx2d.lineTo(sling.x - 22, sling.y - 6);
    ctx2d.moveTo(sling.x, sling.y + 44);
    ctx2d.lineTo(sling.x + 22, sling.y - 6);
    ctx2d.stroke();
    ctx2d.restore();
  }

  function drawFrontBand() {
    if (!bird || bird.launched) return;
    ctx2d.save();
    ctx2d.strokeStyle = "#d97706";
    ctx2d.lineWidth = 6.5;
    ctx2d.lineCap = "round";
    ctx2d.beginPath();
    ctx2d.moveTo(sling.x + 20, sling.y - 2);
    ctx2d.lineTo(bird.x, bird.y);
    ctx2d.stroke();
    ctx2d.restore();
  }

  function drawTrajectory() {
    if (!bird || bird.launched || (!isGrabbed && !pointerDragging)) return;
    const vx = (sling.x - bird.x) * LAUNCH_POWER * birdType.power;
    const vy = (sling.y - bird.y) * LAUNCH_POWER * birdType.power;
    if (Math.hypot(vx, vy) < 80) return;

    ctx2d.save();
    for (let i = 1; i <= 15; i++) {
      const t = i * 0.085;
      const px = bird.x + vx * t;
      const py = bird.y + vy * t + 0.5 * GRAVITY * t * t;
      if (py > groundY || px > arena.x + arena.w) break;
      ctx2d.fillStyle = `rgba(255, 255, 255, ${1 - i / 17})`;
      ctx2d.beginPath();
      ctx2d.arc(px, py, Math.max(3, 7 - i * 0.28), 0, Math.PI * 2);
      ctx2d.fill();
    }
    ctx2d.restore();
  }

  function drawBird() {
    if (!bird) return;
    ctx2d.save();
    ctx2d.translate(bird.x, bird.y);
    if (bird.launched) ctx2d.rotate(Math.atan2(bird.vy, bird.vx) * 0.25);

    ctx2d.shadowColor = birdType.color;
    ctx2d.shadowBlur = 16;
    ctx2d.fillStyle = birdType.color;
    ctx2d.beginPath();
    ctx2d.arc(0, 0, bird.r, 0, Math.PI * 2);
    ctx2d.fill();

    // Eyes & eyebrows
    ctx2d.shadowBlur = 0;
    ctx2d.fillStyle = "#ffffff";
    ctx2d.beginPath();
    ctx2d.arc(-6, -4, 6.5, 0, Math.PI * 2);
    ctx2d.arc(7, -4, 6.5, 0, Math.PI * 2);
    ctx2d.fill();
    ctx2d.fillStyle = "#0f172a";
    ctx2d.beginPath();
    ctx2d.arc(-4.5, -4, 2.8, 0, Math.PI * 2);
    ctx2d.arc(8.5, -4, 2.8, 0, Math.PI * 2);
    ctx2d.fill();

    ctx2d.strokeStyle = bird.type === "bomb" ? "#facc15" : "#0f172a";
    ctx2d.lineWidth = 4;
    ctx2d.beginPath();
    ctx2d.moveTo(-15, -13);
    ctx2d.lineTo(1, -8);
    ctx2d.lineTo(16, -13);
    ctx2d.stroke();

    // Beak
    ctx2d.fillStyle = "#fbbf24";
    ctx2d.beginPath();
    ctx2d.moveTo(-4, 3);
    ctx2d.lineTo(13, 7);
    ctx2d.lineTo(-4, 13);
    ctx2d.closePath();
    ctx2d.fill();
    ctx2d.restore();
  }

  function drawWorld(time) {
    for (const b of blocks) {
      if (!b.alive) continue;
      ctx2d.save();
      const left = b.x - b.w / 2;
      const top = b.y - b.h / 2;
      ctx2d.fillStyle = b.type === "glass" ? "rgba(103, 232, 249, 0.55)" : "#d97706";
      ctx2d.strokeStyle = b.type === "glass" ? "#e0f2fe" : "#fde68a";
      ctx2d.lineWidth = 2;
      ctx2d.beginPath();
      ctx2d.roundRect(left, top, b.w, b.h, 6);
      ctx2d.fill();
      ctx2d.stroke();
      ctx2d.restore();
    }

    for (const t of tnts) {
      if (!t.alive) continue;
      ctx2d.save();
      ctx2d.fillStyle = "#dc2626";
      ctx2d.strokeStyle = "#fde047";
      ctx2d.lineWidth = 2.2;
      ctx2d.beginPath();
      ctx2d.roundRect(t.x - t.w / 2, t.y - t.h / 2, t.w, t.h, 6);
      ctx2d.fill();
      ctx2d.stroke();
      ctx2d.fillStyle = "#ffffff";
      ctx2d.font = '700 13px "JetBrains Mono", monospace';
      ctx2d.textAlign = "center";
      ctx2d.textBaseline = "middle";
      ctx2d.fillText("TNT", t.x, t.y);
      ctx2d.restore();
    }

    for (const pig of pigs) {
      if (!pig.alive) continue;
      const bob = Math.sin(time * 0.005 + pig.wobble) * 2.5;
      ctx2d.save();
      ctx2d.translate(pig.x, pig.y + bob);
      ctx2d.fillStyle = "#22c55e";
      ctx2d.strokeStyle = "#dcfce7";
      ctx2d.lineWidth = 2.2;
      ctx2d.beginPath();
      ctx2d.arc(0, 0, pig.r, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.stroke();
      ctx2d.fillStyle = "#bbf7d0";
      ctx2d.beginPath();
      ctx2d.ellipse(0, 5, 10, 7, 0, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.fillStyle = "#14532d";
      ctx2d.beginPath();
      ctx2d.arc(-3.5, 5, 2.2, 0, Math.PI * 2);
      ctx2d.arc(3.5, 5, 2.2, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.fillStyle = "#ffffff";
      ctx2d.beginPath();
      ctx2d.arc(-10, -7, 4.8, 0, Math.PI * 2);
      ctx2d.arc(10, -7, 4.8, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.fillStyle = "#0f172a";
      ctx2d.beginPath();
      ctx2d.arc(-10, -7, 2.2, 0, Math.PI * 2);
      ctx2d.arc(10, -7, 2.2, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.restore();
    }
  }

  function drawHUD() {
    ctx2d.save();
    const cx = arena.x + arena.w / 2;
    ctx2d.fillStyle = "rgba(8, 13, 26, 0.8)";
    ctx2d.strokeStyle = "rgba(239, 68, 68, 0.6)";
    ctx2d.lineWidth = 1.8;
    ctx2d.beginPath();
    ctx2d.roundRect(cx - 165, arena.y + 12, 330, 44, 14);
    ctx2d.fill();
    ctx2d.stroke();
    ctx2d.textAlign = "center";
    ctx2d.textBaseline = "middle";
    ctx2d.fillStyle = "#f8fafc";
    ctx2d.font = '700 14px "Cairo", sans-serif';
    ctx2d.fillText(`مرحلة ${level}  •  نقاط: ${score}  •  محاولات: ${shotsLeft}`, cx, arena.y + 35);

    if (stageClear) {
      const cy = arena.y + arena.h / 2;
      ctx2d.fillStyle = "rgba(8, 13, 26, 0.88)";
      ctx2d.strokeStyle = "#4ade80";
      ctx2d.lineWidth = 2.5;
      ctx2d.beginPath();
      ctx2d.roundRect(cx - 165, cy - 48, 330, 96, 20);
      ctx2d.fill();
      ctx2d.stroke();
      ctx2d.fillStyle = "#86efac";
      ctx2d.font = '700 24px "Cairo", sans-serif';
      ctx2d.fillText("🎉 دمار شامل! المرحلة التالية", cx, cy - 10);
      ctx2d.fillStyle = "#e2e8f0";
      ctx2d.font = '600 14px "Cairo", sans-serif';
      ctx2d.fillText("جاري بناء قلعة جديدة...", cx, cy + 24);
    }
    ctx2d.restore();
  }

  let onDown = null;
  let onMove = null;
  let onUp = null;

  return {
    id: "angryHand",
    name: "Angry Birds",
    icon: "🎯",
    hint: "اسحب الطير بـ pinch • سحق سري: اقبض يدك (fist) فوق الوحوش أو البراميل • 👉 ليزر • كفين مفتوحين = نيزك!",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);
      score = 0;
      level = 1;
      generateLevel(false);

      const strip = document.createElement("div");
      strip.className = "control-strip";
      for (const bt of BIRD_TYPES) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `mini-btn${bt.id === birdType.id ? " active" : ""}`;
        btn.textContent = bt.label;
        btn.addEventListener("click", () => {
          birdType = bt;
          resetBird();
          strip.querySelectorAll(".mini-btn").forEach((el) => el.classList.remove("active"));
          btn.classList.add("active");
        });
        strip.appendChild(btn);
      }

      const restartBtn = document.createElement("button");
      restartBtn.type = "button";
      restartBtn.className = "hud-btn active";
      restartBtn.textContent = "إعادة المرحلة";
      restartBtn.addEventListener("click", () => generateLevel(false));

      const nextBtn = document.createElement("button");
      nextBtn.type = "button";
      nextBtn.className = "hud-btn";
      nextBtn.textContent = "مرحلة جديدة";
      nextBtn.addEventListener("click", () => generateLevel(true));

      const row = document.createElement("div");
      row.className = "extras-row";
      row.append(strip, restartBtn, nextBtn);
      ctx.extras.appendChild(row);

      onDown = (e) => {
        if (!bird || bird.launched) return;
        if (Math.hypot(e.clientX - bird.x, e.clientY - bird.y) < 90) pointerDragging = true;
      };
      onMove = (e) => {
        if (!pointerDragging || !bird || bird.launched) return;
        const dx = e.clientX - sling.x;
        const dy = e.clientY - sling.y;
        const dist = Math.min(MAX_PULL, Math.hypot(dx, dy));
        const ang = Math.atan2(dy, dx);
        bird.x = sling.x + Math.cos(ang) * dist;
        bird.y = sling.y + Math.sin(ang) * dist;
      };
      onUp = () => { if (pointerDragging) launchBird(); };
      window.addEventListener("pointerdown", onDown);
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },

    deactivate() {
      if (onDown) window.removeEventListener("pointerdown", onDown);
      if (onMove) window.removeEventListener("pointermove", onMove);
      if (onUp) window.removeEventListener("pointerup", onUp);
      canvas = null;
      ctx2d = null;
    },

    onResize(width, height) {
      resizeCanvas(width, height);
    },

    onFrame(state) {
      if (!ctx2d) return;
      const { hands, dt, timestamp } = state;
      const step = Math.min(dt || 0.016, 0.04);

      // 🔥 SECRET MAGIC MOVE 1: Direct Hand Fist CRUSH / SQUEEZE on pigs, blocks, or TNT!
      for (const h of hands) {
        if (h.fist) {
          for (const pig of pigs) {
            if (pig.alive && Math.hypot(h.center.x - pig.x, h.center.y - pig.y) < 88) {
              pig.alive = false;
              score += 350;
              spawnDebris(pig.x, pig.y, "#4ade80", 24);
              addPopup(pig.x, pig.y - 30, "✊ سحق سري! +350", "#4ade80");
              shakeMag = 10;
            }
          }
          for (const t of tnts) {
            if (t.alive && Math.hypot(h.center.x - t.x, h.center.y - t.y) < 85) {
              t.alive = false;
              explodeAt(t.x, t.y, 165, "🧨 فجّرته بقبضتك!");
            }
          }
          for (const b of blocks) {
            if (b.alive && Math.hypot(h.center.x - b.x, h.center.y - b.y) < 68) {
              b.alive = false;
              score += 80;
              spawnDebris(b.x, b.y, b.type === "glass" ? "#67e8f9" : "#f59e0b", 12);
            }
          }
        }

        // 🔥 SECRET MAGIC MOVE 2: Finger Gun Laser snipe!
        if (h.fingerGun.active && timestamp - lastLaserAt > 360) {
          lastLaserAt = timestamp;
          const sx = h.fingerGun.tip.x;
          const sy = h.fingerGun.tip.y;
          const tx = sx + h.fingerGun.dirX * 900;
          const ty = sy + h.fingerGun.dirY * 900;
          lasers.push({ x1: sx, y1: sy, x2: tx, y2: ty, life: 0, maxLife: 0.18 });
          // Check hit along ray
          for (const p of pigs) {
            if (!p.alive) continue;
            const d = Math.abs((ty - sy) * p.x - (tx - sx) * p.y + tx * sy - ty * sx) / (Math.hypot(ty - sy, tx - sx) || 1);
            if (d < p.r + 18) {
              p.alive = false;
              score += 280;
              spawnDebris(p.x, p.y, "#e879f9", 20);
              addPopup(p.x, p.y - 26, "⚡ قنص ليزر!", "#e879f9");
            }
          }
        }
      }

      // 🔥 SECRET MAGIC MOVE 3: Two Open Palms -> Meteor Strike on the fortress!
      if (hands.filter((h) => h.openPalm).length >= 2 && timestamp - lastMagicAt > 1800) {
        lastMagicAt = timestamp;
        const aliveTarget = pigs.find((p) => p.alive) || tnts.find((t) => t.alive) || blocks.find((b) => b.alive);
        if (aliveTarget) {
          meteors.push({ x: aliveTarget.x - 160, y: arena.y - 30, tx: aliveTarget.x, ty: aliveTarget.y, progress: 0 });
          addPopup(arena.x + arena.w / 2, arena.y + 85, "☄️ نيزك سحري!", "#fb923c");
        }
      }

      // Standard pinch grab / pull / release bird
      if (bird && !bird.launched && !pointerDragging) {
        if (!isGrabbed) {
          for (const h of hands) {
            if (h.pinch.active && Math.hypot(h.pinch.x - bird.x, h.pinch.y - bird.y) < 135) {
              isGrabbed = true;
              grabbedByHand = h.handedness;
              break;
            }
          }
        } else {
          const holder = hands.find((h) => h.handedness === grabbedByHand);
          if (holder && holder.pinch.active) {
            const dx = holder.pinch.x - sling.x;
            const dy = holder.pinch.y - sling.y;
            const dist = Math.min(MAX_PULL, Math.hypot(dx, dy));
            const ang = Math.atan2(dy, dx);
            bird.x = sling.x + Math.cos(ang) * dist;
            bird.y = sling.y + Math.sin(ang) * dist;
          } else {
            launchBird();
          }
        }
      }

      // Bird physics
      if (bird && bird.launched) {
        bird.vy += GRAVITY * step;
        bird.x += bird.vx * step;
        bird.y += bird.vy * step;

        if (bird.y + bird.r > groundY) {
          bird.y = groundY - bird.r;
          bird.vy *= -0.4;
          bird.vx *= 0.72;
          if (bird.type === "bomb") explodeAt(bird.x, bird.y, 145, "💣 قنبلة!");
        }

        for (const t of tnts) {
          if (t.alive && Math.hypot(bird.x - t.x, bird.y - t.y) < bird.r + 24) {
            t.alive = false;
            explodeAt(t.x, t.y, 165, "🧨 انفجار TNT!");
          }
        }
        for (const b of blocks) {
          if (!b.alive) continue;
          if (Math.abs(bird.x - b.x) < b.w / 2 + bird.r && Math.abs(bird.y - b.y) < b.h / 2 + bird.r) {
            b.hp -= bird.type === "yellow" ? 2 : 1;
            bird.vx *= 0.78;
            bird.vy *= 0.78;
            shakeMag = 7;
            if (b.hp <= 0) {
              b.alive = false;
              score += 80;
              spawnDebris(b.x, b.y, b.type === "glass" ? "#67e8f9" : "#f59e0b", 12);
            }
          }
        }
        for (const pig of pigs) {
          if (pig.alive && Math.hypot(bird.x - pig.x, bird.y - pig.y) < bird.r + pig.r) {
            pig.alive = false;
            score += 250;
            spawnDebris(pig.x, pig.y, "#4ade80", 22);
            if (bird.type === "bomb") explodeAt(bird.x, bird.y, 150, "💣 انفجار!");
          }
        }

        if (Math.hypot(bird.vx, bird.vy) < 48 || bird.x > arena.x + arena.w + 60 || bird.x < arena.x - 60) {
          bird.restTimer += step;
          if (bird.restTimer > 0.65) {
            if (!stageClear && pigs.every((p) => !p.alive)) {
              stageClear = true;
              stageClearAt = timestamp;
            } else if (shotsLeft > 0) resetBird();
            else generateLevel(false);
          }
        }
      }

      if (!stageClear && pigs.length > 0 && pigs.every((p) => !p.alive)) {
        stageClear = true;
        stageClearAt = timestamp;
      }
      if (stageClear && timestamp - stageClearAt > 1700) generateLevel(true);

      // Render
      ctx2d.save();
      if (shakeMag > 0.4) {
        ctx2d.translate((Math.random() - 0.5) * shakeMag, (Math.random() - 0.5) * shakeMag);
        shakeMag *= 0.85;
      } else shakeMag = 0;
      ctx2d.clearRect(-20, -20, viewW + 40, viewH + 40);

      drawArenaFrame();
      drawSlingshot();
      drawTrajectory();
      drawWorld(timestamp);
      drawBird();
      drawFrontBand();

      // Meteors
      for (let i = meteors.length - 1; i >= 0; i--) {
        const m = meteors[i];
        m.progress += step * 2.4;
        const mx = m.x + (m.tx - m.x) * m.progress;
        const my = m.y + (m.ty - m.y) * m.progress;
        ctx2d.save();
        ctx2d.fillStyle = "#fb923c";
        ctx2d.shadowColor = "#ef4444";
        ctx2d.shadowBlur = 28;
        ctx2d.beginPath();
        ctx2d.arc(mx, my, 24, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.restore();
        if (m.progress >= 1) {
          explodeAt(m.tx, m.ty, 165, "☄️ ضربة نيزكية!");
          meteors.splice(i, 1);
        }
      }

      // Lasers
      for (let i = lasers.length - 1; i >= 0; i--) {
        const l = lasers[i];
        l.life += step;
        if (l.life >= l.maxLife) { lasers.splice(i, 1); continue; }
        ctx2d.save();
        ctx2d.globalAlpha = 1 - l.life / l.maxLife;
        ctx2d.strokeStyle = "#e879f9";
        ctx2d.shadowColor = "#e879f9";
        ctx2d.shadowBlur = 18;
        ctx2d.lineWidth = 6;
        ctx2d.beginPath();
        ctx2d.moveTo(l.x1, l.y1);
        ctx2d.lineTo(l.x2, l.y2);
        ctx2d.stroke();
        ctx2d.restore();
      }

      // Debris
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += step;
        if (p.life >= p.maxLife) { particles.splice(i, 1); continue; }
        p.vy += 420 * step;
        p.x += p.vx * step;
        p.y += p.vy * step;
        ctx2d.save();
        ctx2d.globalAlpha = 1 - p.life / p.maxLife;
        ctx2d.fillStyle = p.color;
        ctx2d.fillRect(p.x, p.y, p.size, p.size);
        ctx2d.restore();
      }

      // Popups
      for (let i = popups.length - 1; i >= 0; i--) {
        const pp = popups[i];
        pp.life += step;
        if (pp.life >= pp.maxLife) { popups.splice(i, 1); continue; }
        pp.y -= 50 * step;
        ctx2d.save();
        ctx2d.globalAlpha = 1 - pp.life / pp.maxLife;
        ctx2d.textAlign = "center";
        ctx2d.font = '700 22px "Cairo", sans-serif';
        ctx2d.fillStyle = "#ffffff";
        ctx2d.shadowColor = pp.color;
        ctx2d.shadowBlur = 14;
        ctx2d.fillText(pp.text, pp.x, pp.y);
        ctx2d.restore();
      }

      drawHUD();
      ctx2d.restore();
    },
  };
}
