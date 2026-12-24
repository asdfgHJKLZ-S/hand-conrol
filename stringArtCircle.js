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
 * Studio-quality radial silk string-art flow field matching v16_wxll3.jpg:
 * High-res luminance + Sobel edge deflection bends 320 ultra-fine ruby & white
 * light fibers around the user's real face and shoulders inside a razor-sharp white ring.
 */
export function createStringArtCircleMode() {
  let canvas = null;
  let ctx2d = null;
  let sampleCanvas = null;
  let sampleCtx = null;

  let circle = { cx: 640, cy: 360, r: 220 };
  let isLocked = false;
  let lockBtnRef = null;
  let pinkyHoldStart = null;
  let keyHandler = null;

  const SAMPLE_SIZE = 160;

  function ensureSampler() {
    if (!sampleCanvas) {
      sampleCanvas = document.createElement("canvas");
      sampleCanvas.width = SAMPLE_SIZE;
      sampleCanvas.height = SAMPLE_SIZE;
      sampleCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });
    }
  }

  function resizeCanvas(width, height) {
    if (!isLocked) {
      circle = { cx: width / 2, cy: height / 2, r: Math.min(width, height) * 0.31 };
    }
    if (!canvas || !ctx2d) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function toggleLock(notify) {
    isLocked = !isLocked;
    if (lockBtnRef) {
      lockBtnRef.classList.toggle("active", isLocked);
      lockBtnRef.textContent = isLocked ? "🔒 مثبّت (فك القفل)" : "🔓 تثبيت (Space / الخنصر)";
    }
    notify?.(isLocked ? "تم تثبيت الدائرة 🔒" : "تم فك التثبيت 🔓");
  }

  return {
    id: "stringArtCircle",
    name: "بوابة الخيوط",
    icon: "🕸️",
    hint: "خيوط حريرية قرمزية وبيضاء تنسج حول ملامح وجهك الحقيقي داخل الدائرة!",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      ensureSampler();
      isLocked = false;
      resizeCanvas(ctx.width, ctx.height);

      lockBtnRef = document.createElement("button");
      lockBtnRef.type = "button";
      lockBtnRef.className = "hud-btn";
      lockBtnRef.textContent = "🔓 تثبيت (Space / الخنصر)";
      lockBtnRef.addEventListener("click", () => toggleLock(ctx.notify));
      ctx.extras.appendChild(lockBtnRef);

      keyHandler = (e) => {
        if (e.code === "Space" && document.activeElement?.tagName !== "BUTTON") {
          e.preventDefault();
          toggleLock(ctx.notify);
        }
      };
      window.addEventListener("keydown", keyHandler);
    },

    deactivate() {
      if (keyHandler) window.removeEventListener("keydown", keyHandler);
      canvas = null;
      ctx2d = null;
      lockBtnRef = null;
    },

    onResize(width, height) {
      resizeCanvas(width, height);
    },

    onFrame(state, ctx) {
      if (!ctx2d || !sampleCtx) return;
      const { hands, width, height, timestamp } = state;
      ctx2d.clearRect(0, 0, width, height);

      if (hands.some((h) => h.pinkyRaised)) {
        if (pinkyHoldStart === null) pinkyHoldStart = timestamp;
        else if (timestamp - pinkyHoldStart > 350) {
          toggleLock(ctx.notify);
          pinkyHoldStart = timestamp + 1500;
        }
      } else {
        pinkyHoldStart = null;
      }

      if (!isLocked) {
        if (hands.length >= 2) {
          const [a, b] = hands;
          const tx = (a.center.x + b.center.x) / 2;
          const ty = (a.center.y + b.center.y) / 2;
          const tr = Math.max(100, Math.min(360, Math.hypot(a.center.x - b.center.x, a.center.y - b.center.y) * 0.56));
          circle.cx += (tx - circle.cx) * 0.2;
          circle.cy += (ty - circle.cy) * 0.2;
          circle.r += (tr - circle.r) * 0.2;
        } else if (hands.length === 1) {
          circle.cx += (hands[0].center.x - circle.cx) * 0.14;
          circle.cy += (hands[0].center.y - circle.cy) * 0.14;
        }
      }

      const { cx, cy, r } = circle;
      const video = ctx.video;

      let imgData = null;
      if (video && video.readyState >= 2) {
        const cover = getCoverRect(video.videoWidth, video.videoHeight, width, height);
        const left = cx - r;
        const top = cy - r;
        const size = r * 2;
        const rawSrcX = ((width - (left + size) - cover.offsetX) / cover.drawW) * video.videoWidth;
        const rawSrcY = ((top - cover.offsetY) / cover.drawH) * video.videoHeight;
        const srcW = Math.min(video.videoWidth, (size / cover.drawW) * video.videoWidth);
        const srcH = Math.min(video.videoHeight, (size / cover.drawH) * video.videoHeight);
        const srcX = Math.max(0, Math.min(video.videoWidth - srcW, rawSrcX));
        const srcY = Math.max(0, Math.min(video.videoHeight - srcH, rawSrcY));

        sampleCtx.save();
        sampleCtx.clearRect(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
        sampleCtx.translate(SAMPLE_SIZE, 0);
        sampleCtx.scale(-1, 1);
        sampleCtx.drawImage(video, srcX, srcY, srcW, srcH, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
        sampleCtx.restore();
        imgData = sampleCtx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data;
      }

      ctx2d.save();
      ctx2d.beginPath();
      ctx2d.arc(cx, cy, r, 0, Math.PI * 2);
      ctx2d.clip();

      // Rich radial velvet crimson base
      const bg = ctx2d.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
      bg.addColorStop(0, "#24040c");
      bg.addColorStop(0.55, "#4c0818");
      bg.addColorStop(1, "#7f1d2e");
      ctx2d.fillStyle = bg;
      ctx2d.fillRect(cx - r, cy - r, r * 2, r * 2);

      // Subtle live silhouette depth behind silk fibers
      if (sampleCanvas) {
        ctx2d.save();
        ctx2d.globalAlpha = 0.24;
        ctx2d.filter = "grayscale(1) contrast(1.8) brightness(0.9)";
        ctx2d.drawImage(sampleCanvas, cx - r, cy - r, r * 2, r * 2);
        ctx2d.restore();
      }

      // 320 ultra-fine silky radial fibers bent organically by local luminance gradient
      if (imgData) {
        const rays = 320;
        const steps = 16;
        ctx2d.globalCompositeOperation = "lighter";
        ctx2d.lineWidth = 0.65;

        const lumAt = (px, py) => {
          const sx = Math.min(SAMPLE_SIZE - 1, Math.max(0, px));
          const sy = Math.min(SAMPLE_SIZE - 1, Math.max(0, py));
          const idx = (sy * SAMPLE_SIZE + sx) * 4;
          return (imgData[idx] * 0.299 + imgData[idx + 1] * 0.587 + imgData[idx + 2] * 0.114) / 255;
        };

        for (let i = 0; i < rays; i++) {
          const baseAngle = (i / rays) * Math.PI * 2;
          let angle = baseAngle;
          ctx2d.beginPath();

          for (let j = 0; j <= steps; j++) {
            const frac = j / steps;
            const rad = frac * r;
            const px = Math.round(SAMPLE_SIZE * 0.5 + Math.cos(angle) * frac * (SAMPLE_SIZE * 0.49));
            const py = Math.round(SAMPLE_SIZE * 0.5 + Math.sin(angle) * frac * (SAMPLE_SIZE * 0.49));

            const gx = lumAt(px + 2, py) - lumAt(px - 2, py);
            const gy = lumAt(px, py + 2) - lumAt(px, py - 2);
            const edge = gx * Math.sin(angle) - gy * Math.cos(angle);
            angle += edge * 0.22;

            const rx = cx + Math.cos(angle) * rad;
            const ry = cy + Math.sin(angle) * rad;
            if (j === 0) ctx2d.moveTo(rx, ry);
            else ctx2d.lineTo(rx, ry);
          }

          ctx2d.strokeStyle =
            i % 4 === 0
              ? "rgba(255, 232, 238, 0.28)"
              : i % 2 === 0
              ? "rgba(244, 63, 94, 0.22)"
              : "rgba(190, 18, 60, 0.2)";
          ctx2d.stroke();
        }
      }

      // Soft inner lens vignette for museum-grade finish
      ctx2d.globalCompositeOperation = "source-over";
      const vig = ctx2d.createRadialGradient(cx, cy, r * 0.65, cx, cy, r);
      vig.addColorStop(0, "rgba(0,0,0,0)");
      vig.addColorStop(1, "rgba(0,0,0,0.34)");
      ctx2d.fillStyle = vig;
      ctx2d.fillRect(cx - r, cy - r, r * 2, r * 2);
      ctx2d.restore();

      // Razor-sharp outer ring
      ctx2d.save();
      ctx2d.strokeStyle = isLocked ? "#4ade80" : "rgba(255, 255, 255, 0.94)";
      ctx2d.shadowColor = isLocked ? "#4ade80" : "rgba(255, 255, 255, 0.45)";
      ctx2d.shadowBlur = isLocked ? 18 : 10;
      ctx2d.lineWidth = isLocked ? 3.2 : 2.2;
      ctx2d.beginPath();
      ctx2d.arc(cx, cy, r, 0, Math.PI * 2);
      ctx2d.stroke();
      ctx2d.restore();
    },
  };
}
