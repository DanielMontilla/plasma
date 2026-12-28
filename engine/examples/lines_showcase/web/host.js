// Thin zero-dependency WASM32 host for `examples/lines_showcase` (zero WASM imports).

import { createPresenter, readSceneView } from "./presenter.js";

const BACKEND_ORDER = ["webgpu", "webgl2", "canvas2d"];
const BACKEND_LABELS = {
  webgpu: "WebGPU",
  webgl2: "WebGL2",
  canvas2d: "Canvas 2D",
};

function getLogicalViewportSize(canvas) {
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width || canvas.clientWidth || 1280));
  const h = Math.max(1, Math.round(rect.height || canvas.clientHeight || 760));
  return { widthPx: w, heightPx: h };
}

export async function mountLinesShowcase({
  canvas,
  backendBadgeEl,
  toggleBackendEl,
  debugButtonEl,
  pauseButtonEl,
  resetButtonEl,
  fpsEl,
  entitiesEl,
  instancesEl,
  culledEl,
  overlayEl,
  statusEl,
  wasmUrl = "./lines_showcase.wasm",
} = {}) {
  const params = new URLSearchParams(window.location.search);
  const requestedBackend = params.get("backend");
  const forceBackend = BACKEND_ORDER.includes(requestedBackend) ? requestedBackend : undefined;
  const initialDebug = params.get("debug") !== "0";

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
  const handle = exports.lines_init(widthPx, heightPx);
  if (!initialDebug) {
    exports.lines_set_debug(handle, 0);
  }

  let lastRevision = -1;
  let rafId = 0;
  let destroyed = false;

  const updateHud = () => {
    const debugOn = exports.lines_debug_enabled(handle) !== 0;
    const paused = exports.lines_paused(handle) !== 0;
    if (debugButtonEl) {
      debugButtonEl.textContent = `Debug Overlay: ${debugOn ? "ON" : "OFF"}`;
      debugButtonEl.dataset.active = debugOn ? "1" : "0";
    }
    if (pauseButtonEl) {
      pauseButtonEl.textContent = paused ? "Resume" : "Pause";
    }
    if (entitiesEl) entitiesEl.textContent = String(exports.lines_entity_count(handle));
    if (instancesEl) instancesEl.textContent = String(exports.lines_instance_count(handle));
    if (culledEl) culledEl.textContent = String(exports.lines_culled_count(handle));
    if (overlayEl) overlayEl.textContent = paused ? "PAUSED — PRESS SPACE" : "";
  };

  const drawScene = (force = false) => {
    const ptr = exports.lines_header_ptr(handle) >>> 0;
    const scene = readSceneView(exports.memory, ptr);
    if (!scene) return;
    if (!force && scene.header.revision === lastRevision) return;
    lastRevision = scene.header.revision;
    presenter.render(scene, window.devicePixelRatio || 1);
    updateHud();
  };

  const toggleDebug = () => {
    exports.lines_toggle_debug(handle);
    drawScene(true);
  };

  const togglePause = () => {
    exports.lines_toggle_pause(handle);
    updateHud();
  };

  const resetScene = () => {
    exports.lines_reset(handle);
    drawScene(true);
  };

  if (debugButtonEl) debugButtonEl.addEventListener("click", toggleDebug);
  if (pauseButtonEl) pauseButtonEl.addEventListener("click", togglePause);
  if (resetButtonEl) resetButtonEl.addEventListener("click", resetScene);

  const onKeyDown = (ev) => {
    if (ev.key === "d" || ev.key === "D") {
      toggleDebug();
    } else if (ev.key === " ") {
      ev.preventDefault();
      togglePause();
    } else if (ev.key === "r" || ev.key === "R") {
      resetScene();
    }
  };

  const handleResize = () => {
    const next = getLogicalViewportSize(canvas);
    if (next.widthPx !== widthPx || next.heightPx !== heightPx) {
      widthPx = next.widthPx;
      heightPx = next.heightPx;
      exports.lines_resize(handle, widthPx, heightPx);
      drawScene(true);
    }
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("resize", handleResize);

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
    if (exports.lines_step(handle, nowNs) !== 0) {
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
    window.removeEventListener("resize", handleResize);
    if (debugButtonEl) debugButtonEl.removeEventListener("click", toggleDebug);
    if (pauseButtonEl) pauseButtonEl.removeEventListener("click", togglePause);
    if (resetButtonEl) resetButtonEl.removeEventListener("click", resetScene);
    if (resizeObserver) resizeObserver.disconnect();
    presenter.destroy();
    exports.lines_destroy(handle);
  };

  window.addEventListener("pagehide", destroy, { once: true });

  const api = {
    handle,
    exports,
    presenter,
    drawScene,
    toggleDebug,
    togglePause,
    resetScene,
    destroy,
  };
  window.__linesShowcase = api;
  return api;
}

if (typeof document !== "undefined") {
  const canvas = document.getElementById("stage");
  const backendBadgeEl = document.getElementById("backend-badge");
  const toggleBackendEl = document.getElementById("toggle-backend");
  const debugButtonEl = document.getElementById("debug-toggle");
  const pauseButtonEl = document.getElementById("pause-toggle");
  const resetButtonEl = document.getElementById("reset-button");
  const fpsEl = document.getElementById("fps");
  const entitiesEl = document.getElementById("entities");
  const instancesEl = document.getElementById("instances");
  const culledEl = document.getElementById("culled");
  const overlayEl = document.getElementById("overlay");
  const statusEl = document.getElementById("status");

  if (canvas) {
    mountLinesShowcase({
      canvas,
      backendBadgeEl,
      toggleBackendEl,
      debugButtonEl,
      pauseButtonEl,
      resetButtonEl,
      fpsEl,
      entitiesEl,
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
