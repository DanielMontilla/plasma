---
title: Core Primitives
description: Reference for Plasma's shipped math, input, sparse-set storage, simulation, and 2D/3D render primitives.
order: 3
section: Reference
---

All primitives below are live on `main`, run pure (`caps: []`, `needs {}`), and are verified by unit tests and `docs/cookbook/`.

## Math (`plasma.math`)

- **Vectors & matrices:** `Vec2`, `Vec3`, `Mat4` (`identity`, `look_at`, `perspective`, `mul`).
- **Orientation & transforms:** `Quat` (`from_yaw_pitch_roll`, `to_euler_xyz`), `Transform2D`, `Transform3D` (`identity`, `from_trs`, `with_yaw_pitch_roll`).
- **3D bounds:** `Aabb3D` (`from_center_half_extents`, `from_min_max`, `intersects`, `contains_point`, `expand`).
- **Deterministic RNG:** `Rng` (`new`, `range_u32`, `chance`).
- **Scalar helpers:** `clamp_i32`, `clamp_f32`, and frame-rate-independent exponential smoothing via `damp(current, target, rate, dt)`.

## Input (`plasma.input`)

- **Device state:** `KeyboardState` and `MouseState` track pressed, held, and released edges across fixed ticks (`ingest`, `clear_edges`).
- **Action mapping:** `ActionMap<A>` decouples gameplay actions from physical `KeyCode` bindings (`new`, `bind`, `bind_keys`, `just_pressed`).
- **Input buffering:** `InputBuffer` arms a fixed-tick grace window (`new`, `update`, `consume`, `is_active`, `remaining`) so jumps or slides pressed just before landing still execute on the landing tick.

## Sparse-set storage & despawn (`plasma.storage`, `plasma.simulation`)

- **`SparseSet<T>`:** Statically typed component column keyed by generational `EntityId`.
  - In-place access: `insert`, `get_view`, `get_mut`, `delete`, `contains`, `len`.
  - Batch filtering: `retain`, `retain_mut`, and `delete_all`.
  - Queries: `query_1`, `query_1_mut`, `query_2_mut_a` and typed multi-column iterators.
- **Orphan-free despawn:** `plasma.storage.despawn_1`, `despawn_2`, `despawn_3`, and `despawn_4` despawn an `EntityId` from `EntityAllocator` and remove its components across 1 to 4 columns atomically.
- **Simulation harness:** `plasma.simulation.SimWorld` composes `EntityAllocator`, component columns, and `CommandBuffer` with `SimWorld.despawn` (backed by `plasma.storage.despawn_3`) and fixed-timestep runners (`run_sim_ticks`, `run_sim_until_no_mortal_entities`).

## 2D & 3D rendering (`plasma.render_2d`, `plasma.render_3d`)

- **2D (`plasma.render_2d`):** `Camera2D`, `Quad` (`rect`, `rounded_rect`, `circle`, `ring`, `with_layer`), `Sprite` (`new`, `atlas_tile`, `with_layer`), `DrawList2D`, `sys_collect_quads`, `sys_collect_sprites`, and `sys_build_draw_list`.
- **3D (`plasma.render_3d`):** `Camera3D`, `Mesh3D` (`new`, `box`, `sphere`, `hidden`, `visible`, `with_visible`), `Material3D`, `RenderSettings3D`, `DrawList3D`, and `sys_build_draw_list_3d`.

## Test-verified cookbook guides

Each guide lives in `docs/cookbook/` and runs under `blood test docs/cookbook`:

| Pattern | Source | Primitives covered |
| --- | --- | --- |
| Lane movement & spawning | [lane_movement.blood](https://github.com/DanielMontilla/plasma/blob/main/docs/cookbook/lane_movement.blood) | `clamp_i32`, `damp`, `Quat.from_yaw_pitch_roll`, `Transform3D.with_yaw_pitch_roll`, `Rng.range_u32`, `Rng.chance` |
| 3D AABB collision | [aabb_collision.blood](https://github.com/DanielMontilla/plasma/blob/main/docs/cookbook/aabb_collision.blood) | `Aabb3D.from_center_half_extents`, `from_min_max`, `intersects`, `contains_point`, `expand` |
| Buffered input & actions | [buffered_input.blood](https://github.com/DanielMontilla/plasma/blob/main/docs/cookbook/buffered_input.blood) | `ActionMap<A>`, `InputBuffer.update`, `InputBuffer.consume`, countdown expiry |
| Visibility toggling | [visibility_toggling.blood](https://github.com/DanielMontilla/plasma/blob/main/docs/cookbook/visibility_toggling.blood) | `Mesh3D.visible`, `Mesh3D.with_visible`, `SparseSet.get_mut`, `sys_build_draw_list_3d` |
| Safe despawn & pruning | [safe_despawn.blood](https://github.com/DanielMontilla/plasma/blob/main/docs/cookbook/safe_despawn.blood) | `SparseSet.retain`, `SparseSet.retain_mut`, `despawn_2`, `despawn_3` |
