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

const HAND_BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

/**
 * Exact match to v11_riccardo.jpg:
 * Sharp monochrome white-on-black clinical HUD square with L-brackets,
 * tick rulers, crosshair face targeting lines, live mini ECG wave,
 * and glowing white clinical X-Ray skull + teeth + hand bones clipped INSIDE the square!
 */
export function createXrayScannerMode() {
  let canvas = null;
  let ctx2d = null;
  let box = { x: 420, y: 120, w: 300, h: 300 };
  let manualScale = 1.0;

  function resizeCanvas(width, height) {
    if (!canvas || !ctx2d) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawFaceCrosshair(ctx, face) {
    if (!face?.landmarks?.length) return;
    const lm = face.landmarks;
    const { bbox } = face;
    const cx = bbox.x + bbox.width / 2;
    const eyeL = lm[159] || { x: cx - bbox.width * 0.2, y: bbox.y + bbox.height * 0.38 };
    const eyeR = lm[386] || { x: cx + bbox.width * 0.2, y: bbox.y + bbox.height * 0.38 };
    const mouth = lm[13] || { x: cx, y: bbox.y + bbox.height * 0.72 };
    const chin = lm[152] || { x: cx, y: bbox.y + bbox.height * 0.94 };
    const top = lm[10] || { x: cx, y: bbox.y + bbox.height * 0.08 };

    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.72)";
    ctx.lineWidth = 1.1;
    // Vertical centerline + horizontal eye line + mouth line
    ctx.beginPath();
    ctx.moveTo(cx, top.y - 16);
    ctx.lineTo(cx, chin.y + 16);
    ctx.moveTo(bbox.x - 10, (eyeL.y + eyeR.y) / 2);
    ctx.lineTo(bbox.x + bbox.width + 10, (eyeL.y + eyeR.y) / 2);
    ctx.moveTo(bbox.x + 12, mouth.y);
    ctx.lineTo(bbox.x + bbox.width - 12, mouth.y);
    ctx.stroke();

    // Small white anchor squares exactly like v11_riccardo.jpg
    ctx.fillStyle = "#ffffff";
    [top, eyeL, eyeR, mouth, chin].forEach((p) => {
      ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
    });
    ctx.restore();
  }

  function drawClinicalSkull(ctx, face) {
    if (!face?.landmarks?.length) return;
    const lm = face.landmarks;
    const { bbox } = face;
    const cx = bbox.x + bbox.width / 2;
    const cy = bbox.y + bbox.height * 0.44;
    const fw = bbox.width;
    const fh = bbox.height;
    const eyeL = lm[159] || { x: cx - fw * 0.18, y: cy - fh * 0.04 };
    const eyeR = lm[386] || { x: cx + fw * 0.18, y: cy - fh * 0.04 };
    const nose = lm[1] || { x: cx, y: cy + fh * 0.08 };
    const mouth = lm[13] || { x: cx, y: cy + fh * 0.24 };
    const chin = lm[152] || { x: cx, y: bbox.y + fh * 0.94 };

    ctx.save();
    ctx.shadowColor = "#ffffff";
    ctx.shadowBlur = 14;
    ctx.strokeStyle = "rgba(255,255,255,0.92)";
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 2.4;

    // Cranium + mandible
    ctx.beginPath();
    ctx.ellipse(cx, cy - fh * 0.08, fw * 0.37, fh * 0.46, 0, Math.PI * 0.9, Math.PI * 2.1);
    ctx.quadraticCurveTo(cx + fw * 0.34, cy + fh * 0.26, chin.x + fw * 0.17, chin.y - fh * 0.08);
    ctx.quadraticCurveTo(chin.x, chin.y + fh * 0.04, chin.x - fw * 0.17, chin.y - fh * 0.08);
    ctx.quadraticCurveTo(cx - fw * 0.34, cy + fh * 0.26, cx - fw * 0.37, cy - fh * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Eye orbits (dark black clinical sockets)
    ctx.fillStyle = "rgba(0,0,0,0.9)";
    [eyeL, eyeR].forEach((e) => {
      ctx.beginPath();
      ctx.ellipse(e.x, e.y, fw * 0.11, fh * 0.085, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });

    // Nasal cavity
    ctx.beginPath();
    ctx.moveTo(nose.x, nose.y - fh * 0.07);
    ctx.lineTo(nose.x + fw * 0.055, nose.y + fh * 0.055);
    ctx.lineTo(nose.x - fw * 0.055, nose.y + fh * 0.055);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Teeth rows (crisp glowing white)
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    const tw = fw * 0.28;
    for (let i = 0; i < 8; i++) {
      const tx = mouth.x - tw / 2 + (i + 0.5) * (tw / 8);
      ctx.fillRect(tx - tw / 20, mouth.y - fh * 0.036, tw / 10, fh * 0.032);
      ctx.fillRect(tx - tw / 20, mouth.y + fh * 0.008, tw / 10, fh * 0.032);
    }
    ctx.restore();
  }

  return {
    id: "xrayScanner",
    name: "ماسح X-Ray",
    icon: "🦴",
    hint: "مطابق للفيديو: اسحب بـ pinch فوق نصف وجهك لمقارنة الطبيعي مع الجمجمة بالأشعة!",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);
      box = { x: ctx.width / 2 - 150, y: ctx.height / 2 - 150, w: 300, h: 300 };
      manualScale = 1.0;

      const sizeStrip = document.createElement("div");
      sizeStrip.className = "control-strip";
      const lbl = document.createElement("span");
      lbl.className = "strip-label";
      lbl.textContent = "حجم العدسة";
      const slider = document.createElement("input");
      slider.type = "range";
      slider.className = "thickness-slider";
      slider.min = "0.6";
      slider.max = "1.8";
      slider.step = "0.05";
      slider.value = "1";
      slider.addEventListener("input", () => {
        manualScale = Number(slider.value);
      });
      sizeStrip.append(lbl, slider);
      ctx.extras.appendChild(sizeStrip);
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
      const { hands, face, width, height, timestamp } = state;
      ctx2d.clearRect(0, 0, width, height);

      // Draw crisp face targeting crosshair outside the box too (just like v11_riccardo.jpg)
      drawFaceCrosshair(ctx2d, face);

      const pinching = hands.filter((h) => h.pinch.active);
      if (pinching.length >= 2) {
        const [a, b] = pinching;
        const tw = Math.max(160, Math.abs(b.pinch.x - a.pinch.x) + 60);
        const th = Math.max(160, Math.abs(b.pinch.y - a.pinch.y) + 60);
        box.x += ((a.pinch.x + b.pinch.x) / 2 - tw / 2 - box.x) * 0.24;
        box.y += ((a.pinch.y + b.pinch.y) / 2 - th / 2 - box.y) * 0.24;
        box.w += (tw - box.w) * 0.24;
        box.h += (th - box.h) * 0.24;
      } else if (pinching.length === 1) {
        const p = pinching[0].pinch;
        box.x += (p.x - box.w / 2 - box.x) * 0.26;
        box.y += (p.y - box.h / 2 - box.y) * 0.26;
      }

      const drawW = box.w * manualScale;
      const drawH = box.h * manualScale;
      const x = box.x + (box.w - drawW) / 2;
      const y = box.y + (box.h - drawH) / 2;
      const video = ctx.video;

      // Clipped monochrome clinical X-Ray lens
      ctx2d.save();
      ctx2d.beginPath();
      ctx2d.rect(x, y, drawW, drawH);
      ctx2d.clip();
      if (video && video.readyState >= 2) {
        const cover = getCoverRect(video.videoWidth, video.videoHeight, width, height);
        ctx2d.save();
        ctx2d.filter = "grayscale(1) invert(1) contrast(2.35) brightness(0.75)";
        ctx2d.translate(width, 0);
        ctx2d.scale(-1, 1);
        ctx2d.drawImage(video, width - cover.offsetX - cover.drawW, cover.offsetY, cover.drawW, cover.drawH);
        ctx2d.restore();
      }
      drawClinicalSkull(ctx2d, face);
      hands.forEach((h) => {
        ctx2d.strokeStyle = "#ffffff";
        ctx2d.lineWidth = 4;
        ctx2d.beginPath();
        HAND_BONES.forEach(([a, b]) => {
          ctx2d.moveTo(h.landmarks[a].x, h.landmarks[a].y);
          ctx2d.lineTo(h.landmarks[b].x, h.landmarks[b].y);
        });
        ctx2d.stroke();
      });
      ctx2d.restore();

      // Exact sharp white HUD frame, corner brackets, tick ruler & mini ECG waveform
      ctx2d.save();
      ctx2d.strokeStyle = "rgba(255,255,255,0.68)";
      ctx2d.lineWidth = 1.2;
      ctx2d.strokeRect(x, y, drawW, drawH);

      const bl = 20;
      ctx2d.strokeStyle = "#ffffff";
      ctx2d.lineWidth = 3;
      [
        [x, y, 1, 1],
        [x + drawW, y, -1, 1],
        [x, y + drawH, 1, -1],
        [x + drawW, y + drawH, -1, -1],
      ].forEach(([cx, cy, dx, dy]) => {
        ctx2d.beginPath();
        ctx2d.moveTo(cx + dx * bl, cy);
        ctx2d.lineTo(cx, cy);
        ctx2d.lineTo(cx, cy + dy * bl);
        ctx2d.stroke();
      });

      // Bottom tick ruler
      ctx2d.lineWidth = 1;
      for (let i = 0; i <= drawW; i += 10) {
        const th = i % 30 === 0 ? 10 : 5;
        ctx2d.beginPath();
        ctx2d.moveTo(x + i, y + drawH);
        ctx2d.lineTo(x + i, y + drawH - th);
        ctx2d.stroke();
      }

      // Right-side mini telemetry & waveform readout
      const rx = x + drawW + 12;
      ctx2d.fillStyle = "rgba(255,255,255,0.9)";
      ctx2d.font = '600 10px "JetBrains Mono", monospace';
      ctx2d.fillText(`SCAN // ${Math.round(drawW)}x${Math.round(drawH)}`, rx, y + 14);
      ctx2d.fillText(`POS [${Math.round(x)}, ${Math.round(y)}]`, rx, y + 28);
      ctx2d.strokeStyle = "rgba(255,255,255,0.8)";
      ctx2d.beginPath();
      for (let i = 0; i < 64; i += 2) {
        const wy = y + 48 + Math.sin(timestamp * 0.015 + i * 0.35) * 6;
        if (i === 0) ctx2d.moveTo(rx + i, wy);
        else ctx2d.lineTo(rx + i, wy);
      }
      ctx2d.stroke();
      ctx2d.restore();
    },
  };
}
