import { applyCamera, readCamera } from "./board-cam.js";
import { dioramaHtml } from "./diorama.js";
import { HEX_SIZE, axialToPixel, hexDisk } from "./hex-layout.js";
import { DIR_DEG, SHAPES, worldSeals } from "./paths.js";
import { mountScenery, refreshScenery } from "./scenery-stage.js";
import { REALM_META, telegraphedWarnings } from "./table.js";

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

function glowNodes(kind) {
  if (kind !== "event" && kind !== "item" && kind !== "curse") return null;
  return h("span", { class: `rays kind-${kind}`, "data-glow": kind }, [0, 1, 2, 3, 4, 5].map((index) => h("i", {
    style: `--i:${index}`,
  })));
}

export function hexFace(cell, rotation = cell.rotation || 0) {
  const node = h("span", { class: `hex-top skin-${cell.terrain === "sea" ? "sea" : cell.realm}` });
  node.innerHTML = dioramaHtml(cell, rotation);
  const seals = worldSeals({ seals: cell.seals || [] }, 0);
  if (seals.length) {
    node.append(h("span", { class: "seal-layer", style: `--spin:${rotation}deg` }, seals.map((seal) => h("i", {
      class: `seal-pip kind-${seal.kind || "wall"}`,
      style: `--g:${DIR_DEG[seal.dir]}deg`,
      "data-seal": seal.kind || "wall",
    }, [seal.kind === "skill" ? "技" : seal.kind === "curse" ? "咒" : "封"]))));
  }
  return node;
}

function prism(cell, rotation, extraClass, tokens) {
  return h("span", { class: `prism ${extraClass}` }, [
    h("span", { class: "net-wire" }),
    h("span", { class: "prism-cap" }, [
      hexFace(cell, rotation),
      glowNodes(cell.glow),
      tokens || null,
    ]),
  ]);
}

function spinUi(rotation) {
  return h("span", { class: "spin-ui" }, [
    h("button", { type: "button", class: "spin-btn", "data-action": "rotate", "data-turns": -1 }, ["↺ 90°"]),
    h("b", {}, [`${rotation}°`]),
    h("button", { type: "button", class: "spin-btn", "data-action": "rotate", "data-turns": 1 }, ["↻ 90°"]),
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
        "aria-label": legal ? "走到這一格" : "網格",
      }, [
        h("span", { class: "net-wire" }),
      ]),
    ]);
  });

  const prisms = revealed.map((cell) => {
    const move = moves.find((item) => item.realm === cell.realm && item.x === cell.x && item.y === cell.y);
    const legal = Boolean(move);
    const label = cell.role === "start" ? (REALM_META[cell.realm]?.boardName || "") : "";
    const warnings = telegraphedWarnings(state, cell.realm, cell.x, cell.y);
    const hasCharge = warnings.some((w) => w.interruptible);
    const maxWarnDmg = warnings.reduce((max, w) => Math.max(max, w.damage || 0), 0);
    const hasBoss = Boolean(
      state.boss
      && !state.boss.defeated
      && state.boss.realm === cell.realm
      && state.boss.x === cell.x
      && state.boss.y === cell.y,
    );
    const warnClass = hasCharge ? " is-telegraph is-telegraph-charge" : warnings.length ? " is-telegraph" : "";
    return anchor(cell.x, cell.y, `is-prism${legal ? " is-legal" : ""}${cell.role === "start" ? " is-start" : ""}${cell.fresh ? " is-fresh" : ""}${warnClass}${hasBoss ? " is-boss" : ""}`, {
      "data-realm": cell.realm,
    }, [
      h("button", {
        type: "button",
        class: "hex-hit",
        "data-action": legal ? "step" : null,
        "data-realm": legal ? cell.realm : null,
        "data-x": cell.x,
        "data-y": cell.y,
        "aria-label": `${label || REALM_META[cell.realm]?.boardName || ""}${cell.shape ? SHAPES[cell.shape]?.name || "" : ""}${REALM_META[cell.realm]?.sense ? `。${REALM_META[cell.realm].sense}` : ""}`,
      }, [
        prism(cell, cell.rotation || 0, cell.terrain === "sea" ? "is-sea" : "", h("span", { class: "token-stack" }, mountTokens(cell))),
        label ? h("em", { class: "realm-tag" }, [label]) : null,
        hasBoss ? h("em", { class: "boss-tag" }, [`${state.boss.name} ${state.boss.hp}HP`]) : null,
        warnings.length ? h("em", { class: `telegraph-tag${hasCharge ? " is-charge" : ""}` }, [hasCharge ? `⚡ 蓄力 ${maxWarnDmg}傷` : `⚠ 預告 ${maxWarnDmg}傷`]) : null,
        cell.role === "gate" ? h("em", { class: "gate-tag" }, ["門"]) : null,
        cell.roadblock ? h("em", { class: "block-tag" }, ["路障"]) : null,
        cell.chest ? h("em", { class: "chest-tag" }, ["寶箱"]) : null,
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
  queueMicrotask(() => {
    applyCamera(stage);
    const props = revealed.filter((cell) => cell.terrain !== "sea" && (cell.realm === "heaven" || cell.realm === "mortal" || cell.realm === "hell"));
    mountScenery(stage, props);
    requestAnimationFrame(() => refreshScenery(stage));
  });
  return stage;
}
