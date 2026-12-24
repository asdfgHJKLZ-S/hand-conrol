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
 * Exact match to v15_wxll2.jpg:
 * Soft gaussian-blurred frosted face mask anchored directly to FaceLandmarker,
 * plus cool blue hand-light glow when holding your hand/phone up!
 */
export function createFaceBlurMode() {
  let canvas = null;
  let ctx2d = null;
  let blurStrength = 26;
  let alwaysOn = true;

  function resizeCanvas(width, height) {
    if (!canvas || !ctx2d) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  return {
    id: "faceBlur",
    name: "تغبيش الوجه (v15)",
    icon: "🫧",
    hint: "مطابق لفيديو v15: تغبيش سينمائي ناعم على الوجه تلقائياً أو عند رفع اليد!",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);

      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = "hud-btn active";
      toggleBtn.textContent = "تفعيل دائم";
      toggleBtn.addEventListener("click", () => {
        alwaysOn = !alwaysOn;
        toggleBtn.classList.toggle("active", alwaysOn);
        toggleBtn.textContent = alwaysOn ? "تفعيل دائم" : "عند رفع اليد فقط";
      });

      const strip = document.createElement("div");
      strip.className = "control-strip";
      const lbl = document.createElement("span");
      lbl.className = "strip-label";
      lbl.textContent = "شدة التغبيش";
      const slider = document.createElement("input");
      slider.type = "range";
      slider.className = "thickness-slider";
      slider.min = "8";
      slider.max = "48";
      slider.value = String(blurStrength);
      slider.addEventListener("input", () => {
        blurStrength = Number(slider.value);
      });
      strip.append(lbl, slider);

      ctx.extras.append(strip, toggleBtn);
    },

    deactivate() {
      canvas = null;
      ctx2d = null;
    },

    onResize(width, height) {
      resizeCanvas(width, height);
    },

    onFrame(state, ctx) {
      if (!ctx2d) return;
      const { hands, face, width, height } = state;
      ctx2d.clearRect(0, 0, width, height);

      const active = alwaysOn || hands.length > 0;
      if (!active || !face) return;

      const { bbox } = face;
      const cx = bbox.x + bbox.width / 2;
      const cy = bbox.y + bbox.height * 0.48;
      const rx = bbox.width * 0.42;
      const ry = bbox.height * 0.52;

      const video = ctx.video;
      if (video && video.readyState >= 2) {
        const cover = getCoverRect(video.videoWidth, video.videoHeight, width, height);
        ctx2d.save();
        ctx2d.beginPath();
        ctx2d.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx2d.clip();
        ctx2d.filter = `blur(${blurStrength}px) brightness(1.08) contrast(0.92)`;
        ctx2d.translate(width, 0);
        ctx2d.scale(-1, 1);
        ctx2d.drawImage(video, width - cover.offsetX - cover.drawW, cover.offsetY, cover.drawW, cover.drawH);
        ctx2d.restore();
      }

      // Subtle cool screen-reflection rim glow matching v15_wxll2.jpg
      if (hands.length > 0) {
        const h = hands[0];
        ctx2d.save();
        const grad = ctx2d.createRadialGradient(h.center.x, h.center.y, 10, h.center.x, h.center.y, 160);
        grad.addColorStop(0, "rgba(125, 211, 252, 0.35)");
        grad.addColorStop(1, "rgba(125, 211, 252, 0)");
        ctx2d.fillStyle = grad;
        ctx2d.fillRect(0, 0, width, height);
        ctx2d.restore();
      }
    },
  };
}
