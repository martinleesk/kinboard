/**
 * Kinboard Duel — Tactile Combat Juice & 3-Phase Cinematic Winner Showcase FX.
 * Handles floating damage/heal popups, slam shockwaves, screen shake,
 * defeated leader shatter, 60fps Canvas victory particles, and 3D MVP foil tilt.
 */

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

export function spawnShatterShards(stageEl, x, y, accent = "#e5b84b") {
  if (!stageEl) return;
  const count = 18;
  for (let i = 0; i < count; i += 1) {
    const shard = document.createElement("div");
    shard.className = "fx-shard";
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
    const dist = 70 + Math.random() * 140;
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist - 20;
    const rot = (Math.random() - 0.5) * 420;
    shard.style.left = `${x}px`;
    shard.style.top = `${y}px`;
    shard.style.setProperty("--dx", `${dx.toFixed(1)}px`);
    shard.style.setProperty("--dy", `${dy.toFixed(1)}px`);
    shard.style.setProperty("--rot", `${rot.toFixed(0)}deg`);
    shard.style.background = i % 3 === 0 ? accent : i % 2 === 0 ? "#1b1720" : "#b8323e";
    stageEl.appendChild(shard);
    setTimeout(() => shard.remove(), 920);
  }
  spawnShockwave(stageEl, x, y, "crimson");
}

/**
 * Starts a 60fps Canvas 2D celebration backdrop for the Winner Showcase:
 * volumetric rotating sunbeams + rising embers / gold leaf / faction sparks.
 * Returns a stop() cleanup function.
 */
export function startVictoryCanvas(canvas, theme = "olympus-gold", isVictory = true) {
  if (!canvas || typeof window === "undefined") return () => {};
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};

  const palettes = {
    "olympus-gold": ["#ffe89a", "#e5b84b", "#fff5cf", "#d67b2c"],
    "olympus-storm": ["#8ae6ff", "#49b8ff", "#ffe680", "#ffffff"],
    "underworld-crimson": ["#ff5a6c", "#e5b84b", "#b82942", "#ff9e5e"],
    "ocean-teal": ["#7cf7ec", "#2bc4c0", "#b8f2ff", "#e5b84b"],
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

  const particles = Array.from({ length: isVictory ? 110 : 55 }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    vx: (Math.random() - 0.5) * 1.4,
    vy: isVictory ? -(0.8 + Math.random() * 2.4) : 0.4 + Math.random() * 1.2,
    size: 2.5 + Math.random() * 6,
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 0.08,
    alpha: 0.35 + Math.random() * 0.65,
    color: colors[Math.floor(Math.random() * colors.length)],
    diamond: Math.random() > 0.45,
  }));

  let startTime = performance.now();

  function frame(now) {
    if (!active) return;
    const t = (now - startTime) * 0.001;
    ctx.clearRect(0, 0, width, height);

    // Volumetric rotating rays behind winner crest
    const cx = width * 0.5;
    const cy = height * 0.46;
    const rayCount = isVictory ? 14 : 8;
    const maxR = Math.hypot(width, height) * 0.72;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * (isVictory ? 0.16 : 0.05));
    for (let i = 0; i < rayCount; i += 1) {
      const a0 = (Math.PI * 2 * i) / rayCount;
      const a1 = a0 + (Math.PI / rayCount) * 0.48;
      const grad = ctx.createRadialGradient(0, 0, 20, 0, 0, maxR);
      grad.addColorStop(0, isVictory ? `${colors[0]}38` : "rgba(180,45,60,0.22)");
      grad.addColorStop(0.6, isVictory ? `${colors[1]}12` : "rgba(60,20,30,0.08)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, maxR, a0, a1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Expanding subtle glory rings in first 2.5s
    if (isVictory && t < 3.5) {
      for (let k = 0; k < 2; k += 1) {
        const p = Math.max(0, t - k * 0.35);
        if (p > 0 && p < 1.8) {
          const r = p * Math.min(width, height) * 0.52;
          ctx.strokeStyle = colors[0];
          ctx.globalAlpha = Math.max(0, (1 - p / 1.8) * 0.55);
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
    }

    // Floating embers / gold leaves
    for (const p of particles) {
      p.x += p.vx + Math.sin(t * 2 + p.rot) * 0.35;
      p.y += p.vy;
      p.rot += p.vrot;
      if (isVictory && p.y < -16) {
        p.y = height + 16;
        p.x = Math.random() * width;
      } else if (!isVictory && p.y > height + 16) {
        p.y = -16;
        p.x = Math.random() * width;
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = p.alpha * (0.7 + 0.3 * Math.sin(t * 4 + p.x));
      ctx.fillStyle = p.color;
      if (p.diamond) {
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size * 0.58, 0);
        ctx.lineTo(0, p.size);
        ctx.lineTo(-p.size * 0.58, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(-p.size * 0.5, -p.size * 0.25, p.size, p.size * 0.5);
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
