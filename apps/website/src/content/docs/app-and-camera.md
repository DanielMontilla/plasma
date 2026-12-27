---
title: App & Camera
description: Live Camera2D and Camera3D APIs today, plus Upcoming (#11) design notes for plasma.app.App and unified Camera.
order: 5
section: Rendering
---

## Live APIs today

Today, Plasma keeps camera state as explicit value types passed directly into pure draw-list builders, with no hidden global renderer state.

### `plasma.render_2d.Camera2D`

`Camera2D` models an orthographic 2D viewport with position `(x, y)`, `zoom`, `rotation`, viewport dimensions, and packed `clear_rgba`:

```blood
let cam: plasma.render_2d.Camera2D = plasma.render_2d.Camera2D.new(1280u32, 720u32)
let screen_pt: plasma.math.Vec2 = cam.world_to_screen(120.0f32, -40.0f32)
```

Pass `cam` alongside your `SparseSet<Transform2D>`, `SparseSet<Quad>`, and `SparseSet<Sprite>` columns into `plasma.render_2d.sys_build_draw_list`.

### `plasma.render_3d.Camera3D`

`Camera3D` models a right-handed perspective camera with `position`, `target`, `up`, `fov_y_rad`, `near`, `far`, viewport dimensions, and `clear_rgba`:

```blood
let cam: plasma.render_3d.Camera3D = plasma.render_3d.Camera3D.new(1280u32, 720u32)
let light: plasma.math.Vec3 = plasma.math.Vec3.new(0.4f32, 0.85f32, 0.5f32)
let list: plasma.render_3d.DrawList3D = plasma.render_3d.DrawList3D.new()

plasma.render_3d.sys_build_draw_list_3d(transforms, meshes, cam, light, dt, mut list)
```

`Camera3D` also exposes `aspect`, `view_matrix`, `projection_matrix`, and `view_projection_matrix` for gameplay raycasting or camera rigs.

### Explicit game loop today

Fixed-timestep orchestration currently runs through `plasma.schedule.run_ticks` (or `run_controlled`), passing disjoint `SparseSet<T>` columns and `CommandBuffer` explicitly to each phase (`.Input`, `.Update`, `.PostUpdate`, `.Flush`).

---

## Upcoming (#11): `plasma.app.App` and unified `Camera`

> **Status: Upcoming (Issue #11 — not yet merged on `main`).**
> The notes below describe planned ergonomics that will layer on top of today's pure `plasma.schedule`, `Camera2D`, and `Camera3D` primitives. Until #11 ships, use `Camera2D`, `Camera3D`, and explicit ECS columns as shown above.

Issue #11 is designed to reduce boilerplate when wiring standalone games under `games/*` without sacrificing `caps: []` purity:

- **`plasma.app.App`:** A thin, pure application builder that wires fixed-timestep phases (`.Input`, `.Update`, `.PostUpdate`, `.Flush`, render extraction) and target hooks consistently across WebGPU, Canvas 2D, and TUI hosts.
- **Unified `Camera` entity:** Representing the active camera as an ECS entity (`Transform3D` / `Transform2D` + camera projection component) so gameplay systems can animate, follow, or shake cameras with the same sparse-set queries used for every other entity.
- **Backward compatibility:** Existing explicit column systems (`sys_build_draw_list`, `sys_build_draw_list_3d`, `Camera2D`, `Camera3D`) remain pure building blocks underneath.
