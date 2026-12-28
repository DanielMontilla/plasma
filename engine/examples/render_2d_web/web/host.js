// Thin zero-dependency WASM32 host for `examples/render_2d_web` (zero WASM imports).

import { createPresenter, readDrawListView } from "./presenter.js";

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

const BACKEND_ORDER = ["webgpu", "webgl2", "canvas2d"];
const BACKEND_LABELS = {
  webgpu: "WebGPU",
  webgl2: "WebGL2",
  canvas2d: "Canvas 2D",
};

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

function getLogicalViewportSize(canvas) {
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width || canvas.clientWidth || 960));
  const h = Math.max(1, Math.round(rect.height || canvas.clientHeight || 600));
  return { widthPx: w, heightPx: h };
}

export async function mountRender2dWeb({
  canvas,
  backendBadgeEl,
  toggleBackendEl,
  fpsEl,
  entitiesEl,
  instancesEl,
  culledEl,
  texturesEl,
  overlayEl,
  statusEl,
  wasmUrl = "./render_2d_web.wasm",
} = {}) {
  const params = new URLSearchParams(window.location.search);
  const requestedBackend = params.get("backend");
  const forceBackend = BACKEND_ORDER.includes(requestedBackend) ? requestedBackend : undefined;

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
    backendBadgeEl.textContent = BACKEND_LABELS[presenter.backend] || presenter.backend;
    backendBadgeEl.dataset.backend = presenter.backend;
  }

  if (toggleBackendEl) {
    const activeIdx = Math.max(0, BACKEND_ORDER.indexOf(presenter.backend));
    const nextBackend = BACKEND_ORDER[(activeIdx + 1) % BACKEND_ORDER.length];
    toggleBackendEl.textContent = `Use ${BACKEND_LABELS[nextBackend]}`;
    toggleBackendEl.addEventListener("click", () => {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set("backend", nextBackend);
      window.location.href = nextUrl.toString();
    });
  }

  let { widthPx, heightPx } = getLogicalViewportSize(canvas);
  const seed = BigInt(Date.now()) ^ 0x9e3779b97f4a7c15n;
  const handle = exports.render2d_init(widthPx, heightPx, seed);
  let lastRevision = -1;
  let rafId = 0;
  let destroyed = false;

  const drawScene = (force = false) => {
    const ptr = exports.render2d_header_ptr(handle) >>> 0;
    const scene = readDrawListView(exports.memory, ptr);
    if (!scene) return;
    if (!force && scene.header.revision === lastRevision) return;
    lastRevision = scene.header.revision;

    const dpr = window.devicePixelRatio || 1;
    presenter.render(scene, dpr);

    if (entitiesEl) entitiesEl.textContent = String(exports.render2d_entity_count(handle));
    if (instancesEl) instancesEl.textContent = String(exports.render2d_instance_count(handle));
    if (culledEl) culledEl.textContent = String(exports.render2d_culled_count(handle));
    if (texturesEl && typeof exports.render2d_texture_count === "function") {
      texturesEl.textContent = String(exports.render2d_texture_count(handle));
    }
    if (overlayEl) {
      overlayEl.textContent = exports.render2d_paused(handle) !== 0 ? "PAUSED — PRESS SPACE" : "";
    }
  };

  const toCanvasCoords = (ev) => {
    const rect = canvas.getBoundingClientRect();
    const x = Math.round(ev.clientX - rect.left);
    const y = Math.round(ev.clientY - rect.top);
    return { x, y };
  };

  const onKeyDown = (ev) => {
    const code = encodeDomKey(ev.key);
    if (code === 0) return;
    if (ev.key.startsWith("Arrow") || ev.key === " ") {
      ev.preventDefault();
    }
    exports.render2d_push_key(
      handle,
      code,
      ev.repeat ? KEY_PHASE_REPEAT : KEY_PHASE_PRESS,
      encodeModifiers(ev),
    );
  };

  const onKeyUp = (ev) => {
    const code = encodeDomKey(ev.key);
    if (code === 0) return;
    exports.render2d_push_key(handle, code, KEY_PHASE_RELEASE, encodeModifiers(ev));
  };

  const onMouseMove = (ev) => {
    const { x, y } = toCanvasCoords(ev);
    exports.render2d_push_mouse(handle, MOUSE_KIND_MOVE, 0, x, y, encodeModifiers(ev));
  };

  const onMouseDown = (ev) => {
    canvas.focus();
    const { x, y } = toCanvasCoords(ev);
    exports.render2d_push_mouse(handle, MOUSE_KIND_PRESS, ev.button >>> 0, x, y, encodeModifiers(ev));
  };

  const onMouseUp = (ev) => {
    const { x, y } = toCanvasCoords(ev);
    exports.render2d_push_mouse(
      handle,
      MOUSE_KIND_RELEASE,
      ev.button >>> 0,
      x,
      y,
      encodeModifiers(ev),
    );
  };

  const onWheel = (ev) => {
    ev.preventDefault();
    const { x, y } = toCanvasCoords(ev);
    const mods = encodeModifiers(ev);
    if (Math.abs(ev.deltaY) >= Math.abs(ev.deltaX)) {
      if (ev.deltaY < 0) {
        exports.render2d_push_mouse(handle, MOUSE_KIND_SCROLL_UP, 0, x, y, mods);
      } else if (ev.deltaY > 0) {
        exports.render2d_push_mouse(handle, MOUSE_KIND_SCROLL_DOWN, 0, x, y, mods);
      }
    } else if (ev.deltaX < 0) {
      exports.render2d_push_mouse(handle, MOUSE_KIND_SCROLL_LEFT, 0, x, y, mods);
    } else if (ev.deltaX > 0) {
      exports.render2d_push_mouse(handle, MOUSE_KIND_SCROLL_RIGHT, 0, x, y, mods);
    }
  };

  const onMouseLeave = (ev) => {
    const { x, y } = toCanvasCoords(ev);
    exports.render2d_push_mouse(handle, MOUSE_KIND_LEAVE, 0, x, y, encodeModifiers(ev));
  };

  const onBlur = () => exports.render2d_push_focus(handle, 0);
  const onFocus = () => exports.render2d_push_focus(handle, 1);

  const handleResize = () => {
    const next = getLogicalViewportSize(canvas);
    if (next.widthPx !== widthPx || next.heightPx !== heightPx) {
      widthPx = next.widthPx;
      heightPx = next.heightPx;
      exports.render2d_resize(handle, widthPx, heightPx);
      drawScene(true);
    }
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);
  window.addEventListener("focus", onFocus);
  window.addEventListener("resize", handleResize);
  canvas.addEventListener("mousemove", onMouseMove);
  canvas.addEventListener("mousedown", onMouseDown);
  canvas.addEventListener("mouseup", onMouseUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("mouseleave", onMouseLeave);

  let resizeObserver = null;
  if (typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(canvas);
  }

  if (statusEl) {
    statusEl.textContent = "Running";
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
    if (exports.render2d_step(handle, nowNs) !== 0) {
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
    window.removeEventListener("resize", handleResize);
    canvas.removeEventListener("mousemove", onMouseMove);
    canvas.removeEventListener("mousedown", onMouseDown);
    canvas.removeEventListener("mouseup", onMouseUp);
    canvas.removeEventListener("wheel", onWheel);
    canvas.removeEventListener("mouseleave", onMouseLeave);
    if (resizeObserver) resizeObserver.disconnect();
    presenter.destroy();
    exports.render2d_destroy(handle);
  };

  window.addEventListener("pagehide", destroy, { once: true });

  return { handle, exports, presenter, destroy };
}

if (typeof document !== "undefined") {
  const canvas = document.getElementById("stage");
  const backendBadgeEl = document.getElementById("backend-badge");
  const toggleBackendEl = document.getElementById("toggle-backend");
  const fpsEl = document.getElementById("fps");
  const entitiesEl = document.getElementById("entities");
  const instancesEl = document.getElementById("instances");
  const culledEl = document.getElementById("culled");
  const texturesEl = document.getElementById("textures");
  const overlayEl = document.getElementById("overlay");
  const statusEl = document.getElementById("status");

  if (canvas) {
    mountRender2dWeb({
      canvas,
      backendBadgeEl,
      toggleBackendEl,
      fpsEl,
      entitiesEl,
      instancesEl,
      culledEl,
      texturesEl,
      overlayEl,
      statusEl,
    }).catch((err) => {
      console.error(err);
      if (statusEl) statusEl.textContent = `Error: ${err.message}`;
    });
  }
}
