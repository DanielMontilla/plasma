// Thin zero-dependency WASM32 host for `examples/paddle_3d_webgpu` (zero WASM imports).

import {
  DEFAULT_RENDERER_SETTINGS,
  createWebGpu3DPresenter,
  readDrawList3DView,
  settingsToFlags,
} from "./presenter.js";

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

export const DEFAULT_FOV_DEG = 48;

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
  cameraYawEl,
  fpsEl,
  backendBadgeEl,
  statusEl,
  settingsControls,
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
    const width = Math.max(1, Math.round(rect.width || window.innerWidth || 1280));
    const height = Math.max(1, Math.round(rect.height || window.innerHeight || 720));
    return { width, height };
  };

  let viewport = measureViewport();
  const handle = exports.paddle3d_init(viewport.width, viewport.height);
  let lastRevision = -1;
  let rafId = 0;
  let destroyed = false;

  const uiSettings = {
    ...DEFAULT_RENDERER_SETTINGS,
    fovDeg: DEFAULT_FOV_DEG,
  };
  uiSettings.postFxPreset = exports.paddle3d_post_fx_preset(handle);

  const getStats = () => ({
    bounces: exports.paddle3d_bounces(handle),
    bestBounces: exports.paddle3d_best_bounces(handle),
    misses: exports.paddle3d_misses(handle),
    instanceCount: exports.paddle3d_instance_count(handle),
    cameraYawDeg: exports.paddle3d_camera_yaw_deg_milli(handle) / 1000,
    cameraPitchDeg: exports.paddle3d_camera_pitch_deg_milli(handle) / 1000,
    cameraX: exports.paddle3d_camera_x_milli(handle) / 1000,
    paddleX: exports.paddle3d_paddle_x_milli(handle) / 1000,
    ballY: exports.paddle3d_ball_y_milli(handle) / 1000,
    renderFlags: exports.paddle3d_render_flags(handle),
    fovDeg: exports.paddle3d_fov_deg_milli(handle) / 1000,
    exposure: exports.paddle3d_exposure_milli(handle) / 1000,
    postFxPreset: exports.paddle3d_post_fx_preset(handle),
    postFxCount: exports.paddle3d_post_fx_count(handle),
    viewportWidth: viewport.width,
    viewportHeight: viewport.height,
  });

  const syncHud = () => {
    const stats = getStats();
    if (bouncesEl) bouncesEl.textContent = String(stats.bounces);
    if (bestEl) bestEl.textContent = String(stats.bestBounces);
    if (cameraYawEl) {
      const deg = ((Math.round(stats.cameraYawDeg) % 360) + 360) % 360;
      cameraYawEl.textContent = `${deg}°`;
    }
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

  const applyRendererSettings = (partial = {}) => {
    Object.assign(uiSettings, partial);
    uiSettings.fovDeg = Math.min(90, Math.max(35, uiSettings.fovDeg));
    const flags = settingsToFlags(uiSettings);
    uiSettings.postFxPreset = Math.min(5, Math.max(0, Math.round(Number(uiSettings.postFxPreset) || 0)));
    exports.paddle3d_set_render_flags(handle, flags);
    exports.paddle3d_set_exposure_milli(handle, Math.round(uiSettings.exposure * 1000));
    exports.paddle3d_set_fov_deg_milli(handle, Math.round(uiSettings.fovDeg * 1000));
    exports.paddle3d_set_post_fx_preset(handle, uiSettings.postFxPreset);
    uiSettings.postFxPreset = exports.paddle3d_post_fx_preset(handle);
    presenter.updateSettings(uiSettings);
    drawScene(true);
  };

  let syncControlsFromState = () => {};
  const cleanupCallbacks = [];
  if (settingsControls) {
    const {
      toggleBtn,
      closeBtn,
      panel,
      msaaInput,
      blueprintInput,
      fogInput,
      specularInput,
      cullInput,
      fovInput,
      fovVal,
      exposureInput,
      exposureVal,
      resScaleSelect,
      postFxSelect,
      resetBtn,
    } = settingsControls;

    syncControlsFromState = () => {
      if (msaaInput) msaaInput.checked = uiSettings.msaa4x;
      if (blueprintInput) blueprintInput.checked = uiSettings.blueprintGrid;
      if (fogInput) fogInput.checked = uiSettings.depthFog;
      if (specularInput) specularInput.checked = uiSettings.specular;
      if (cullInput) cullInput.checked = uiSettings.backfaceCull;
      if (fovInput) fovInput.value = String(Math.round(uiSettings.fovDeg));
      if (fovVal) fovVal.textContent = `${Math.round(uiSettings.fovDeg)}°`;
      if (exposureInput) exposureInput.value = uiSettings.exposure.toFixed(2);
      if (exposureVal) exposureVal.textContent = uiSettings.exposure.toFixed(2);
      if (resScaleSelect) resScaleSelect.value = String(uiSettings.resolutionScale);
      if (postFxSelect) postFxSelect.value = String(uiSettings.postFxPreset);
    };

    const setPanelOpen = (open) => {
      if (!panel) return;
      panel.hidden = !open;
      if (toggleBtn) toggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
    };

    const bind = (el, event, fn) => {
      if (!el) return;
      el.addEventListener(event, fn);
      cleanupCallbacks.push(() => el.removeEventListener(event, fn));
    };

    bind(toggleBtn, "click", () => {
      if (panel) setPanelOpen(panel.hidden);
    });
    bind(closeBtn, "click", () => {
      setPanelOpen(false);
      canvas.focus();
    });
    bind(msaaInput, "change", () => applyRendererSettings({ msaa4x: msaaInput.checked }));
    bind(blueprintInput, "change", () => applyRendererSettings({ blueprintGrid: blueprintInput.checked }));
    bind(fogInput, "change", () => applyRendererSettings({ depthFog: fogInput.checked }));
    bind(specularInput, "change", () => applyRendererSettings({ specular: specularInput.checked }));
    bind(cullInput, "change", () => applyRendererSettings({ backfaceCull: cullInput.checked }));
    bind(fovInput, "input", () => {
      const fovDeg = Number(fovInput.value);
      if (fovVal) fovVal.textContent = `${Math.round(fovDeg)}°`;
      applyRendererSettings({ fovDeg });
    });
    bind(exposureInput, "input", () => {
      const exposure = Number(exposureInput.value);
      if (exposureVal) exposureVal.textContent = exposure.toFixed(2);
      applyRendererSettings({ exposure });
    });
    bind(resScaleSelect, "change", () => {
      const resolutionScale = Number(resScaleSelect.value);
      applyRendererSettings({ resolutionScale });
    });
    bind(postFxSelect, "change", () => {
      applyRendererSettings({ postFxPreset: Number(postFxSelect.value) });
      syncControlsFromState();
    });
    bind(resetBtn, "click", () => {
      applyRendererSettings({
        ...DEFAULT_RENDERER_SETTINGS,
        fovDeg: DEFAULT_FOV_DEG,
      });
      syncControlsFromState();
    });

    syncControlsFromState();
  }

  const onCanvasMouseDown = () => {
    canvas.focus();
  };

  const onCanvasWheel = (ev) => {
    if (ev.deltaY === 0) return;
    ev.preventDefault();
    const step = ev.deltaY > 0 ? 2 : -2;
    const nextFov = Math.min(90, Math.max(35, Math.round(uiSettings.fovDeg + step)));
    if (nextFov !== Math.round(uiSettings.fovDeg)) {
      applyRendererSettings({ fovDeg: nextFov });
      syncControlsFromState();
    }
  };

  const isInteractiveTarget = (target) => {
    if (!target || !(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA";
  };

  const onKeyDown = (ev) => {
    if (ev.key === "Escape" && settingsControls?.panel && !settingsControls.panel.hidden) {
      settingsControls.panel.hidden = true;
      if (settingsControls.toggleBtn) {
        settingsControls.toggleBtn.setAttribute("aria-expanded", "false");
      }
      canvas.focus();
      return;
    }
    if (isInteractiveTarget(ev.target)) return;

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
    if (isInteractiveTarget(ev.target)) return;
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
  canvas.addEventListener("mousedown", onCanvasMouseDown);
  canvas.addEventListener("wheel", onCanvasWheel, { passive: false });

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
    for (const cleanup of cleanupCallbacks) cleanup();
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", onBlur);
    window.removeEventListener("focus", onFocus);
    window.removeEventListener("resize", onResize);
    canvas.removeEventListener("mousedown", onCanvasMouseDown);
    canvas.removeEventListener("wheel", onCanvasWheel);
    presenter.destroy();
    exports.paddle3d_destroy(handle);
  };

  window.addEventListener("pagehide", destroy, { once: true });

  const api = { handle, exports, presenter, getStats, applyRendererSettings, destroy };
  window.__paddle3d = { handle, exports, presenter, getStats, applyRendererSettings };
  return api;
}

if (typeof document !== "undefined") {
  const canvas = document.getElementById("stage");
  const bouncesEl = document.getElementById("bounces");
  const bestEl = document.getElementById("best");
  const cameraYawEl = document.getElementById("camera-yaw");
  const fpsEl = document.getElementById("fps");
  const backendBadgeEl = document.getElementById("backend-badge");
  const statusEl = document.getElementById("status");

  const settingsControls = {
    toggleBtn: document.getElementById("settings-toggle"),
    closeBtn: document.getElementById("settings-close"),
    panel: document.getElementById("settings-panel"),
    msaaInput: document.getElementById("opt-msaa"),
    blueprintInput: document.getElementById("opt-blueprint"),
    fogInput: document.getElementById("opt-fog"),
    specularInput: document.getElementById("opt-specular"),
    cullInput: document.getElementById("opt-cull"),
    fovInput: document.getElementById("opt-fov"),
    fovVal: document.getElementById("val-fov"),
    exposureInput: document.getElementById("opt-exposure"),
    exposureVal: document.getElementById("val-exposure"),
    resScaleSelect: document.getElementById("opt-res-scale"),
    postFxSelect: document.getElementById("opt-post-fx"),
    resetBtn: document.getElementById("opt-reset"),
  };

  if (canvas) {
    mountPaddle3DWebgpu({
      canvas,
      bouncesEl,
      bestEl,
      cameraYawEl,
      fpsEl,
      backendBadgeEl,
      statusEl,
      settingsControls,
    }).catch((err) => {
      console.error(err);
      if (statusEl) statusEl.textContent = `Error: ${err.message}`;
    });
  }
}
