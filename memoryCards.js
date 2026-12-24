const ICONS = ["🚀", "⚡", "🌍", "🎮", "🔥", "💎"];

export function createMemoryCardsMode() {
  let canvas = null;
  let ctx2d = null;
  let viewW = 1280;
  let viewH = 720;

  let cards = [];
  let flipped = [];
  let lockedUntil = 0;
  let moves = 0;
  let matches = 0;
  let hoverCooldown = new Map();

  function shuffleDeck() {
    const deck = [...ICONS, ...ICONS];
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    cards = deck.map((icon, idx) => ({
      id: idx,
      icon,
      revealed: false,
      matched: false,
      x: 0,
      y: 0,
      w: 0,
      h: 0,
    }));
    flipped = [];
    lockedUntil = 0;
    moves = 0;
    matches = 0;
  }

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

  function flipCard(card, now) {
    if (card.matched || card.revealed || now < lockedUntil) return;
    if (flipped.length >= 2) return;
    card.revealed = true;
    flipped.push(card);

    if (flipped.length === 2) {
      moves += 1;
      const [a, b] = flipped;
      if (a.icon === b.icon) {
        a.matched = true;
        b.matched = true;
        matches += 1;
        flipped = [];
      } else {
        lockedUntil = now + 850;
      }
    }
  }

  return {
    id: "memoryCards",
    name: "بطاقات الذاكرة",
    icon: "🃏",
    hint: "وجّه سبابتك فوق البطاقة وقرّب إبهامك (pinch) أو اثبت عليها لقلبها ومطابقة الأزواج",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height);
      hoverCooldown.clear();
      shuffleDeck();

      const resetBtn = document.createElement("button");
      resetBtn.type = "button";
      resetBtn.className = "hud-btn active";
      resetBtn.textContent = "خلط البطاقات";
      resetBtn.addEventListener("click", shuffleDeck);
      ctx.extras.appendChild(resetBtn);
    },

    deactivate() {
      canvas = null;
      ctx2d = null;
      hoverCooldown.clear();
    },

    onResize(width, height) {
      resizeCanvas(width, height);
    },

    onFrame(state) {
      if (!ctx2d) return;
      const { hands, timestamp } = state;
      ctx2d.clearRect(0, 0, viewW, viewH);

      // Flip back unmatched pair after short pause
      if (flipped.length === 2 && lockedUntil > 0 && timestamp >= lockedUntil) {
        flipped.forEach((c) => {
          if (!c.matched) c.revealed = false;
        });
        flipped = [];
        lockedUntil = 0;
      }

      // Compute responsive grid inside comfortable center zone
      const cols = 4;
      const rows = 3;
      const gap = 14;
      const gridW = Math.min(viewW - 44, 580);
      const gridH = Math.min(viewH - 220, 380);
      const cardW = (gridW - gap * (cols - 1)) / cols;
      const cardH = (gridH - gap * (rows - 1)) / rows;
      const startX = (viewW - gridW) / 2;
      const startY = Math.max(128, (viewH - gridH - 40) / 2);

      cards.forEach((c, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        c.x = startX + col * (cardW + gap);
        c.y = startY + row * (cardH + gap);
        c.w = cardW;
        c.h = cardH;
      });

      // Check finger hover hold (0.45s) OR instant pinch to flip
      for (const h of hands) {
        const pt = h.pinch.active ? h.pinch : h.landmarks[8];
        for (const c of cards) {
          const inside =
            pt.x >= c.x && pt.x <= c.x + c.w && pt.y >= c.y && pt.y <= c.y + c.h;
          if (!inside || c.revealed || c.matched) {
            if (!inside && hoverCooldown.get(`${h.handedness}_${c.id}`)) {
              hoverCooldown.delete(`${h.handedness}_${c.id}`);
            }
            continue;
          }
          if (h.pinch.active) {
            flipCard(c, timestamp);
            hoverCooldown.delete(`${h.handedness}_${c.id}`);
          } else {
            const key = `${h.handedness}_${c.id}`;
            if (!hoverCooldown.has(key)) {
              hoverCooldown.set(key, timestamp);
            } else if (timestamp - hoverCooldown.get(key) > 500) {
              flipCard(c, timestamp);
              hoverCooldown.delete(key);
            }
          }
        }
      }

      // Draw cards
      for (const c of cards) {
        ctx2d.save();
        if (c.matched) {
          ctx2d.fillStyle = "rgba(6, 78, 59, 0.85)";
          ctx2d.strokeStyle = "#4ade80";
        } else if (c.revealed) {
          ctx2d.fillStyle = "rgba(30, 41, 59, 0.92)";
          ctx2d.strokeStyle = "#22d3ee";
        } else {
          ctx2d.fillStyle = "rgba(10, 15, 30, 0.72)";
          ctx2d.strokeStyle = "rgba(168, 85, 247, 0.6)";
        }
        ctx2d.lineWidth = 2.2;
        ctx2d.beginPath();
        ctx2d.roundRect(c.x, c.y, c.w, c.h, 16);
        ctx2d.fill();
        ctx2d.stroke();

        ctx2d.textAlign = "center";
        ctx2d.textBaseline = "middle";
        if (c.revealed || c.matched) {
          ctx2d.font = `${Math.min(cardW, cardH) * 0.48}px system-ui, sans-serif`;
          ctx2d.fillText(c.icon, c.x + c.w / 2, c.y + c.h / 2 + 2);
        } else {
          ctx2d.fillStyle = "rgba(226, 232, 240, 0.45)";
          ctx2d.font = '700 28px "JetBrains Mono", monospace';
          ctx2d.fillText("?", c.x + c.w / 2, c.y + c.h / 2 + 1);
        }
        ctx2d.restore();
      }

      // Status pill
      ctx2d.save();
      ctx2d.fillStyle = "rgba(8, 13, 26, 0.8)";
      ctx2d.strokeStyle = matches === ICONS.length ? "#4ade80" : "rgba(168, 85, 247, 0.6)";
      ctx2d.lineWidth = 1.8;
      ctx2d.beginPath();
      ctx2d.roundRect(viewW / 2 - 155, 74, 310, 44, 14);
      ctx2d.fill();
      ctx2d.stroke();
      ctx2d.fillStyle = "#f8fafc";
      ctx2d.font = '700 14px "Cairo", sans-serif';
      ctx2d.textAlign = "center";
      ctx2d.textBaseline = "middle";
      ctx2d.fillText(
        matches === ICONS.length
          ? `🎉 فزت في ${moves} محاولة!`
          : `الأزواج: ${matches}/${ICONS.length}  •  المحاولات: ${moves}`,
        viewW / 2,
        97
      );
      ctx2d.restore();
    },
  };
}
