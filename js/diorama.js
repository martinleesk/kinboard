import { HEX_DIRS, exitsAt, worldSeals } from "./paths.js";
import { sceneryPlan } from "./scenery.js";

const EDGE = {
  n: [100, 7],
  ne: [170, 47],
  se: [170, 127],
  s: [100, 167],
  sw: [30, 127],
  nw: [30, 47],
};

function hash(x, y, salt) {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(salt, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return (n ^ (n >>> 16)) >>> 0;
}

function unit(seed, index) {
  const raw = Math.sin(seed * 0.0017 + index * 12.9898) * 43758.5453;
  return raw - Math.floor(raw);
}

function roadGeometry(dir) {
  const [ex, ey] = EDGE[dir];
  const cx = 100;
  const cy = 87;
  const dx = ex - cx;
  const dy = ey - cy;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  return {
    x1: cx + ux * 38,
    y1: cy + uy * 38,
    x2: ex,
    y2: ey,
    ux,
    uy,
    px: -uy,
    py: ux,
  };
}

function channelSvg(cell, kind) {
  const exits = new Set(cell.shape ? exitsAt(cell.shape, 0) : []);
  const seals = new Map(worldSeals({ seals: cell.seals || [] }, 0).map((seal) => [seal.dir, seal.kind || "wall"]));
  const parts = [];
  for (const dir of HEX_DIRS) {
    const road = roadGeometry(dir);
    if (!exits.has(dir)) {
      const x = road.x2 - road.ux * 8;
      const y = road.y2 - road.uy * 8;
      parts.push(`<line class="rim-wall" data-edge="${dir}" x1="${(x + road.px * 16).toFixed(1)}" y1="${(y + road.py * 16).toFixed(1)}" x2="${(x - road.px * 16).toFixed(1)}" y2="${(y - road.py * 16).toFixed(1)}"/>`);
      continue;
    }
    const curb = kind === "hell" ? "lava-curb" : kind === "heaven" ? "gold-curb" : "stone-curb";
    const cut = kind === "hell" ? "lava-cut" : kind === "heaven" ? "marble-cut" : "street-cut";
    parts.push(`<line class="${curb}" x1="${road.x1.toFixed(1)}" y1="${road.y1.toFixed(1)}" x2="${road.x2.toFixed(1)}" y2="${road.y2.toFixed(1)}"/>`);
    parts.push(`<line class="${cut}" x1="${road.x1.toFixed(1)}" y1="${road.y1.toFixed(1)}" x2="${road.x2.toFixed(1)}" y2="${road.y2.toFixed(1)}"/>`);
    const seal = seals.get(dir);
    if (!seal) continue;
    const x = road.x1 + (road.x2 - road.x1) * 0.72;
    const y = road.y1 + (road.y2 - road.y1) * 0.72;
    const label = seal === "skill" ? "技" : seal === "curse" ? "咒" : "封";
    parts.push(`<line class="seal-wall kind-${seal}" data-seal="${seal}" x1="${(x + road.px * 13).toFixed(1)}" y1="${(y + road.py * 13).toFixed(1)}" x2="${(x - road.px * 13).toFixed(1)}" y2="${(y - road.py * 13).toFixed(1)}"/>`);
    parts.push(`<text class="seal-mark" x="${x.toFixed(1)}" y="${(y + 3).toFixed(1)}" text-anchor="middle">${label}</text>`);
  }
  return parts.join("");
}

function heavenFloor(id, seed, plan, cell) {
  const clouds = Array.from({ length: plan.clouds + 2 }, (_, index) => {
    const angle = unit(seed, index) * Math.PI * 2;
    const radius = 58 + unit(seed, index + 3) * 22;
    const cx = 100 + Math.cos(angle) * radius;
    const cy = 87 + Math.sin(angle) * radius * 0.86;
    const rx = 16 + unit(seed, index + 5) * 14;
    return `<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${(rx * 0.46).toFixed(1)}" fill="#fff" opacity="0.9"/>`;
  }).join("");
  const pool = plan.pool
    ? `<ellipse cx="78" cy="112" rx="16" ry="9" fill="url(#pool${id})" stroke="#f3e7c2" stroke-width="0.8"/>`
    : "";
  return `
    <defs>
      <filter id="mar${id}" x="-20%" y="-20%" width="140%" height="140%">
        <feTurbulence type="fractalNoise" baseFrequency="0.012 0.028" numOctaves="4" seed="${seed % 40}"/>
        <feColorMatrix values="0 0 0 0 0.96  0 0 0 0 0.94  0 0 0 0 0.9  0 0 0 0.55 0.45"/>
      </filter>
      <filter id="soft${id}"><feGaussianBlur stdDeviation="1.6"/></filter>
      <radialGradient id="pool${id}" cx="50%" cy="40%" r="60%">
        <stop offset="0" stop-color="#f7fbff"/><stop offset="1" stop-color="#c5d7ea"/>
      </radialGradient>
      <linearGradient id="gold${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff6d2"/><stop offset="0.5" stop-color="#e6c56a"/><stop offset="1" stop-color="#a67c2d"/>
      </linearGradient>
    </defs>
    <rect width="200" height="174" fill="#f7f3ec"/>
    <rect width="200" height="174" filter="url(#mar${id})"/>
    <circle cx="100" cy="84" r="52" fill="none" stroke="url(#gold${id})" stroke-width="1.4" opacity="0.85"/>
    <circle cx="100" cy="84" r="34" fill="none" stroke="#e7d7a4" stroke-width="0.7" opacity="0.8"/>
    <g transform="translate(100 78)">
      <polygon points="-34,6 0,-20 34,6" fill="#f3e0a0" stroke="#a67c2d" stroke-width="1.1"/>
      <rect x="-32" y="6" width="64" height="5" fill="#fff8e4" stroke="#c6a45a" stroke-width="0.6"/>
      <rect x="-26" y="12" width="6" height="16" fill="#f7f3ea" stroke="#b7a98a" stroke-width="0.5"/>
      <rect x="-13" y="12" width="6" height="16" fill="#f7f3ea" stroke="#b7a98a" stroke-width="0.5"/>
      <rect x="7" y="12" width="6" height="16" fill="#f7f3ea" stroke="#b7a98a" stroke-width="0.5"/>
      <rect x="20" y="12" width="6" height="16" fill="#f7f3ea" stroke="#b7a98a" stroke-width="0.5"/>
      <rect x="-8" y="14" width="16" height="12" fill="#fff1c2" stroke="#e6c56a"/>
      <rect x="-30" y="29" width="60" height="3" fill="#efe6d8"/>
      <rect x="-36" y="33" width="72" height="2.4" fill="#e4dac8"/>
    </g>
    <g filter="url(#soft${id})">${clouds}</g>
    ${pool}
    ${channelSvg(cell, "heaven")}
  `;
}

function mortalFloor(id, seed, cell) {
  const tiles = [];
  for (let row = 0; row < 7; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const shade = 214 + (hash(col, row, seed) % 28);
      tiles.push(`<rect x="${18 + col * 21}" y="${16 + row * 22}" width="20" height="21" fill="rgb(${shade},${shade - 18},${shade - 48})" opacity="0.45"/>`);
    }
  }
  return `
    <defs>
      <linearGradient id="sea${id}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#8ee7f6"/><stop offset="0.55" stop-color="#1f8fbf"/><stop offset="1" stop-color="#0c5f86"/>
      </linearGradient>
      <filter id="stone${id}">
        <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="${seed % 30}"/>
        <feColorMatrix values="0 0 0 0 0.86  0 0 0 0 0.78  0 0 0 0 0.64  0 0 0 0.28 0.55"/>
      </filter>
    </defs>
    <rect width="200" height="174" fill="#e7d3b0"/>
    <rect width="200" height="174" filter="url(#stone${id})"/>
    ${tiles.join("")}
    <polygon points="118,78 198,46 198,150 132,168 108,120" fill="url(#sea${id})"/>
    <path d="M124 92 C150 80 170 88 196 70" fill="none" stroke="#e9fbff" stroke-width="2" opacity="0.7"/>
    <path d="M116 110 C148 98 176 112 198 96" fill="none" stroke="#dff6ff" stroke-width="1.4" opacity="0.55"/>
    <polygon points="146,118 176,112 176,118 150,126" fill="#efe6d4"/>
    <line x1="158" y1="114" x2="158" y2="128" stroke="#b08968" stroke-width="1.5"/>
    ${channelSvg(cell, "mortal")}
  `;
}

function hellFloor(id, seed, plan, cell) {
  const cracks = Array.from({ length: plan.cracks + 2 }, (_, index) => {
    const y = 28 + unit(seed, index) * 120;
    const bend = 20 + unit(seed, index + 2) * 40;
    return `<path d="M18 ${y.toFixed(1)} C ${bend.toFixed(1)} ${(y - 12).toFixed(1)}, ${(120 + bend).toFixed(1)} ${(y + 16).toFixed(1)}, 182 ${(y + 6).toFixed(1)}" fill="none" stroke="#ff5a18" stroke-width="${1.2 + (index % 2)}" opacity="0.9"/>`;
  }).join("");
  return `
    <defs>
      <filter id="rock${id}">
        <feTurbulence type="turbulence" baseFrequency="0.05 0.07" numOctaves="3" seed="${seed % 25}"/>
        <feColorMatrix values="0 0 0 0 0.12  0 0 0 0 0.09  0 0 0 0 0.08  0 0 0 0.65 0.25"/>
      </filter>
      <filter id="glow${id}">
        <feGaussianBlur stdDeviation="1.3" result="b"/>
        <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
      <radialGradient id="void${id}" cx="50%" cy="42%" r="60%">
        <stop offset="0" stop-color="#f4e9ff"/><stop offset="0.45" stop-color="#9a4dff"/><stop offset="1" stop-color="#1a0630"/>
      </radialGradient>
    </defs>
    <rect width="200" height="174" fill="#141012"/>
    <rect width="200" height="174" filter="url(#rock${id})"/>
    <g filter="url(#glow${id})">${cracks}</g>
    ${channelSvg(cell, "hell")}
  `;
}

function heavenProps(plan) {
  const count = Math.max(4, plan.columns);
  const pillars = Array.from({ length: count }, (_, index) => {
    const left = count === 1 ? 46 : 8 + index * (84 / (count - 1));
    return `<i class="pillar" style="left:${left.toFixed(1)}%"></i>`;
  }).join("");
  return `
    <span class="monument heaven-temple">
      <i class="stair s1"></i><i class="stair s2"></i><i class="stair s3"></i>
      <span class="pillar-row">${pillars}</span>
      <i class="architrave"></i>
      <i class="pediment3"></i>
      <i class="cella"></i>
    </span>
  `;
}

function mortalProps(plan) {
  const spots = [
    [8, 18], [18, 46], [58, 14], [6, 58],
  ].slice(0, 2 + Math.min(plan.roofs, 2));
  const houses = spots.map(([left, top], index) => `
    <span class="house" style="left:${left}%;top:${top}%">
      <i class="wall"></i><i class="roof3"></i><i class="door"></i>
    </span>
  `).join("");
  const trees = Array.from({ length: plan.trees + 1 }, (_, index) => {
    const left = 22 + index * 16;
    return `<i class="cypress" style="left:${left}%;top:${48 + (index % 2) * 8}%"></i>`;
  }).join("");
  return `${houses}${trees}<i class="banner"></i><i class="banner b2"></i>`;
}

function hellProps(plan) {
  const stubs = Array.from({ length: plan.spires }, (_, index) => {
    const left = index % 2 === 0 ? 12 + index * 8 : 70 + index * 6;
    return `<i class="stub" style="left:${left}%;top:${30 + index * 12}%"></i>`;
  }).join("");
  return `
    <span class="monument hell-gate">
      <i class="stair s1"></i><i class="stair s2"></i><i class="stair s3"></i>
      <i class="p-jamb left"></i>
      <i class="p-jamb right"></i>
      <i class="p-lintel"></i>
      <i class="p-void"></i>
      <i class="p-arch"></i>
    </span>
    ${stubs}
  `;
}

function seaFloor(id) {
  return `
    <defs>
      <linearGradient id="deep${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#b8f3ff"/><stop offset="1" stop-color="#14668c"/>
      </linearGradient>
    </defs>
    <rect width="200" height="174" fill="url(#deep${id})"/>
    <path d="M10 70 C60 50 90 90 190 60" fill="none" stroke="#e9fbff" stroke-width="3" opacity="0.45"/>
    <path d="M8 110 C70 90 120 130 192 100" fill="none" stroke="#fff" stroke-width="2" opacity="0.35"/>
  `;
}

/** SVG floor plus standing miniature props. Roads are carved into the floor. */
export function dioramaHtml(cell, rotation = 0) {
  const realm = cell?.terrain === "sea" ? "sea" : (cell?.realm || "mortal");
  const plan = sceneryPlan({ ...cell, realm: realm === "sea" ? "mortal" : realm });
  const seed = hash(cell?.x || 0, cell?.y || 0, (cell?.shape || "").length + 9);
  const id = `${realm}${cell?.x ?? 0}_${cell?.y ?? 0}`.replace(/[^a-z0-9_-]/gi, "");
  let floor = seaFloor(id);
  let props = "";
  if (realm === "heaven") {
    floor = heavenFloor(id, seed, plan, cell);
    props = heavenProps(plan);
  } else if (realm === "hell") {
    floor = hellFloor(id, seed, plan, cell);
    props = hellProps(plan);
  } else if (realm === "mortal") {
    floor = mortalFloor(id, seed, cell);
    props = mortalProps(plan);
  }
  return `<span class="diorama" style="--spin:${rotation}deg" data-diorama="${realm}">
    <span class="floor-clip"><svg class="floor-art" viewBox="0 0 200 174" preserveAspectRatio="none" aria-hidden="true">${floor}</svg></span>
    ${props}
  </span>`;
}
