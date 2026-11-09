import { applyCamera, readCamera } from "./board-cam.js";
import { HEX_SIZE, axialToPixel, hexDisk } from "./hex-layout.js";
import { DIR_DEG, HEX_DIRS, SHAPES, exitsAt, worldSeals } from "./paths.js";
import { sceneryPlan } from "./scenery.js";
import { REALM_META } from "./table.js";

const GLASS_RADIUS = 6;

function h(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === "class") node.className = value;
    else node.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function edgeNodes(dirs, className) {
  return dirs.map((dir) => h("i", {
    class: className,
    style: `--g:${DIR_DEG[dir]}deg`,
    "data-edge": dir,
  }));
}

function heavenScenery(plan) {
  const clouds = Array.from({ length: plan.clouds }, (_, index) => h("i", {
    class: "cloud",
    style: `--i:${index}`,
  }));
  const columns = Array.from({ length: plan.columns }, () => h("i", { class: "column" }));
  return [
    ...clouds,
    plan.pool ? h("i", { class: "sky-pool" }) : null,
    h("span", { class: "temple" }, [
      h("i", { class: "pediment" }),
      h("span", { class: "colonnade" }, columns),
    ]),
  ];
}

function mortalScenery(plan) {
  const roofs = Array.from({ length: plan.roofs }, (_, index) => h("i", {
    class: "roof",
    style: `--i:${index}`,
  }));
  const trees = Array.from({ length: plan.trees }, (_, index) => h("i", {
    class: "tree",
    style: `--i:${index}`,
  }));
  return [
    plan.water ? h("i", { class: "harbor" }) : null,
    plan.pier ? h("i", { class: "pier" }) : null,
    h("i", { class: "plaza" }),
    ...roofs,
    ...trees,
  ];
}

function hellScenery(plan) {
  const cracks = Array.from({ length: plan.cracks }, (_, index) => h("i", {
    class: "lava",
    style: `--i:${index}`,
  }));
  const spires = Array.from({ length: plan.spires }, (_, index) => h("i", {
    class: "spire",
    style: `--i:${index}`,
  }));
  return [
    ...cracks,
    ...spires,
    plan.portal ? h("i", { class: "portal" }) : null,
  ];
}

function seaScenery() {
  return [h("i", { class: "sea-sheet" }), h("i", { class: "sea-foam" })];
}

function sceneryNodes(cell) {
  if (cell.terrain === "sea") return seaScenery();
  const plan = sceneryPlan(cell);
  if (plan.realm === "heaven") return heavenScenery(plan);
  if (plan.realm === "hell") return hellScenery(plan);
  return mortalScenery(plan);
}

function glowNodes(kind) {
  if (kind !== "event" && kind !== "item" && kind !== "curse") return null;
  return h("span", { class: `rays kind-${kind}`, "data-glow": kind }, [0, 1, 2, 3, 4, 5].map((index) => h("i", {
    style: `--i:${index}`,
  })));
}

export function hexFace(cell, rotation = cell.rotation || 0) {
  const exits = cell.shape ? exitsAt(cell.shape, 0) : [];
  const seals = worldSeals({ seals: cell.seals || [] }, 0);
  const lips = HEX_DIRS.filter((dir) => !exits.includes(dir));
  return h("span", { class: `hex-top skin-${cell.terrain === "sea" ? "sea" : cell.realm}` }, [
    ...sceneryNodes(cell),
    h("span", { class: "grooves", style: `--spin:${rotation}deg` }, [
      ...edgeNodes(exits, "groove"),
      ...edgeNodes(lips, "lip"),
      ...seals.map((seal) => h("i", {
        class: `seal kind-${seal.kind || "wall"}`,
        style: `--g:${DIR_DEG[seal.dir]}deg`,
        "data-seal": seal.kind || "wall",
        title: seal.kind === "skill" ? "技能開路" : seal.kind === "curse" ? "詛咒開路" : "封邊",
      }, [seal.kind === "skill" ? "技" : seal.kind === "curse" ? "咒" : "封"])),
    ]),
  ]);
}

function prism(cell, rotation, extraClass, tokens) {
  const skin = cell.terrain === "sea" ? "sea" : cell.realm;
  const sides = HEX_DIRS.map((dir, index) => h("span", { class: "side-slot", style: `--i:${index}` }, [
    h("i", { class: `hex-side side-${skin}`, "data-edge": dir }),
  ]));
  return h("span", { class: `prism ${extraClass}` }, [
    ...sides,
    h("span", { class: "prism-cap" }, [
      hexFace(cell, rotation),
      glowNodes(cell.glow),
      tokens || null,
    ]),
  ]);
}

function spinUi(rotation) {
  return h("span", { class: "spin-ui" }, [
    h("button", { type: "button", class: "spin-btn", "data-action": "rotate", "data-turns": -1 }, ["↺ 60°"]),
    h("b", {}, [`${rotation}°`]),
    h("button", { type: "button", class: "spin-btn", "data-action": "rotate", "data-turns": 1 }, ["↻ 60°"]),
  ]);
}

function anchor(x, y, className, attrs, children) {
  const pixel = axialToPixel(x, y, HEX_SIZE);
  return h("div", {
    class: `hex-anchor ${className}`,
    style: `--px:${pixel.x.toFixed(2)}px;--py:${pixel.y.toFixed(2)}px`,
    ...attrs,
  }, children);
}

export function glassBoard(state, moves, mountTokens) {
  const cam = readCamera();
  const disk = hexDisk(GLASS_RADIUS);
  const revealed = state.cells.filter((cell) => cell.revealed);
  const pending = state.pendingPlace;
  const occupied = new Set(revealed.map((cell) => `${cell.x},${cell.y}`));
  if (pending) occupied.add(`${pending.x},${pending.y}`);

  const glass = disk.filter((slot) => !occupied.has(`${slot.x},${slot.y}`)).map((slot) => {
    const move = moves.find((item) => item.x === slot.x && item.y === slot.y && (item.type === "develop" || item.type === "move"));
    const legal = Boolean(move);
    return anchor(slot.x, slot.y, legal ? "is-legal is-glass" : "is-glass", {}, [
      h("button", {
        type: "button",
        class: "hex-hit",
        "data-action": legal ? "step" : null,
        "data-realm": move?.realm || null,
        "data-x": slot.x,
        "data-y": slot.y,
        "aria-label": legal ? "揭開相鄰玻璃格" : "玻璃格",
      }, [
        h("span", { class: "hex-glass" }),
      ]),
    ]);
  });

  const prisms = revealed.map((cell) => {
    const move = moves.find((item) => item.realm === cell.realm && item.x === cell.x && item.y === cell.y);
    const legal = Boolean(move);
    const label = cell.role === "start" ? (REALM_META[cell.realm]?.boardName || "") : "";
    return anchor(cell.x, cell.y, `is-prism${legal ? " is-legal" : ""}${cell.role === "start" ? " is-start" : ""}${cell.fresh ? " is-fresh" : ""}`, {
      "data-realm": cell.realm,
    }, [
      h("button", {
        type: "button",
        class: "hex-hit",
        "data-action": legal ? "step" : null,
        "data-realm": legal ? cell.realm : null,
        "data-x": cell.x,
        "data-y": cell.y,
        "aria-label": `${label || REALM_META[cell.realm]?.boardName || ""}${cell.shape ? SHAPES[cell.shape]?.name || "" : ""}`,
      }, [
        prism(cell, cell.rotation || 0, cell.terrain === "sea" ? "is-sea" : "", h("span", { class: "token-stack" }, mountTokens(cell))),
        label ? h("em", { class: "realm-tag" }, [label]) : null,
        cell.role === "gate" ? h("em", { class: "gate-tag" }, ["門"]) : null,
        cell.shape === "dead" ? h("em", { class: "dead-tag" }, ["掘頭"]) : null,
      ]),
    ]);
  });

  const pendingNode = pending ? anchor(pending.x, pending.y, "is-prism is-pending", {}, [
    h("div", { class: "hex-hit" }, [
      prism({ ...pending.tile, realm: pending.realm, x: pending.x, y: pending.y, glow: null }, pending.rotation, "is-pending", null),
      spinUi(pending.rotation),
    ]),
  ]) : null;

  const stage = h("div", {
    class: "glass-stage",
    "data-board": "glass",
    style: `--pan-x:${cam.x}px;--pan-y:${cam.y}px;--zoom:${cam.zoom};--yaw:${cam.yaw}deg;--pitch:${cam.pitch}deg;--size:${HEX_SIZE}px`,
  }, [
    h("div", { class: "cam-rig" }, [
      h("div", { class: "cam-yaw" }, [
        h("div", { class: "hex-root" }, [...glass, ...prisms, pendingNode]),
      ]),
    ]),
    h("div", { class: "cam-hud" }, [
      h("p", {}, ["拖曳平移 · 滾輪縮放 · 右鍵或 Shift 拖曳可 360° 旋轉"]),
      h("div", { class: "cam-row" }, [
        h("button", { type: "button", class: "ghost tiny", "data-action": "cam-yaw", "data-turns": -45 }, ["左旋"]),
        h("button", { type: "button", class: "ghost tiny", "data-action": "cam-yaw", "data-turns": 45 }, ["右旋"]),
        h("button", { type: "button", class: "ghost tiny", "data-action": "cam-zoom", "data-factor": "1.12" }, ["放大"]),
        h("button", { type: "button", class: "ghost tiny", "data-action": "cam-zoom", "data-factor": "0.9" }, ["縮小"]),
        h("button", { type: "button", class: "ghost tiny", "data-action": "cam-reset" }, ["重設鏡頭"]),
        h("b", { class: "yaw-read" }, [`${Math.round(((cam.yaw % 360) + 360) % 360)}°`]),
      ]),
    ]),
  ]);
  queueMicrotask(() => applyCamera(stage));
  return stage;
}
