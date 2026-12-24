const FILTERS = [
  { id: "xray", label: "أشعة إكس", border: "#67e8f9" },
  { id: "tile_split", label: "موزاييك (v05)", border: "#facc15" },
  { id: "thermal", label: "حراري / نيون", border: "#fb923c" },
  { id: "pixelate", label: "بيكسلات / تشويش", border: "#a3e635" },
  { id: "cyberpunk", label: "Cyberpunk", border: "#e879f9" },
];

const SHAPES = [
  { id: "auto", label: "تلقائي" },
  { id: "rect", label: "مربع" },
  { id: "triangle", label: "مثلث" },
  { id: "circle", label: "دائرة" },
];

/**
 * Compute exact object-fit: cover rectangle matching the mirrored <video> element.
 */
function getCoverRect(videoWidth, videoHeight, viewWidth, viewHeight) {
  if (!videoWidth || !videoHeight || !viewWidth || !viewHeight) {
    return { drawW: viewWidth, drawH: viewHeight, offsetX: 0, offsetY: 0 };
  }
  const videoAspect = videoWidth / videoHeight;
  const viewAspect = viewWidth / viewHeight;
  let drawW, drawH, offsetX, offsetY;
  if (videoAspect > viewAspect) {
    drawH = viewHeight;
    drawW = viewHeight * videoAspect;
    offsetX = (viewWidth - drawW) / 2;
    offsetY = 0;
  } else {
    drawW = viewWidth;
    drawH = viewWidth / videoAspect;
    offsetX = 0;
    offsetY = (viewHeight - drawH) / 2;
  }
  return { drawW, drawH, offsetX, offsetY };
}

/**
 * Thermal color ramp LUT (256 entries, RGBA) from deep indigo -> magenta -> red -> orange -> yellow -> white.
 */
function buildThermalLUT() {
  const lut = new Uint8ClampedArray(256 * 4);
  const stops = [
    [0, [14, 10, 56]],
    [55, [88, 12, 130]],
    [115, [206, 26, 98]],
    [175, [252, 118, 18]],
    [225, [254, 232, 74]],
    [255, [255, 255, 245]],
  ];
  for (let i = 0; i < 256; i++) {
    let a = stops[0];
    let b = stops[stops.length - 1];
    for (let s = 0; s < stops.length - 1; s++) {
      if (i >= stops[s][0] && i <= stops[s + 1][0]) {
        a = stops[s];
        b = stops[s + 1];
        break;
      }
    }
    const t = b[0] === a[0] ? 0 : (i - a[0]) / (b[0] - a[0]);
    const idx = i * 4;
    lut[idx] = Math.round(a[1][0] + (b[1][0] - a[1][0]) * t);
    lut[idx + 1] = Math.round(a[1][1] + (b[1][1] - a[1][1]) * t);
    lut[idx + 2] = Math.round(a[1][2] + (b[1][2] - a[1][2]) * t);
    lut[idx + 3] = 255;
  }
  return lut;
}

const THERMAL_LUT = buildThermalLUT();

function smoothPoint(prev, next, alpha = 0.28) {
  if (!prev) return { x: next.x, y: next.y };
  return {
    x: prev.x + (next.x - prev.x) * alpha,
    y: prev.y + (next.y - prev.y) * alpha,
  };
}

function orderQuadPoints(points) {
  const cx = points.reduce((s, p) => s + p.x, 0) / points.length;
  const cy = points.reduce((s, p) => s + p.y, 0) / points.length;
  return [...points].sort(
    (a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx)
  );
}

export function createPortalShapesMode() {
  let canvas = null;
  let ctx2d = null;
  let fxCanvas = null;
  let fxCtx = null;

  let activeFilter = "xray";
  let shapeMode = "auto";
  let smoothedVertices = null;
  let smoothedCircle = null;

  // Multi-pin / Freeze state with Pinky Trigger instant lock (0.3s hold)
  let pinnedPortals = []; // [{ geometry, filterId, lockedAt }]
  let lastLiveGeo = null;
  let pinkyHoldStart = null;
  let pinkyCooldownUntil = 0;
  let countdownValue = 0;
  let countdownTimer = null;
  let pinBtnRef = null;
  let countdownBtnRef = null;
  let clearAllBtnRef = null;
  let keydownHandler = null;
  let notifyRef = null;

  const PINKY_HOLD_MS = 300;
  const PINKY_COOLDOWN_MS = 1200;

  function cloneGeometry(geo) {
    if (!geo) return null;
    if (geo.type === "circle") {
      return { type: "circle", cx: geo.cx, cy: geo.cy, r: geo.r };
    }
    return {
      type: "poly",
      shape: geo.shape,
      points: geo.points.map((p) => ({ x: p.x, y: p.y })),
    };
  }

  function updatePinButtons() {
    if (clearAllBtnRef) {
      const count = pinnedPortals.length;
      clearAllBtnRef.classList.toggle("hidden", count === 0);
      clearAllBtnRef.textContent = count > 0 ? `مسح الكل (${count})` : "مسح الكل";
    }
    if (countdownBtnRef) {
      countdownBtnRef.classList.toggle("active", countdownValue > 0);
      countdownBtnRef.textContent =
        countdownValue > 0 ? `جاري التثبيت... ${countdownValue}` : "تثبيت بعد 3 ثوانٍ";
    }
  }

  function pinCurrentShape(notify) {
    const source = lastLiveGeo;
    if (!source) {
      if (notify) notify("ارفع كلتا يديك لتشكيل بوابة أولاً");
      return;
    }
    pinnedPortals.push({
      geometry: cloneGeometry(source),
      filterId: activeFilter,
      lockedAt: performance.now(),
    });
    updatePinButtons();
    if (notify) notify(`تم القفل ✓ Locked / مثبّت (#${pinnedPortals.length})`);
  }

  function startCountdownPin(notify) {
    if (countdownTimer) return;
    countdownValue = 3;
    updatePinButtons();
    if (notify) notify("اثبت على الوضعية... 3");

    countdownTimer = setInterval(() => {
      countdownValue -= 1;
      if (countdownValue <= 0) {
        clearInterval(countdownTimer);
        countdownTimer = null;
        countdownValue = 0;
        pinCurrentShape(notify);
      }
      updatePinButtons();
    }, 1000);
  }

  function clearAllPinned(notify) {
    if (pinnedPortals.length === 0) return;
    pinnedPortals = [];
    updatePinButtons();
    if (notify) notify("تم مسح جميع الأشكال المثبتة");
  }

  function resizeCanvas(width, height) {
    if (!canvas || !ctx2d) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function ensureOffscreen(w, h) {
    if (!fxCanvas) {
      fxCanvas = document.createElement("canvas");
      fxCtx = fxCanvas.getContext("2d", { willReadFrequently: true });
    }
    if (fxCanvas.width !== w || fxCanvas.height !== h) {
      fxCanvas.width = w;
      fxCanvas.height = h;
    }
  }

  function drawMirroredVideo(targetCtx, video, width, height, filterStr = "none") {
    if (!video || video.readyState < 2) return;
    const cover = getCoverRect(video.videoWidth, video.videoHeight, width, height);
    targetCtx.save();
    targetCtx.filter = filterStr;
    targetCtx.translate(width, 0);
    targetCtx.scale(-1, 1);
    // Because we flipped X, compute mirrored offsetX
    const mirroredOffsetX = width - cover.offsetX - cover.drawW;
    targetCtx.drawImage(video, mirroredOffsetX, cover.offsetY, cover.drawW, cover.drawH);
    targetCtx.restore();
  }

  function applyFilterInsideClip(video, width, height, timestamp, filterId = activeFilter) {
    if (!video || video.readyState < 2) return;

    if (filterId === "tile_split") {
      // Exact match to v05_hnrq.jpg: 3x3 split-screen scrambled collage inside the yellow box!
      const tw = 360;
      const th = 270;
      ensureOffscreen(tw, th);
      drawMirroredVideo(fxCtx, video, tw, th, "contrast(1.15) grayscale(0.45)");
      const grid = 3;
      const cellW = width / grid;
      const cellH = height / grid;
      const srcCellW = tw / grid;
      const srcCellH = th / grid;
      const order = [4, 2, 7, 0, 5, 1, 8, 3, 6];
      ctx2d.save();
      for (let i = 0; i < grid * grid; i++) {
        const dx = (i % grid) * cellW;
        const dy = Math.floor(i / grid) * cellH;
        const sIdx = order[i];
        const sx = (sIdx % grid) * srcCellW;
        const sy = Math.floor(sIdx / grid) * srcCellH;
        ctx2d.drawImage(fxCanvas, sx, sy, srcCellW, srcCellH, dx, dy, cellW, cellH);
      }
      ctx2d.restore();
      return;
    }

    if (filterId === "xray") {
      drawMirroredVideo(
        ctx2d,
        video,
        width,
        height,
        "grayscale(1) invert(1) contrast(1.85) brightness(1.06)"
      );
      ctx2d.save();
      ctx2d.fillStyle = "rgba(34, 211, 238, 0.14)";
      ctx2d.globalCompositeOperation = "screen";
      ctx2d.fillRect(0, 0, width, height);
      ctx2d.restore();
      return;
    }

    if (filterId === "cyberpunk") {
      const hue = Math.round((timestamp * 0.06) % 360);
      drawMirroredVideo(
        ctx2d,
        video,
        width,
        height,
        `hue-rotate(${hue}deg) saturate(2.8) contrast(1.28) brightness(1.05)`
      );
      ctx2d.save();
      const grad = ctx2d.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, "rgba(232, 121, 249, 0.16)");
      grad.addColorStop(1, "rgba(34, 211, 238, 0.16)");
      ctx2d.globalCompositeOperation = "overlay";
      ctx2d.fillStyle = grad;
      ctx2d.fillRect(0, 0, width, height);
      ctx2d.restore();
      return;
    }

    if (filterId === "thermal") {
      const tw = 160;
      const th = Math.max(90, Math.round((height / width) * tw));
      ensureOffscreen(tw, th);
      drawMirroredVideo(fxCtx, video, tw, th, "contrast(1.35) brightness(1.02)");
      const img = fxCtx.getImageData(0, 0, tw, th);
      const data = img.data;
      for (let i = 0; i < data.length; i += 4) {
        const lum = Math.min(
          255,
          Math.max(0, Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114))
        );
        const li = lum * 4;
        data[i] = THERMAL_LUT[li];
        data[i + 1] = THERMAL_LUT[li + 1];
        data[i + 2] = THERMAL_LUT[li + 2];
        data[i + 3] = 255;
      }
      fxCtx.putImageData(img, 0, 0);
      ctx2d.save();
      ctx2d.imageSmoothingEnabled = true;
      ctx2d.drawImage(fxCanvas, 0, 0, width, height);
      ctx2d.restore();
      return;
    }

    if (filterId === "pixelate") {
      const block = 14;
      const pw = Math.max(32, Math.round(width / block));
      const ph = Math.max(20, Math.round(height / block));
      ensureOffscreen(pw, ph);
      drawMirroredVideo(fxCtx, video, pw, ph, "contrast(1.2) saturate(1.5)");

      ctx2d.save();
      ctx2d.imageSmoothingEnabled = false;
      ctx2d.drawImage(fxCanvas, 0, 0, width, height);

      // Subtle animated digital glitch bands
      const glitchTick = Math.floor(timestamp / 90);
      const bandY = ((glitchTick * 73) % Math.max(1, height - 30));
      ctx2d.globalAlpha = 0.26;
      ctx2d.fillStyle = glitchTick % 2 === 0 ? "#22d3ee" : "#e879f9";
      ctx2d.fillRect(0, bandY, width, 6);

      // Subtle scanlines
      ctx2d.globalAlpha = 0.18;
      ctx2d.fillStyle = "#000000";
      for (let y = 0; y < height; y += 6) {
        ctx2d.fillRect(0, y, width, 2);
      }
      ctx2d.restore();
    }
  }

  function detectPortalGeometry(hands) {
    if (hands.length < 2) return null;
    const sorted = [...hands].sort((a, b) => a.center.x - b.center.x);
    const left = sorted[0];
    const right = sorted[1];

    const lThumb = left.landmarks[4];
    const lIndex = left.landmarks[8];
    const rThumb = right.landmarks[4];
    const rIndex = right.landmarks[8];

    const thumbDist = Math.hypot(lThumb.x - rThumb.x, lThumb.y - rThumb.y);
    const indexDist = Math.hypot(lIndex.x - rIndex.x, lIndex.y - rIndex.y);
    const handsDist = Math.hypot(
      left.center.x - right.center.x,
      left.center.y - right.center.y
    );

    // Choose shape automatically or use manual override
    let resolvedShape = shapeMode;
    if (resolvedShape === "auto") {
      if (thumbDist < handsDist * 0.42 && indexDist > thumbDist * 1.35) {
        resolvedShape = "triangle";
      } else if (indexDist < handsDist * 0.42 && thumbDist > indexDist * 1.35) {
        resolvedShape = "triangle";
      } else if (left.pinch.active && right.pinch.active) {
        resolvedShape = "circle";
      } else {
        resolvedShape = "rect";
      }
    }

    if (resolvedShape === "circle") {
      const cx = (left.center.x + right.center.x) / 2;
      const cy = (left.center.y + right.center.y) / 2;
      const r = Math.max(48, handsDist * 0.56);
      return { type: "circle", cx, cy, r };
    }

    if (resolvedShape === "triangle") {
      const thumbsCloser = thumbDist <= indexDist;
      const verts = thumbsCloser
        ? [
            { x: (lThumb.x + rThumb.x) / 2, y: (lThumb.y + rThumb.y) / 2 },
            { x: lIndex.x, y: lIndex.y },
            { x: rIndex.x, y: rIndex.y },
          ]
        : [
            { x: (lIndex.x + rIndex.x) / 2, y: (lIndex.y + rIndex.y) / 2 },
            { x: lThumb.x, y: lThumb.y },
            { x: rThumb.x, y: rThumb.y },
          ];
      return { type: "poly", shape: "triangle", points: orderQuadPoints(verts) };
    }

    // Default rectangle / quad connecting both hands' thumb and index tips
    const rawQuad = orderQuadPoints([
      { x: lThumb.x, y: lThumb.y },
      { x: lIndex.x, y: lIndex.y },
      { x: rIndex.x, y: rIndex.y },
      { x: rThumb.x, y: rThumb.y },
    ]);
    return { type: "poly", shape: "rect", points: rawQuad };
  }

  function tracePortalPath(geometry) {
    ctx2d.beginPath();
    if (geometry.type === "circle") {
      ctx2d.arc(geometry.cx, geometry.cy, geometry.r, 0, Math.PI * 2);
      ctx2d.closePath();
      return;
    }
    const pts = geometry.points;
    ctx2d.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx2d.lineTo(pts[i].x, pts[i].y);
    }
    ctx2d.closePath();
  }

  function drawPortalBorder(geometry, borderColor, timestamp) {
    ctx2d.save();
    tracePortalPath(geometry);
    ctx2d.strokeStyle = borderColor;
    ctx2d.shadowColor = borderColor;
    ctx2d.shadowBlur = 18 + Math.sin(timestamp * 0.008) * 6;
    ctx2d.lineWidth = 3.2;
    ctx2d.stroke();

    // Inner bright highlight rim
    ctx2d.shadowBlur = 0;
    ctx2d.strokeStyle = "rgba(255, 255, 255, 0.72)";
    ctx2d.lineWidth = 1.2;
    ctx2d.stroke();

    // Vertex anchor dots for polygon portals
    if (geometry.type === "poly") {
      for (const p of geometry.points) {
        ctx2d.beginPath();
        ctx2d.arc(p.x, p.y, 5.5, 0, Math.PI * 2);
        ctx2d.fillStyle = "#ffffff";
        ctx2d.shadowColor = borderColor;
        ctx2d.shadowBlur = 10;
        ctx2d.fill();
      }
    }
    ctx2d.restore();
  }

  function drawLockedBadge(geometry, alpha) {
    let cx = 0;
    let cy = 0;
    if (geometry.type === "circle") {
      cx = geometry.cx;
      cy = geometry.cy - geometry.r - 18;
    } else {
      cx = geometry.points.reduce((s, p) => s + p.x, 0) / geometry.points.length;
      cy = Math.min(...geometry.points.map((p) => p.y)) - 22;
    }
    ctx2d.save();
    ctx2d.globalAlpha = alpha;
    ctx2d.fillStyle = "rgba(6, 78, 59, 0.9)";
    ctx2d.strokeStyle = "#4ade80";
    ctx2d.lineWidth = 1.6;
    ctx2d.beginPath();
    ctx2d.roundRect(cx - 64, Math.max(8, cy - 14), 128, 28, 999);
    ctx2d.fill();
    ctx2d.stroke();
    ctx2d.textAlign = "center";
    ctx2d.textBaseline = "middle";
    ctx2d.fillStyle = "#ecfdf5";
    ctx2d.font = '700 12px "Cairo", sans-serif';
    ctx2d.fillText("Locked / مثبّت ✓", cx, Math.max(22, cy));
    ctx2d.restore();
  }

  function buildExtras(ctx) {
    // Row 1: Filter buttons
    const row1 = document.createElement("div");
    row1.className = "extras-row";

    const filterStrip = document.createElement("div");
    filterStrip.className = "control-strip";
    const filterLabel = document.createElement("span");
    filterLabel.className = "strip-label";
    filterLabel.textContent = "التأثير";
    filterStrip.appendChild(filterLabel);

    for (const f of FILTERS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `mini-btn${f.id === activeFilter ? " active" : ""}`;
      btn.textContent = f.label;
      btn.addEventListener("click", () => {
        activeFilter = f.id;
        filterStrip.querySelectorAll(".mini-btn").forEach((el) => el.classList.remove("active"));
        btn.classList.add("active");
        ctx.notify(`التأثير: ${f.label}`);
      });
      filterStrip.appendChild(btn);
    }
    row1.appendChild(filterStrip);

    // Row 2: Shape selector buttons + Pin / Unpin buttons
    const row2 = document.createElement("div");
    row2.className = "extras-row";

    const shapeStrip = document.createElement("div");
    shapeStrip.className = "control-strip";
    const shapeLabel = document.createElement("span");
    shapeLabel.className = "strip-label";
    shapeLabel.textContent = "الشكل";
    shapeStrip.appendChild(shapeLabel);

    for (const s of SHAPES) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `mini-btn${s.id === shapeMode ? " active" : ""}`;
      btn.textContent = s.label;
      btn.addEventListener("click", () => {
        shapeMode = s.id;
        smoothedVertices = null;
        smoothedCircle = null;
        shapeStrip.querySelectorAll(".mini-btn").forEach((el) => el.classList.remove("active"));
        btn.classList.add("active");
      });
      shapeStrip.appendChild(btn);
    }

    pinBtnRef = document.createElement("button");
    pinBtnRef.type = "button";
    pinBtnRef.className = "hud-btn";
    pinBtnRef.title = "أو اضغط زر المسافة Space";
    pinBtnRef.textContent = "تثبيت الآن (Space)";
    pinBtnRef.addEventListener("click", () => pinCurrentShape(ctx.notify));

    countdownBtnRef = document.createElement("button");
    countdownBtnRef.type = "button";
    countdownBtnRef.className = "hud-btn primary";
    countdownBtnRef.textContent = "تثبيت بعد 3 ثوانٍ";
    countdownBtnRef.addEventListener("click", () => startCountdownPin(ctx.notify));

    clearAllBtnRef = document.createElement("button");
    clearAllBtnRef.type = "button";
    clearAllBtnRef.className = "hud-btn hidden";
    clearAllBtnRef.textContent = "مسح الكل";
    clearAllBtnRef.addEventListener("click", () => clearAllPinned(ctx.notify));

    row2.append(shapeStrip, pinBtnRef, countdownBtnRef, clearAllBtnRef);
    updatePinButtons();

    ctx.extras.append(row1, row2);
  }

  return {
    id: "portalShapes",
    name: "بوابات وأشكال",
    icon: "🌀",
    hint: "ارفع الخنصر (الإصبع الصغير) 0.3 ثانية لقفل الشكل فوراً ✓ • أو اضغط Space",

    activate(ctx) {
      notifyRef = ctx.notify;
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);
      smoothedVertices = null;
      smoothedCircle = null;
      lastLiveGeo = null;
      buildExtras(ctx);

      keydownHandler = (e) => {
        if (e.code === "Space" && document.activeElement?.tagName !== "BUTTON") {
          e.preventDefault();
          pinCurrentShape(notifyRef);
        }
      };
      window.addEventListener("keydown", keydownHandler);
    },

    deactivate() {
      if (countdownTimer) {
        clearInterval(countdownTimer);
        countdownTimer = null;
      }
      countdownValue = 0;
      if (keydownHandler) {
        window.removeEventListener("keydown", keydownHandler);
        keydownHandler = null;
      }
      canvas = null;
      ctx2d = null;
      smoothedVertices = null;
      smoothedCircle = null;
      lastLiveGeo = null;
      pinBtnRef = null;
      countdownBtnRef = null;
      clearAllBtnRef = null;
    },

    onResize(width, height) {
      resizeCanvas(width, height);
    },

    onFrame(state, ctx) {
      if (!ctx2d) return;
      const { hands, width, height, timestamp } = state;
      ctx2d.clearRect(0, 0, width, height);

      // 1) Draw all pinned portals first (with green flash confirmation when just locked!)
      for (const pinned of pinnedPortals) {
        ctx2d.save();
        tracePortalPath(pinned.geometry);
        ctx2d.clip();
        applyFilterInsideClip(ctx.video, width, height, timestamp, pinned.filterId);
        ctx2d.restore();

        const pinnedMeta =
          FILTERS.find((f) => f.id === pinned.filterId) || FILTERS[0];
        const ageMs = timestamp - (pinned.lockedAt || 0);
        const justLocked = ageMs < 950;
        drawPortalBorder(
          pinned.geometry,
          justLocked ? "#4ade80" : pinnedMeta.border,
          timestamp
        );
        if (justLocked) {
          drawLockedBadge(pinned.geometry, Math.max(0, 1 - ageMs / 950));
        }
      }

      // 2) Detect live portal geometry from both hands with tighter EMA smoothing
      const rawGeo = detectPortalGeometry(hands);
      if (rawGeo) {
        let geo = rawGeo;
        if (rawGeo.type === "circle") {
          if (!smoothedCircle) {
            smoothedCircle = { cx: rawGeo.cx, cy: rawGeo.cy, r: rawGeo.r };
          } else {
            smoothedCircle.cx += (rawGeo.cx - smoothedCircle.cx) * 0.2;
            smoothedCircle.cy += (rawGeo.cy - smoothedCircle.cy) * 0.2;
            smoothedCircle.r += (rawGeo.r - smoothedCircle.r) * 0.2;
          }
          geo = { type: "circle", ...smoothedCircle };
          smoothedVertices = null;
        } else {
          if (!smoothedVertices || smoothedVertices.length !== rawGeo.points.length) {
            smoothedVertices = rawGeo.points.map((p) => ({ x: p.x, y: p.y }));
          } else {
            smoothedVertices = rawGeo.points.map((p, i) =>
              smoothPoint(smoothedVertices[i], p, 0.2)
            );
          }
          geo = { type: "poly", shape: rawGeo.shape, points: smoothedVertices };
          smoothedCircle = null;
        }

        lastLiveGeo = cloneGeometry(geo);

        // Pinky Trigger Instant Lock (0.3s hold on left or right hand pinky)
        const pinkyHand =
          hands.find((h) => h.handedness === "Left" && h.pinkyRaised) ||
          hands.find((h) => h.pinkyRaised);
        if (pinkyHand && timestamp > pinkyCooldownUntil) {
          if (pinkyHoldStart === null) {
            pinkyHoldStart = timestamp;
          } else if (timestamp - pinkyHoldStart >= PINKY_HOLD_MS) {
            pinCurrentShape(ctx.notify);
            pinkyHoldStart = null;
            pinkyCooldownUntil = timestamp + PINKY_COOLDOWN_MS;
          }
        } else {
          pinkyHoldStart = null;
        }

        // Render live portal preview on top
        ctx2d.save();
        tracePortalPath(geo);
        ctx2d.clip();
        applyFilterInsideClip(ctx.video, width, height, timestamp, activeFilter);
        ctx2d.restore();

        const filterMeta = FILTERS.find((f) => f.id === activeFilter) || FILTERS[0];
        drawPortalBorder(
          geo,
          pinkyHoldStart !== null ? "#4ade80" : filterMeta.border,
          timestamp
        );
      } else {
        smoothedVertices = null;
        smoothedCircle = null;
        lastLiveGeo = null;
        pinkyHoldStart = null;
      }

      // 3) Draw giant countdown badge when "تثبيت بعد 3 ثوانٍ" is active
      if (countdownValue > 0) {
        ctx2d.save();
        ctx2d.fillStyle = "rgba(7, 12, 24, 0.72)";
        ctx2d.strokeStyle = "#22d3ee";
        ctx2d.lineWidth = 4;
        ctx2d.beginPath();
        ctx2d.arc(width / 2, height / 2, 68, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.stroke();

        ctx2d.textAlign = "center";
        ctx2d.textBaseline = "middle";
        ctx2d.fillStyle = "#ffffff";
        ctx2d.font = '700 64px "JetBrains Mono", monospace';
        ctx2d.fillText(String(countdownValue), width / 2, height / 2 + 4);
        ctx2d.restore();
      }
    },
  };
}
