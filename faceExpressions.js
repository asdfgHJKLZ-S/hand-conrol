const METRICS = [
  { label: "ابتسامة 😄", keys: ["mouthSmileLeft", "mouthSmileRight"], color: "#4ade80" },
  { label: "فتح الفم 😲", keys: ["jawOpen"], color: "#facc15" },
  { label: "رفع الحاجب 🤨", keys: ["browInnerUp"], color: "#22d3ee" },
  { label: "عبوس / غضب 😠", keys: ["browDownLeft", "browDownRight"], color: "#fb7185" },
  { label: "غمزة يسار 😉", keys: ["eyeBlinkLeft"], color: "#a855f7" },
  { label: "غمزة يمين 😉", keys: ["eyeBlinkRight"], color: "#e879f9" },
];

export function createFaceExpressionsMode() {
  let canvas = null;
  let ctx2d = null;
  let viewW = 1280;
  let viewH = 720;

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

  return {
    id: "faceExpressions",
    name: "تعابير الوجه",
    icon: "😊",
    hint: "انظر للكاميرا وجرّب الابتسام أو الغمز أو رفع الحاجبين لقراءة تعابير وجهك الحقيقية!",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);
    },

    deactivate() {
      canvas = null;
      ctx2d = null;
    },

    onResize(width, height) {
      resizeCanvas(width, height);
    },

    onFrame(state) {
      if (!ctx2d) return;
      const { face } = state;
      ctx2d.clearRect(0, 0, viewW, viewH);

      if (!face) {
        ctx2d.save();
        ctx2d.fillStyle = "rgba(8, 13, 26, 0.78)";
        ctx2d.strokeStyle = "#22d3ee";
        ctx2d.lineWidth = 1.6;
        ctx2d.beginPath();
        ctx2d.roundRect(viewW / 2 - 170, 78, 340, 44, 14);
        ctx2d.fill();
        ctx2d.stroke();
        ctx2d.fillStyle = "#ecfeff";
        ctx2d.font = '700 14px "Cairo", sans-serif';
        ctx2d.textAlign = "center";
        ctx2d.textBaseline = "middle";
        ctx2d.fillText("جاري البحث عن الوجه... قرّب وجهك للكاميرا", viewW / 2, 100);
        ctx2d.restore();
        return;
      }

      // Draw crisp minimal sci-fi face bounding frame & key landmark dots
      const { bbox, landmarks, blendshapes, expression } = face;
      ctx2d.save();
      ctx2d.strokeStyle = "rgba(34, 211, 238, 0.72)";
      ctx2d.lineWidth = 2;
      ctx2d.beginPath();
      ctx2d.roundRect(bbox.x, bbox.y, bbox.width, bbox.height, 18);
      ctx2d.stroke();

      // Subtle glowing face contour dots
      ctx2d.fillStyle = "rgba(103, 232, 249, 0.55)";
      for (let i = 0; i < landmarks.length; i += 8) {
        const p = landmarks[i];
        ctx2d.beginPath();
        ctx2d.arc(p.x, p.y, 1.8, 0, Math.PI * 2);
        ctx2d.fill();
      }

      // Top expression chip above face
      ctx2d.fillStyle = "rgba(8, 13, 26, 0.86)";
      ctx2d.strokeStyle = "#4ade80";
      ctx2d.lineWidth = 1.8;
      ctx2d.beginPath();
      ctx2d.roundRect(bbox.x + bbox.width / 2 - 96, Math.max(72, bbox.y - 44), 192, 34, 999);
      ctx2d.fill();
      ctx2d.stroke();
      ctx2d.fillStyle = "#ecfdf5";
      ctx2d.font = '700 15px "Cairo", sans-serif';
      ctx2d.textAlign = "center";
      ctx2d.textBaseline = "middle";
      ctx2d.fillText(expression.label, bbox.x + bbox.width / 2, Math.max(89, bbox.y - 27));

      // Live blendshape telemetry bars panel on right edge
      const pw = 250;
      const ph = 240;
      const px = viewW - pw - 20;
      const py = 86;
      ctx2d.fillStyle = "rgba(8, 13, 26, 0.78)";
      ctx2d.strokeStyle = "rgba(255,255,255,0.16)";
      ctx2d.lineWidth = 1.5;
      ctx2d.beginPath();
      ctx2d.roundRect(px, py, pw, ph, 16);
      ctx2d.fill();
      ctx2d.stroke();

      METRICS.forEach((m, i) => {
        const val = m.keys.reduce((s, k) => s + (blendshapes[k] || 0), 0) / m.keys.length;
        const pct = Math.min(1, Math.max(0, val));
        const ry = py + 24 + i * 35;

        ctx2d.fillStyle = "#e2e8f0";
        ctx2d.font = '600 12px "Cairo", sans-serif';
        ctx2d.textAlign = "right";
        ctx2d.fillText(m.label, px + pw - 14, ry);

        ctx2d.fillStyle = "rgba(255,255,255,0.12)";
        ctx2d.beginPath();
        ctx2d.roundRect(px + 14, ry + 8, pw - 28, 7, 4);
        ctx2d.fill();

        ctx2d.fillStyle = m.color;
        ctx2d.beginPath();
        ctx2d.roundRect(px + 14, ry + 8, (pw - 28) * pct, 7, 4);
        ctx2d.fill();
      });

      ctx2d.restore();
    },
  };
}
