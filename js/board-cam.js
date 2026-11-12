const HOME = { x: 0, y: 28, zoom: 2.35, yaw: 16, pitch: 52 };

let cam = { ...HOME };
let drag = null;

export function readCamera() {
  return { ...cam };
}

export function resetCamera() {
  cam = { ...HOME };
  return readCamera();
}

export function setCamera(partial) {
  cam = { ...cam, ...partial };
  if (cam.zoom < 0.45) cam.zoom = 0.45;
  if (cam.zoom > 2.6) cam.zoom = 2.6;
  return readCamera();
}

export function nudgeYaw(delta) {
  cam.yaw += delta;
  return readCamera();
}

export function nudgeZoom(factor) {
  return setCamera({ zoom: cam.zoom * factor });
}

export function nudgePan(dx, dy) {
  cam.x += dx;
  cam.y += dy;
  return readCamera();
}

export function applyCamera(stage) {
  if (!stage) return;
  stage.style.setProperty("--pan-x", `${cam.x}px`);
  stage.style.setProperty("--pan-y", `${cam.y}px`);
  stage.style.setProperty("--zoom", String(cam.zoom));
  stage.style.setProperty("--yaw", `${cam.yaw}deg`);
  stage.style.setProperty("--pitch", `${cam.pitch}deg`);
  stage.dispatchEvent(new CustomEvent("kinboard-camera"));
}

export function onBoardPointerDown(event) {
  const stage = event.target.closest?.(".glass-stage");
  if (!stage || event.target.closest?.(".cam-hud, .spin-ui, .overlay")) return;
  if (event.button !== 0 && event.button !== 2) return;
  drag = {
    pointerId: event.pointerId,
    stage,
    button: event.button,
    sx: event.clientX,
    sy: event.clientY,
    ox: cam.x,
    oy: cam.y,
    oyaw: cam.yaw,
    moved: false,
    captured: false,
  };
  // Capture only after a real drag. Capturing on pointerdown retargets the
  // click to the stage, so the tile and its button never receive it.
}

export function onBoardPointerMove(event) {
  if (!drag || event.pointerId !== drag.pointerId) return;
  const dx = event.clientX - drag.sx;
  const dy = event.clientY - drag.sy;
  if (!drag.moved && Math.hypot(dx, dy) < 6) return;
  if (!drag.captured) {
    drag.stage.setPointerCapture?.(event.pointerId);
    drag.captured = true;
  }
  drag.moved = true;
  drag.stage.classList.add("is-panning");
  if (drag.button === 2 || event.shiftKey) cam.yaw = drag.oyaw + dx * 0.45;
  else {
    cam.x = drag.ox + dx;
    cam.y = drag.oy + dy;
  }
  applyCamera(drag.stage);
}

export function onBoardPointerUp(event) {
  if (!drag || (event && event.pointerId !== drag.pointerId)) return false;
  const moved = drag.moved;
  drag.stage.classList.remove("is-panning");
  drag = null;
  return moved;
}

export function onBoardWheel(event) {
  const stage = event.target.closest?.(".glass-stage");
  if (!stage) return;
  event.preventDefault();
  nudgeZoom(event.deltaY > 0 ? 0.92 : 1.08);
  applyCamera(stage);
}

export function onBoardContextMenu(event) {
  if (event.target.closest?.(".glass-stage")) event.preventDefault();
}
