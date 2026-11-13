import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { clone as cloneSkeleton } from "three/addons/utils/SkeletonUtils.js";
import { fallenCorrection, showcaseFraming } from "./heroes.js";

const pool = new Map();
const cache = new Map();
const loader = new GLTFLoader();
const clock = new THREE.Clock();
let looping = false;
let marbleTexture = null;

function loadModel(url) {
  if (!cache.has(url)) cache.set(url, loader.loadAsync(url));
  return cache.get(url);
}

function marbleMap() {
  if (marbleTexture) return marbleTexture;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  context.fillStyle = "#e5ddd0";
  context.fillRect(0, 0, 256, 256);
  context.strokeStyle = "rgba(140, 132, 120, 0.55)";
  context.lineWidth = 2;
  for (let i = 0; i < 8; i += 1) {
    context.beginPath();
    context.moveTo(0, 18 + i * 32);
    context.bezierCurveTo(70, 4 + i * 30, 150, 48 + i * 26, 256, 12 + i * 34);
    context.stroke();
  }
  marbleTexture = new THREE.CanvasTexture(canvas);
  marbleTexture.colorSpace = THREE.SRGBColorSpace;
  marbleTexture.wrapS = THREE.RepeatWrapping;
  marbleTexture.wrapT = THREE.RepeatWrapping;
  return marbleTexture;
}

function showFallback(slot) {
  if (slot.querySelector(".hero-poster, .hero-fallback")) return;
  const src = slot.dataset.heroPoster || slot.dataset.heroFallback;
  if (!src) return;
  const image = document.createElement("img");
  image.className = "hero-fallback";
  image.alt = "";
  image.src = src;
  slot.replaceChildren(image);
}

function ensurePoster(view, slot) {
  if ((slot.dataset.heroMode || "") === "board") {
    view.poster?.remove();
    view.poster = null;
    return;
  }
  const src = slot.dataset.heroPoster || "";
  if (!src) return;
  let image = view.poster;
  if (!image) {
    image = document.createElement("img");
    image.className = "hero-poster";
    image.alt = "";
    view.poster = image;
  }
  if (image.getAttribute("src") !== src) image.src = src;
  image.hidden = Boolean(view.model);
  if (image.parentElement !== slot) slot.prepend(image);
}

function standIfFallen(model) {
  model.updateWorldMatrix(true, true);
  const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  const fix = fallenCorrection(size);
  if (!fix) return;
  model.rotation[fix.axis] = fix.turns * Math.PI / 2;
  model.updateWorldMatrix(true, true);
  const stood = new THREE.Box3().setFromObject(model);
  if (stood.min.y < -0.02 || stood.min.y > 0.08) model.position.y -= stood.min.y;
}

function addLights(scene) {
  scene.add(new THREE.HemisphereLight(0xfff6ea, 0x2a2118, 0.55));
  const key = new THREE.DirectionalLight(0xfff3df, 1.35);
  key.position.set(1.2, 2.4, 3.2);
  const rim = new THREE.DirectionalLight(0xc5d4ff, 0.85);
  rim.position.set(-2.2, 1.6, -1.2);
  const fill = new THREE.DirectionalLight(0xffe7c8, 0.35);
  fill.position.set(-0.4, 0.8, 2.4);
  scene.add(key, rim, fill);
}

function makePedestal() {
  const group = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({
    color: 0xefe8dc,
    roughness: 0.52,
    metalness: 0.08,
    map: marbleMap(),
  });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 0.26, 28), stone);
  base.position.y = 0.13;
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xe6c56a,
    metalness: 0.86,
    roughness: 0.28,
    emissive: 0x000000,
    emissiveIntensity: 0,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.028, 8, 28), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.25;
  const lip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.42, 0.045, 28),
    new THREE.MeshStandardMaterial({ color: 0xf7f1e6, roughness: 0.42, metalness: 0.08 }),
  );
  lip.position.y = 0.275;
  group.add(base, ring, lip);
  group.userData.ringMat = ringMat;
  return group;
}

function createView(slot) {
  const canvas = document.createElement("canvas");
  canvas.className = "hero-gl";
  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
    });
  } catch {
    showFallback(slot);
    return { failed: true, slot, dead: false };
  }
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  addLights(scene);
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
  } catch {
    // Directional lights still shade the figure if the room probe fails.
  }
  slot.replaceChildren(canvas);
  ensurePoster({ poster: null, model: null }, slot);
  return {
    failed: false,
    dead: false,
    slot,
    canvas,
    renderer,
    scene,
    camera: null,
    src: "",
    mode: slot.dataset.heroMode || "showcase",
    token: 0,
    mixer: null,
    idle: null,
    walk: null,
    walking: false,
    model: null,
    holder: null,
    ringMat: null,
    poster: slot.querySelector(".hero-poster"),
    center: new THREE.Vector3(0, 0.94, 0),
    size: new THREE.Vector3(1.2, 1.88, 0.8),
    radius: 5.64,
    lookY: 0.94,
    focus: new THREE.Vector3(0, 1.55, 0),
    poseFit: false,
    moveSlot: null,
    walkUntil: 0,
    loading: false,
    width: 0,
    height: 0,
  };
}

function ensureCamera(view) {
  const aspect = (view.slot.clientWidth || 1) / Math.max(1, view.slot.clientHeight || 1);
  if (view.mode === "board") {
    view.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.05, 50);
  } else {
    view.camera = new THREE.PerspectiveCamera(view.mode === "bust" ? 30 : 27, aspect, 0.05, 50);
  }
  view.camera.aspect = aspect;
}

function fit(view) {
  if (!view.holder || !view.camera) return;
  view.model?.traverse((node) => {
    if (node.isSkinnedMesh) node.boundingBox = null;
  });
  view.holder.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(view.holder);
  const size = box.getSize(view.size);
  const center = box.getCenter(view.center);
  const aspect = (view.slot.clientWidth || 1) / Math.max(1, view.slot.clientHeight || 1);
  if (view.camera.isOrthographicCamera) {
    const margin = 1.55;
    const halfH = Math.max(size.y, size.x / Math.max(aspect, 0.25)) * 0.5 * margin;
    const halfW = halfH * aspect;
    view.camera.left = -halfW;
    view.camera.right = halfW;
    view.camera.top = center.y + halfH * 0.96;
    view.camera.bottom = center.y - halfH * 1.04;
    view.camera.position.set(center.x + Math.max(0.22, size.x * 0.72), center.y + size.y * 0.12, 8);
    view.camera.lookAt(center.x, center.y, center.z);
  } else if (view.mode === "bust") {
    const head = view.model.getObjectByName("head");
    if (head) head.getWorldPosition(view.focus);
    else view.focus.set(center.x, center.y + size.y * 0.28, center.z);
    view.camera.fov = 30;
    view.camera.aspect = aspect;
  } else {
    const head = view.model?.getObjectByName("head");
    let headY = null;
    if (head) {
      head.getWorldPosition(view.focus);
      headY = view.focus.y + 0.16;
    }
    const framed = showcaseFraming(
      { x: size.x, y: size.y, centerY: center.y },
      { headY, feetY: box.min.y },
    );
    view.radius = framed.radius;
    view.lookY = framed.lookY;
    view.camera.fov = 27;
    view.camera.aspect = aspect;
  }
  view.camera.updateProjectionMatrix();
}

function resize(view) {
  if (view.failed || !view.renderer) return;
  const width = view.slot.clientWidth;
  const height = view.slot.clientHeight;
  if (width < 2 || height < 2) return;
  const aspect = width / height;
  if (view.camera) {
    if (view.camera.isPerspectiveCamera && Math.abs(view.camera.aspect - aspect) > 0.01) {
      view.camera.aspect = aspect;
      if (view.mode === "board") fit(view);
      else view.camera.updateProjectionMatrix();
    }
    if (view.camera.isOrthographicCamera && (view.width !== width || view.height !== height)) fit(view);
  }
  if (view.width === width && view.height === height) return;
  view.width = width;
  view.height = height;
  view.renderer.setSize(width, height, false);
}

async function mountModel(view) {
  const token = view.token;
  let gltf;
  try {
    gltf = await loadModel(view.src);
  } catch {
    if (!view.dead && token === view.token) {
      view.loading = false;
      showFallback(view.slot);
    }
    return;
  }
  if (view.dead || token !== view.token) return;
  view.loading = false;
  const model = cloneSkeleton(gltf.scene);
  model.traverse((node) => {
    const materials = node.material ? [].concat(node.material) : [];
    for (const material of materials) {
      material.envMapIntensity = 0.28;
      if (material.emissiveMap) material.emissiveIntensity = 0.42;
    }
  });
  standIfFallen(model);
  const holder = new THREE.Group();
  const yaw = Number(view.slot.dataset.heroYaw || 0);
  if (view.mode === "board") {
    model.position.y = 0.29;
    const pedestal = makePedestal();
    view.ringMat = pedestal.userData.ringMat;
    holder.add(pedestal);
    holder.rotation.y = yaw;
  } else {
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.7, 32),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.002;
    holder.add(shadow);
    if (view.mode === "bust") holder.rotation.y = yaw * 0.65;
  }
  holder.add(model);
  view.scene.add(holder);
  view.model = model;
  view.holder = holder;
  view.mixer = new THREE.AnimationMixer(model);
  const idleClip = gltf.animations.find((clip) => clip.name === "idle");
  const walkClip = gltf.animations.find((clip) => clip.name === "walk");
  view.idle = idleClip ? view.mixer.clipAction(idleClip) : null;
  view.walk = walkClip ? view.mixer.clipAction(walkClip) : null;
  view.idle?.setLoop(THREE.LoopRepeat, Infinity);
  view.walk?.setLoop(THREE.LoopRepeat, Infinity);
  view.idle?.play();
  if (view.walk) {
    view.walk.play();
    view.walk.setEffectiveWeight(0);
  }
  view.walking = false;
  view.poseFit = false;
  const bolt = model.getObjectByName("lightning");
  if (bolt) {
    const light = new THREE.PointLight(0xb7e4ff, view.mode === "board" ? 1.4 : 5, 3.2, 2);
    bolt.add(light);
  }
  const motes = model.getObjectByName("motes");
  if (motes && view.mode !== "board") {
    motes.add(new THREE.PointLight(0xd0a6ff, 2.4, 2.4, 2));
  }
  fit(view);
}

function retarget(view, slot) {
  const src = slot.dataset.heroSrc || "";
  const mode = slot.dataset.heroMode || "showcase";
  view.slot = slot;
  view.mode = mode;
  if (!view.failed && view.canvas && view.canvas.parentElement !== slot) slot.replaceChildren(view.canvas);
  if (view.src === src && (view.model || view.loading)) {
    ensurePoster(view, slot);
    return;
  }
  view.src = src;
  view.loading = Boolean(src);
  view.token += 1;
  if (view.holder) {
    view.scene.remove(view.holder);
    view.holder = null;
    view.model = null;
    view.mixer?.stopAllAction();
    view.mixer = null;
    view.idle = null;
    view.walk = null;
  }
  ensurePoster(view, slot);
  if (!view.camera) ensureCamera(view);
  bindOrbit(view);
  if (src) mountModel(view);
}

function bindOrbit(view) {
  const slot = view.slot;
  if (slot.dataset.heroOrbit !== "1" || slot.dataset.orbitBound === "1") return;
  slot.dataset.orbitBound = "1";
  if (!Number.isFinite(view.orbitYaw)) view.orbitYaw = Number(slot.dataset.heroYaw || 0.4);
  if (!Number.isFinite(view.orbitPitch)) view.orbitPitch = 0.16;
  if (!Number.isFinite(view.orbitZoom)) view.orbitZoom = 1;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  const stop = () => {
    dragging = false;
    slot.classList.remove("is-orbiting");
  };
  slot.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    dragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
    slot.classList.add("is-orbiting");
    slot.setPointerCapture?.(event.pointerId);
  });
  slot.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    view.orbitYaw -= dx * 0.01;
    view.orbitPitch = Math.min(0.72, Math.max(0.06, view.orbitPitch + dy * 0.004));
  });
  slot.addEventListener("pointerup", stop);
  slot.addEventListener("pointercancel", stop);
  slot.addEventListener("wheel", (event) => {
    event.preventDefault();
    const step = event.deltaY > 0 ? 1.06 : 0.94;
    view.orbitZoom = Math.min(1.35, Math.max(0.72, (view.orbitZoom || 1) * step));
  }, { passive: false });
}

function destroy(view) {
  view.dead = true;
  view.token += 1;
  view.mixer?.stopAllAction();
  view.renderer?.dispose();
  view.renderer?.forceContextLoss?.();
  view.canvas?.remove();
}

function setWalking(view, walking) {
  if (!view.walk || !view.idle || view.walking === walking) return;
  view.walking = walking;
  if (walking) {
    view.walk.reset();
    view.walk.setEffectiveWeight(1);
    view.idle.setEffectiveWeight(0);
  } else {
    view.walk.setEffectiveWeight(0);
    view.idle.setEffectiveWeight(1);
  }
}

function frameCamera(view, now) {
  if (!view.camera || !view.model) return;
  // Statues are glTF Y-up. Reset up every frame so a bad lookAt cannot roll the figure.
  view.camera.up.set(0, 1, 0);
  if (view.mode === "showcase" && view.slot.dataset.heroOrbit === "1") {
    const yaw = Number.isFinite(view.orbitYaw) ? view.orbitYaw : Number(view.slot.dataset.heroYaw || 0.4);
    const pitch = Math.min(0.72, Math.max(0.06, view.orbitPitch || 0.16));
    const radius = view.radius * (view.orbitZoom || 1);
    const lookY = Number.isFinite(view.lookY) ? view.lookY : view.center.y;
    const lift = Math.sin(pitch);
    const reach = Math.cos(pitch);
    view.camera.position.set(
      view.center.x + Math.sin(yaw) * reach * radius,
      lookY + lift * radius,
      view.center.z + Math.cos(yaw) * reach * radius,
    );
    view.camera.lookAt(view.center.x, lookY, view.center.z);
  } else if (view.mode === "showcase") {
    const locked = view.slot.dataset.heroLocked === "1";
    const sway = locked ? 0 : Math.sin(now * 0.00032) * 0.12;
    const yaw = Number(view.slot.dataset.heroYaw || 0.28) + sway;
    const lookY = Number.isFinite(view.lookY) ? view.lookY : view.center.y;
    view.camera.position.set(
      view.center.x + Math.sin(yaw) * view.radius,
      lookY,
      view.center.z + Math.cos(yaw) * view.radius,
    );
    view.camera.lookAt(view.center.x, lookY, view.center.z);
  } else if (view.mode === "bust") {
    const sway = Math.sin(now * 0.00045) * 0.1;
    view.camera.position.set(view.focus.x + 0.16 + sway, view.focus.y + 0.03, view.focus.z + 0.82);
    view.camera.lookAt(view.focus.x, view.focus.y - 0.06, view.focus.z);
  }
  const bolt = view.model.getObjectByName("lightning");
  if (bolt) bolt.rotation.y = now * 0.003;
  const motes = view.model.getObjectByName("motes");
  if (motes) motes.position.y = Math.sin(now * 0.0016) * 0.06;
}

function frame() {
  if (!pool.size) {
    looping = false;
    return;
  }
  const delta = Math.min(clock.getDelta(), 0.05);
  const now = performance.now();
  for (const view of pool.values()) {
    if (view.failed || view.dead || !view.renderer || !view.camera) continue;
    resize(view);
    if (view.width < 2) continue;
    const piece = view.slot.closest(".piece");
    const moving = Boolean(piece?.classList.contains("is-moving"));
    const forced = view.slot.dataset.heroWalk === "1" || view.slot.dataset.heroWalk === "hold";
    if (moving && view.moveSlot !== view.slot) {
      view.moveSlot = view.slot;
      view.walkUntil = now + 980;
    }
    if (!moving) view.moveSlot = null;
    setWalking(view, forced || (moving && now < view.walkUntil));
    if (view.walk && view.slot.dataset.heroWalk === "hold") {
      view.walk.paused = true;
      view.walk.time = 0.16;
    } else if (view.walk) {
      view.walk.paused = false;
    }
    if (view.ringMat) {
      const active = Boolean(piece?.classList.contains("is-active"));
      view.ringMat.emissive.set(active ? 0xffe7a0 : 0x000000);
      view.ringMat.emissiveIntensity = active ? 0.85 : 0;
    }
    view.mixer?.update(delta);
    if (view.mode === "showcase" && view.model && !view.poseFit) {
      fit(view);
      view.poseFit = true;
    }
    frameCamera(view, now);
    view.renderer.render(view.scene, view.camera);
    if (view.model && view.poster) {
      view.poster.remove();
      view.poster = null;
    }
  }
  requestAnimationFrame(frame);
}

export function syncHeroStage(doc = document) {
  const slots = [...doc.querySelectorAll("[data-hero-view]")];
  const seen = new Set();
  for (const slot of slots) {
    const key = slot.dataset.heroKey;
    if (!key || !slot.dataset.heroSrc) continue;
    seen.add(key);
    let view = pool.get(key);
    if (!view) {
      view = createView(slot);
      pool.set(key, view);
    }
    if (!view.failed) retarget(view, slot);
    else if (view.slot !== slot) {
      view.slot = slot;
      showFallback(slot);
    }
  }
  for (const [key, view] of pool) {
    if (seen.has(key)) continue;
    destroy(view);
    pool.delete(key);
  }
  if (pool.size && !looping) {
    looping = true;
    clock.start();
    requestAnimationFrame(frame);
  }
}
