// Thin zero-dependency WASM32 host for `examples/dino_run_webgpu` (zero WASM imports).

import { createPresenter, readDrawListView } from "./presenter.js";

export const LOGICAL_WIDTH = 960;
export const LOGICAL_HEIGHT = 420;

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

export const STATE_READY = 0;
export const STATE_PLAYING = 1;
export const STATE_PAUSED = 2;
export const STATE_GAME_OVER = 3;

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

function formatScore(value) {
  return String(Math.max(0, Math.floor(Number(value) || 0))).padStart(5, "0");
}

function formatSpeed(value) {
  const num = Number(value) || 0;
  return num >= 20 ? `${Math.round(num)} px/s` : `${num.toFixed(1)}x`;
}

function overlayTextForState(state) {
  switch (state) {
    case STATE_READY:
      return "PRESS SPACE OR CLICK TO RUN";
    case STATE_PAUSED:
      return "PAUSED";
    case STATE_GAME_OVER:
      return "GAME OVER — PRESS SPACE TO RETRY";
    default:
      return "";
  }
}

export async function mountDinoRunWebgpu({
  canvas,
  backendBadgeEl,
  toggleBackendEl,
  scoreEl,
  highScoreEl,
  speedEl,
  fpsEl,
  instancesEl,
  culledEl,
  overlayEl,
  statusEl,
  wasmUrl = "./dino_run_webgpu.wasm",
} = {}) {
  const params = new URLSearchParams(window.location.search);
  const requestedBackend = params.get("backend");
  const forceBackend = requestedBackend === "canvas2d" ? "canvas2d" : undefined;

  const [response, presenter] = await Promise.all([
    fetch(wasmUrl),
    createPresenter(canvas, { forceBackend }),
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
    backendBadgeEl.textContent =
      presenter.backend === "webgpu" ? "WebGPU" : "Canvas 2D fallback";
    backendBadgeEl.dataset.backend = presenter.backend;
  }

  if (toggleBackendEl) {
    const isForcedCanvas = forceBackend === "canvas2d";
    toggleBackendEl.textContent = isForcedCanvas ? "Use WebGPU" : "Use Canvas 2D";
    toggleBackendEl.addEventListener("click", () => {
      const nextUrl = new URL(window.location.href);
      if (isForcedCanvas) {
        nextUrl.searchParams.delete("backend");
      } else {
        nextUrl.searchParams.set("backend", "canvas2d");
      }
      window.location.href = nextUrl.toString();
    });
  }

  const seed = BigInt(Date.now()) ^ 0x9e3779b97f4a7c15n;
  const handle = exports.dino_init(LOGICAL_WIDTH, LOGICAL_HEIGHT, seed);
  let lastRevision = -1;
  let rafId = 0;
  let destroyed = false;

  const syncHud = () => {
    const score = exports.dino_score(handle);
    const highScore = exports.dino_high_score(handle);
    const speed = exports.dino_speed(handle);
    const state = exports.dino_state(handle);

    if (scoreEl) scoreEl.textContent = formatScore(score);
    if (highScoreEl) highScoreEl.textContent = formatScore(highScore);
    if (speedEl) speedEl.textContent = formatSpeed(speed);
    if (instancesEl) instancesEl.textContent = String(exports.dino_instance_count(handle));
    if (culledEl) culledEl.textContent = String(exports.dino_culled_count(handle));
    if (overlayEl) {
      const text = overlayTextForState(state);
      overlayEl.textContent = text;
      overlayEl.dataset.state = String(state);
      overlayEl.hidden = text.length === 0;
    }
  };

  const drawScene = (force = false) => {
    const ptr = exports.dino_header_ptr(handle) >>> 0;
    const scene = readDrawListView(exports.memory, ptr);
    if (!scene) return;
    if (!force && scene.header.revision === lastRevision) return;
    lastRevision = scene.header.revision;

    const dpr = window.devicePixelRatio || 1;
    presenter.render(scene, dpr);
    syncHud();
  };

  const toLogicalCoords = (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? LOGICAL_WIDTH / rect.width : 1;
    const scaleY = rect.height > 0 ? LOGICAL_HEIGHT / rect.height : 1;
    const x = Math.round((clientX - rect.left) * scaleX);
    const y = Math.round((clientY - rect.top) * scaleY);
    return { x, y };
  };

  const onKeyDown = (ev) => {
    const code = encodeDomKey(ev.key);
    if (code === 0) return;
    if (ev.key.startsWith("Arrow") || ev.key === " ") {
      ev.preventDefault();
    }
    exports.dino_push_key(
      handle,
      code,
      ev.repeat ? KEY_PHASE_REPEAT : KEY_PHASE_PRESS,
      encodeModifiers(ev),
    );
  };

  const onKeyUp = (ev) => {
    const code = encodeDomKey(ev.key);
    if (code === 0) return;
    exports.dino_push_key(handle, code, KEY_PHASE_RELEASE, encodeModifiers(ev));
  };

  const onMouseDown = (ev) => {
    canvas.focus();
    const { x, y } = toLogicalCoords(ev.clientX, ev.clientY);
    exports.dino_push_mouse(handle, MOUSE_KIND_PRESS, ev.button >>> 0, x, y, encodeModifiers(ev));
  };

  const onMouseUp = (ev) => {
    const { x, y } = toLogicalCoords(ev.clientX, ev.clientY);
    exports.dino_push_mouse(handle, MOUSE_KIND_RELEASE, ev.button >>> 0, x, y, encodeModifiers(ev));
  };

  const onTouchStart = (ev) => {
    ev.preventDefault();
    canvas.focus();
    const touch = ev.changedTouches && ev.changedTouches[0];
    const { x, y } = touch
      ? toLogicalCoords(touch.clientX, touch.clientY)
      : { x: LOGICAL_WIDTH >> 1, y: LOGICAL_HEIGHT >> 1 };
    exports.dino_push_mouse(handle, MOUSE_KIND_PRESS, 0, x, y, 0);
  };

  const onTouchEnd = (ev) => {
    ev.preventDefault();
    const touch = ev.changedTouches && ev.changedTouches[0];
    const { x, y } = touch
      ? toLogicalCoords(touch.clientX, touch.clientY)
      : { x: LOGICAL_WIDTH >> 1, y: LOGICAL_HEIGHT >> 1 };
    exports.dino_push_mouse(handle, MOUSE_KIND_RELEASE, 0, x, y, 0);
  };

  const onBlur = () => exports.dino_push_focus(handle, 0);
  const onFocus = () => exports.dino_push_focus(handle, 1);

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);
  window.addEventListener("focus", onFocus);
  canvas.addEventListener("mousedown", onMouseDown);
  canvas.addEventListener("mouseup", onMouseUp);
  canvas.addEventListener("touchstart", onTouchStart, { passive: false });
  canvas.addEventListener("touchend", onTouchEnd, { passive: false });
  canvas.addEventListener("touchcancel", onTouchEnd, { passive: false });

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
    if (exports.dino_step(handle, nowNs) !== 0) {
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
    canvas.removeEventListener("mousedown", onMouseDown);
    canvas.removeEventListener("mouseup", onMouseUp);
    canvas.removeEventListener("touchstart", onTouchStart);
    canvas.removeEventListener("touchend", onTouchEnd);
    canvas.removeEventListener("touchcancel", onTouchEnd);
    presenter.destroy();
    exports.dino_destroy(handle);
  };

  window.addEventListener("pagehide", destroy, { once: true });

  return { handle, exports, presenter, destroy };
}

if (typeof document !== "undefined") {
  const canvas = document.getElementById("stage");
  const backendBadgeEl = document.getElementById("backend-badge");
  const toggleBackendEl = document.getElementById("toggle-backend");
  const scoreEl = document.getElementById("score");
  const highScoreEl = document.getElementById("high-score");
  const speedEl = document.getElementById("speed");
  const fpsEl = document.getElementById("fps");
  const instancesEl = document.getElementById("instances");
  const culledEl = document.getElementById("culled");
  const overlayEl = document.getElementById("overlay");
  const statusEl = document.getElementById("status");

  if (canvas) {
    mountDinoRunWebgpu({
      canvas,
      backendBadgeEl,
      toggleBackendEl,
      scoreEl,
      highScoreEl,
      speedEl,
      fpsEl,
      instancesEl,
      culledEl,
      overlayEl,
      statusEl,
    }).catch((err) => {
      console.error(err);
      if (statusEl) statusEl.textContent = `Error: ${err.message}`;
    });
  }
}
