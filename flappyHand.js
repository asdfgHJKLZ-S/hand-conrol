const BEST_SCORE_KEY = "gestureCore.flappyBest";

export function createFlappyHandMode() {
  let canvas = null;
  let ctx2d = null;
  let viewW = 1280;
  let viewH = 720;
  // Safe Play Zone strictly contained inside the visible camera frame & between HUD bars
  let playRect = { x: 24, y: 78, w: 1232, h: 520 };

  let bird = { x: 260, y: 300, vy: 0, radius: 22, angle: 0, wingPhase: 0 };
  let pipes = [];
  let score = 0;
  let bestScore = Number(localStorage.getItem(BEST_SCORE_KEY) || 0);
  let gameState = "ready"; // ready | playing | gameover
  let pipeTimer = 0;
  let gameOverAt = 0;

  let prevPinchMap = new Map();
  let lastFlapAt = 0;
  let keyHandler = null;
  let clickHandler = null;

  const GRAVITY = 1280;
  const FLAP_VELOCITY = -460;
  const PIPE_SPEED = 270;
  const PIPE_WIDTH = 76;
  const PIPE_GAP = 195;
  const PIPE_INTERVAL = 1.65;

  function computePlayRect(width, height, videoEl) {
    const padX = Math.max(16, Math.round(width * 0.02));
    const topSafe = 74;
    const bottomSafe = 104;

    let vx = 0;
    let vy = 0;
    let vw = width;
    let vh = height;
    if (videoEl) {
      const r = videoEl.getBoundingClientRect();
      if (r.width > 100 && r.height > 100) {
        vx = r.left;
        vy = r.top;
        vw = r.width;
        vh = r.height;
      }
    }

    const x = Math.max(vx + padX, padX);
    const y = Math.max(vy + topSafe, topSafe);
    const right = Math.min(vx + vw - padX, width - padX);
    const bottom = Math.min(vy + vh - bottomSafe, height - bottomSafe);
    return {
      x,
      y,
      w: Math.max(280, right - x),
      h: Math.max(260, bottom - y),
    };
  }

  function resetGame(startPlaying = false) {
    bird = {
      x: playRect.x + Math.round(Math.min(200, playRect.w * 0.24)),
      y: playRect.y + playRect.h * 0.45,
      vy: 0,
      radius: Math.max(16, Math.min(22, playRect.h * 0.045)),
      angle: 0,
      wingPhase: 0,
    };
    pipes = [];
    score = 0;
    pipeTimer = 0.55;
    gameState = startPlaying ? "playing" : "ready";
  }

  function flap(now) {
    if (now - lastFlapAt < 180) return;
    lastFlapAt = now;

    if (gameState === "ready") {
      gameState = "playing";
      bird.vy = FLAP_VELOCITY;
      return;
    }
    if (gameState === "gameover") {
      if (now - gameOverAt > 750) {
        resetGame(true);
        bird.vy = FLAP_VELOCITY;
      }
      return;
    }
    bird.vy = FLAP_VELOCITY;
  }

  function resizeCanvas(width, height, videoEl) {
    viewW = width;
    viewH = height;
    playRect = computePlayRect(width, height, videoEl);
    if (!canvas || !ctx2d) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    bird.x = playRect.x + Math.round(Math.min(200, playRect.w * 0.24));
    bird.y = Math.max(
      playRect.y + bird.radius,
      Math.min(playRect.y + playRect.h - bird.radius, bird.y)
    );
  }

  function spawnPipe() {
    const gap = Math.max(150, Math.min(205, playRect.h * 0.36));
    const minTop = 55;
    const maxTop = Math.max(minTop + 50, playRect.h - gap - 55);
    const topHeight = minTop + Math.random() * (maxTop - minTop);
    pipes.push({
      x: playRect.x + playRect.w + 20,
      topHeight,
      gap,
      passed: false,
    });
  }

  function drawPipe(p) {
    const grad = ctx2d.createLinearGradient(p.x, 0, p.x + PIPE_WIDTH, 0);
    grad.addColorStop(0, "rgba(6, 182, 212, 0.85)");
    grad.addColorStop(0.5, "rgba(52, 211, 153, 0.92)");
    grad.addColorStop(1, "rgba(16, 185, 129, 0.78)");

    ctx2d.save();
    ctx2d.fillStyle = grad;
    ctx2d.strokeStyle = "#a7f3d0";
    ctx2d.lineWidth = 2.5;
    ctx2d.shadowColor = "rgba(34, 211, 238, 0.45)";
    ctx2d.shadowBlur = 12;

    // Top pipe (relative to playRect.y)
    ctx2d.beginPath();
    ctx2d.roundRect(p.x, playRect.y, PIPE_WIDTH, p.topHeight, [0, 0, 12, 12]);
    ctx2d.fill();
    ctx2d.stroke();

    // Bottom pipe (strictly ends at playRect bottom)
    const bottomY = playRect.y + p.topHeight + p.gap;
    const bottomH = Math.max(0, playRect.y + playRect.h - bottomY);
    ctx2d.beginPath();
    ctx2d.roundRect(p.x, bottomY, PIPE_WIDTH, bottomH, [12, 12, 0, 0]);
    ctx2d.fill();
    ctx2d.stroke();
    ctx2d.restore();
  }

  function drawBird() {
    ctx2d.save();
    ctx2d.translate(bird.x, bird.y);
    ctx2d.rotate(bird.angle);

    // Glow halo
    ctx2d.shadowColor = "#fde047";
    ctx2d.shadowBlur = 18;

    // Body
    const bodyGrad = ctx2d.createRadialGradient(-4, -4, 4, 0, 0, bird.radius + 4);
    bodyGrad.addColorStop(0, "#fef08a");
    bodyGrad.addColorStop(1, "#f59e0b");
    ctx2d.fillStyle = bodyGrad;
    ctx2d.beginPath();
    ctx2d.ellipse(0, 0, bird.radius + 4, bird.radius - 2, 0, 0, Math.PI * 2);
    ctx2d.fill();

    // Flapping wing
    ctx2d.shadowBlur = 0;
    const wingY = Math.sin(bird.wingPhase) * 9;
    ctx2d.fillStyle = "#fffbeb";
    ctx2d.beginPath();
    ctx2d.ellipse(-6, wingY, 13, 7, -0.35, 0, Math.PI * 2);
    ctx2d.fill();

    // Eye
    ctx2d.fillStyle = "#ffffff";
    ctx2d.beginPath();
    ctx2d.arc(10, -5, 6.5, 0, Math.PI * 2);
    ctx2d.fill();
    ctx2d.fillStyle = "#0f172a";
    ctx2d.beginPath();
    ctx2d.arc(12, -5, 3.2, 0, Math.PI * 2);
    ctx2d.fill();

    // Beak
    ctx2d.fillStyle = "#fb7185";
    ctx2d.beginPath();
    ctx2d.moveTo(20, -3);
    ctx2d.lineTo(34, 2);
    ctx2d.lineTo(20, 8);
    ctx2d.closePath();
    ctx2d.fill();

    ctx2d.restore();
  }

  function drawScoreHUD() {
    ctx2d.save();
    // Safe Play Zone frame border
    ctx2d.strokeStyle = "rgba(34, 211, 238, 0.35)";
    ctx2d.lineWidth = 2;
    ctx2d.beginPath();
    ctx2d.roundRect(playRect.x, playRect.y, playRect.w, playRect.h, 18);
    ctx2d.stroke();

    // Floating score pill inside top-center of Safe Play Zone
    const pillW = 210;
    const pillH = 48;
    const cx = playRect.x + playRect.w / 2;
    const x = cx - pillW / 2;
    const y = playRect.y + 12;
    ctx2d.fillStyle = "rgba(8, 13, 26, 0.76)";
    ctx2d.strokeStyle = "rgba(34, 211, 238, 0.55)";
    ctx2d.lineWidth = 1.6;
    ctx2d.beginPath();
    ctx2d.roundRect(x, y, pillW, pillH, 14);
    ctx2d.fill();
    ctx2d.stroke();

    ctx2d.textAlign = "center";
    ctx2d.textBaseline = "middle";
    ctx2d.fillStyle = "#f8fafc";
    ctx2d.font = '700 22px "JetBrains Mono", monospace';
    ctx2d.fillText(`${score}`, cx - 42, y + pillH / 2 + 1);

    ctx2d.fillStyle = "#fbbf24";
    ctx2d.font = '600 13px "Cairo", sans-serif';
    ctx2d.fillText(`أفضل: ${bestScore}`, cx + 44, y + pillH / 2 + 1);
    ctx2d.restore();

    if (gameState === "ready") {
      drawCenterCard("🐦 فلابي هاند", "سوّي قرصة (pinch) أو ارفع يدك بسرعة للقفز");
    } else if (gameState === "gameover") {
      drawCenterCard(
        `انتهت اللعبة • النقاط: ${score}`,
        "ارفع يدك / سوّي pinch لإعادة اللعب"
      );
    }
  }

  function drawCenterCard(title, subtitle) {
    ctx2d.save();
    const w = Math.min(390, playRect.w - 32);
    const h = 104;
    const cx = playRect.x + playRect.w / 2;
    const cy = playRect.y + playRect.h / 2;
    const x = cx - w / 2;
    const y = cy - h / 2;
    ctx2d.fillStyle = "rgba(8, 13, 26, 0.84)";
    ctx2d.strokeStyle = "rgba(250, 204, 21, 0.65)";
    ctx2d.lineWidth = 2;
    ctx2d.beginPath();
    ctx2d.roundRect(x, y, w, h, 20);
    ctx2d.fill();
    ctx2d.stroke();

    ctx2d.textAlign = "center";
    ctx2d.textBaseline = "middle";
    ctx2d.fillStyle = "#fef08a";
    ctx2d.font = '700 21px "Cairo", sans-serif';
    ctx2d.fillText(title, cx, y + 36);

    ctx2d.fillStyle = "#e2e8f0";
    ctx2d.font = '600 14px "Cairo", sans-serif';
    ctx2d.fillText(subtitle, cx, y + 72);
    ctx2d.restore();
  }

  function triggerGameOver(now) {
    if (gameState === "gameover") return;
    gameState = "gameover";
    gameOverAt = now;
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem(BEST_SCORE_KEY, String(bestScore));
    }
  }

  return {
    id: "flappyHand",
    name: "فلابي بيرد",
    icon: "🐦",
    hint: "قرصة (pinch) أو رفع اليد بسرعة للقفز • اضغط Space للتجربة السريعة",

    activate(ctx) {
      canvas = document.createElement("canvas");
      ctx2d = canvas.getContext("2d");
      ctx.container.appendChild(canvas);
      resizeCanvas(ctx.width, ctx.height, ctx.video);
      prevPinchMap.clear();
      resetGame(false);

      const restartBtn = document.createElement("button");
      restartBtn.type = "button";
      restartBtn.className = "hud-btn active";
      restartBtn.textContent = "إعادة اللعب";
      restartBtn.addEventListener("click", () => {
        resetGame(true);
        ctx.notify("تمت إعادة تشغيل فلابي بيرد!");
      });
      ctx.extras.appendChild(restartBtn);

      keyHandler = (e) => {
        if (e.code === "Space") {
          e.preventDefault();
          flap(performance.now());
        }
      };
      clickHandler = () => flap(performance.now());
      window.addEventListener("keydown", keyHandler);
      window.addEventListener("pointerdown", clickHandler);
    },

    deactivate() {
      if (keyHandler) window.removeEventListener("keydown", keyHandler);
      if (clickHandler) window.removeEventListener("pointerdown", clickHandler);
      keyHandler = null;
      clickHandler = null;
      canvas = null;
      ctx2d = null;
      prevPinchMap.clear();
    },

    onResize(width, height, ctx) {
      resizeCanvas(width, height, ctx?.video);
    },

    onFrame(state) {
      if (!ctx2d) return;
      const { hands, dt, timestamp } = state;
      const step = Math.min(dt || 0.016, 0.05);

      // Hand trigger: pinch rising edge OR upward swing
      for (const h of hands) {
        const wasPinch = prevPinchMap.get(h.handedness) || false;
        const isPinch = h.pinch.active;
        prevPinchMap.set(h.handedness, isPinch);

        if (isPinch && !wasPinch) {
          flap(timestamp);
        } else if (h.velocity.vy < -520) {
          flap(timestamp);
        }
      }

      // Physics update (strictly contained inside playRect)
      bird.wingPhase += step * (gameState === "playing" ? 16 : 6);
      if (gameState === "ready") {
        bird.y = playRect.y + playRect.h * 0.45 + Math.sin(timestamp * 0.004) * 16;
        bird.angle = Math.sin(timestamp * 0.004) * 0.1;
      } else if (gameState === "playing") {
        bird.vy += GRAVITY * step;
        bird.y += bird.vy * step;
        bird.angle = Math.max(-0.55, Math.min(1.05, bird.vy / 650));

        pipeTimer -= step;
        if (pipeTimer <= 0) {
          spawnPipe();
          pipeTimer = PIPE_INTERVAL;
        }

        for (let i = pipes.length - 1; i >= 0; i--) {
          const p = pipes[i];
          p.x -= PIPE_SPEED * step;

          if (!p.passed && p.x + PIPE_WIDTH < bird.x) {
            p.passed = true;
            score += 1;
          }

          // Collision check relative to playRect
          const withinX =
            bird.x + bird.radius - 4 > p.x &&
            bird.x - bird.radius + 4 < p.x + PIPE_WIDTH;
          const hitTop = bird.y - bird.radius + 4 < playRect.y + p.topHeight;
          const hitBottom =
            bird.y + bird.radius - 4 > playRect.y + p.topHeight + p.gap;
          if (withinX && (hitTop || hitBottom)) {
            triggerGameOver(timestamp);
          }

          if (p.x + PIPE_WIDTH < playRect.x - 40) {
            pipes.splice(i, 1);
          }
        }

        if (
          bird.y + bird.radius > playRect.y + playRect.h ||
          bird.y - bird.radius < playRect.y
        ) {
          bird.y = Math.max(
            playRect.y + bird.radius,
            Math.min(playRect.y + playRect.h - bird.radius, bird.y)
          );
          triggerGameOver(timestamp);
        }
      }

      // Render strictly clipped to Safe Play Zone
      ctx2d.clearRect(0, 0, viewW, viewH);
      ctx2d.save();
      ctx2d.beginPath();
      ctx2d.roundRect(playRect.x, playRect.y, playRect.w, playRect.h, 18);
      ctx2d.clip();
      pipes.forEach(drawPipe);
      drawBird();
      ctx2d.restore();
      drawScoreHUD();
    },
  };
}
