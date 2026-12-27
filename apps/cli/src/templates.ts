import * as fs from "node:fs"
import * as path from "node:path"
import { Effect } from "effect"
import type { CliError } from "effect/cli"
import type { GameName } from "./model.ts"
import { userError } from "./project.ts"

export type GeneratedFile = {
  readonly relativePath: string
  readonly content: string
}

const renderPackageBlood = (name: GameName): string =>
  `/// \`games.${name}\`: standalone Plasma 2D web game (zero-import WASM32).
Package {
    name: "games.${name}"
    caps: []
    ffi: Ffi {
        symbols: ["game_*", "blood_alloc", "blood_free"]
    }
    deps: [
        Dep { name: "plasma.math" }
        Dep { name: "plasma.input" }
        Dep { name: "plasma.platform.web" }
        Dep { name: "plasma.rhi" }
        Dep { name: "plasma.rhi.canvas2d" }
    ]
}
`

const renderMainBlood = (name: GameName): string =>
  `namespace games.${name}

pub const CANVAS_WIDTH: f32 = 800.0f32
pub const CANVAS_HEIGHT: f32 = 500.0f32
pub const PLAYER_SIZE: f32 = 48.0f32
pub const PLAYER_SPEED: f32 = 300.0f32
pub const FIXED_DT: f32 = 1.0f32 / 60.0f32
pub const STEP_NS: u64 = 16_666_666u64

pub struct GameState {
    pub player_pos: plasma.math.Vec2
    pub keyboard: plasma.input.KeyboardState
    pub surface: plasma.rhi.canvas2d.WebCanvasSurface
    priv last_step_ns: u64
    priv started: bool
    priv dirty: bool
}

pub fn GameState.new() -> GameState needs {} {
    let bg_rgba: u32 = plasma.rhi.pack_rgba(14u8, 18u8, 28u8, 255u8)
    let surface: plasma.rhi.canvas2d.WebCanvasSurface = plasma.rhi.canvas2d.WebCanvasSurface.new(
        CANVAS_WIDTH.to_u32(),
        CANVAS_HEIGHT.to_u32(),
        bg_rgba,
    )
    let state: GameState = GameState {
        player_pos: plasma.math.Vec2.new(
            (CANVAS_WIDTH - PLAYER_SIZE) * 0.5f32,
            (CANVAS_HEIGHT - PLAYER_SIZE) * 0.5f32,
        ),
        keyboard: plasma.input.KeyboardState.new(true),
        surface,
        last_step_ns: 0u64,
        started: false,
        dirty: true,
    }
    render_game_canvas(mut state)
    state
}

pub fn GameState.push_key(mut g: GameState, key_code: u32, phase: u32, mods: u32) -> bool needs {} {
    if plasma.platform.web.translate_key_event(key_code, phase, mods) is .Some(ev) {
        g.keyboard.ingest(ev)
        g.dirty = true
        true
    } else {
        false
    }
}

pub fn GameState.push_focus(mut g: GameState, gained: bool) needs {} {
    g.keyboard.ingest_focus(plasma.platform.web.translate_focus_event(gained))
    g.dirty = true
}

pub fn GameState.step_fixed(mut g: GameState, dt: f32) needs {} {
    let move_left: bool = g.keyboard.is_held(.ArrowLeft) || g.keyboard.is_held(.Char(std.text.Char('a')))
    let move_right: bool = g.keyboard.is_held(.ArrowRight) || g.keyboard.is_held(.Char(std.text.Char('d')))
    let move_up: bool = g.keyboard.is_held(.ArrowUp) || g.keyboard.is_held(.Char(std.text.Char('w')))
    let move_down: bool = g.keyboard.is_held(.ArrowDown) || g.keyboard.is_held(.Char(std.text.Char('s')))

    let dx: f32 = 0.0f32
    let dy: f32 = 0.0f32
    if move_left { dx -= 1.0f32 }
    if move_right { dx += 1.0f32 }
    if move_up { dy -= 1.0f32 }
    if move_down { dy += 1.0f32 }

    let nx: f32 = plasma.math.clamp_f32(
        g.player_pos.x + dx * PLAYER_SPEED * dt,
        16.0f32,
        CANVAS_WIDTH - PLAYER_SIZE - 16.0f32,
    )
    let ny: f32 = plasma.math.clamp_f32(
        g.player_pos.y + dy * PLAYER_SPEED * dt,
        16.0f32,
        CANVAS_HEIGHT - PLAYER_SIZE - 16.0f32,
    )
    g.player_pos = plasma.math.Vec2.new(nx, ny)
    g.keyboard.clear_edges()
}

pub fn render_game_canvas(mut g: GameState) needs {} {
    let bg_rgba: u32 = plasma.rhi.pack_rgba(14u8, 18u8, 28u8, 255u8)
    let border_rgba: u32 = plasma.rhi.pack_rgba(64u8, 86u8, 122u8, 255u8)
    let player_rgba: u32 = plasma.rhi.pack_rgba(82u8, 228u8, 248u8, 255u8)

    g.surface.begin_frame(bg_rgba)
    g.surface.push_stroke_rect(
        16.0f32,
        16.0f32,
        CANVAS_WIDTH - 32.0f32,
        CANVAS_HEIGHT - 32.0f32,
        2.0f32,
        border_rgba,
    )
    g.surface.push_rect(
        g.player_pos.x,
        g.player_pos.y,
        PLAYER_SIZE,
        PLAYER_SIZE,
        8.0f32,
        player_rgba,
    )
    g.surface.finish_frame()
}

pub fn GameState.step(mut g: GameState, now_ns: u64) -> bool needs {} {
    if !g.started {
        g.last_step_ns = now_ns
        g.started = true
        render_game_canvas(mut g)
        g.dirty = false
        return true
    }

    let stepped: bool = false
    if now_ns > g.last_step_ns {
        let elapsed: u64 = now_ns - g.last_step_ns
        let steps: u64 = elapsed / STEP_NS
        let clamped_steps: u64 = if steps > 4u64 { 4u64 } else { steps }
        if clamped_steps > 0u64 {
            for _ in 0..clamped_steps {
                g.step_fixed(FIXED_DT)
            }
            g.last_step_ns = now_ns
            stepped = true
        }
    }

    if stepped || g.dirty {
        render_game_canvas(mut g)
        g.dirty = false
        true
    } else {
        false
    }
}

extern service WasmAlloc {
    fn alloc(bytes: std.ffi.CSize, align: std.ffi.CSize) -> std.ffi.MutPtr<u8> = "blood_alloc"
    fn free(ptr: std.ffi.MutPtr<u8>, bytes: std.ffi.CSize) = "blood_free"
}

priv struct WasmGameHost {
    state: GameState
    export_ptr: std.ffi.MutPtr<u8>
    export_bytes: u64
}

priv fn sync_canvas_buffer(mut host: WasmGameHost) needs { WasmAlloc, std.Unsafe } {
    let needed: u64 = host.state.surface.total_bytes()
    if host.export_ptr.is_null() || host.export_bytes < needed {
        if !host.export_ptr.is_null() {
            WasmAlloc.free(host.export_ptr, std.ffi.CSize.from_u64(host.export_bytes))
        }
        let alloc_bytes: u64 = if needed < 4096u64 { 4096u64 } else { needed }
        let next_ptr: std.ffi.MutPtr<u8> = WasmAlloc.alloc(
            std.ffi.CSize.from_u64(alloc_bytes),
            std.ffi.CSize.from_u64(16u64),
        )
        host.export_ptr = next_ptr
        host.export_bytes = if next_ptr.is_null() { 0u64 } else { alloc_bytes }
    }

    if host.export_ptr.is_null() {
        return
    }

    let base_addr: u64 = host.export_ptr.raw()
    let hdr_ptr: std.ffi.MutPtr<plasma.rhi.canvas2d.CanvasHeader> = std.ffi.MutPtr.from_raw<plasma.rhi.canvas2d.CanvasHeader>(base_addr)
    hdr_ptr.write(host.state.surface.header())

    let quads_addr: u64 = base_addr + plasma.rhi.canvas2d.CANVAS_HEADER_BYTES.to_u64()
    let quads_ptr: std.ffi.MutPtr<plasma.rhi.canvas2d.CanvasQuad> = std.ffi.MutPtr.from_raw<plasma.rhi.canvas2d.CanvasQuad>(quads_addr)
    let quads: [plasma.rhi.canvas2d.CanvasQuad] = host.state.surface.quads_view()
    for i in 0..quads.len() {
        quads_ptr.write_at(i, quads[i])
    }
}

@export("game_init")
pub fn game_init() -> u64 {
    provide { WasmAlloc, std.Unsafe } {
        let host: WasmGameHost = WasmGameHost {
            state: GameState.new(),
            export_ptr: std.ffi.MutPtr.null<u8>(),
            export_bytes: 0u64,
        }
        sync_canvas_buffer(mut host)
        std.hot.box_new(move host)
    }
}

@export("game_key_event")
pub fn game_key_event(handle: u64, key_code: u32, phase: u32, mods: u32) -> u32 {
    std.hot.with_box_mut<WasmGameHost, u32>(handle) { mut host =>
        if host.state.push_key(key_code, phase, mods) { 1u32 } else { 0u32 }
    }
}

@export("game_focus_event")
pub fn game_focus_event(handle: u64, gained: u32) -> u32 {
    std.hot.with_box_mut<WasmGameHost, u32>(handle) { mut host =>
        host.state.push_focus(gained != 0u32)
        1u32
    }
}

@export("game_step")
pub fn game_step(handle: u64, now_ns: u64) -> u32 {
    provide { WasmAlloc, std.Unsafe } {
        std.hot.with_box_mut<WasmGameHost, u32>(handle) { mut host =>
            if host.state.step(now_ns) {
                sync_canvas_buffer(mut host)
                1u32
            } else {
                0u32
            }
        }
    }
}

@export("game_canvas_ptr")
pub fn game_canvas_ptr(handle: u64) -> u32 {
    std.hot.with_box<WasmGameHost, u32>(handle) { host =>
        host.export_ptr.raw().to_u32()
    }
}

@export("game_destroy")
pub fn game_destroy(handle: u64) {
    provide { WasmAlloc } {
        let host: WasmGameHost = std.hot.box_into_inner<WasmGameHost>(handle)
        if !host.export_ptr.is_null() {
            WasmAlloc.free(host.export_ptr, std.ffi.CSize.from_u64(host.export_bytes))
        }
    }
}

test "GameState moves player with keyboard input and renders canvas" {
    let g: GameState = GameState.new()
    let hdr0: plasma.rhi.canvas2d.CanvasHeader = g.surface.header()
    assert hdr0.magic == plasma.rhi.canvas2d.WEB_CANVAS_MAGIC
    assert hdr0.quad_count == 2u32

    let start_x: f32 = g.player_pos.x
    assert g.push_key(plasma.platform.web.KEY_ARROW_RIGHT, plasma.platform.web.KEY_PHASE_PRESS, 0u32)
    let t0: u64 = 1_000_000_000u64
    let _ = g.step(t0)
    let _ = g.step(t0 + STEP_NS * 3u64)
    assert g.player_pos.x > start_x
}
`

const renderIndexHtml = (name: GameName): string =>
  `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${name} — Plasma</title>
    <style>
      :root {
        color-scheme: dark;
      }
      * {
        box-sizing: border-box;
      }
      html,
      body {
        margin: 0;
        width: 100%;
        height: 100%;
        background: #0a0e17;
        color: #e6edf8;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 12px;
      }
      #stage {
        width: min(800px, 94vw);
        aspect-ratio: 8 / 5;
        display: block;
        border-radius: 12px;
        box-shadow: 0 20px 60px rgba(0, 0, 0, 0.55);
        outline: none;
      }
      .hint {
        font-size: 13px;
        color: #8a97b0;
      }
    </style>
  </head>
  <body>
    <canvas id="stage" tabindex="0" aria-label="${name} Canvas"></canvas>
    <div class="hint">Move with Arrow keys or WASD · <span id="status">Loading WASM…</span></div>
    <script type="module" src="./host.js"></script>
  </body>
</html>
`

const renderHostJs = (name: GameName): string =>
  `const WEB_CANVAS_MAGIC = 0x504c3244;
const WEB_CANVAS_VERSION = 1;

const QUAD_KIND_FILL_RECT = 0;
const QUAD_KIND_CIRCLE = 1;
const QUAD_KIND_STROKE_RECT = 2;

const KEY_PHASE_RELEASE = 0;
const KEY_PHASE_PRESS = 1;
const KEY_PHASE_REPEAT = 2;

const SPECIAL_KEY_MAP = new Map([
  ["ArrowUp", 0x00110001],
  ["ArrowDown", 0x00110002],
  ["ArrowLeft", 0x00110003],
  ["ArrowRight", 0x00110004],
  ["Enter", 0x00110005],
  ["Escape", 0x00110006],
]);

function encodeDomKey(key) {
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

function rgbaToCss(rgba) {
  const r = (rgba >>> 24) & 0xff;
  const g = (rgba >>> 16) & 0xff;
  const b = (rgba >>> 8) & 0xff;
  const a = rgba & 0xff;
  return a === 255
    ? \`rgb(\${r},\${g},\${b})\`
    : \`rgba(\${r},\${g},\${b},\${(a / 255).toFixed(3)})\`;
}

function readCanvasScene(memory, headerPtr) {
  const ptr = headerPtr >>> 0;
  if (ptr === 0) return null;
  const hdr = new Uint32Array(memory.buffer, ptr, 10);
  if (hdr[0] !== WEB_CANVAS_MAGIC || hdr[1] !== WEB_CANVAS_VERSION) {
    throw new Error(\`Invalid CanvasHeader magic=0x\${hdr[0].toString(16)} version=\${hdr[1]}\`);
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

async function mount() {
  const canvas = document.getElementById("stage");
  const statusEl = document.getElementById("status");
  if (!canvas) return;

  const response = await fetch("./${name}.wasm");
  if (!response.ok) {
    throw new Error(\`Failed to fetch ./${name}.wasm: \${response.status}\`);
  }
  const bytes = await response.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const exports = instance.exports;
  if (typeof exports.__wasm_call_ctors === "function") {
    exports.__wasm_call_ctors();
  }

  const ctx = canvas.getContext("2d");
  const handle = exports.game_init();
  let lastRevision = -1;

  const drawScene = (force = false) => {
    const ptr = exports.game_canvas_ptr(handle) >>> 0;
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
        drawRoundedRect(ctx, x, y, w, h, 8);
        ctx.stroke();
      }
    }
  };

  window.addEventListener("keydown", (ev) => {
    const code = encodeDomKey(ev.key);
    if (code === 0) return;
    if (ev.key.startsWith("Arrow") || ev.key === " ") {
      ev.preventDefault();
    }
    exports.game_key_event(handle, code, ev.repeat ? KEY_PHASE_REPEAT : KEY_PHASE_PRESS, 0);
  });

  window.addEventListener("keyup", (ev) => {
    const code = encodeDomKey(ev.key);
    if (code === 0) return;
    exports.game_key_event(handle, code, KEY_PHASE_RELEASE, 0);
  });

  window.addEventListener("blur", () => exports.game_focus_event(handle, 0));
  window.addEventListener("focus", () => exports.game_focus_event(handle, 1));

  drawScene(true);
  if (statusEl) statusEl.textContent = "Ready";
  canvas.focus();

  const frameLoop = (tsMs) => {
    const nowNs = BigInt(Math.floor(tsMs * 1_000_000));
    if (exports.game_step(handle, nowNs) !== 0) {
      drawScene(false);
    }
    requestAnimationFrame(frameLoop);
  };
  requestAnimationFrame(frameLoop);
}

mount().catch((err) => {
  const statusEl = document.getElementById("status");
  if (statusEl) statusEl.textContent = \`Error: \${err.message}\`;
});
`

export const generateGameTemplate = (
  name: GameName,
): ReadonlyArray<GeneratedFile> => [
  { relativePath: "package.blood", content: renderPackageBlood(name) },
  { relativePath: "main.blood", content: renderMainBlood(name) },
  { relativePath: "web/index.html", content: renderIndexHtml(name) },
  { relativePath: "web/host.js", content: renderHostJs(name) },
]

export const scaffoldGame = (params: {
  readonly targetDir: string
  readonly name: GameName
}): Effect.Effect<ReadonlyArray<string>, CliError.UserError> =>
  Effect.gen(function* () {
    const resolvedDir = path.resolve(params.targetDir)
    if (fs.existsSync(resolvedDir)) {
      const existingEntries = yield* Effect.try({
        try: () => fs.readdirSync(resolvedDir),
        catch: (cause) =>
          userError(
            `Cannot inspect existing directory ${resolvedDir}: ${cause instanceof Error ? cause.message : String(cause)}`,
          ),
      })
      if (existingEntries.length > 0) {
        return yield* Effect.fail(
          userError(
            `Refusing to overwrite non-empty directory ${resolvedDir}.`,
          ),
        )
      }
    }

    const files = generateGameTemplate(params.name)
    yield* Effect.try({
      try: () => {
        for (const file of files) {
          const destPath = path.join(resolvedDir, file.relativePath)
          fs.mkdirSync(path.dirname(destPath), { recursive: true })
          fs.writeFileSync(destPath, file.content, "utf8")
        }
      },
      catch: (cause) =>
        userError(
          `Failed to write scaffold files in ${resolvedDir}: ${cause instanceof Error ? cause.message : String(cause)}`,
        ),
    })

    return files.map((file) => file.relativePath)
  })
