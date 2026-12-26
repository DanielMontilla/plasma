// Thin zero-dependency WASM32 host for `examples/paddle_3d_webgpu` (zero WASM imports).

import { createWebGpu3DPresenter, readDrawList3DView } from "./presenter.js";

export const KEY_PHASE_RELEASE = 0;
export const KEY_PHASE_PRESS = 1;
export const KEY_PHASE_REPEAT = 2;

export const MOD_SHIFT = 1;
export const MOD_CTRL = 2;
export const MOD_ALT = 4;
export const MOD_SUPER = 8;

export const MOUSE_KIND_MOVE = 0;
export const MOUSE_KIND_PRESS = 1;
export const MOUSE_KIND_RELEASE = 2;
export const MOUSE_KIND_SCROLL_UP = 3;
export const MOUSE_KIND_SCROLL_DOWN = 4;
export const MOUSE_KIND_SCROLL_LEFT = 5;
export const MOUSE_KIND_SCROLL_RIGHT = 6;
export const MOUSE_KIND_LEAVE = 7;

const SPECIAL_KEY_MAP = new Map([
  ["ArrowUp", 0x00110001],
  ["ArrowDown", 0x00110002],
  ["ArrowLeft", 0x00110003],
  ["ArrowRight", 0x00110004],
  ["Enter", 0x00110005],
  ["Escape", 0x00110006],
  ["Backspace", 0x00110007],
  ["Tab", 0x00110008],
  ["Insert", 0x00110009],
  ["Delete", 0x0011000a],
  ["Home", 0x0011000b],
  ["End", 0x0011000c],
  ["PageUp", 0x0011000d],
  ["PageDown", 0x0011000e],
  ["F1", 0x00110010],
  ["F2", 0x00110011],
  ["F3", 0x00110012],
  ["F4", 0x00110013],
  ["F5", 0x00110014],
  ["F6", 0x00110015],
  ["F7", 0x00110016],
  ["F8", 0x00110017],
  ["F9", 0x00110018],
  ["F10", 0x00110019],
  ["F11", 0x0011001a],
  ["F12", 0x0011001b],
]);

export function encodeDomKey(key) {
  const special = SPECIAL_KEY_MAP.get(key);
  if (special !== undefined) return special;
  if (typeof key === "string" && key.length > 0) {
    const cp = key.codePointAt(0);
    if (cp !== undefined && key === String.fromCodePoint(cp)) {
      return cp;
    }
  }
  return 0;
}

export function encodeModifiers(ev) {
  return (
    (ev.shiftKey ? MOD_SHIFT : 0) |
    (ev.ctrlKey ? MOD_CTRL : 0) |
    (ev.altKey ? MOD_ALT : 0) |
    (ev.metaKey ? MOD_SUPER : 0)
  );
}

export async function mountPaddle3DWebgpu({
  canvas,
  bouncesEl,
  bestEl,
  cameraXEl,
  fpsEl,
  backendBadgeEl,
  statusEl,
  wasmUrl = "./paddle_3d_webgpu.wasm",
} = {}) {
  const [response, presenter] = await Promise.all([
    fetch(wasmUrl),
    createWebGpu3DPresenter(canvas),
  ]);

  if (!response.ok) {
    presenter.destroy();
    throw new Error(`Failed to fetch ${wasmUrl}: ${response.status} ${response.statusText}`);
  }

  const bytes = await response.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const exports = instance.exports;
  if (typeof exports.__wasm_call_ctors === "function") {
    exports.__wasm_call_ctors();
  }

  if (backendBadgeEl) {
    backendBadgeEl.textContent = "WebGPU 3D";
    backendBadgeEl.dataset.backend = presenter.backend;
  }

  const measureViewport = () => {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width || 1280));
    const height = Math.max(1, Math.round(rect.height || 720));
    return { width, height };
  };

  let viewport = measureViewport();
  const handle = exports.paddle3d_init(viewport.width, viewport.height);
  let lastRevision = -1;
  let rafId = 0;
  let destroyed = false;

  const getStats = () => ({
    bounces: exports.paddle3d_bounces(handle),
    bestBounces: exports.paddle3d_best_bounces(handle),
    misses: exports.paddle3d_misses(handle),
    instanceCount: exports.paddle3d_instance_count(handle),
    cameraX: exports.paddle3d_camera_x_milli(handle) / 1000,
    paddleX: exports.paddle3d_paddle_x_milli(handle) / 1000,
    ballY: exports.paddle3d_ball_y_milli(handle) / 1000,
    viewportWidth: viewport.width,
    viewportHeight: viewport.height,
  });

  const syncHud = () => {
    const stats = getStats();
    if (bouncesEl) bouncesEl.textContent = String(stats.bounces);
    if (bestEl) bestEl.textContent = String(stats.bestBounces);
    if (cameraXEl) cameraXEl.textContent = stats.cameraX.toFixed(2);
  };

  const drawScene = (force = false) => {
    const ptr = exports.paddle3d_header_ptr(handle) >>> 0;
    const scene = readDrawList3DView(exports.memory, ptr);
    if (!scene) return;
    if (!force && scene.header.revision === lastRevision) return;
    lastRevision = scene.header.revision;

    const dpr = window.devicePixelRatio || 1;
    presenter.render(scene, dpr);
    syncHud();
  };

  const toCanvasCoords = (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    const x = Math.round(clientX - rect.left);
    const y = Math.round(clientY - rect.top);
    return { x, y };
  };

  const onMouseMove = (ev) => {
    const { x, y } = toCanvasCoords(ev.clientX, ev.clientY);
    exports.paddle3d_push_mouse(handle, MOUSE_KIND_MOVE, 0, x, y, encodeModifiers(ev));
  };

  const onMouseDown = (ev) => {
    canvas.focus();
    const { x, y } = toCanvasCoords(ev.clientX, ev.clientY);
    exports.paddle3d_push_mouse(handle, MOUSE_KIND_PRESS, ev.button >>> 0, x, y, encodeModifiers(ev));
  };

  const onMouseUp = (ev) => {
    const { x, y } = toCanvasCoords(ev.clientX, ev.clientY);
    exports.paddle3d_push_mouse(handle, MOUSE_KIND_RELEASE, ev.button >>> 0, x, y, encodeModifiers(ev));
  };

  const onKeyDown = (ev) => {
    const code = encodeDomKey(ev.key);
    if (code === 0) return;
    if (ev.key.startsWith("Arrow") || ev.key === " ") {
      ev.preventDefault();
    }
    exports.paddle3d_push_key(
      handle,
      code,
      ev.repeat ? KEY_PHASE_REPEAT : KEY_PHASE_PRESS,
      encodeModifiers(ev),
    );
  };

  const onKeyUp = (ev) => {
    const code = encodeDomKey(ev.key);
    if (code === 0) return;
    exports.paddle3d_push_key(handle, code, KEY_PHASE_RELEASE, encodeModifiers(ev));
  };

  const onBlur = () => exports.paddle3d_push_focus(handle, 0);
  const onFocus = () => exports.paddle3d_push_focus(handle, 1);

  const onResize = () => {
    const next = measureViewport();
    if (next.width !== viewport.width || next.height !== viewport.height) {
      viewport = next;
      exports.paddle3d_resize(handle, viewport.width, viewport.height);
      drawScene(true);
    }
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);
  window.addEventListener("focus", onFocus);
  window.addEventListener("resize", onResize);
  canvas.addEventListener("mousemove", onMouseMove);
  canvas.addEventListener("mousedown", onMouseDown);
  canvas.addEventListener("mouseup", onMouseUp);

  if (statusEl) {
    statusEl.textContent = "Ready";
  }

  drawScene(true);
  canvas.focus();

  let fpsFrames = 0;
  let fpsWindowStart = 0;

  const frameLoop = (tsMs) => {
    if (destroyed) return;
    if (fpsWindowStart === 0) {
      fpsWindowStart = tsMs;
    }
    fpsFrames += 1;
    const elapsedMs = tsMs - fpsWindowStart;
    if (elapsedMs >= 500) {
      const fps = Math.round((fpsFrames * 1000) / elapsedMs);
      if (fpsEl) fpsEl.textContent = `${fps} FPS`;
      fpsFrames = 0;
      fpsWindowStart = tsMs;
    }

    const nowNs = BigInt(Math.floor(tsMs * 1_000_000));
    if (exports.paddle3d_step(handle, nowNs) !== 0) {
      drawScene(false);
    }
    rafId = requestAnimationFrame(frameLoop);
  };
  rafId = requestAnimationFrame(frameLoop);

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", onBlur);
    window.removeEventListener("focus", onFocus);
    window.removeEventListener("resize", onResize);
    canvas.removeEventListener("mousemove", onMouseMove);
    canvas.removeEventListener("mousedown", onMouseDown);
    canvas.removeEventListener("mouseup", onMouseUp);
    presenter.destroy();
    exports.paddle3d_destroy(handle);
  };

  window.addEventListener("pagehide", destroy, { once: true });

  const api = { handle, exports, presenter, getStats, destroy };
  window.__paddle3d = { handle, exports, presenter, getStats };
  return api;
}

if (typeof document !== "undefined") {
  const canvas = document.getElementById("stage");
  const bouncesEl = document.getElementById("bounces");
  const bestEl = document.getElementById("best");
  const cameraXEl = document.getElementById("camera-x");
  const fpsEl = document.getElementById("fps");
  const backendBadgeEl = document.getElementById("backend-badge");
  const statusEl = document.getElementById("status");

  if (canvas) {
    mountPaddle3DWebgpu({
      canvas,
      bouncesEl,
      bestEl,
      cameraXEl,
      fpsEl,
      backendBadgeEl,
      statusEl,
    }).catch((err) => {
      console.error(err);
      if (statusEl) statusEl.textContent = `Error: ${err.message}`;
    });
  }
}
