// Thin zero-dependency Canvas 2D vector quad host for `examples/pong_web` (zero WASM imports).

export const WEB_CANVAS_MAGIC = 0x504c3244;
export const WEB_CANVAS_VERSION = 1;

export const QUAD_KIND_FILL_RECT = 0;
export const QUAD_KIND_CIRCLE = 1;
export const QUAD_KIND_STROKE_RECT = 2;

export const KEY_PHASE_RELEASE = 0;
export const KEY_PHASE_PRESS = 1;
export const KEY_PHASE_REPEAT = 2;

const SPECIAL_KEY_MAP = new Map([
  ["ArrowUp", 0x00110001],
  ["ArrowDown", 0x00110002],
  ["ArrowLeft", 0x00110003],
  ["ArrowRight", 0x00110004],
  ["Enter", 0x00110005],
  ["Escape", 0x00110006],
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

const COLOR_CACHE = new Map();
function rgbaToCss(rgba) {
  let css = COLOR_CACHE.get(rgba);
  if (css !== undefined) return css;
  const r = (rgba >>> 24) & 0xff;
  const g = (rgba >>> 16) & 0xff;
  const b = (rgba >>> 8) & 0xff;
  const a = rgba & 0xff;
  css = a === 255 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${(a / 255).toFixed(3)})`;
  COLOR_CACHE.set(rgba, css);
  return css;
}

export function readCanvasScene(memory, headerPtr) {
  const ptr = headerPtr >>> 0;
  if (ptr === 0) return null;
  const hdr = new Uint32Array(memory.buffer, ptr, 10);
  if (hdr[0] !== WEB_CANVAS_MAGIC || hdr[1] !== WEB_CANVAS_VERSION) {
    throw new Error(`Invalid CanvasHeader magic=0x${hdr[0].toString(16)} version=${hdr[1]}`);
  }
  const widthPx = hdr[2];
  const heightPx = hdr[3];
  const clearRgba = hdr[4];
  const quadCount = hdr[5];
  const quadStrideBytes = hdr[6];
  const quadsOffsetBytes = hdr[7];
  const revision = hdr[8];
  const words = quadCount * (quadStrideBytes >>> 2);
  const floats = new Float32Array(memory.buffer, ptr + quadsOffsetBytes, words);
  const uints = new Uint32Array(memory.buffer, ptr + quadsOffsetBytes, words);
  return { widthPx, heightPx, clearRgba, quadCount, revision, floats, uints };
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  if (r <= 0.5) {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    return;
  }
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, rad);
}

export async function mountPongWeb({
  canvas,
  overlayEl,
  statusEl,
  fpsEl,
  wasmUrl = "./pong_web.wasm",
} = {}) {
  const response = await fetch(wasmUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch ${wasmUrl}: ${response.status} ${response.statusText}`);
  }
  const bytes = await response.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const exports = instance.exports;
  if (typeof exports.__wasm_call_ctors === "function") {
    exports.__wasm_call_ctors();
  }

  const ctx = canvas.getContext("2d");
  const seed = BigInt(Date.now()) ^ 0x9e3779b97f4a7c15n;
  const handle = exports.pong_init(seed);
  let lastRevision = -1;

  const drawScene = (force = false) => {
    const ptr = exports.pong_canvas_header_ptr(handle) >>> 0;
    const scene = readCanvasScene(exports.memory, ptr);
    if (!scene) return;
    if (!force && scene.revision === lastRevision) return;
    lastRevision = scene.revision;

    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.floor(scene.widthPx * dpr);
    const targetH = Math.floor(scene.heightPx * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = rgbaToCss(scene.clearRgba);
    ctx.fillRect(0, 0, scene.widthPx, scene.heightPx);

    const { floats, uints, quadCount } = scene;
    for (let i = 0; i < quadCount; i++) {
      const off = i * 8;
      const x = floats[off];
      const y = floats[off + 1];
      const w = floats[off + 2];
      const h = floats[off + 3];
      const radius = floats[off + 4];
      const rgba = uints[off + 5];
      const kind = uints[off + 6];

      if (kind === QUAD_KIND_FILL_RECT) {
        ctx.fillStyle = rgbaToCss(rgba);
        drawRoundedRect(ctx, x, y, w, h, radius);
        ctx.fill();
      } else if (kind === QUAD_KIND_CIRCLE) {
        ctx.fillStyle = rgbaToCss(rgba);
        ctx.beginPath();
        ctx.arc(x + radius, y + radius, radius, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === QUAD_KIND_STROKE_RECT) {
        ctx.strokeStyle = rgbaToCss(rgba);
        ctx.lineWidth = Math.max(1, radius);
        drawRoundedRect(ctx, x, y, w, h, 12);
        ctx.stroke();
      }
    }

    const flags = exports.pong_state_flags(handle);
    const twoPlayer = (flags & 1) !== 0;
    const paused = (flags & 2) !== 0;
    const gameOver = (flags & 4) !== 0;
    const leftWon = (flags & 8) !== 0;

    if (overlayEl) {
      if (gameOver) {
        overlayEl.textContent = leftWon
          ? "PLAYER 1 WINS — PRESS SPACE"
          : (twoPlayer ? "PLAYER 2 WINS — PRESS SPACE" : "CPU WINS — PRESS SPACE");
      } else if (paused) {
        overlayEl.textContent = "PAUSED — PRESS SPACE";
      } else {
        overlayEl.textContent = "";
      }
    }
    if (statusEl) {
      const sl = exports.pong_score_left(handle);
      const sr = exports.pong_score_right(handle);
      statusEl.textContent = `${twoPlayer ? "2P" : "1P vs CPU"} · ${sl}–${sr}`;
    }
  };

  const onKeyDown = (ev) => {
    const code = encodeDomKey(ev.key);
    if (code === 0) return;
    if (ev.key.startsWith("Arrow") || ev.key === " ") {
      ev.preventDefault();
    }
    exports.pong_push_key(handle, code, ev.repeat ? KEY_PHASE_REPEAT : KEY_PHASE_PRESS, 0);
  };

  const onKeyUp = (ev) => {
    const code = encodeDomKey(ev.key);
    if (code === 0) return;
    exports.pong_push_key(handle, code, KEY_PHASE_RELEASE, 0);
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", () => exports.pong_push_focus(handle, 0));
  window.addEventListener("focus", () => exports.pong_push_focus(handle, 1));

  drawScene(true);
  canvas.focus();

  let fpsFrames = 0;
  let fpsWindowStart = 0;

  const frameLoop = (tsMs) => {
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
    if (exports.pong_step(handle, nowNs) !== 0) {
      drawScene(false);
    }
    requestAnimationFrame(frameLoop);
  };
  requestAnimationFrame(frameLoop);

  return { handle, exports };
}

if (typeof document !== "undefined") {
  const canvas = document.getElementById("stage");
  const overlayEl = document.getElementById("overlay");
  const statusEl = document.getElementById("status");
  const fpsEl = document.getElementById("fps");
  if (canvas) {
    mountPongWeb({ canvas, overlayEl, statusEl, fpsEl }).catch((err) => {
      console.error(err);
      if (statusEl) statusEl.textContent = `Error: ${err.message}`;
    });
  }
}
