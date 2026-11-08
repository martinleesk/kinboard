const pans = {};

export function resetMapPans() {
  for (const key of Object.keys(pans)) delete pans[key];
}

export function centerPan(viewW, viewH, contentW, contentH) {
  return {
    x: (viewW - contentW) / 2,
    y: (viewH - contentH) / 2,
  };
}

/** Pan so a point on the chart (the realm start) lands on the view center. */
export function panToFocus(viewW, viewH, contentW, contentH, focusX, focusY, pad = 28) {
  const axis = (view, content, focus) => {
    const ideal = view / 2 - focus;
    if (content <= view) return Math.min(view - content, Math.max(0, ideal));
    const min = view - content - pad;
    const max = pad;
    return Math.min(max, Math.max(min, ideal));
  };
  return {
    x: axis(viewW, contentW, focusX),
    y: axis(viewH, contentH, focusY),
  };
}

/** Keep the chart inside the realm view, with a small margin when it is larger. */
export function clampPan(viewW, viewH, contentW, contentH, x, y, pad = 28) {
  const axis = (view, content, value) => {
    if (content + pad * 2 <= view) return (view - content) / 2;
    const min = view - content - pad;
    const max = pad;
    return Math.min(max, Math.max(min, value));
  };
  return {
    x: axis(viewW, contentW, x),
    y: axis(viewH, contentH, y),
  };
}

export function nudgeMapPan(realm, dx, dy) {
  if (!pans[realm]) pans[realm] = { x: 0, y: 0, user: true, sig: "" };
  pans[realm].x += dx;
  pans[realm].y += dy;
  pans[realm].user = true;
}

export function applyMapPans(root) {
  if (!root) return;
  root.querySelectorAll(".map-view").forEach((view) => {
    const realm = view.dataset.realm;
    const chart = view.querySelector(".chart");
    if (!realm || !chart) return;
    const viewW = view.clientWidth;
    const viewH = view.clientHeight;
    const contentW = chart.offsetWidth;
    const contentH = chart.offsetHeight;
    if (!viewW || !viewH || !contentW || !contentH) return;
    const sig = `${contentW}x${contentH}`;
    const start = chart.querySelector("[data-anchor='start']");
    const focus = start?.offsetWidth
      ? { x: start.offsetLeft + start.offsetWidth / 2, y: start.offsetTop + start.offsetHeight / 2 }
      : { x: contentW / 2, y: contentH / 2 };
    const focused = panToFocus(viewW, viewH, contentW, contentH, focus.x, focus.y);
    if (!pans[realm] || pans[realm].sig !== sig) {
      pans[realm] = { ...focused, user: false, sig };
    } else if (!pans[realm].user) {
      pans[realm].x = focused.x;
      pans[realm].y = focused.y;
    } else {
      const next = clampPan(viewW, viewH, contentW, contentH, pans[realm].x, pans[realm].y);
      pans[realm].x = next.x;
      pans[realm].y = next.y;
    }
    chart.style.transform = `translate(${pans[realm].x}px, ${pans[realm].y}px)`;
  });
}

let drag = null;

export function onMapPointerDown(event) {
  const view = event.target.closest?.(".map-view");
  if (!view || event.button !== 0) return;
  const realm = view.dataset.realm;
  if (!pans[realm]) pans[realm] = { x: 0, y: 0, user: false, sig: "" };
  drag = {
    view,
    realm,
    pointerId: event.pointerId,
    sx: event.clientX,
    sy: event.clientY,
    ox: pans[realm].x,
    oy: pans[realm].y,
    moved: false,
  };
  view.setPointerCapture?.(event.pointerId);
}

export function onMapPointerMove(event) {
  if (!drag || event.pointerId !== drag.pointerId) return;
  const dx = event.clientX - drag.sx;
  const dy = event.clientY - drag.sy;
  if (!drag.moved && Math.hypot(dx, dy) < 6) return;
  drag.moved = true;
  drag.view.classList.add("is-panning");
  const chart = drag.view.querySelector(".chart");
  if (!chart) return;
  const next = clampPan(
    drag.view.clientWidth,
    drag.view.clientHeight,
    chart.offsetWidth,
    chart.offsetHeight,
    drag.ox + dx,
    drag.oy + dy,
  );
  pans[drag.realm] = { ...pans[drag.realm], x: next.x, y: next.y, user: true };
  chart.style.transform = `translate(${next.x}px, ${next.y}px)`;
}

export function onMapPointerUp(event) {
  if (!drag || (event && event.pointerId !== drag.pointerId)) return false;
  const moved = drag.moved;
  drag.view.classList.remove("is-panning");
  drag = null;
  return moved;
}
