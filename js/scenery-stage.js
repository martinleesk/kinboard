import { readCamera } from "./board-cam.js";
import { HEX_SIZE, axialToPixel } from "./hex-layout.js";

/** One Hunyuan Pro mesh per realm. Geometry is shared across every hex of that realm. */
export const SCENERY_GLB = {
  hell: "./assets/scenery/hell.glb",
  mortal: "./assets/scenery/mortal.glb",
  heaven: "./assets/scenery/heaven.glb",
};

const PERSPECTIVE = 1400;

let THREE = null;
let loaderPromise = null;
const templates = {};
let renderer = null;
let scene = null;
let camera = null;
let board = null;
let canvas = null;

function stripCenterFigure(root) {
  root.updateWorldMatrix(true, true);
  root.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.geometry) return;
    const geom = mesh.geometry;
    const pos = geom.getAttribute("position");
    const index = geom.getIndex();
    if (!pos || !index) return;
    mesh.updateWorldMatrix(true, false);
    const matrix = mesh.matrixWorld;
    const tmp = new THREE.Vector3();
    const count = pos.count;
    const xyz = new Float32Array(count * 3);
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < count; i += 1) {
      tmp.fromBufferAttribute(pos, i).applyMatrix4(matrix);
      xyz[i * 3] = tmp.x;
      xyz[i * 3 + 1] = tmp.y;
      xyz[i * 3 + 2] = tmp.z;
      if (tmp.x < minX) minX = tmp.x;
      if (tmp.x > maxX) maxX = tmp.x;
      if (tmp.z < minZ) minZ = tmp.z;
      if (tmp.z > maxZ) maxZ = tmp.z;
    }
    const bins = 26;
    const spanX = Math.max(maxX - minX, 1e-4);
    const spanZ = Math.max(maxZ - minZ, 1e-4);
    const cellX = spanX / bins;
    const cellZ = spanZ / bins;
    const buckets = Array.from({ length: bins * bins }, () => []);
    for (let i = 0; i < count; i += 1) {
      const ix = Math.min(bins - 1, Math.max(0, Math.floor(((xyz[i * 3] - minX) / spanX) * bins)));
      const iz = Math.min(bins - 1, Math.max(0, Math.floor(((xyz[i * 3 + 2] - minZ) / spanZ) * bins)));
      buckets[iz * bins + ix].push(xyz[i * 3 + 1]);
    }
    const floor = new Float32Array(bins * bins);
    const peak = new Float32Array(bins * bins);
    const raised = new Uint8Array(bins * bins);
    let floorSum = 0;
    let floorN = 0;
    for (let i = 0; i < buckets.length; i += 1) {
      const ys = buckets[i];
      if (ys.length < 15) continue;
      ys.sort((a, b) => a - b);
      floor[i] = ys[Math.floor((ys.length - 1) * 0.25)];
      peak[i] = ys[Math.floor((ys.length - 1) * 0.97)];
      floorSum += floor[i];
      floorN += 1;
    }
    const floorMid = floorN ? floorSum / floorN : 0;
    for (let i = 0; i < buckets.length; i += 1) {
      if (buckets[i].length < 15) continue;
      raised[i] = peak[i] - floor[i] > 0.07 && peak[i] > floorMid + 0.04 ? 1 : 0;
    }
    const seen = new Uint8Array(bins * bins);
    const components = [];
    for (let i = 0; i < raised.length; i += 1) {
      if (!raised[i] || seen[i]) continue;
      const cells = [];
      const queue = [i];
      seen[i] = 1;
      while (queue.length) {
        const at = queue.pop();
        cells.push(at);
        const z = Math.floor(at / bins);
        const x = at % bins;
        for (const [dz, dx] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nz = z + dz;
          const nx = x + dx;
          if (nz < 0 || nx < 0 || nz >= bins || nx >= bins) continue;
          const ni = nz * bins + nx;
          if (raised[ni] && !seen[ni]) {
            seen[ni] = 1;
            queue.push(ni);
          }
        }
      }
      if (cells.length >= 2 && cells.length <= 16) components.push(cells);
    }
    if (!components.length) return;
    const midX = (minX + maxX) / 2;
    const midZ = (minZ + maxZ) / 2;
    let best = null;
    let bestDist = Infinity;
    for (const cells of components) {
      let sx = 0;
      let sz = 0;
      for (const at of cells) {
        const z = Math.floor(at / bins);
        const x = at % bins;
        sx += minX + (x + 0.5) * cellX;
        sz += minZ + (z + 0.5) * cellZ;
      }
      const cx = sx / cells.length;
      const cz = sz / cells.length;
      const dist = Math.hypot(cx - midX, cz - midZ);
      if (dist < bestDist) {
        bestDist = dist;
        best = { cells, cx, cz };
      }
    }
    let cut = Infinity;
    let rad = 0;
    for (const at of best.cells) {
      cut = Math.min(cut, floor[at]);
      const z = Math.floor(at / bins);
      const x = at % bins;
      const px = minX + (x + 0.5) * cellX;
      const pz = minZ + (z + 0.5) * cellZ;
      rad = Math.max(rad, Math.hypot(px - best.cx, pz - best.cz));
    }
    rad += Math.hypot(cellX, cellZ);
    const floorCut = cut + 0.004;
    const rad2 = rad * rad;
    const inner2 = (rad * 0.72) ** 2;
    const src = index.array;
    const keep = [];
    for (let t = 0; t < src.length; t += 3) {
      const a = src[t];
      const b = src[t + 1];
      const c = src[t + 2];
      const mx = (xyz[a * 3] + xyz[b * 3] + xyz[c * 3]) / 3;
      const my = (xyz[a * 3 + 1] + xyz[b * 3 + 1] + xyz[c * 3 + 1]) / 3;
      const mz = (xyz[a * 3 + 2] + xyz[b * 3 + 2] + xyz[c * 3 + 2]) / 3;
      const d2 = (mx - best.cx) ** 2 + (mz - best.cz) ** 2;
      if (d2 < inner2 && my > floorCut) continue;
      if (d2 < rad2 && my > floorCut + 0.035) continue;
      keep.push(a, b, c);
    }
    geom.setIndex(keep);
  });
}

function bindHexMask(material) {
  const pivotInverse = new THREE.Matrix4();
  const spinInverse = new THREE.Matrix4();
  material.userData.pivotInverse = pivotInverse;
  material.userData.spinInverse = spinInverse;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.pivotInverse = { value: pivotInverse };
    shader.uniforms.spinInverse = { value: spinInverse };
    shader.uniforms.hexApothem = { value: (HEX_SIZE * Math.sqrt(3)) / 2 };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform mat4 pivotInverse;\nuniform mat4 spinInverse;\nvarying vec2 vPivot;")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
         vPivot = (spinInverse * pivotInverse * modelMatrix * vec4(transformed, 1.0)).xy;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vPivot;\nuniform float hexApothem;")
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
         {
           vec2 q = abs(vPivot);
           float dist = max(q.y, q.x * 0.8660254 + q.y * 0.5);
           if (dist > hexApothem + 0.4) discard;
         }`,
      );
  };
  material.needsUpdate = true;
}

function fitTemplate(root) {
  stripCenterFigure(root);
  root.rotation.x = Math.PI / 2;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const center = box.getCenter(new THREE.Vector3());
  root.position.set(-center.x, -center.y, -box.min.z);
  root.updateMatrixWorld(true);
  const fittedBox = new THREE.Box3().setFromObject(root);
  const size = fittedBox.getSize(new THREE.Vector3());
  const spanX = Math.max(size.x, 0.001);
  const spanY = Math.max(size.y, 0.001);
  const fitted = new THREE.Group();
  fitted.add(root);
  const cover = Math.max((HEX_SIZE * 2) / spanX, (HEX_SIZE * Math.sqrt(3)) / spanY) * 1.08;
  fitted.scale.setScalar(cover);
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    const src = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const material = src.clone();
    material.roughness = Math.min(src.roughness ?? 0.55, 0.62);
    material.envMapIntensity = 0.4;
    bindHexMask(material);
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
  board.matrixWorldNeedsUpdate = true;
}

function hexPrism(realm) {
  const color = realm === "hell" ? 0x2a1612 : realm === "heaven" ? 0xd9d3c6 : 0x8d7356;
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(HEX_SIZE * 0.98, HEX_SIZE * 0.98, 28, 6),
    new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0.02 }),
  );
  mesh.rotation.x = Math.PI / 2;
  mesh.rotation.y = Math.PI / 2;
  mesh.position.z = -18;
  mesh.frustumCulled = false;
  return mesh;
}

function syncCells(cells) {
  board.clear();
  for (const cell of cells) {
    const template = templates[cell.realm];
    if (!template || cell.terrain === "sea") continue;
    const { x, y } = axialToPixel(cell.x, cell.y, HEX_SIZE);
    const pivot = new THREE.Group();
    pivot.userData.hexPivot = true;
    pivot.position.set(x, -y, 10);
    pivot.add(hexPrism(cell.realm));
    const spinner = new THREE.Group();
    spinner.userData.hexSpin = true;
    spinner.rotation.z = -THREE.MathUtils.degToRad(cell.rotation || 0);
    const model = template.clone(true);
    spinner.add(model);
    pivot.add(spinner);
    model.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.onBeforeRender = () => {
        let node = obj.parent;
        while (node && !node.userData.hexPivot) node = node.parent;
        const inverse = obj.material?.userData?.pivotInverse;
        const spin = obj.material?.userData?.spinInverse;
        if (!node || !inverse || !spin) return;
        node.updateWorldMatrix(true, false);
        inverse.copy(node.matrixWorld).invert();
        let rotor = obj.parent;
        while (rotor && !rotor.userData.hexSpin) rotor = rotor.parent;
        if (rotor) spin.copy(rotor.matrix).invert();
      };
    });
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
