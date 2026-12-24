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
 * SLOT 13: Real-Time Split-Face / Directional Glow Flashlight Mask
 * Tracks a virtual flashlight cone driven by hand position/pinch over a dimmed,
 * moody warm-tinted webcam feed with soft bloom falloff & diagonal/vertical split options!
 */
export function createFlashlightMaskMode() {
  let canvas = null;
  let ctx2d = null;
  let mode = "cone"; // cone | vertical | diagonal
  let beamPos = { x: 640, y: 360 };
  let beamRadius = 210;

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
    id: "flashlightMask",
    name: "قناع الضوء (S13)",
    icon: "🔦",
    hint: "وجّه يدك أو قرصتك (pinch) لتوجيه مخروط الإضاءة السينمائية الدرامية على وجهك!",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);
      beamPos = { x: ctx.width / 2, y: ctx.height / 2 };

      const strip = document.createElement("div");
      strip.className = "control-strip";
      [
        { id: "cone", label: "كشاف دائري" },
        { id: "vertical", label: "شطر عمودي" },
        { id: "diagonal", label: "شطر مائل" },
      ].forEach((m) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `mini-btn${m.id === mode ? " active" : ""}`;
        b.textContent = m.label;
        b.addEventListener("click", () => {
          mode = m.id;
          strip.querySelectorAll(".mini-btn").forEach((el) => el.classList.remove("active"));
          b.classList.add("active");
        });
        strip.appendChild(b);
      });
      ctx.extras.appendChild(strip);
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

      if (hands.length > 0) {
        const h = hands[0];
        const pt = h.pinch.active ? h.pinch : h.landmarks[8];
        beamPos.x += (pt.x - beamPos.x) * 0.22;
        beamPos.y += (pt.y - beamPos.y) * 0.22;
        const targetR = h.pinch.active ? 145 : Math.max(170, Math.min(310, h.palmSize * width * 0.9));
        beamRadius += (targetR - beamRadius) * 0.16;
      } else if (face) {
        beamPos.x += (face.bbox.x + face.bbox.width / 2 - beamPos.x) * 0.12;
        beamPos.y += (face.bbox.y + face.bbox.height / 2 - beamPos.y) * 0.12;
      }

      // 1) Deep warm-tinted moody cinematic shadow layer over whole feed
      ctx2d.save();
      ctx2d.fillStyle = "rgba(18, 8, 4, 0.84)";
      ctx2d.fillRect(0, 0, width, height);

      // 2) Carve out bright cinematic light mask using destination-out
      ctx2d.globalCompositeOperation = "destination-out";
      if (mode === "cone") {
        const g = ctx2d.createRadialGradient(beamPos.x, beamPos.y, beamRadius * 0.2, beamPos.x, beamPos.y, beamRadius);
        g.addColorStop(0, "rgba(0,0,0,1)");
        g.addColorStop(0.65, "rgba(0,0,0,0.88)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx2d.fillStyle = g;
        ctx2d.beginPath();
        ctx2d.arc(beamPos.x, beamPos.y, beamRadius, 0, Math.PI * 2);
        ctx2d.fill();
      } else if (mode === "vertical") {
        const g = ctx2d.createLinearGradient(beamPos.x - 45, 0, beamPos.x + 45, 0);
        g.addColorStop(0, "rgba(0,0,0,1)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx2d.fillStyle = g;
        ctx2d.fillRect(0, 0, width, height);
      } else {
        ctx2d.beginPath();
        ctx2d.moveTo(0, 0);
        ctx2d.lineTo(beamPos.x + 120, 0);
        ctx2d.lineTo(beamPos.x - 120, height);
        ctx2d.lineTo(0, height);
        ctx2d.closePath();
        ctx2d.fillStyle = "rgba(0,0,0,0.94)";
        ctx2d.fill();
      }
      ctx2d.restore();

      // 3) Soft golden-blue bloom falloff glow around the illuminated zone
      ctx2d.save();
      ctx2d.globalCompositeOperation = "lighter";
      const bloom = ctx2d.createRadialGradient(beamPos.x, beamPos.y, 10, beamPos.x, beamPos.y, beamRadius * 1.15);
      bloom.addColorStop(0, "rgba(253, 224, 71, 0.22)");
      bloom.addColorStop(0.5, "rgba(56, 189, 248, 0.14)");
      bloom.addColorStop(1, "rgba(0,0,0,0)");
      ctx2d.fillStyle = bloom;
      ctx2d.fillRect(0, 0, width, height);
      ctx2d.restore();

      // Subtle glowing light rim for hand source
      if (hands.length > 0 && ctx.video) {
        const cover = getCoverRect(ctx.video.videoWidth, ctx.video.videoHeight, width, height);
        void cover;
      }
    },
  };
}
