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

export function createBeachPortalMode() {
  let canvas = null;
  let ctx2d = null;
  let viewW = 1280;
  let viewH = 720;

  // Photorealistic generated beach image
  const beachImg = new Image();
  beachImg.src = "assets/tropical_beach.jpg";

  // Background capture for real "disappear / cloak" effect!
  let bgCanvas = null;
  let isDisappeared = false;
  let vanishAlpha = 0;
  let countdown = 0;
  let countdownTimer = null;

  let portalOpen = true;
  let portalScale = 0.05;
  let portalPos = { x: 640, y: 320 };
  let lastToggleAt = 0;

  function resizeCanvas(width, height) {
    viewW = width;
    viewH = height;
    portalPos = { x: width * 0.5, y: height * 0.44 };
    if (!canvas || !ctx2d) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function captureEmptyBackground(video, notify) {
    if (!video || video.readyState < 2) return;
    bgCanvas = document.createElement("canvas");
    bgCanvas.width = viewW;
    bgCanvas.height = viewH;
    const bctx = bgCanvas.getContext("2d");
    const cover = getCoverRect(video.videoWidth, video.videoHeight, viewW, viewH);
    bctx.translate(viewW, 0);
    bctx.scale(-1, 1);
    bctx.drawImage(video, viewW - cover.offsetX - cover.drawW, cover.offsetY, cover.drawW, cover.drawH);
    if (notify) notify("تم التقاط خلفية الغرفة! الآن جرّب الاختفاء 🫥");
  }

  function startBgCountdown(video, notify) {
    if (countdownTimer) return;
    countdown = 3;
    notify?.("ابتعد عن الكاميرا 3 ثوانٍ لالتقاط الخلفية الفارغة...");
    countdownTimer = setInterval(() => {
      countdown -= 1;
      if (countdown <= 0) {
        clearInterval(countdownTimer);
        countdownTimer = null;
        captureEmptyBackground(video, notify);
      }
    }, 1000);
  }

  function drawPhotorealPortal(cx, cy, r, time) {
    ctx2d.save();
    ctx2d.beginPath();
    ctx2d.arc(cx, cy, r, 0, Math.PI * 2);
    ctx2d.clip();

    if (beachImg.complete && beachImg.naturalWidth > 0) {
      // Draw real photorealistic tropical beach inside the portal!
      ctx2d.drawImage(beachImg, cx - r * 1.35, cy - r, r * 2.7, r * 2.0);
    } else {
      ctx2d.fillStyle = "#0ea5e9";
      ctx2d.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    // Cinematic inner edge shadow vignette around tropical beach
    const vig = ctx2d.createRadialGradient(cx, cy, r * 0.68, cx, cy, r);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(251, 146, 60, 0.35)");
    ctx2d.fillStyle = vig;
    ctx2d.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx2d.restore();

    // Multi-layer swirling molten Dr. Strange sparks orbiting the portal rim!
    ctx2d.save();
    ctx2d.globalCompositeOperation = "lighter";
    ctx2d.translate(cx, cy);

    // Core hot ember ring
    ctx2d.strokeStyle = "#fb923c";
    ctx2d.shadowColor = "#f59e0b";
    ctx2d.shadowBlur = 32;
    ctx2d.lineWidth = 7;
    ctx2d.beginPath();
    ctx2d.arc(0, 0, r, 0, Math.PI * 2);
    ctx2d.stroke();

    ctx2d.strokeStyle = "#fef9c3";
    ctx2d.lineWidth = 2.5;
    ctx2d.beginPath();
    ctx2d.arc(0, 0, r, 0, Math.PI * 2);
    ctx2d.stroke();

    // 90 swirling tangential fire sparks shooting off the ring
    const sparkCount = 90;
    for (let i = 0; i < sparkCount; i++) {
      const a = (i / sparkCount) * Math.PI * 2 + time * 0.0042 + Math.sin(i * 7.3) * 0.1;
      const trailLen = 14 + (i % 5) * 8;
      const jitter = Math.sin(time * 0.015 + i * 2.1) * 6;
      const sx = Math.cos(a) * (r + jitter);
      const sy = Math.sin(a) * (r + jitter);
      // Tangent vector
      const tx = -Math.sin(a) * trailLen;
      const ty = Math.cos(a) * trailLen;

      ctx2d.strokeStyle = i % 3 === 0 ? "#ffffff" : i % 2 === 0 ? "#fde047" : "#fb923c";
      ctx2d.lineWidth = i % 4 === 0 ? 2.6 : 1.5;
      ctx2d.beginPath();
      ctx2d.moveTo(sx, sy);
      ctx2d.lineTo(sx + tx, sy + ty);
      ctx2d.stroke();
    }
    ctx2d.restore();
  }

  return {
    id: "beachPortal",
    name: "بوابة الشاطئ والاختفاء",
    icon: "🏝️",
    hint: "التقط الخلفية الفارغة أولاً للاختفاء الحقيقي • كف مفتوح لفتح بوابة الشاطئ الواقعية!",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);
      portalOpen = true;
      portalScale = 0.05;
      isDisappeared = false;
      vanishAlpha = 0;

      const row = document.createElement("div");
      row.className = "extras-row";

      const capBtn = document.createElement("button");
      capBtn.type = "button";
      capBtn.className = "hud-btn active";
      capBtn.textContent = "📸 التقط خلفية الغرفة (3ث)";
      capBtn.addEventListener("click", () => startBgCountdown(ctx.video, ctx.notify));

      const vanishBtn = document.createElement("button");
      vanishBtn.type = "button";
      vanishBtn.className = "hud-btn primary";
      vanishBtn.textContent = "🫥 اختفاء / ظهور";
      vanishBtn.addEventListener("click", () => {
        if (!bgCanvas) {
          ctx.notify("اضغط «التقط خلفية الغرفة» أولاً عشان تختفي بشكل واقعي!");
          return;
        }
        isDisappeared = !isDisappeared;
      });

      const portalBtn = document.createElement("button");
      portalBtn.type = "button";
      portalBtn.className = "hud-btn";
      portalBtn.textContent = "بوابة الشاطئ";
      portalBtn.addEventListener("click", () => {
        portalOpen = !portalOpen;
      });

      row.append(capBtn, vanishBtn, portalBtn);
      ctx.extras.appendChild(row);
    },

    deactivate() {
      if (countdownTimer) clearInterval(countdownTimer);
      countdownTimer = null;
      canvas = null;
      ctx2d = null;
    },

    onResize(width, height) {
      resizeCanvas(width, height);
    },

    onFrame(state) {
      if (!ctx2d) return;
      const { hands, width, height, timestamp } = state;
      ctx2d.clearRect(0, 0, width, height);

      // 1) Draw captured empty-room background over user when disappeared!
      const targetVanish = isDisappeared && bgCanvas ? 1.0 : 0.0;
      vanishAlpha += (targetVanish - vanishAlpha) * 0.14;
      if (vanishAlpha > 0.02 && bgCanvas) {
        ctx2d.save();
        ctx2d.globalAlpha = vanishAlpha;
        ctx2d.drawImage(bgCanvas, 0, 0, width, height);
        ctx2d.restore();
      }

      // 2) Open palm or two_fingers moves/toggles realistic beach portal
      if (hands.some((h) => h.openPalm) && timestamp - lastToggleAt > 1200) {
        lastToggleAt = timestamp;
        portalOpen = !portalOpen;
        if (bgCanvas) isDisappeared = portalOpen;
      }
      if (hands.length > 0 && portalOpen) {
        portalPos.x += (hands[0].center.x - portalPos.x) * 0.16;
        portalPos.y += (hands[0].center.y - portalPos.y) * 0.16;
      }

      const targetScale = portalOpen ? 1.0 : 0.0;
      portalScale += (targetScale - portalScale) * 0.14;
      if (portalScale > 0.04) {
        drawPhotorealPortal(
          portalPos.x,
          portalPos.y,
          Math.min(width, height) * 0.25 * portalScale,
          timestamp
        );
      }

      // 3) Countdown overlay during empty-room snapshot
      if (countdown > 0) {
        ctx2d.save();
        ctx2d.fillStyle = "rgba(8, 13, 26, 0.82)";
        ctx2d.strokeStyle = "#22d3ee";
        ctx2d.lineWidth = 4;
        ctx2d.beginPath();
        ctx2d.arc(width / 2, height / 2, 68, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.stroke();
        ctx2d.fillStyle = "#ffffff";
        ctx2d.font = '700 62px "JetBrains Mono", monospace';
        ctx2d.textAlign = "center";
        ctx2d.textBaseline = "middle";
        ctx2d.fillText(String(countdown), width / 2, height / 2 + 4);
        ctx2d.restore();
      }
    },
  };
}
