/**
 * Kinboard Duel — Cinema-Grade Combat VFX & Grand Winner Showcase FX.
 * Features:
 * - Physical Minion Lunge & Recoil Animation (`animateMinionLunge`)
 * - Directional Faction Slash / Lightning / Tidal Arc VFX + Impact Flash + Hit Sparks (`spawnAttackSlash`)
 * - Ancient Bronze Taunt Shield Deflect Ripple (`spawnShieldDeflect`)
 * - Minion Death Dissolve Shatter (`spawnDeathBurst`)
 * - Upgraded 60fps Grand Winner Canvas Celebration (dual counter-rotating sunbeams, glory shockwaves, starlight & petal fireworks)
 * - Pointer-driven 3D Foil MVP Card Tilt (`attachFoilTilt`)
 */

const FACTION_VFX = {
  olympus: { main: "#ffe394", edge: "#f5b841", spark: "#fff4cf" },
  underworld: { main: "#ff5c77", edge: "#b6294b", spark: "#ff9eae" },
  ocean: { main: "#7cf7ec", edge: "#1fa8b8", spark: "#d4fffa" },
  neutral: { main: "#e8cfa0", edge: "#98825a", spark: "#fff7e2" },
};

export function triggerShake(rootEl, intensity = "normal") {
  if (!rootEl) return;
  const cls = intensity === "heavy" ? "is-shake-heavy" : "is-shake";
  rootEl.classList.remove("is-shake", "is-shake-heavy");
  void rootEl.offsetWidth;
  rootEl.classList.add(cls);
  setTimeout(() => rootEl.classList.remove(cls), intensity === "heavy" ? 560 : 320);
}

export function spawnFloater(stageEl, x, y, text, kind = "damage") {
  if (!stageEl) return;
  const el = document.createElement("div");
  el.className = `fx-floater is-${kind}`;
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  stageEl.appendChild(el);
  setTimeout(() => el.remove(), 980);
}

export function spawnShockwave(stageEl, x, y, color = "gold") {
  if (!stageEl) return;
  const ring = document.createElement("div");
  ring.className = `fx-ring is-${color}`;
  ring.style.left = `${x}px`;
  ring.style.top = `${y}px`;
  stageEl.appendChild(ring);
  setTimeout(() => ring.remove(), 650);
}

/**
 * Physical lunge animation: anticipation pull-back -> ferocious strike towards target -> hit-stop -> elastic recoil.
 */
export function animateMinionLunge(el, dx, dy) {
  if (!el || typeof el.animate !== "function") return;
  const dist = Math.hypot(dx, dy) || 1;
  const pullX = -(dx / dist) * 14;
  const pullY = -(dy / dist) * 14;
  const strikeX = dx * 0.72;
  const strikeY = dy * 0.72;
  const tilt = Math.max(-14, Math.min(14, dx * 0.04));

  el.animate([
    { transform: "translate(0, 0) scale(1) rotate(0deg)", offset: 0 },
    { transform: `translate(${pullX.toFixed(1)}px, ${pullY.toFixed(1)}px) scale(1.06) rotate(${(-tilt * 0.6).toFixed(1)}deg)`, offset: 0.16 },
    { transform: `translate(${strikeX.toFixed(1)}px, ${strikeY.toFixed(1)}px) scale(1.16) rotate(${tilt.toFixed(1)}deg)`, offset: 0.42 },
    { transform: `translate(${(strikeX * 0.96).toFixed(1)}px, ${(strikeY * 0.96).toFixed(1)}px) scale(1.12) rotate(${tilt.toFixed(1)}deg)`, offset: 0.56 }, // 50ms hit-stop feel
    { transform: "translate(0, 0) scale(1) rotate(0deg)", offset: 1 },
  ], {
    duration: 360,
    easing: "cubic-bezier(0.22, 1, 0.36, 1)",
  });
}

/**
 * Directional mythic slash/strike arc + glowing impact flash + 12 directional flying sparks!
 */
export function spawnAttackSlash(stageEl, x0, y0, x1, y1, faction = "olympus", isHeavy = false) {
  if (!stageEl) return;
  const pal = FACTION_VFX[faction] || FACTION_VFX.olympus;
  const angleDeg = Math.atan2(y1 - y0, x1 - x0) * (180 / Math.PI);

  // 1. Directional energy trail from attacker to target
  const len = Math.max(40, Math.hypot(x1 - x0, y1 - y0));
  const beam = document.createElement("div");
  beam.className = `fx-strike-beam${isHeavy ? " is-heavy" : ""}`;
  beam.style.left = `${x0}px`;
  beam.style.top = `${y0}px`;
  beam.style.width = `${len}px`;
  beam.style.transform = `translateY(-50%) rotate(${angleDeg.toFixed(1)}deg)`;
  beam.style.setProperty("--fx-main", pal.main);
  beam.style.setProperty("--fx-edge", pal.edge);
  stageEl.appendChild(beam);
  setTimeout(() => beam.remove(), 340);

  // 2. Curved razor slash arc right across target
  const slash = document.createElement("div");
  slash.className = `fx-slash-arc${isHeavy ? " is-heavy" : ""}`;
  slash.style.left = `${x1}px`;
  slash.style.top = `${y1}px`;
  slash.style.setProperty("--slash-rot", `${(angleDeg - 32).toFixed(1)}deg`);
  slash.style.setProperty("--fx-main", pal.main);
  slash.style.setProperty("--fx-edge", pal.edge);
  slash.innerHTML = `
    <svg viewBox="0 0 160 160" aria-hidden="true">
      <path d="M 18 130 Q 76 34 146 22 Q 96 68 38 144 Z" fill="${pal.main}" />
      <path d="M 26 124 Q 80 44 140 26" fill="none" stroke="#ffffff" stroke-width="${isHeavy ? 6 : 4}" stroke-linecap="round" />
    </svg>
  `;
  stageEl.appendChild(slash);
  setTimeout(() => slash.remove(), 380);

  // 3. White-hot impact burst flash
  const flash = document.createElement("div");
  flash.className = `fx-impact-flash${isHeavy ? " is-heavy" : ""}`;
  flash.style.left = `${x1}px`;
  flash.style.top = `${y1}px`;
  flash.style.setProperty("--fx-main", pal.main);
  stageEl.appendChild(flash);
  setTimeout(() => flash.remove(), 300);

  // 4. Directional impact sparks spraying along strike momentum
  const sparkCount = isHeavy ? 16 : 10;
  const baseRad = Math.atan2(y1 - y0, x1 - x0);
  for (let i = 0; i < sparkCount; i += 1) {
    const sp = document.createElement("div");
    sp.className = "fx-hit-spark";
    const spread = (Math.random() - 0.5) * 2.1;
    const rad = baseRad + spread;
    const d = (isHeavy ? 65 : 44) + Math.random() * (isHeavy ? 95 : 65);
    sp.style.left = `${x1}px`;
    sp.style.top = `${y1}px`;
    sp.style.setProperty("--dx", `${(Math.cos(rad) * d).toFixed(1)}px`);
    sp.style.setProperty("--dy", `${(Math.sin(rad) * d).toFixed(1)}px`);
    sp.style.setProperty("--rot", `${(rad * (180 / Math.PI)).toFixed(0)}deg`);
    sp.style.background = i % 2 === 0 ? pal.spark : pal.main;
    stageEl.appendChild(sp);
    setTimeout(() => sp.remove(), 460);
  }
}

/**
 * Golden-bronze hexagonal shield deflect flash when striking a Taunt defender.
 */
export function spawnShieldDeflect(stageEl, x, y) {
  if (!stageEl) return;
  const el = document.createElement("div");
  el.className = "fx-shield-deflect";
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  stageEl.appendChild(el);
  setTimeout(() => el.remove(), 480);
}

/**
 * Minion death shatter burst at last known screen coordinates.
 */
export function spawnDeathBurst(stageEl, x, y, faction = "olympus") {
  if (!stageEl) return;
  const pal = FACTION_VFX[faction] || FACTION_VFX.olympus;
  for (let i = 0; i < 14; i += 1) {
    const shard = document.createElement("div");
    shard.className = "fx-shard";
    const angle = (Math.PI * 2 * i) / 14 + (Math.random() - 0.5) * 0.4;
    const dist = 48 + Math.random() * 88;
    shard.style.left = `${x}px`;
    shard.style.top = `${y}px`;
    shard.style.setProperty("--dx", `${(Math.cos(angle) * dist).toFixed(1)}px`);
    shard.style.setProperty("--dy", `${(Math.sin(angle) * dist - 14).toFixed(1)}px`);
    shard.style.setProperty("--rot", `${((Math.random() - 0.5) * 380).toFixed(0)}deg`);
    shard.style.background = i % 2 === 0 ? pal.main : "#1c1f2b";
    stageEl.appendChild(shard);
    setTimeout(() => shard.remove(), 760);
  }
  spawnShockwave(stageEl, x, y, faction === "underworld" ? "crimson" : "gold");
}

export function spawnShatterShards(stageEl, x, y, accent = "#e5b84b") {
  if (!stageEl) return;
  const count = 24;
  for (let i = 0; i < count; i += 1) {
    const shard = document.createElement("div");
    shard.className = "fx-shard";
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
    const dist = 80 + Math.random() * 170;
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist - 22;
    const rot = (Math.random() - 0.5) * 480;
    shard.style.left = `${x}px`;
    shard.style.top = `${y}px`;
    shard.style.setProperty("--dx", `${dx.toFixed(1)}px`);
    shard.style.setProperty("--dy", `${dy.toFixed(1)}px`);
    shard.style.setProperty("--rot", `${rot.toFixed(0)}deg`);
    shard.style.background = i % 3 === 0 ? accent : i % 2 === 0 ? "#1b1720" : "#b8323e";
    stageEl.appendChild(shard);
    setTimeout(() => shard.remove(), 980);
  }
  spawnShockwave(stageEl, x, y, "crimson");
}

/**
 * Grand 60fps Canvas 2D celebration backdrop for Winner Showcase:
 * Dual counter-rotating divine sunbeams + geometric mythic astrolabe halo +
 * multi-wave golden firework bursts + rising glowing petals/sparks.
 */
export function startVictoryCanvas(canvas, theme = "olympus-gold", isVictory = true) {
  if (!canvas || typeof window === "undefined") return () => {};
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};

  const palettes = {
    "olympus-gold": ["#fff4c2", "#f5c85c", "#ffe699", "#e59638"],
    "olympus-storm": ["#b8f2ff", "#52c0ff", "#ffe894", "#ffffff"],
    "underworld-crimson": ["#ff7084", "#f5c85c", "#c92d4a", "#ffb078"],
    "ocean-teal": ["#92fff5", "#2bc4c0", "#ccf6ff", "#f5c85c"],
    defeat: ["#8c313c", "#4d3844", "#a85c5c", "#2d2430"],
  };
  const colors = palettes[isVictory ? theme : "defeat"] || palettes["olympus-gold"];

  let width = 0;
  let height = 0;
  let rafId = 0;
  let active = true;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(320, rect.width || window.innerWidth);
    height = Math.max(240, rect.height || window.innerHeight);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();

  const particles = Array.from({ length: isVictory ? 150 : 60 }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    vx: (Math.random() - 0.5) * 1.8,
    vy: isVictory ? -(0.9 + Math.random() * 2.8) : 0.4 + Math.random() * 1.2,
    size: 2.5 + Math.random() * 6.5,
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 0.09,
    alpha: 0.4 + Math.random() * 0.6,
    color: colors[Math.floor(Math.random() * colors.length)],
    kind: Math.random() > 0.6 ? "star" : Math.random() > 0.35 ? "diamond" : "petal",
  }));

  // Initial celebratory radial firework burst particles on victory
  const bursts = isVictory ? Array.from({ length: 56 }, (_, i) => {
    const a = (Math.PI * 2 * i) / 56 + (Math.random() - 0.5) * 0.14;
    const speed = 3.2 + Math.random() * 6.8;
    return {
      x: width * 0.5,
      y: height * 0.46,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      life: 1.0,
      decay: 0.011 + Math.random() * 0.01,
      size: 2.5 + Math.random() * 4.5,
      color: colors[i % colors.length],
    };
  }) : [];

  const startTime = performance.now();

  function frame(now) {
    if (!active) return;
    const t = (now - startTime) * 0.001;
    ctx.clearRect(0, 0, width, height);

    const cx = width * 0.5;
    const cy = height * 0.46;
    const maxR = Math.hypot(width, height) * 0.78;

    // 1. Primary + Counter-Rotating Divine Sunbeams
    const rayCount = isVictory ? 16 : 8;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * (isVictory ? 0.18 : 0.05));
    for (let i = 0; i < rayCount; i += 1) {
      const a0 = (Math.PI * 2 * i) / rayCount;
      const a1 = a0 + (Math.PI / rayCount) * 0.5;
      const grad = ctx.createRadialGradient(0, 0, 24, 0, 0, maxR);
      grad.addColorStop(0, isVictory ? `${colors[0]}48` : "rgba(180,45,60,0.22)");
      grad.addColorStop(0.55, isVictory ? `${colors[1]}18` : "rgba(60,20,30,0.08)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, maxR, a0, a1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 2. Rotating Mythic Astrolabe Glory Ring behind Winner
    if (isVictory) {
      const ringR = Math.min(width, height) * 0.36;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-t * 0.22);
      ctx.strokeStyle = `${colors[1]}55`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = `${colors[0]}35`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, ringR * 1.12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Expanding Triple Shockwave Glory Rings
    if (isVictory && t < 4.0) {
      for (let k = 0; k < 3; k += 1) {
        const p = Math.max(0, t - k * 0.28);
        if (p > 0 && p < 2.0) {
          const r = p * Math.min(width, height) * 0.56;
          ctx.strokeStyle = colors[k % colors.length];
          ctx.globalAlpha = Math.max(0, (1 - p / 2.0) * 0.65);
          ctx.lineWidth = 3.5 - k * 0.8;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
    }

    // 4. Radial Celebration Fireworks
    for (const b of bursts) {
      if (b.life <= 0) continue;
      b.x += b.vx;
      b.y += b.vy;
      b.vx *= 0.965;
      b.vy = b.vy * 0.965 + 0.04;
      b.life -= b.decay;
      ctx.save();
      ctx.globalAlpha = Math.max(0, b.life);
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.size * b.life, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 5. Rising Glowing Gold Leaves, Petals & Starlight
    for (const p of particles) {
      p.x += p.vx + Math.sin(t * 2.2 + p.rot) * 0.45;
      p.y += p.vy;
      p.rot += p.vrot;
      if (isVictory && p.y < -18) {
        p.y = height + 18;
        p.x = Math.random() * width;
      } else if (!isVictory && p.y > height + 18) {
        p.y = -18;
        p.x = Math.random() * width;
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = p.alpha * (0.65 + 0.35 * Math.sin(t * 4.5 + p.x));
      ctx.fillStyle = p.color;
      if (p.kind === "star") {
        // 4-point radiant starlight
        const s = p.size;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.25, -s * 0.25);
        ctx.lineTo(s, 0);
        ctx.lineTo(s * 0.25, s * 0.25);
        ctx.lineTo(0, s);
        ctx.lineTo(-s * 0.25, s * 0.25);
        ctx.lineTo(-s, 0);
        ctx.lineTo(-s * 0.25, -s * 0.25);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === "diamond") {
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size * 0.56, 0);
        ctx.lineTo(0, p.size);
        ctx.lineTo(-p.size * 0.56, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(-p.size * 0.55, -p.size * 0.24, p.size * 1.1, p.size * 0.48);
      }
      ctx.restore();
    }

    rafId = requestAnimationFrame(frame);
  }

  window.addEventListener("resize", resize);
  rafId = requestAnimationFrame(frame);

  return () => {
    active = false;
    cancelAnimationFrame(rafId);
    window.removeEventListener("resize", resize);
  };
}

/**
 * Binds pointer-driven 3D foil-card perspective tilt + metallic sheen on the MVP card.
 */
export function attachFoilTilt(cardEl) {
  if (!cardEl) return;
  const onMove = (ev) => {
    const rect = cardEl.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height));
    const rx = (0.5 - py) * 20;
    const ry = (px - 0.5) * 24;
    cardEl.style.setProperty("--rx", `${rx.toFixed(1)}deg`);
    cardEl.style.setProperty("--ry", `${ry.toFixed(1)}deg`);
    cardEl.style.setProperty("--gx", `${(px * 100).toFixed(1)}%`);
    cardEl.style.setProperty("--gy", `${(py * 100).toFixed(1)}%`);
  };
  const onLeave = () => {
    cardEl.style.setProperty("--rx", "0deg");
    cardEl.style.setProperty("--ry", "0deg");
    cardEl.style.setProperty("--gx", "50%");
    cardEl.style.setProperty("--gy", "30%");
  };
  cardEl.addEventListener("pointermove", onMove);
  cardEl.addEventListener("pointerleave", onLeave);
}
