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

const POWERS = [
  { id: "cyclops", label: "🔴 Optic Blast (1)", key: "Digit1" },
  { id: "doom", label: "🟢 Dr. Doom (2)", key: "Digit2" },
  { id: "sling", label: "🌀 Sling Portal (3)", key: "Digit3" },
  { id: "bifrost", label: "🌈 Bifrost (4)", key: "Digit4" },
  { id: "snap", label: "💨 Snap Ash (5)", key: "Digit5" },
];

export function createMainCharacterMode() {
  let canvas = null;
  let ctx2d = null;
  let viewW = 1280;
  let viewH = 720;

  let activePower = "cyclops";
  let bgCanvas = null;
  let countdown = 0;
  let countdownTimer = null;

  // Tropical beach image for Sling-Ring portal
  const beachImg = new Image();
  beachImg.src = "assets/tropical_beach.jpg";

  // State for active effects
  let portalOpen = false;
  let portalPos = { x: 640, y: 320 };
  let portalScale = 0;
  let portalTrail = [];

  let bifrostActive = false;
  let bifrostAlpha = 0;

  let snapActive = false;
  let ashParticles = [];
  let prevMiddlePinch = false;

  let keyHandler = null;
  let btnRefs = new Map();

  function resizeCanvas(width, height) {
    viewW = width;
    viewH = height;
    portalPos = { x: width * 0.5, y: height * 0.42 };
    if (!canvas || !ctx2d) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function captureCleanBackground(video, notify) {
    if (!video || video.readyState < 2) return;
    bgCanvas = document.createElement("canvas");
    bgCanvas.width = viewW;
    bgCanvas.height = viewH;
    const bctx = bgCanvas.getContext("2d");
    const cover = getCoverRect(video.videoWidth, video.videoHeight, viewW, viewH);
    bctx.translate(viewW, 0);
    bctx.scale(-1, 1);
    bctx.drawImage(video, viewW - cover.offsetX - cover.drawW, cover.offsetY, cover.drawW, cover.drawH);
    notify?.("تم التقاط الخلفية النظيفة بنجاح ✓");
  }

  function triggerAshDissolve(face, notify) {
    snapActive = true;
    ashParticles = [];
    const cx = face ? face.bbox.x + face.bbox.width / 2 : viewW / 2;
    const cy = face ? face.bbox.y + face.bbox.height / 2 : viewH / 2;
    for (let i = 0; i < 240; i++) {
      ashParticles.push({
        x: cx + (Math.random() - 0.5) * 280,
        y: cy + (Math.random() - 0.5) * 340,
        vx: 70 + Math.random() * 210,
        vy: -55 + (Math.random() - 0.5) * 110,
        size: 2.5 + Math.random() * 5,
        color: i % 3 === 0 ? "#cbd5e1" : i % 2 === 0 ? "#64748b" : "#f8fafc",
        life: 0,
        maxLife: 1.4 + Math.random() * 1.1,
      });
    }
    notify?.("💨 Snap! تفتّت إلى رماد...");
  }

  function setPower(id, notify) {
    activePower = id;
    bifrostActive = false;
    snapActive = false;
    btnRefs.forEach((b, pid) => b.classList.toggle("active", pid === id));
    const meta = POWERS.find((p) => p.id === id);
    if (meta && notify) notify(`القوة النشطة: ${meta.label}`);
  }

  function drawCyclopsLasers(face, timestamp) {
    if (!face?.landmarks?.length) return;
    const lm = face.landmarks;
    const leftEye = lm[159];
    const rightEye = lm[386];
    const nose = lm[1];
    if (!leftEye || !rightEye) return;

    // Head yaw/pitch vector drives laser direction continuously
    const eyeMidX = (leftEye.x + rightEye.x) / 2;
    const eyeMidY = (leftEye.y + rightEye.y) / 2;
    const dx = (nose.x - eyeMidX) * 18;
    const dy = (nose.y - eyeMidY - 12) * 14;
    const len = Math.max(viewW, viewH);
    const norm = Math.hypot(dx, dy) || 1;
    const tx = (dx / norm) * len * 0.65;
    const ty = (dy / norm) * len * 0.65;

    ctx2d.save();
    ctx2d.globalCompositeOperation = "lighter";
    [leftEye, rightEye].forEach((eye) => {
      const pulse = 1 + Math.sin(timestamp * 0.04) * 0.25;
      // Outer glowing red optic blast
      ctx2d.strokeStyle = "rgba(239, 68, 68, 0.85)";
      ctx2d.shadowColor = "#ef4444";
      ctx2d.shadowBlur = 34;
      ctx2d.lineWidth = 22 * pulse;
      ctx2d.lineCap = "round";
      ctx2d.beginPath();
      ctx2d.moveTo(eye.x, eye.y);
      ctx2d.lineTo(eye.x + tx, eye.y + ty);
      ctx2d.stroke();

      // White-hot inner core
      ctx2d.strokeStyle = "#fef2f2";
      ctx2d.lineWidth = 7 * pulse;
      ctx2d.stroke();

      // Eye flash orb
      ctx2d.fillStyle = "#ffffff";
      ctx2d.beginPath();
      ctx2d.arc(eye.x, eye.y, 12 * pulse, 0, Math.PI * 2);
      ctx2d.fill();
    });
    ctx2d.restore();
  }

  function drawDrDoomMaskAndEnergy(face, hands, timestamp) {
    if (face?.landmarks?.length) {
      const { bbox, landmarks } = face;
      const cx = bbox.x + bbox.width / 2;
      const cy = bbox.y + bbox.height / 2;
      const fw = bbox.width;
      const fh = bbox.height;
      const leftEye = landmarks[159];
      const rightEye = landmarks[386];

      ctx2d.save();
      // Metallic forged steel mask
      const steel = ctx2d.createLinearGradient(bbox.x, bbox.y, bbox.x + fw, bbox.y + fh);
      steel.addColorStop(0, "rgba(100, 116, 139, 0.92)");
      steel.addColorStop(0.5, "rgba(203, 213, 225, 0.86)");
      steel.addColorStop(1, "rgba(30, 41, 59, 0.94)");
      ctx2d.fillStyle = steel;
      ctx2d.strokeStyle = "#4ade80";
      ctx2d.shadowColor = "#22c55e";
      ctx2d.shadowBlur = 18;
      ctx2d.lineWidth = 2.6;
      ctx2d.beginPath();
      ctx2d.ellipse(cx, cy, fw * 0.4, fh * 0.5, 0, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.stroke();

      // Glowing green eye slits
      ctx2d.fillStyle = "#4ade80";
      [leftEye, rightEye].forEach((e) => {
        if (!e) return;
        ctx2d.beginPath();
        ctx2d.ellipse(e.x, e.y, fw * 0.09, fh * 0.032, 0, 0, Math.PI * 2);
        ctx2d.fill();
      });

      // Vertical steel faceplate seam & mouth grille
      ctx2d.strokeStyle = "rgba(15, 23, 42, 0.72)";
      ctx2d.lineWidth = 2.2;
      for (let i = -3; i <= 3; i++) {
        const vx = cx + i * (fw * 0.05);
        ctx2d.beginPath();
        ctx2d.moveTo(vx, cy + fh * 0.16);
        ctx2d.lineTo(vx, cy + fh * 0.36);
        ctx2d.stroke();
      }
      ctx2d.restore();
    }

    // Swirling green energy spheres/rings on both palms
    hands.forEach((h) => {
      const r = Math.max(46, Math.min(115, h.palmSize * viewW * 0.38));
      ctx2d.save();
      ctx2d.globalCompositeOperation = "lighter";
      ctx2d.translate(h.center.x, h.center.y);
      ctx2d.rotate(timestamp * 0.005);
      ctx2d.strokeStyle = "#4ade80";
      ctx2d.shadowColor = "#22c55e";
      ctx2d.shadowBlur = 24;
      ctx2d.lineWidth = 4;
      ctx2d.setLineDash([18, 8]);
      ctx2d.beginPath();
      ctx2d.arc(0, 0, r, 0, Math.PI * 2);
      ctx2d.stroke();
      ctx2d.rotate(-timestamp * 0.009);
      ctx2d.strokeStyle = "#bbf7d0";
      ctx2d.lineWidth = 2.2;
      ctx2d.beginPath();
      ctx2d.arc(0, 0, r * 0.62, 0, Math.PI * 2);
      ctx2d.stroke();
      ctx2d.restore();
    });
  }

  function drawSlingPortal(cx, cy, r, time) {
    ctx2d.save();
    ctx2d.beginPath();
    ctx2d.arc(cx, cy, r, 0, Math.PI * 2);
    ctx2d.clip();
    if (beachImg.complete && beachImg.naturalWidth > 0) {
      ctx2d.drawImage(beachImg, cx - r * 1.35, cy - r, r * 2.7, r * 2.0);
    } else {
      ctx2d.fillStyle = "#0ea5e9";
      ctx2d.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    ctx2d.restore();

    ctx2d.save();
    ctx2d.globalCompositeOperation = "lighter";
    ctx2d.translate(cx, cy);
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2 + time * 0.0045;
      const sx = Math.cos(a) * r;
      const sy = Math.sin(a) * r;
      ctx2d.strokeStyle = i % 2 === 0 ? "#fde047" : "#fb923c";
      ctx2d.lineWidth = 2;
      ctx2d.beginPath();
      ctx2d.moveTo(sx, sy);
      ctx2d.lineTo(sx - Math.sin(a) * 18, sy + Math.cos(a) * 18);
      ctx2d.stroke();
    }
    ctx2d.restore();
  }

  function drawBifrostBeam(x, alpha) {
    const bw = 220;
    const grad = ctx2d.createLinearGradient(x - bw / 2, 0, x + bw / 2, 0);
    grad.addColorStop(0, "rgba(239, 68, 68, 0)");
    grad.addColorStop(0.18, "rgba(239, 68, 68, 0.72)");
    grad.addColorStop(0.35, "rgba(250, 204, 21, 0.78)");
    grad.addColorStop(0.5, "rgba(255, 255, 255, 0.92)");
    grad.addColorStop(0.65, "rgba(34, 211, 238, 0.78)");
    grad.addColorStop(0.82, "rgba(168, 85, 247, 0.72)");
    grad.addColorStop(1, "rgba(168, 85, 247, 0)");
    ctx2d.save();
    ctx2d.globalCompositeOperation = "lighter";
    ctx2d.globalAlpha = alpha;
    ctx2d.fillStyle = grad;
    ctx2d.fillRect(x - bw / 2, 0, bw, viewH);
    ctx2d.restore();
  }

  return {
    id: "mainCharacter",
    name: "بطل خارق (S11)",
    icon: "🦸",
    hint: "Alt+Shift+1..5 للتبديل • Cyclops ليزر • Dr. Doom • Sling Portal • Bifrost • Snap!",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);
      btnRefs.clear();

      const row = document.createElement("div");
      row.className = "extras-row";

      const pStrip = document.createElement("div");
      pStrip.className = "control-strip";
      POWERS.forEach((p) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `mini-btn${p.id === activePower ? " active" : ""}`;
        b.textContent = p.label;
        b.addEventListener("click", () => setPower(p.id, ctx.notify));
        btnRefs.set(p.id, b);
        pStrip.appendChild(b);
      });

      const capBtn = document.createElement("button");
      capBtn.type = "button";
      capBtn.className = "hud-btn active";
      capBtn.textContent = "📸 التقط الخلفية (3ث)";
      capBtn.addEventListener("click", () => {
        if (countdownTimer) return;
        countdown = 3;
        ctx.notify("ابتعد عن الكاميرا 3 ثوانٍ...");
        countdownTimer = setInterval(() => {
          countdown -= 1;
          if (countdown <= 0) {
            clearInterval(countdownTimer);
            countdownTimer = null;
            captureCleanBackground(ctx.video, ctx.notify);
          }
        }, 1000);
      });

      row.append(pStrip, capBtn);
      ctx.extras.appendChild(row);

      keyHandler = (e) => {
        if (e.altKey && e.shiftKey) {
          const match = POWERS.find((p) => p.key === e.code);
          if (match) {
            e.preventDefault();
            setPower(match.id, ctx.notify);
          }
        }
      };
      window.addEventListener("keydown", keyHandler);
    },

    deactivate() {
      if (countdownTimer) clearInterval(countdownTimer);
      if (keyHandler) window.removeEventListener("keydown", keyHandler);
      countdownTimer = null;
      canvas = null;
      ctx2d = null;
    },

    onResize(width, height) {
      resizeCanvas(width, height);
    },

    onFrame(state, ctx) {
      if (!ctx2d) return;
      const { hands, face, dt, timestamp } = state;
      const step = Math.min(dt || 0.016, 0.05);
      ctx2d.clearRect(0, 0, viewW, viewH);

      // Draw clean background plate when dissolved by Bifrost or Snap
      if ((bifrostActive || snapActive) && bgCanvas) {
        ctx2d.save();
        ctx2d.globalAlpha = bifrostActive ? Math.min(1, bifrostAlpha * 1.1) : 1;
        ctx2d.drawImage(bgCanvas, 0, 0, viewW, viewH);
        ctx2d.restore();
      }

      if (activePower === "cyclops") {
        // Trigger on two_fingers near temple OR anytime face is visible in this slot
        drawCyclopsLasers(face, timestamp);
      } else if (activePower === "doom") {
        drawDrDoomMaskAndEnergy(face, hands, timestamp);
      } else if (activePower === "sling") {
        const h = hands[0];
        if (h && h.pointing.active) {
          portalTrail.push({ x: h.pointing.x, y: h.pointing.y, t: timestamp });
          if (portalTrail.length > 26) portalTrail.shift();
          // Open portal automatically once user waves a circle arc
          if (portalTrail.length > 14) {
            portalOpen = true;
            portalPos = {
              x: portalTrail.reduce((s, p) => s + p.x, 0) / portalTrail.length,
              y: portalTrail.reduce((s, p) => s + p.y, 0) / portalTrail.length,
            };
          }
        }
        portalScale += ((portalOpen ? 1 : 0) - portalScale) * 0.1;
        if (portalScale > 0.04) {
          drawSlingPortal(portalPos.x, portalPos.y, Math.min(viewW, viewH) * 0.25 * portalScale, timestamp);
        }
      } else if (activePower === "bifrost") {
        const fistHigh = hands.some((h) => h.fist && h.center.y < viewH * 0.42);
        if (fistHigh) bifrostActive = true;
        bifrostAlpha += ((bifrostActive ? 1 : 0) - bifrostAlpha) * 0.1;
        if (bifrostAlpha > 0.03) {
          drawBifrostBeam(face ? face.bbox.x + face.bbox.width / 2 : viewW / 2, bifrostAlpha);
        }
      } else if (activePower === "snap") {
        // Thumb + middle finger snap detection
        let middleSnap = false;
        for (const h of hands) {
          const d = Math.hypot(h.landmarks[4].x - h.landmarks[12].x, h.landmarks[4].y - h.landmarks[12].y);
          if (d < 40) middleSnap = true;
        }
        if (middleSnap && !prevMiddlePinch) {
          triggerAshDissolve(face, ctx.notify);
        }
        prevMiddlePinch = middleSnap;

        for (let i = ashParticles.length - 1; i >= 0; i--) {
          const p = ashParticles[i];
          p.life += step;
          if (p.life >= p.maxLife) { ashParticles.splice(i, 1); continue; }
          p.x += p.vx * step;
          p.y += p.vy * step;
          ctx2d.save();
          ctx2d.globalAlpha = 1 - p.life / p.maxLife;
          ctx2d.fillStyle = p.color;
          ctx2d.fillRect(p.x, p.y, p.size, p.size);
          ctx2d.restore();
        }
      }

      if (countdown > 0) {
        ctx2d.save();
        ctx2d.fillStyle = "rgba(8,13,26,0.85)";
        ctx2d.strokeStyle = "#22d3ee";
        ctx2d.lineWidth = 4;
        ctx2d.beginPath();
        ctx2d.arc(viewW / 2, viewH / 2, 66, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.stroke();
        ctx2d.fillStyle = "#fff";
        ctx2d.font = '700 60px "JetBrains Mono", monospace';
        ctx2d.textAlign = "center";
        ctx2d.textBaseline = "middle";
        ctx2d.fillText(String(countdown), viewW / 2, viewH / 2 + 4);
        ctx2d.restore();
      }
    },
  };
}
