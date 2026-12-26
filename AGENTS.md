<!-- montflow setup -->
## Montflow

Use `mf` for all Montflow artifact operations. Discover with `mf <domain> list` and read with `mf <domain> show <name>`.
<!-- /montflow setup -->

## Blood Rules (`anomalyco/blood`)

- **Ground truth only:** Never rely on pretraining memory for Blood syntax, stdlib, or compiler behavior. This is `anomalyco/blood` (blood-lang.org), NOT `jkindrix/blood` — never write `perform`/`resume`, Rust `::` paths, `'a` lifetimes, or `unsafe`.
- **No type-erasure:** Use statically typed concrete columns (`Vec<T>` / `SparseSet<T>`) and explicit struct fields — no untyped byte buffers (`*mut u8`, `Vec<u8>` casting).
- **Explicit & flat:** Prefer verbose, flat signatures (`mut`/`move`, `needs { ... }`, `fails { ... }`, explicit column args) over hidden state or clever abstractions.
- **Verify with the compiler:** Run `blood test` in the inner loop and `blood check` + `blood lint` before finishing. Never assume a stdlib API exists without checking the index below or `blood map --sig`.

## Task-to-Artifact Index

| Task | Where to look |
|---|---|
| Write/edit `.blood` code, stdlib sigs, CLI | `.agents/skills/blood/SKILL.md` |
| Language syntax, closures, types, traits | `.agents/skills/blood/references/language.md` |
| Error handling (`fails`, `catch`, diagnostics) | `.agents/skills/blood/references/errors.md` |
| Common pitfalls & compiler traps | `.agents/skills/blood/references/traps.md` |
| Topic deep-dives (ownership, effects, concurrency, packages, testing, perf) | `blood guide <topic>` or `.agents/@montflow/references/blood/source/docs/guide/` |
| Full Blood reference (`std.Tape`, `pkg/verify`) | `.agents/@montflow/references/blood/REFERENCE.md` |
| Sparse-set storage, generational `EntityId`, explicit column views | `.agents/@montflow/references/shipyard/REFERENCE.md` |
| Pipeline phases, deterministic command queues, ID/pair encoding | `.agents/@montflow/references/flecs/REFERENCE.md` |
| Owning-group sparse-set sorting | `.agents/@montflow/references/entt/REFERENCE.md` |

## Workspace Architecture

The root [workspace.blood](workspace.blood) declares segregated library packages under `packages/*` plus runnable example binaries under `examples/*`.

| Path | Namespace | Responsibility | Allowed Internal Dependencies |
|---|---|---|---|
| `packages/entity` | `plasma.entity` | Generational `EntityId`, `EntityError`, and free-list `EntityAllocator` (`caps: []`) | None |
| `packages/storage` | `plasma.storage` | Typed sparse-set component columns (`caps: []`) | `plasma.entity` |
| `packages/command` | `plasma.command` | Deterministic deferred command queues (`caps: []`) | `plasma.entity` |
| `packages/schedule` | `plasma.schedule` | Explicit pipeline phases and deterministic system scheduling (`caps: []`) | `plasma.entity`, `plasma.command` |
| `packages/sim` | `plasma.sim` | Top-level simulation harness composing all ECS layers (`caps: []`) | `plasma.entity`, `plasma.storage`, `plasma.command`, `plasma.schedule` |
| `packages/tui_session` | `plasma.tui_session` | Scoped terminal raw-mode, signal-watcher, and pull-based event polling session (`caps: []`) | None |
| `packages/kbm` | `plasma.kbm` | Pure keyboard & mouse input state (`KeyCode`, `KbmEvent`, `KbmState` held/edge tracking, `DirectionalDas`, `HoldRepeat`; `caps: []`) | None |
| `packages/render_grid` | `plasma.render.grid` | Pure, target-agnostic 2D grid rendering data structures (`GridPos`, `Color`, `Glyph`, `GridViewport`, `FrameBuffer`) and frame-building systems (`sys_build_frame`, `sys_build_frame_scaled`; `caps: []`) | `plasma.entity`, `plasma.storage` |
| `packages/render_tui` | `plasma.render.tui` | Terminal TUI presenter and input adapter (`color_to_tui`, `color_to_terminal`, `paint_framebuffer_to_grid`, `InputEvent`, `translate_terminal_event`, and thin effectful `TuiPresenter` over Blood's `tui`; `caps: [.Env]`, `ffi: Ffi {}`) | `plasma.render.grid`, `plasma.kbm` (plus `tui` from `.Blood`) |
| `packages/render_web` | `plasma.render.web` | Pure browser render export layouts (`FrameHeader`/`WebCell`/`WebFrameSurface` for grid targets; `CanvasHeader`/`CanvasQuad`/`WebCanvasSurface` for 2D vector canvas targets) and numeric browser input translator (`translate_key_event`, `translate_mouse_event`, `translate_focus_event`; `caps: []`, zero FFI) | `plasma.render.grid`, `plasma.kbm` |
| `packages/render_2d` | `plasma.render_2d` | Pure 2D GPU draw-list renderer (`Transform2D`, `Quad`, `Sprite`, `Camera2D`, `DrawListHeader`/`SceneUniforms`/`Instance2D`/`DrawList2D` aligned to `WEBGPU_ROW_ALIGN = 256`, and pure culling/sorting systems `sys_collect_quads`, `sys_collect_sprites`, `sys_build_draw_list`; `caps: []`, zero FFI) | `plasma.entity`, `plasma.storage` |
| `examples/*` (e.g., `examples/tetris_core`, `examples/tetris_tui`, `examples/tetris_web`, `examples/pong_web`, `examples/render_2d_web`, `examples/dino_run_webgpu`, `examples/web_server`) | `examples.*` | Shared pure example simulations (`examples.tetris_core`, `caps: []`), runnable target frontends (`examples.tetris_tui` with `caps: [.Env, .Stdio]`, `examples.pong_web`, `examples.tetris_web`, `examples.render_2d_web`, and `examples.dino_run_webgpu` WASM32 cdylibs with `caps: []` and zero WASM imports + HTML/JS WebGPU/Canvas 2D hosts), and the native Blood `http` dev server (`examples.web_server`) hosting all web examples locally | `plasma.entity`, `plasma.storage`, `plasma.command`, `plasma.schedule`, `plasma.kbm`, `plasma.render.grid`, `plasma.render.tui`, `plasma.render.web`, `plasma.render_2d` (and `plasma.sim` / `http` if needed) |

### Allowed Dependency DAG

```text
plasma.entity
├── plasma.storage ──┬── plasma.render.grid ──┬── plasma.render.tui ──┐
│                    │                        └── plasma.render.web ──┤
│                    └── plasma.render_2d ────────────────────────────┤
├── plasma.command ──┴── plasma.schedule ─────────────────────────────┼──▶ plasma.sim / examples/*
└─────────────────────────────────────────────────────────────────────┤
plasma.kbm ───────────────────────────────────────┴───────────────────┘
plasma.tui_session (standalone)
```

- Edges are strictly acyclic and enforced in each package's `package.blood` `deps` list.
- Core ECS packages (`entity`, `storage`, `command`, `schedule`, `sim`, `kbm`, `tui_session`, `render_grid`, `render_web`, `render_2d`) remain pure (`caps: []`). `packages/render_tui` declares `caps: [.Env]` and `ffi: Ffi {}` strictly for Blood's `tui` terminal backend while keeping `color_to_tui`, `color_to_terminal`, `paint_framebuffer_to_grid`, and `translate_terminal_event` pure (`needs {}`).
- Runnable targets under `examples/*` declare only the explicit host capabilities they require (`examples/tetris_tui`: `caps: [.Env, .Stdio]`; `examples/tetris_web`: `caps: []` with zero WASM imports), while keeping shared simulation systems pure (`examples/tetris_core`, `caps: []`, `needs {}`).
- Test-only verification dependencies (such as `verify` from `.Blood`) belong strictly in `test_deps`, never in `deps`.
