import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const live = new Map();
let loader;

function sharedLoader() {
  if (!loader) loader = new GLTFLoader();
  return loader;
}

export function mountDraftViews(root) {
  if (!root) return;
  const hosts = [...root.querySelectorAll("[data-draft-model]")];
  const keep = new Set(hosts);
  for (const [host, view] of live) {
    if (!keep.has(host) || !host.isConnected) {
      view.dispose();
      live.delete(host);
    }
  }
  for (const host of hosts) {
    if (!live.has(host)) live.set(host, attach(host));
  }
}

function attach(host) {
  const compact = host.dataset.draftMode === "pawn";
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: !compact,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, compact ? 1.25 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.className = "draft-canvas";
  host.append(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(compact ? 30 : 26, 1, 0.05, 20);
  scene.add(new THREE.HemisphereLight(0xfff6e4, 0x243044, 1.35));
  const key = new THREE.DirectionalLight(0xfff3cf, 1.8);
  key.position.set(2.2, 3.4, 4);
  scene.add(key);

  let mesh = null;
  let yaw = 0.5;
  let dragging = false;
  let lastX = 0;
  let spin = true;

  function resize() {
    const width = host.clientWidth || (compact ? 72 : 320);
    const height = host.clientHeight || (compact ? 72 : 360);
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
  }
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(host);

  function down(event) {
    if (compact) return;
    dragging = true;
    spin = false;
    lastX = event.clientX;
    host.setPointerCapture?.(event.pointerId);
  }
  function move(event) {
    if (!dragging) return;
    yaw += (event.clientX - lastX) * 0.012;
    lastX = event.clientX;
  }
  function up() {
    dragging = false;
    spin = true;
  }
  if (!compact) {
    host.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  let frame = 0;
  function tick() {
    frame = requestAnimationFrame(tick);
    if (spin) yaw += compact ? 0.015 : 0.005;
    if (mesh) mesh.rotation.y = yaw;
    renderer.render(scene, camera);
  }
  tick();

  sharedLoader().load(host.dataset.draftModel, (gltf) => {
    mesh = gltf.scene;
    mesh.traverse((node) => {
      if (!node.isMesh) return;
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of materials) {
        if (!material) continue;
        material.vertexColors = true;
        material.side = THREE.DoubleSide;
        if (material.map) material.map.colorSpace = THREE.SRGBColorSpace;
      }
    });
    const box = new THREE.Box3().setFromObject(mesh);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    mesh.position.sub(center);
    const span = Math.max(size.x, size.y, size.z) || 1;
    mesh.scale.setScalar((compact ? 1.25 : 1.7) / span);
    scene.add(mesh);
    camera.position.set(0, compact ? 0.02 : 0.08, compact ? 2.15 : 2.55);
    camera.lookAt(0, 0, 0);
    host.classList.add("is-ready");
  }, undefined, () => {
    host.classList.add("is-failed");
  });

  return {
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      host.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      renderer.dispose();
      canvas.remove();
    },
  };
}
