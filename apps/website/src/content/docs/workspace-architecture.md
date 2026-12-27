---
title: Workspace Architecture
description: Repository layout, package namespaces, capability boundaries, and the acyclic dependency DAG.
order: 2
section: Architecture
---

## Repository layout

The root `workspace.blood` organizes Plasma into five top-level areas:

| Path | Role |
| --- | --- |
| `engine/packages/**` | Segregated pure Blood library crates (`plasma.*`) |
| `engine/examples/*` | Shared example simulations, runnable WebGPU / Canvas 2D / TUI targets, and local dev server |
| `games/*` | Standalone games built on Plasma (such as `games/runner_3d`) and run via `plsm` |
| `apps/*` | Developer tooling and web apps (`apps/cli`, `apps/mcp`, `apps/website`) |
| `docs/cookbook/` | Test-verified `.blood` guides exercising core engine primitives |

## Library packages

| Path | Namespace | Responsibility |
| --- | --- | --- |
| `engine/packages/math` | `plasma.math` | 2D/3D vectors, matrices, quaternions, AABBs, RNG, transforms (`caps: []`) |
| `engine/packages/core/entity` | `plasma.entity` | Generational `EntityId`, `EntityError`, free-list `EntityAllocator` (`caps: []`) |
| `engine/packages/core/storage` | `plasma.storage` | Typed `SparseSet<T>` columns, `retain`, `retain_mut`, `delete_all`, `despawn_1..4` (`caps: []`) |
| `engine/packages/core/command` | `plasma.command` | Deterministic deferred command queues (`caps: []`) |
| `engine/packages/core/event` | `plasma.event` | Double-buffered typed event queues (`EventQueue<T>`, `EventCursor`; `caps: []`) |
| `engine/packages/core/schedule` | `plasma.schedule` | Explicit pipeline phases and fixed-timestep scheduling (`caps: []`) |
| `engine/packages/core/simulation` | `plasma.simulation` | Top-level headless simulation harness (`SimWorld`; `caps: []`) |
| `engine/packages/platform/input` | `plasma.input` | Pure keyboard/mouse state, `ActionMap`, `InputBuffer`, hold/repeat (`caps: []`) |
| `engine/packages/platform/web` | `plasma.platform.web` | Numeric browser input translator (`caps: []`, zero FFI) |
| `engine/packages/rhi/core` | `plasma.rhi` | GPU alignment helpers and RGBA color packing (`caps: []`) |
| `engine/packages/rhi/webgpu` | `plasma.rhi.webgpu` | `@repr(C)` WebGPU 2D/3D draw-list ABI (`caps: []`, zero FFI) |
| `engine/packages/rhi/canvas2d` | `plasma.rhi.canvas2d` | `@repr(C)` 2D canvas quad export ABI (`caps: []`, zero FFI) |
| `engine/packages/renderer/2d` | `plasma.render_2d` | 2D ECS render components (`Quad`, `Sprite`, `Camera2D`) and draw-list systems (`caps: []`) |
| `engine/packages/renderer/3d` | `plasma.render_3d` | 3D ECS render components (`Mesh3D`, `Camera3D`) and draw-list systems (`caps: []`) |
| `engine/packages/targets/tui` | `plasma.render.tui` | Terminal presenter and input adapter (`caps: [.Env]`, `ffi: Ffi {}`) |

## Capability boundaries

- **Pure by default:** Every library package except `engine/packages/targets/tui` declares `caps: []` and zero FFI. Simulation logic, math, storage, input, and render draw-list construction remain completely deterministic.
- **Explicit host targets:** `engine/packages/targets/tui` declares `caps: [.Env]` and `ffi: Ffi {}` strictly for Blood's `tui` terminal backend while keeping `translate_terminal_event` pure (`needs {}`).
- **Zero-import WASM32:** Web targets (`engine/examples/*_web*` and `games/*`) compile to WASM32 libraries with `caps: []` and zero WASM host imports; the thin HTML/JS host reads the `@repr(C)` draw list directly from linear memory.
- **Test dependencies:** Verification crates such as `verify` belong strictly in `test_deps`, never in `deps`.

## Dependency DAG

Package dependencies are strictly acyclic and enforced in each crate's `package.blood`:

```text
plasma.math ────────────────────────────────────────────┬─────────────┐
plasma.rhi ─────────┬── plasma.rhi.canvas2d ────────────┼─────────────┤
                    └── plasma.rhi.webgpu ───┬──────────┤             │
plasma.entity                                ▼          ▼             ├──▶ plasma.simulation / engine/examples/* / games/*
├── plasma.storage ──────────────────┬─▶ plasma.render_2d ────────────┤
│                                    └─▶ plasma.render_3d ────────────┤
├── plasma.command ──┴── plasma.schedule ─────────────────────────────┤
└─────────────────────────────────────────────────────────────────────┤
plasma.input ───────┬── plasma.platform.web ──────────────────────────┤
                    └── plasma.render.tui ────────────────────────────┘
```
