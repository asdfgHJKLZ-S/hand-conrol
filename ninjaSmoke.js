function getCoverRect(vw, vh, w, h) {
  if (!vw || !vh) return { drawW: w, drawH: h, offsetX: 0, offsetY: 0 };
  const va = vw / vh;
  const wa = w / h;
  if (va > wa) {
    const drawH = h;
    const drawW = h * va;
    return { drawW, drawH, offsetX: (w - drawW) / 2, offsetY: 0 };
  }
  const drawW = w;
  const drawH = w / va;
  return { drawW, drawH, offsetX: 0, offsetY: (h - drawH) / 2 };
}

/**
 * Exact match to v08_nico2.jpg:
 * Captures empty room background -> Ninja hand sign triggers POOF! sound,
 * billowing cartoon smoke puffs, spinning bark-textured wooden substitution log,
 * and actually hides you inside the captured background!
 */
export function createNinjaSmokeMode() {
  let canvas = null;
  let ctx2d = null;
  let viewW = 1280;
  let viewH = 720;

  let bgCanvas = null;
  let vanished = false;
  let vanishAlpha = 0;
  let puffs = [];
  let logs = [];
  let lastPoofAt = 0;
  let countdown = 0;
  let countdownTimer = null;
  let audioCtx = null;

  function playPoofSound() {
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
      }
      if (!audioCtx) return;
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
      const now = audioCtx.currentTime;
      const len = Math.floor(audioCtx.sampleRate * 0.35);
      const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
      }
      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      const filter = audioCtx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(220, now + 0.34);
      const gain = audioCtx.createGain();
      gain.gain.value = 0.36;
      src.connect(filter).connect(gain).connect(audioCtx.destination);
      src.start(now);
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

  function captureBg(video, notify) {
    if (!video || video.readyState < 2) return;
    bgCanvas = document.createElement("canvas");
    bgCanvas.width = viewW;
    bgCanvas.height = viewH;
    const bctx = bgCanvas.getContext("2d");
    const cover = getCoverRect(video.videoWidth, video.videoHeight, viewW, viewH);
    bctx.translate(viewW, 0);
    bctx.scale(-1, 1);
    bctx.drawImage(video, viewW - cover.offsetX - cover.drawW, cover.offsetY, cover.drawW, cover.drawH);
    notify?.("تم حفظ الخلفية! الآن اعمل إشارة النينجا لتختفي 🥷");
  }

  function triggerPoof(x, y) {
    playPoofSound();
    if (bgCanvas) vanished = !vanished;
    for (let i = 0; i < 28; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 50 + Math.random() * 210;
      puffs.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 45,
        r: 44 + Math.random() * 62,
        life: 0,
        maxLife: 1.5 + Math.random() * 0.6,
      });
    }
    logs.push({ x, y, vy: -270, vx: (Math.random() - 0.5) * 60, rot: -0.3, vrot: 5.5, life: 0, maxLife: 1.8 });
  }

  function drawRealisticLog(l) {
    ctx2d.save();
    ctx2d.translate(l.x, l.y);
    ctx2d.rotate(l.rot);
    // Bark body
    const g = ctx2d.createLinearGradient(0, -24, 0, 24);
    g.addColorStop(0, "#78350f");
    g.addColorStop(0.5, "#92400e");
    g.addColorStop(1, "#451a03");
    ctx2d.fillStyle = g;
    ctx2d.strokeStyle = "#3f1d0b";
    ctx2d.lineWidth = 2.5;
    ctx2d.beginPath();
    ctx2d.roundRect(-52, -22, 104, 44, 12);
    ctx2d.fill();
    ctx2d.stroke();

    // Bark groove lines
    ctx2d.strokeStyle = "rgba(255,255,255,0.12)";
    ctx2d.lineWidth = 1.6;
    for (let y = -12; y <= 12; y += 8) {
      ctx2d.beginPath();
      ctx2d.moveTo(-40, y);
      ctx2d.lineTo(36, y);
      ctx2d.stroke();
    }

    // Cut wood end-grain face with rings
    ctx2d.fillStyle = "#fde68a";
    ctx2d.strokeStyle = "#78350f";
    ctx2d.lineWidth = 2;
    ctx2d.beginPath();
    ctx2d.ellipse(46, 0, 12, 22, 0, 0, Math.PI * 2);
    ctx2d.fill();
    ctx2d.stroke();
    ctx2d.strokeStyle = "#b45309";
    ctx2d.lineWidth = 1.4;
    ctx2d.beginPath();
    ctx2d.ellipse(46, 0, 6, 12, 0, 0, Math.PI * 2);
    ctx2d.stroke();
    ctx2d.restore();
  }

  return {
    id: "ninjaSmoke",
    name: "نينجا ودخان",
    icon: "🥷",
    hint: "التقط الخلفية الفارغة أولاً، ثم قرّب يديك لتختفي وتترك جذع الشجرة + دخان وصوت POOF!",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);
      puffs = [];
      logs = [];
      vanished = false;
      vanishAlpha = 0;

      const capBtn = document.createElement("button");
      capBtn.type = "button";
      capBtn.className = "hud-btn active";
      capBtn.textContent = "📸 التقط خلفية الغرفة (3ث)";
      capBtn.addEventListener("click", () => {
        if (countdownTimer) return;
        countdown = 3;
        ctx.notify("ابتعد عن الكاميرا 3 ثوانٍ...");
        countdownTimer = setInterval(() => {
          countdown -= 1;
          if (countdown <= 0) {
            clearInterval(countdownTimer);
            countdownTimer = null;
            captureBg(ctx.video, ctx.notify);
          }
        }, 1000);
      });

      const poofBtn = document.createElement("button");
      poofBtn.type = "button";
      poofBtn.className = "hud-btn primary";
      poofBtn.textContent = "💨 POOF!";
      poofBtn.addEventListener("click", () => triggerPoof(viewW / 2, viewH / 2));

      ctx.extras.append(capBtn, poofBtn);
    },

    deactivate() {
      if (countdownTimer) clearInterval(countdownTimer);
      countdownTimer = null;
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
      const { hands, dt, timestamp } = state;
      const step = Math.min(dt || 0.016, 0.05);

      if (hands.length >= 2) {
        const [a, b] = hands;
        const d = Math.hypot(a.center.x - b.center.x, a.center.y - b.center.y);
        if (d < 165 && timestamp - lastPoofAt > 1400) {
          lastPoofAt = timestamp;
          triggerPoof((a.center.x + b.center.x) / 2, (a.center.y + b.center.y) / 2);
        }
      }

      ctx2d.clearRect(0, 0, viewW, viewH);

      // Draw empty background to hide user after POOF!
      vanishAlpha += ((vanished && bgCanvas ? 1 : 0) - vanishAlpha) * 0.16;
      if (vanishAlpha > 0.02 && bgCanvas) {
        ctx2d.save();
        ctx2d.globalAlpha = vanishAlpha;
        ctx2d.drawImage(bgCanvas, 0, 0, viewW, viewH);
        ctx2d.restore();
      }

      for (let i = logs.length - 1; i >= 0; i--) {
        const l = logs[i];
        l.life += step;
        if (l.life >= l.maxLife) { logs.splice(i, 1); continue; }
        l.vy += 680 * step;
        l.x += l.vx * step;
        l.y += l.vy * step;
        l.rot += l.vrot * step;
        drawRealisticLog(l);
      }

      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.life += step;
        if (p.life >= p.maxLife) { puffs.splice(i, 1); continue; }
        p.x += p.vx * step;
        p.y += p.vy * step;
        p.vx *= 0.94;
        p.vy *= 0.94;
        ctx2d.save();
        ctx2d.globalAlpha = (1 - p.life / p.maxLife) * 0.94;
        ctx2d.fillStyle = "#f1f5f9";
        ctx2d.beginPath();
        ctx2d.arc(p.x, p.y, p.r * (0.7 + (p.life / p.maxLife) * 0.72), 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.restore();
      }

      if (countdown > 0) {
        ctx2d.save();
        ctx2d.fillStyle = "rgba(8,13,26,0.84)";
        ctx2d.strokeStyle = "#22d3ee";
        ctx2d.lineWidth = 4;
        ctx2d.beginPath();
        ctx2d.arc(viewW / 2, viewH / 2, 66, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.stroke();
        ctx2d.fillStyle = "#ffffff";
        ctx2d.font = '700 60px "JetBrains Mono", monospace';
        ctx2d.textAlign = "center";
        ctx2d.textBaseline = "middle";
        ctx2d.fillText(String(countdown), viewW / 2, viewH / 2 + 4);
        ctx2d.restore();
      }
    },
  };
}
