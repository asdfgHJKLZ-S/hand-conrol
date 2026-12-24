export function createColorSplashMode() {
  let canvas = null;
  let ctx2d = null;
  let viewW = 1280;
  let viewH = 720;

  let symmetry = 8;
  let hue = 0;
  let prevPoints = new Map();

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

  function clearCanvas() {
    if (!ctx2d) return;
    ctx2d.clearRect(0, 0, viewW, viewH);
    prevPoints.clear();
  }

  return {
    id: "colorSplash",
    name: "ماندالا ألوان",
    icon: "🎨",
    hint: "حرّك يديك لرسم أنماط نيون متناظرة (Kaleidoscope) • قبضة يد (fist) لمسح اللوحة",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);
      prevPoints.clear();

      const strip = document.createElement("div");
      strip.className = "control-strip";
      for (const n of [4, 6, 8, 12]) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `mini-btn${n === symmetry ? " active" : ""}`;
        btn.textContent = `${n}x`;
        btn.addEventListener("click", () => {
          symmetry = n;
          strip.querySelectorAll(".mini-btn").forEach((el) => el.classList.remove("active"));
          btn.classList.add("active");
        });
        strip.appendChild(btn);
      }

      const clearBtn = document.createElement("button");
      clearBtn.type = "button";
      clearBtn.className = "hud-btn";
      clearBtn.textContent = "مسح";
      clearBtn.addEventListener("click", clearCanvas);

      ctx.extras.append(strip, clearBtn);
    },

    deactivate() {
      canvas = null;
      ctx2d = null;
      prevPoints.clear();
    },

    onResize(width, height) {
      resizeCanvas(width, height);
    },

    onFrame(state) {
      if (!ctx2d) return;
      const { hands } = state;

      // Gentle slow fade so trails glow dynamically
      ctx2d.save();
      ctx2d.globalCompositeOperation = "destination-out";
      ctx2d.fillStyle = "rgba(0, 0, 0, 0.015)";
      ctx2d.fillRect(0, 0, viewW, viewH);
      ctx2d.restore();

      const cx = viewW / 2;
      const cy = viewH / 2;
      const activeKeys = new Set();

      for (const h of hands) {
        if (h.fist) {
          clearCanvas();
          continue;
        }
        const key = h.handedness;
        activeKeys.add(key);
        const pt = h.landmarks[8];
        const prev = prevPoints.get(key);
        if (prev && Math.hypot(pt.x - prev.x, pt.y - prev.y) < 190) {
          hue = (hue + 2.5) % 360;
          const color = `hsl(${hue}, 96%, 62%)`;
          const stepAng = (Math.PI * 2) / symmetry;

          ctx2d.save();
          ctx2d.translate(cx, cy);
          ctx2d.strokeStyle = color;
          ctx2d.shadowColor = color;
          ctx2d.shadowBlur = 16;
          ctx2d.lineWidth = 4;
          ctx2d.lineCap = "round";

          for (let i = 0; i < symmetry; i++) {
            ctx2d.save();
            ctx2d.rotate(i * stepAng);
            ctx2d.beginPath();
            ctx2d.moveTo(prev.x - cx, prev.y - cy);
            ctx2d.lineTo(pt.x - cx, pt.y - cy);
            ctx2d.stroke();
            ctx2d.restore();
          }
          ctx2d.restore();
        }
        prevPoints.set(key, { x: pt.x, y: pt.y });
      }

      for (const k of Array.from(prevPoints.keys())) {
        if (!activeKeys.has(k)) prevPoints.delete(k);
      }
    },
  };
}
