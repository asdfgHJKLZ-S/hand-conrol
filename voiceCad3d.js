import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

/**
 * Voice-Controlled AR 3D CAD Studio ("Rhino Voice CAD")
 * Replicates the entire video workflow directly inside the browser:
 *  - Voice commands (Web Speech API) + synthetic Jarvis voice replies (speechSynthesis)
 *  - Glowing cyan translucent 3D cube with real interactive Fillet (rounding corners)
 *  - Right-hand pinch position & rotation + glowing tether line
 *  - Left-hand pinch interactive Fillet % and Face 6 Extrusion (in mm)
 *  - 26 numbered face markers projected onto real 3D geometry
 *  - Continuous Y-axis spin
 *  - Real 3D Printing Preparation Panel with magenta bounding-box preview & STL export!
 */
export function createVoiceCad3DMode() {
  let renderer = null;
  let scene = null;
  let camera = null;
  let hudCanvas = null;
  let hudCtx = null;

  let cadGroup = null;
  let boxMesh = null;
  let boxEdges = null;
  let extrudeMesh = null;
  let extrudeEdges = null;

  // Print preview mini renderer
  let printPanel = null;
  let printRenderer = null;
  let printScene = null;
  let printCamera = null;
  let printMesh = null;

  // Terminal & Banner DOM overlays
  let termEl = null;
  let termLogEl = null;
  let bannerEl = null;
  let micDotEl = null;

  // Parametric CAD state
  let mode = "idle"; // idle | follow | fillet | extrude
  let hasCube = false;
  let filletPct = 0.02; // 0..1
  let extrudeDepth = 0; // 0..1.4
  let frozen = false;
  let showFaces = false;
  let spinY = false;
  let printReady = false;

  let prevFilletPinch = null;
  let prevExtrudePinch = null;
  let recognition = null;
  let micActive = false;
  let micLang = "ar-SA"; // Arabic default!
  let lastCmdAt = 0;
  let lastCmdText = "";
  let keyHandler = null;
  let btnRefs = new Map();
  let isActive = false;

  // 26 canonical face marker normals (6 faces + 12 edges + 8 corners)
  const FACE_DIRS = [];
  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        if (x === 0 && y === 0 && z === 0) continue;
        FACE_DIRS.push(new THREE.Vector3(x, y, z).normalize());
      }
    }
  }

  function speak(text) {
    try {
      if (!("speechSynthesis" in window)) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = micLang;
      u.rate = 1.05;
      u.pitch = 0.96;
      window.speechSynthesis.speak(u);
    } catch {}
  }

  function logLine(prefix, text, color = "#e2e8f0") {
    if (!termLogEl) return;
    const div = document.createElement("div");
    div.style.color = color;
    div.style.marginTop = "3px";
    div.textContent = `${prefix}: ${text}`;
    termLogEl.appendChild(div);
    while (termLogEl.children.length > 6) {
      termLogEl.removeChild(termLogEl.firstChild);
    }
  }

  function announce(banner, reply = null) {
    if (bannerEl) {
      bannerEl.textContent = banner;
      bannerEl.style.opacity = "1";
    }
    if (reply) {
      logLine("AI", reply, "#67e8f9");
      speak(reply);
    }
  }

  function rebuildCubeGeometry() {
    if (!cadGroup) return;
    const radius = Math.max(0.01, Math.min(0.45, filletPct * 0.45));
    const geo = new RoundedBoxGeometry(1.35, 1.35, 1.35, 4, radius);
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0x22d3ee,
      emissive: 0x0891b2,
      emissiveIntensity: 0.38,
      transparent: true,
      opacity: 0.44,
      roughness: 0.18,
      metalness: 0.2,
      clearcoat: 0.8,
    });

    if (boxMesh) {
      cadGroup.remove(boxMesh);
      boxMesh.geometry.dispose();
    }
    if (boxEdges) {
      cadGroup.remove(boxEdges);
      boxEdges.geometry.dispose();
    }

    boxMesh = new THREE.Mesh(geo, mat);
    boxEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo, 18),
      new THREE.LineBasicMaterial({ color: 0xa5f3fc, transparent: true, opacity: 0.9 })
    );
    cadGroup.add(boxMesh, boxEdges);

    // Extrusion protrusion on Face 6 (upper-left / -X/+Z face)
    if (extrudeDepth > 0.02) {
      const eGeo = new RoundedBoxGeometry(extrudeDepth, 0.78, 0.78, 3, Math.min(0.14, radius * 0.6));
      if (extrudeMesh) {
        cadGroup.remove(extrudeMesh);
        extrudeMesh.geometry.dispose();
      }
      if (extrudeEdges) {
        cadGroup.remove(extrudeEdges);
        extrudeEdges.geometry.dispose();
      }
      extrudeMesh = new THREE.Mesh(eGeo, mat);
      extrudeMesh.position.set(-0.675 - extrudeDepth / 2 + 0.06, 0, 0);
      extrudeEdges = new THREE.LineSegments(
        new THREE.EdgesGeometry(eGeo, 18),
        new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.95 })
      );
      extrudeEdges.position.copy(extrudeMesh.position);
      cadGroup.add(extrudeMesh, extrudeEdges);
    }
  }

  function exportSTL() {
    if (!boxMesh) return;
    // Generate simple ASCII STL bounding geometry for real 3D printing
    const lines = ["solid gesture_cad_box"];
    const meshes = extrudeMesh ? [boxMesh, extrudeMesh] : [boxMesh];
    meshes.forEach((m) => {
      m.updateMatrixWorld();
      const pos = m.geometry.attributes.position;
      const vA = new THREE.Vector3();
      const vB = new THREE.Vector3();
      const vC = new THREE.Vector3();
      const cb = new THREE.Vector3();
      const ab = new THREE.Vector3();
      const idx = m.geometry.index;
      const count = idx ? idx.count : pos.count;
      for (let i = 0; i < count; i += 3) {
        const a = idx ? idx.getX(i) : i;
        const b = idx ? idx.getX(i + 1) : i + 1;
        const c = idx ? idx.getX(i + 2) : i + 2;
        vA.fromBufferAttribute(pos, a).applyMatrix4(m.matrix).multiplyScalar(30);
        vB.fromBufferAttribute(pos, b).applyMatrix4(m.matrix).multiplyScalar(30);
        vC.fromBufferAttribute(pos, c).applyMatrix4(m.matrix).multiplyScalar(30);
        cb.subVectors(vC, vB);
        ab.subVectors(vA, vB);
        cb.cross(ab).normalize();
        lines.push(`facet normal ${cb.x.toFixed(4)} ${cb.y.toFixed(4)} ${cb.z.toFixed(4)}`);
        lines.push("  outer loop");
        lines.push(`    vertex ${vA.x.toFixed(3)} ${vA.y.toFixed(3)} ${vA.z.toFixed(3)}`);
        lines.push(`    vertex ${vB.x.toFixed(3)} ${vB.y.toFixed(3)} ${vB.z.toFixed(3)}`);
        lines.push(`    vertex ${vC.x.toFixed(3)} ${vC.y.toFixed(3)} ${vC.z.toFixed(3)}`);
        lines.push("  endloop");
        lines.push("endfacet");
      }
    });
    lines.push("endsolid gesture_cad_box");
    const blob = new Blob([lines.join("\n")], { type: "model/stl" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "gesture-cad-model.stl";
    a.click();
  }

  function openPrintPanel() {
    if (!printPanel) return;
    printReady = true;
    printPanel.classList.remove("hidden");

    const previewBox = printPanel.querySelector(".cad-print-canvas");
    if (previewBox && !printRenderer) {
      printScene = new THREE.Scene();
      printCamera = new THREE.PerspectiveCamera(42, 220 / 150, 0.1, 100);
      printCamera.position.set(2.4, 1.8, 3.0);
      printCamera.lookAt(0, 0, 0);
      printRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      printRenderer.setSize(220, 150);
      previewBox.appendChild(printRenderer.domElement);

      const grid = new THREE.GridHelper(2.6, 10, 0xf472b6, 0x701a75);
      grid.position.y = -0.8;
      printScene.add(grid);

      const pGeo = new RoundedBoxGeometry(1.1, 1.1, 1.1, 3, Math.max(0.02, filletPct * 0.35));
      printMesh = new THREE.Mesh(
        pGeo,
        new THREE.MeshBasicMaterial({ color: 0xe879f9, wireframe: true, transparent: true, opacity: 0.85 })
      );
      printScene.add(printMesh);
    }

    const statsEl = printPanel.querySelector(".cad-print-stats");
    if (statsEl) {
      const mmX = Math.round((1.35 + extrudeDepth) * 40);
      const mmY = 54;
      const mmZ = 54;
      statsEl.innerHTML = `
        <div>DIM: ${mmX} × ${mmY} × ${mmZ} mm</div>
        <div>FILLET: ${Math.round(filletPct * 100)}%</div>
        <div>EXTRUSION: ${(extrudeDepth * 56.4).toFixed(1)} mm</div>
        <div>OVERHANG: LIGHT SUPPORT</div>
        <div style="color:#4ade80;">STATUS: READY TO PRINT ✓</div>
      `;
    }
  }

  function runCommand(cmd) {
    const c = cmd.toLowerCase().trim();
    if (!c) return;
    const now = performance.now();
    if (c === lastCmdText && now - lastCmdAt < 1400) return;
    lastCmdText = c;
    lastCmdAt = now;

    logLine("أنت", c, "#fde047");
    const isAr = micLang.startsWith("ar");
    const say = (ar, en) => (isAr ? ar : en);

    const has = (...words) => words.some((w) => c.includes(w));

    if (has("مكعب", "صندوق", "انشئ", "أنشئ", "سوي", "create", "cube", "box")) {
      hasCube = true;
      frozen = false;
      filletPct = 0.02;
      extrudeDepth = 0;
      cadGroup.position.set(0, 0.25, 0);
      cadGroup.rotation.set(0.25, -0.45, 0);
      rebuildCubeGeometry();
      mode = "idle";
      announce(say("مكعب جديد • NEW BOX", "NEW RHINO BOX"), say("أبشر، تم إنشاء المكعب.", "On it, sir."));
    } else if (has("اتبع", "تحرك", "حرك", "تتبع", "يدي", "دوران", "follow", "rotation", "position", "move")) {
      if (!hasCube) runCommand("create cube");
      frozen = false;
      mode = "follow";
      announce(say("تتبع اليد • RIGHT PINCH", "POSITION + RIGHT PINCH"), say("على راسي، المكعب يتبع يدك الآن.", "Of course."));
    } else if (has("حواف", "زوايا", "نعم", "ناعم", "دائر", "تدوير الحواف", "round", "fillet", "corner")) {
      if (!hasCube) runCommand("create cube");
      mode = "fillet";
      announce(say("تنعيم الحواف • LEFT PINCH", "FILLET + LEFT PINCH • ENTER ENDS IT"), say("حالاً، قرّب إبهامك وسبابتك اليسرى لتنعيم الحواف.", "Right away."));
    } else if (has("ثبت", "تثبيت", "جمد", "تجميد", "مكانك", "freeze", "lock")) {
      frozen = true;
      mode = "idle";
      announce(say("مثبّت • FROZEN", "FROZEN"), say("تم تثبيت المجسم مكانه.", "Of course."));
    } else if (has("وجوه", "ارقام", "أرقام", "حدد", "عرف", "تعريف", "identify", "faces", "number")) {
      if (!hasCube) runCommand("create cube");
      showFaces = true;
      announce("26 FACES", say("بكل سرور، تم ترقيم جميع الوجوه.", "Certainly, sir."));
    } else if (has("اسحب", "سحب", "مدد", "طلع", "ستة", "وجه 6", "pull", "face six", "face 6", "extrude")) {
      if (!hasCube) runCommand("create cube");
      mode = "extrude";
      announce(say("سحب الوجه 6 • LEFT PINCH", "FACE 6 + LEFT PINCH • ENTER ENDS IT"), say("حاضر، اسحب الوجه رقم ستة بيدك اليسرى.", "Yes, sir."));
    } else if (has("شيل", "احذف", "امسح", "اخفي", "أخفي", "إزالة", "remove", "hide", "off")) {
      showFaces = false;
      announce(say("إخفاء الأرقام • OFF", "NUMBERS OFF"), say("تم إخفاء الأرقام.", "On it, sir."));
    } else if (has("لف", "دور", "يلف", "يدور", "spin", "around")) {
      spinY = !spinY;
      announce(spinY ? "SPIN Y" : "SPIN STOPPED", say(spinY ? "تم تشغيل الدوران." : "تم إيقاف الدوران.", "Certainly, sir."));
    } else if (has("طباعة", "اطبع", "أطبع", "طباعه", "جهز", "stl", "print", "prepare")) {
      if (!hasCube) runCommand("create cube");
      spinY = true;
      openPrintPanel();
      announce("READY TO PRINT", say("تحت أمرك، المجسم جاهز للطباعة ثلاثية الأبعاد.", "As you wish. It needs a little support, which prints fine."));
    } else if (has("خلص", "خلصت", "انتهى", "تم", "خلاص", "وقف", "done", "finish", "end")) {
      if (mode === "fillet") {
        announce(`FILLET ${Math.round(filletPct * 100)}%`, say(`تم اعتماد التنعيم بنسبة ${Math.round(filletPct * 100)} بالمئة.`, "On it, sir."));
      } else if (mode === "extrude") {
        announce(`FACE 6 IN ${(extrudeDepth * 56.4).toFixed(1)} MM`, say("تم اعتماد السحب بنجاح.", "Right away."));
      } else {
        announce("DONE ✓", say("تم.", "On it, sir."));
      }
      mode = "idle";
      prevFilletPinch = null;
      prevExtrudePinch = null;
    }
  }

  function toggleVoiceMic() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      announce("MIC NOT SUPPORTED — USE BUTTONS", null);
      return;
    }
    if (micActive && recognition) {
      recognition.stop();
      micActive = false;
      if (micDotEl) micDotEl.textContent = "MIC: OFF";
      return;
    }
    recognition = new SR();
    recognition.lang = micLang;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res && res[0] && res[0].transcript) {
          runCommand(res[0].transcript);
        }
      }
    };
    recognition.onend = () => {
      if (micActive) {
        try { recognition.start(); } catch {}
      }
    };
    recognition.start();
    micActive = true;
    if (micDotEl) micDotEl.textContent = `MIC: ${micLang === "ar-SA" ? "AR" : "EN"}`;
    announce(micLang === "ar-SA" ? "المايك يستمع بالعربي 🎙️" : "VOICE CAD LISTENING", micLang === "ar-SA" ? "أسمعك الآن، تفضل بأمرك." : "Online, sir.");
  }

  function buildUI(container, extras) {
    // Top-left dark translucent terminal/log box
    termEl = document.createElement("div");
    termEl.style.cssText = `
      position:absolute; top:76px; left:18px; width:280px; padding:10px 12px;
      border-radius:12px; background:rgba(6,12,24,0.78); border:1px solid rgba(34,211,238,0.45);
      font:600 11px "JetBrains Mono", monospace; color:#e2e8f0; z-index:8; pointer-events:none;
      backdrop-filter:blur(12px);
    `;
    termEl.innerHTML = `<div style="display:flex;gap:10px;color:#22d3ee;margin-bottom:4px;">
      <span id="cadMicStat">MIC: OFF</span><span>CAM: ON</span><span>CAD: READY</span>
    </div>`;
    micDotEl = termEl.querySelector("#cadMicStat");
    termLogEl = document.createElement("div");
    termEl.appendChild(termLogEl);
    container.appendChild(termEl);

    // Top-center large glowing cyan notification text
    bannerEl = document.createElement("div");
    bannerEl.style.cssText = `
      position:absolute; top:78px; left:50%; transform:translateX(-50%);
      font:800 22px "JetBrains Mono", monospace; letter-spacing:0.12em;
      color:#67e8f9; text-shadow:0 0 18px rgba(34,211,238,0.85);
      z-index:8; pointer-events:none; text-align:center; white-space:nowrap;
    `;
    bannerEl.textContent = "VOICE CAD READY";
    container.appendChild(bannerEl);

    // Right-side 3D Printing Prep Panel (hidden until "Prepare for 3D printing")
    printPanel = document.createElement("div");
    printPanel.className = "hidden";
    printPanel.style.cssText = `
      position:absolute; top:92px; right:18px; width:246px; padding:12px;
      border-radius:16px; background:rgba(8,10,20,0.88); border:1px solid rgba(232,121,249,0.55);
      font:600 11px "JetBrains Mono", monospace; color:#f8fafc; z-index:9; pointer-events:auto;
      backdrop-filter:blur(14px);
    `;
    printPanel.innerHTML = `
      <div style="color:#e879f9;font-size:12px;margin-bottom:8px;">🖨️ 3D PRINT PREP</div>
      <div class="cad-print-stats" style="line-height:1.7;margin-bottom:8px;"></div>
      <div class="cad-print-canvas" style="width:220px;height:150px;margin:0 auto 10px;border-radius:10px;background:rgba(0,0,0,0.45);overflow:hidden;"></div>
    `;
    const dlBtn = document.createElement("button");
    dlBtn.type = "button";
    dlBtn.className = "hud-btn primary";
    dlBtn.style.width = "100%";
    dlBtn.style.justifyContent = "center";
    dlBtn.textContent = "⬇ Download .STL";
    dlBtn.addEventListener("click", exportSTL);
    printPanel.appendChild(dlBtn);
    container.appendChild(printPanel);

    // Compact quick-command buttons in bottom extras so every command works with or without mic
    const row = document.createElement("div");
    row.className = "extras-row";
    const strip = document.createElement("div");
    strip.className = "control-strip";

    const micBtn = document.createElement("button");
    micBtn.type = "button";
    micBtn.className = "hud-btn primary";
    micBtn.textContent = "🎙️ المايك";
    micBtn.addEventListener("click", toggleVoiceMic);

    const langBtn = document.createElement("button");
    langBtn.type = "button";
    langBtn.className = "hud-btn active";
    langBtn.textContent = "🇸🇦 عربي";
    langBtn.addEventListener("click", () => {
      micLang = micLang === "ar-SA" ? "en-US" : "ar-SA";
      langBtn.textContent = micLang === "ar-SA" ? "🇸🇦 عربي" : "🇺🇸 EN";
      if (recognition) {
        recognition.lang = micLang;
        try { recognition.stop(); } catch {}
      }
    });

    const cmds = [
      ["مكعب", "create cube"],
      ["اتبع يدي", "follow hand"],
      ["تنعيم", "round corners"],
      ["تم", "done"],
      ["تثبيت", "freeze"],
      ["26 وجه", "identify faces"],
      ["اسحب 6", "pull face six"],
      ["بدون #", "remove identification"],
      ["لف", "spin"],
      ["طباعة 3D", "prepare for 3d printing"],
    ];
    cmds.forEach(([label, command]) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "mini-btn";
      b.textContent = label;
      b.addEventListener("click", () => runCommand(command));
      strip.appendChild(b);
    });

    row.append(micBtn, langBtn, strip);
    extras.appendChild(row);
  }

  function resize(width, height) {
    if (renderer && camera) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    }
    if (hudCanvas && hudCtx) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      hudCanvas.width = Math.round(width * dpr);
      hudCanvas.height = Math.round(height * dpr);
      hudCanvas.style.width = `${width}px`;
      hudCanvas.style.height = `${height}px`;
      hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  return {
    id: "voiceCad3d",
    name: "CAD بالصوت 3D",
    icon: "🧊",
    hint: "استخدم المايك أو الأزرار: Cube → Follow → Round → Done → Freeze → 26 Faces → Pull F6 → Spin → 3D Print",

    activate(ctx) {
      isActive = true;
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(45, ctx.width / ctx.height, 0.1, 100);
      camera.position.z = 5.2;

      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(ctx.width, ctx.height);
      renderer.setClearColor(0x000000, 0);
      renderer.domElement.style.position = "absolute";
      renderer.domElement.style.inset = "0";
      ctx.container.appendChild(renderer.domElement);

      hudCanvas = document.createElement("canvas");
      hudCanvas.style.position = "absolute";
      hudCanvas.style.inset = "0";
      hudCanvas.style.pointerEvents = "none";
      ctx.container.appendChild(hudCanvas);
      hudCtx = hudCanvas.getContext("2d");

      scene.add(new THREE.AmbientLight(0xdbeafe, 0.9));
      const key = new THREE.DirectionalLight(0x67e8f9, 1.8);
      key.position.set(4, 4, 5);
      scene.add(key);

      cadGroup = new THREE.Group();
      scene.add(cadGroup);
      hasCube = true;
      rebuildCubeGeometry();
      resize(ctx.width, ctx.height);
      buildUI(ctx.container, ctx.extras);
      announce("NEW RHINO BOX", null);

      keyHandler = (e) => {
        if (e.code === "Enter" && (mode === "fillet" || mode === "extrude")) {
          runCommand("done");
        }
      };
      window.addEventListener("keydown", keyHandler);
    },

    deactivate() {
      isActive = false;
      if (recognition) {
        try { recognition.stop(); } catch {}
        recognition = null;
      }
      micActive = false;
      if (keyHandler) window.removeEventListener("keydown", keyHandler);
      if (renderer) renderer.dispose();
      if (printRenderer) printRenderer.dispose();
      renderer = null;
      printRenderer = null;
      scene = null;
      camera = null;
      cadGroup = null;
      boxMesh = null;
      boxEdges = null;
      extrudeMesh = null;
      extrudeEdges = null;
    },

    onResize(width, height) {
      resize(width, height);
    },

    onFrame(state) {
      if (!isActive || !renderer || !scene || !camera || !cadGroup || !hudCtx) return;
      const { hands, width, height } = state;
      const right = hands.find((h) => h.handedness === "Right");
      const left = hands.find((h) => h.handedness === "Left");

      hudCtx.clearRect(0, 0, width, height);

      // Right pinch follows position & rotation with glowing tether line
      if (hasCube && !frozen && right && (mode === "follow" || right.pinch.active)) {
        const tx = (right.pinch.x / width - 0.5) * 4.2;
        const ty = -(right.pinch.y / height - 0.5) * 2.5;
        cadGroup.position.x += (tx - cadGroup.position.x) * 0.2;
        cadGroup.position.y += (ty - cadGroup.position.y) * 0.2;
        cadGroup.rotation.y += right.velocity.vx * 0.000045;
        cadGroup.rotation.x += right.velocity.vy * 0.000035;

        // Project cube center & draw glowing cyan tether line to pinch point
        const cPos = cadGroup.position.clone().project(camera);
        const sx = (cPos.x * 0.5 + 0.5) * width;
        const sy = (-cPos.y * 0.5 + 0.5) * height;
        hudCtx.save();
        hudCtx.strokeStyle = "rgba(103, 232, 249, 0.72)";
        hudCtx.lineWidth = 1.6;
        hudCtx.setLineDash([6, 6]);
        hudCtx.beginPath();
        hudCtx.moveTo(sx, sy);
        hudCtx.lineTo(right.pinch.x, right.pinch.y);
        hudCtx.stroke();
        hudCtx.restore();
      }

      // Left pinch interactively rounds corners (Fillet)
      if (mode === "fillet" && left?.pinch.active) {
        if (prevFilletPinch !== null) {
          const delta = (prevFilletPinch - left.pinch.y) / 220;
          filletPct = Math.max(0.02, Math.min(1.0, filletPct + delta));
          rebuildCubeGeometry();
          bannerEl.textContent = `FILLET ${Math.round(filletPct * 100)}% • ENTER ENDS`;
        }
        prevFilletPinch = left.pinch.y;
      } else {
        prevFilletPinch = null;
      }

      // Left pinch interactively extrudes Face 6 outward (mm)
      if (mode === "extrude" && left?.pinch.active) {
        if (prevExtrudePinch !== null) {
          const delta = (prevExtrudePinch - left.pinch.x) / 240;
          extrudeDepth = Math.max(0.0, Math.min(1.3, extrudeDepth + delta));
          rebuildCubeGeometry();
          bannerEl.textContent = `FACE 6 IN ${(extrudeDepth * 56.4).toFixed(1)} MM`;
        }
        prevExtrudePinch = left.pinch.x;
      } else {
        prevExtrudePinch = null;
      }

      if (spinY && hasCube) {
        cadGroup.rotation.y += 0.015;
      }

      renderer.render(scene, camera);

      // 26 numbered face markers projected onto real 3D cube surface
      if (showFaces && hasCube) {
        hudCtx.save();
        hudCtx.font = '700 10px "JetBrains Mono", monospace';
        hudCtx.textAlign = "center";
        hudCtx.textBaseline = "middle";
        FACE_DIRS.forEach((dir, i) => {
          const worldPt = dir.clone().multiplyScalar(0.82).applyMatrix4(cadGroup.matrixWorld);
          const proj = worldPt.project(camera);
          const px = (proj.x * 0.5 + 0.5) * width;
          const py = (-proj.y * 0.5 + 0.5) * height;
          hudCtx.fillStyle = "rgba(8, 22, 40, 0.85)";
          hudCtx.strokeStyle = "#22d3ee";
          hudCtx.lineWidth = 1;
          hudCtx.beginPath();
          hudCtx.arc(px, py, 9, 0, Math.PI * 2);
          hudCtx.fill();
          hudCtx.stroke();
          hudCtx.fillStyle = "#ecfeff";
          hudCtx.fillText(String(i + 1), px, py + 0.5);
        });
        hudCtx.restore();
      }

      // Render magenta 3D printing preview box
      if (printReady && printRenderer && printScene && printCamera && printMesh) {
        printMesh.rotation.y += 0.018;
        printRenderer.render(printScene, printCamera);
      }
    },
  };
}
