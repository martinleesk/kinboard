import { readCamera } from "./board-cam.js";
import { HEX_SIZE, axialToPixel } from "./hex-layout.js";

/** One Hunyuan Pro mesh per realm. Geometry is shared across every hex of that realm. */
export const SCENERY_GLB = {
  hell: "./assets/scenery/hell.glb",
  mortal: "./assets/scenery/mortal.glb",
  heaven: "./assets/scenery/heaven.glb",
};

const PERSPECTIVE = 1400;
const HEX_FLAT = Math.sqrt(3) * HEX_SIZE;

let THREE = null;
let loaderPromise = null;
const templates = {};
let renderer = null;
let scene = null;
let camera = null;
let board = null;
let canvas = null;

function fitTemplate(root) {
  root.rotation.x = Math.PI / 2;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const center = box.getCenter(new THREE.Vector3());
  root.position.set(-center.x, -center.y, -box.min.z);
  root.updateMatrixWorld(true);
  const fittedBox = new THREE.Box3().setFromObject(root);
  const size = fittedBox.getSize(new THREE.Vector3());
  const span = Math.max(size.x, size.y, 0.001);
  const fitted = new THREE.Group();
  fitted.add(root);
  fitted.scale.setScalar((HEX_FLAT * 0.86) / span);
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    const src = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const material = src.clone();
    material.roughness = Math.min(src.roughness ?? 0.55, 0.62);
    material.envMapIntensity = 0.4;
    obj.material = material;
    obj.frustumCulled = false;
  });
  return fitted;
}

async function loadTemplates() {
  if (loaderPromise) return loaderPromise;
  loaderPromise = (async () => {
    const three = await import("three");
    const { GLTFLoader } = await import("https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js");
    THREE = three;
    const loader = new GLTFLoader();
    await Promise.all(Object.entries(SCENERY_GLB).map(async ([realm, url]) => {
      const gltf = await loader.loadAsync(url);
      templates[realm] = fitTemplate(gltf.scene);
    }));
  })();
  return loaderPromise;
}

function ensureScene(stage) {
  if (!THREE) return false;
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.className = "scenery-canvas";
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.45;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(30, 1, 1, 8000);
    const hemi = new THREE.HemisphereLight(0xfff6e8, 0x120e0c, 0.9);
    const key = new THREE.DirectionalLight(0xfff1d4, 3.1);
    key.position.set(-220, 520, 280);
    const fill = new THREE.DirectionalLight(0xb9d0ff, 0.45);
    fill.position.set(220, -80, 180);
    scene.add(hemi, key, fill);
    board = new THREE.Group();
    board.matrixAutoUpdate = false;
    scene.add(board);
  }
  if (canvas.parentElement !== stage) stage.prepend(canvas);
  const width = stage.clientWidth || 1;
  const height = stage.clientHeight || 1;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(ratio);
  renderer.setSize(width, height, false);
  const fov = 2 * Math.atan((height / 2) / PERSPECTIVE) * (180 / Math.PI);
  camera.fov = fov;
  camera.aspect = width / height;
  camera.position.set(0, 0, PERSPECTIVE);
  camera.up.set(0, 1, 0);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  return true;
}

function cameraFrom(stage) {
  const fallback = readCamera();
  const read = (name, value) => {
    const raw = stage.style.getPropertyValue(name);
    const parsed = parseFloat(raw);
    return Number.isFinite(parsed) ? parsed : value;
  };
  return {
    x: read("--pan-x", fallback.x),
    y: read("--pan-y", fallback.y),
    zoom: read("--zoom", fallback.zoom),
    yaw: read("--yaw", fallback.yaw),
    pitch: read("--pitch", fallback.pitch),
  };
}

function placeBoard(stage) {
  const cam = cameraFrom(stage);
  const pitch = THREE.MathUtils.degToRad(cam.pitch);
  const yaw = THREE.MathUtils.degToRad(cam.yaw);
  const t = new THREE.Matrix4().makeTranslation(cam.x, -cam.y, 0);
  const s = new THREE.Matrix4().makeScale(cam.zoom, cam.zoom, cam.zoom);
  const rx = new THREE.Matrix4().makeRotationX(-pitch);
  const rz = new THREE.Matrix4().makeRotationZ(-yaw);
  board.matrix.copy(t).multiply(s).multiply(rx).multiply(rz);
}

function syncCells(cells) {
  board.clear();
  for (const cell of cells) {
    const template = templates[cell.realm];
    if (!template || cell.terrain === "sea") continue;
    const { x, y } = axialToPixel(cell.x, cell.y, HEX_SIZE);
    const pivot = new THREE.Group();
    pivot.position.set(x, -y, 10);
    pivot.rotation.z = -THREE.MathUtils.degToRad(cell.rotation || 0);
    pivot.add(template.clone(true));
    board.add(pivot);
  }
}

export function mountScenery(stage, cells) {
  if (!stage) return;
  if (stage.dataset.sceneryBound !== "1") {
    stage.dataset.sceneryBound = "1";
    stage.addEventListener("kinboard-camera", () => refreshScenery(stage));
  }
  loadTemplates()
    .then(() => {
      if (!stage.isConnected) return;
      if (!ensureScene(stage)) return;
      syncCells(cells);
      placeBoard(stage);
      renderer.render(scene, camera);
      stage.classList.add("has-scenery");
      stage.dataset.scenery = "ready";
    })
    .catch((error) => {
      console.warn(`Scenery GLB failed: ${error?.message || error}\n${error?.stack || ""}`);
      stage.dataset.scenery = "error";
    });
}

export function refreshScenery(stage) {
  if (!renderer || !stage || canvas?.parentElement !== stage) return;
  ensureScene(stage);
  placeBoard(stage);
  renderer.render(scene, camera);
}
