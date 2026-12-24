const FINGER_SHORT = ["THU", "IND", "MID", "RIN", "PIN"];
const COUNT_WORDS = ["FIST", "ONE", "TWO", "THREE", "FOUR", "OPEN HAND"];

/**
 * Exact match to v06_shayan.jpg:
 * Top telemetry header (FPS / HAND / SENT), crisp finger pill toggles,
 * and a realistic virtual breadboard + Arduino LED circuit glowing in real time!
 */
export function createLedCounterMode() {
  let canvas = null;
  let ctx2d = null;
  let viewW = 1280;
  let viewH = 720;
  let packetsSent = 0;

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
    id: "ledCounter",
    name: "عداد LED للأصابع",
    icon: "💡",
    hint: "مطابق للفيديو: لوحة Arduino + Breadboard افتراضية تضيء LED لكل إصبع مع عدّاد SENT!",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);
      packetsSent = 0;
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
      const { hands, fps } = state;
      ctx2d.clearRect(0, 0, viewW, viewH);

      const primary = hands[0];
      const states = primary
        ? [
            primary.fingers.thumb,
            primary.fingers.index,
            primary.fingers.middle,
            primary.fingers.ring,
            primary.fingers.pinky,
          ]
        : [false, false, false, false, false];
      const count = states.filter(Boolean).length;
      if (primary) packetsSent += 1;

      const w = Math.min(580, viewW - 44);
      const h = 192;
      const x = (viewW - w) / 2;
      const y = viewH - h - 102;

      ctx2d.save();
      // Main dark hardware panel
      ctx2d.fillStyle = "rgba(8, 12, 20, 0.9)";
      ctx2d.strokeStyle = "rgba(232, 121, 249, 0.45)";
      ctx2d.lineWidth = 1.8;
      ctx2d.beginPath();
      ctx2d.roundRect(x, y, w, h, 18);
      ctx2d.fill();
      ctx2d.stroke();

      // Exact top status strip from v06_shayan.jpg: FPS | HAND | SENT
      ctx2d.font = '700 11px "JetBrains Mono", monospace';
      ctx2d.textBaseline = "middle";
      ctx2d.fillStyle = "#fde047";
      ctx2d.textAlign = "left";
      ctx2d.fillText(`● FPS ${fps}`, x + 16, y + 20);
      ctx2d.fillStyle = "#e2e8f0";
      ctx2d.textAlign = "center";
      ctx2d.fillText(
        primary ? `${primary.handedness.toUpperCase()} HAND — ${COUNT_WORDS[count]}` : "WAITING FOR HAND",
        x + w / 2,
        y + 20
      );
      ctx2d.fillStyle = "#22d3ee";
      ctx2d.textAlign = "right";
      ctx2d.fillText(`● SENT ${packetsSent}`, x + w - 16, y + 20);

      // Virtual white breadboard graphic
      const bbX = x + 20;
      const bbY = y + 40;
      const bbW = w - 150;
      const bbH = 92;
      ctx2d.fillStyle = "#e2e8f0";
      ctx2d.beginPath();
      ctx2d.roundRect(bbX, bbY, bbW, bbH, 10);
      ctx2d.fill();

      // Tiny breadboard grid holes
      ctx2d.fillStyle = "rgba(15, 23, 42, 0.2)";
      for (let gx = bbX + 16; gx < bbX + bbW - 12; gx += 14) {
        for (let gy = bbY + 14; gy < bbY + bbH - 12; gy += 14) {
          ctx2d.fillRect(gx, gy, 3, 3);
        }
      }

      // Virtual blue Arduino board on right side
      const ardX = bbX + bbW + 14;
      const ardW = w - bbW - 54;
      ctx2d.fillStyle = "#0284c7";
      ctx2d.beginPath();
      ctx2d.roundRect(ardX, bbY + 6, ardW, bbH - 12, 8);
      ctx2d.fill();
      ctx2d.fillStyle = "#0f172a";
      ctx2d.fillRect(ardX + 18, bbY + 34, ardW - 36, 22);
      ctx2d.fillStyle = "#ef4444";
      ctx2d.beginPath();
      ctx2d.arc(ardX + ardW - 14, bbY + 18, 4, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.fillStyle = "#ffffff";
      ctx2d.font = '700 9px "JetBrains Mono", monospace';
      ctx2d.textAlign = "center";
      ctx2d.fillText("UNO", ardX + ardW / 2, bbY + 22);

      // 5 glowing LEDs mounted on the breadboard + jumper wires
      const wireColors = ["#fb923c", "#facc15", "#4ade80", "#22d3ee", "#e879f9"];
      const stepX = bbW / 5;
      states.forEach((on, i) => {
        const lx = bbX + i * stepX + stepX / 2;
        const ly = bbY + bbH / 2;

        // Jumper wire to Arduino
        ctx2d.strokeStyle = wireColors[i];
        ctx2d.lineWidth = 2;
        ctx2d.beginPath();
        ctx2d.moveTo(lx, ly + 12);
        ctx2d.quadraticCurveTo(lx + 40, bbY + bbH - 8, ardX, bbY + 22 + i * 12);
        ctx2d.stroke();

        // LED glow bulb
        ctx2d.save();
        if (on) {
          ctx2d.shadowColor = "#38bdf8";
          ctx2d.shadowBlur = 30;
          ctx2d.fillStyle = "#7dd3fc";
        } else {
          ctx2d.fillStyle = "rgba(148, 163, 184, 0.55)";
        }
        ctx2d.strokeStyle = on ? "#ffffff" : "#64748b";
        ctx2d.lineWidth = 2;
        ctx2d.beginPath();
        ctx2d.arc(lx, ly - 4, 13, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.stroke();
        ctx2d.restore();
      });

      // Exact bottom finger indicator pills (THU / IND / MID / RIN / PIN)
      const pillW = (w - 64) / 5;
      states.forEach((on, i) => {
        const px = x + 16 + i * (pillW + 8);
        const py = y + h - 42;
        ctx2d.fillStyle = on ? "rgba(74, 222, 128, 0.2)" : "rgba(255,255,255,0.06)";
        ctx2d.strokeStyle = on ? "#4ade80" : "rgba(255,255,255,0.16)";
        ctx2d.lineWidth = 1.6;
        ctx2d.beginPath();
        ctx2d.roundRect(px, py, pillW, 28, 999);
        ctx2d.fill();
        ctx2d.stroke();

        ctx2d.fillStyle = on ? "#ecfdf5" : "rgba(226,232,240,0.45)";
        ctx2d.font = '700 11px "JetBrains Mono", monospace';
        ctx2d.textAlign = "center";
        ctx2d.fillText(`● ${FINGER_SHORT[i]}`, px + pillW / 2, py + 15);
      });

      ctx2d.restore();
    },
  };
}
