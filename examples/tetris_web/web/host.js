// Thin zero-dependency Canvas 2D host for `examples/tetris_web` (zero WASM imports).

export const WEB_FRAME_MAGIC = 0x504c534d;
export const WEB_FRAME_VERSION = 1;

export const CELL_FLAG_FG_DEFAULT = 1;
export const CELL_FLAG_BG_DEFAULT = 2;

export const KEY_PHASE_RELEASE = 0;
export const KEY_PHASE_PRESS = 1;
export const KEY_PHASE_REPEAT = 2;

export const MOD_SHIFT = 1;
export const MOD_CTRL = 2;
export const MOD_ALT = 4;
export const MOD_SUPER = 8;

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
]);

for (let i = 1; i <= 12; i++) {
  SPECIAL_KEY_MAP.set(`F${i}`, 0x00110010 + (i - 1));
}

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
  let mods = 0;
  if (ev.shiftKey) mods |= MOD_SHIFT;
  if (ev.ctrlKey) mods |= MOD_CTRL;
  if (ev.altKey) mods |= MOD_ALT;
  if (ev.metaKey) mods |= MOD_SUPER;
  return mods;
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

export function readFrameView(memory, headerPtr) {
  const ptr = headerPtr >>> 0;
  if (ptr === 0) return null;
  const hdr = new Uint32Array(memory.buffer, ptr, 8);
  const magic = hdr[0];
  const version = hdr[1];
  if (magic !== WEB_FRAME_MAGIC || version !== WEB_FRAME_VERSION) {
    throw new Error(`Invalid FrameHeader magic=0x${magic.toString(16)} version=${version}`);
  }
  const width = hdr[2];
  const height = hdr[3];
  const cellCount = hdr[4];
  const cellStrideBytes = hdr[5];
  const cellsOffsetBytes = hdr[6];
  const revision = hdr[7];
  const cells = new Uint32Array(memory.buffer, ptr + cellsOffsetBytes, cellCount * (cellStrideBytes >>> 2));
  return { width, height, cellCount, revision, cells };
}

export async function mountTetrisWeb({
  canvas,
  statusEl,
  wasmUrl = "./tetris_web.wasm",
  cellPxW = 12,
  cellPxH = 22,
  defaultBg = "#161b26",
  defaultFg = "#e6edf7",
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
  let lastRevision = -1;

  const computeGridDims = () => {
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(320, Math.floor(rect.width || window.innerWidth - 32));
    const cssH = Math.max(240, Math.floor(rect.height || window.innerHeight - 64));
    const cols = Math.max(40, Math.floor(cssW / cellPxW));
    const rows = Math.max(22, Math.floor(cssH / cellPxH));
    return { cssW, cssH, cols, rows };
  };

  let dims = computeGridDims();
  const seed = BigInt(Date.now()) ^ 0x9e3779b97f4a7c15n;
  const handle = exports.tetris_init(dims.cols, dims.rows, seed);

  const syncCanvasResolution = () => {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(dims.cssW * dpr);
    canvas.height = Math.floor(dims.cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  syncCanvasResolution();

  const drawFrame = (force = false) => {
    const ptr = exports.tetris_frame_header_ptr(handle) >>> 0;
    const frame = readFrameView(exports.memory, ptr);
    if (!frame) return;
    if (!force && frame.revision === lastRevision) return;
    lastRevision = frame.revision;

    const totalW = frame.width * cellPxW;
    const totalH = frame.height * cellPxH;
    const originX = Math.floor((dims.cssW - totalW) / 2);
    const originY = Math.floor((dims.cssH - totalH) / 2);

    ctx.fillStyle = defaultBg;
    ctx.fillRect(0, 0, dims.cssW, dims.cssH);

    ctx.font = `${Math.floor(cellPxH * 0.82)}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";

    const cells = frame.cells;
    for (let row = 0; row < frame.height; row++) {
      const py = originY + row * cellPxH;
      const rowBase = row * frame.width;
      for (let col = 0; col < frame.width; col++) {
        const off = (rowBase + col) * 4;
        const cp = cells[off];
        const fgRgba = cells[off + 1];
        const bgRgba = cells[off + 2];
        const flags = cells[off + 3];
        const px = originX + col * cellPxW;

        if ((flags & CELL_FLAG_BG_DEFAULT) === 0 && (bgRgba & 0xff) !== 0) {
          ctx.fillStyle = rgbaToCss(bgRgba);
          ctx.fillRect(px, py, cellPxW, cellPxH);
        }

        if (cp === 0x20 || cp === 0) continue;

        const fgCss = (flags & CELL_FLAG_FG_DEFAULT) !== 0 || (fgRgba & 0xff) === 0
          ? defaultFg
          : rgbaToCss(fgRgba);
        ctx.fillStyle = fgCss;

        if (cp === 0x2588) {
          // Full block glyph ('█'): draw crisp solid tetromino tile with subtle inner inset.
          ctx.fillRect(px + 1, py + 1, cellPxW - 2, cellPxH - 2);
        } else {
          ctx.fillText(String.fromCodePoint(cp), px + cellPxW * 0.5, py + cellPxH * 0.52);
        }
      }
    }
  };

  const onResize = () => {
    dims = computeGridDims();
    syncCanvasResolution();
    exports.tetris_resize(handle, dims.cols, dims.rows);
    drawFrame(true);
  };

  window.addEventListener("resize", onResize);

  const onKeyDown = (ev) => {
    const code = encodeDomKey(ev.key);
    if (code === 0) return;
    if (ev.key.startsWith("Arrow") || ev.key === " ") {
      ev.preventDefault();
    }
    const phase = ev.repeat ? KEY_PHASE_REPEAT : KEY_PHASE_PRESS;
    exports.tetris_push_key(handle, code, phase, encodeModifiers(ev));
  };

  const onKeyUp = (ev) => {
    const code = encodeDomKey(ev.key);
    if (code === 0) return;
    exports.tetris_push_key(handle, code, KEY_PHASE_RELEASE, encodeModifiers(ev));
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", () => exports.tetris_push_focus(handle, 0));
  window.addEventListener("focus", () => exports.tetris_push_focus(handle, 1));

  drawFrame(true);
  if (statusEl) {
    statusEl.textContent = `WASM ready (${dims.cols}×${dims.rows})`;
  }
  canvas.focus();

  const frameLoop = (tsMs) => {
    const nowNs = BigInt(Math.floor(tsMs * 1_000_000));
    const changed = exports.tetris_step(handle, nowNs);
    if (changed !== 0) {
      drawFrame(false);
    }
    requestAnimationFrame(frameLoop);
  };
  requestAnimationFrame(frameLoop);

  return {
    handle,
    exports,
    destroy: () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      exports.tetris_destroy(handle);
    },
  };
}

if (typeof document !== "undefined") {
  const canvas = document.getElementById("stage");
  const statusEl = document.getElementById("status");
  if (canvas) {
    mountTetrisWeb({ canvas, statusEl }).catch((err) => {
      console.error(err);
      if (statusEl) statusEl.textContent = `Error: ${err.message}`;
    });
  }
}
