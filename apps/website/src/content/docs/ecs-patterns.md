---
title: ECS Patterns
description: Idiomatic Blood patterns for sparse-set pruning, multi-column despawn, buffered input, visibility toggling, and 3D hitboxes.
order: 4
section: Guides
---

Plasma systems take explicit `SparseSet<T>` columns and `mut` borrows with flat signatures and `needs {}`. Every snippet below is taken directly from the test-verified guides in `docs/cookbook/`.

## In-place pruning and orphan-free despawn

Use `SparseSet.retain_mut` to update and filter a single column in one pass without index invalidation, and `plasma.storage.despawn_2` / `despawn_3` to despawn an entity across every column it occupies.

```blood
pub fn tick_and_prune_lifetimes(mut lifetimes: plasma.storage.SparseSet<Lifetime>) needs {} {
    lifetimes.retain_mut { _id, mut life =>
        if life.ticks_left <= 1u32 {
            life.ticks_left = 0u32
            false
        } else {
            life.ticks_left -= 1u32
            true
        }
    }
}

pub fn despawn_passed_obstacles(
    mut entities: plasma.entity.EntityAllocator,
    mut positions: plasma.storage.SparseSet<TrackZ>,
    mut speeds: plasma.storage.SparseSet<SpeedZ>,
    mut lifetimes: plasma.storage.SparseSet<Lifetime>,
    min_z: f32,
) -> u32 needs {} {
    let to_despawn: Vec<plasma.entity.EntityId> = []
    plasma.storage.query_1(positions) { id, pos =>
        if pos.z < min_z {
            to_despawn.push(id)
        }
    }
    let removed: u32 = 0u32
    for i in 0..to_despawn.len() {
        if plasma.storage.despawn_3(
            mut entities,
            to_despawn[i],
            mut positions,
            mut speeds,
            mut lifetimes,
        ) {
            removed += 1u32
        }
    }
    removed
}
```

## Logical actions and buffered input

Pair `ActionMap<A>` with `InputBuffer` so key bindings stay decoupled from gameplay logic and early button presses still trigger when a state condition (like landing) becomes true.

```blood
@derive(Copy, Eq, Hash, Show)
pub enum RunnerAction {
    Jump
    Slide
    LaneLeft
    LaneRight
}

pub fn default_runner_action_map() -> plasma.input.ActionMap<RunnerAction> needs {} {
    let map: plasma.input.ActionMap<RunnerAction> = plasma.input.ActionMap.new()
    map.bind_keys(.Jump, [.Space, .ArrowUp])
    map.bind(.Slide, .ArrowDown)
    map.bind(.LaneLeft, .ArrowLeft)
    map.bind(.LaneRight, .ArrowRight)
    map
}

pub fn RunnerBuffers.sample(
    mut buffers: RunnerBuffers,
    actions: plasma.input.ActionMap<RunnerAction>,
    keyboard: plasma.input.KeyboardState,
) needs {} {
    buffers.jump.update(actions.just_pressed(keyboard, .Jump))
    buffers.slide.update(actions.just_pressed(keyboard, .Slide))
}

pub fn try_consume_jump(mut buffers: RunnerBuffers, grounded: bool) -> bool needs {} {
    grounded && buffers.jump.consume()
}
```

## Toggling 3D visibility without scaling to zero

Use `Mesh3D.with_visible(false)` when pre-allocating pooled entities and toggle `mesh.visible` in place through `SparseSet.get_mut`. `sys_build_draw_list_3d` skips hidden meshes while preserving `Transform3D.scale`.

```blood
pub fn set_entity_visible(
    mut meshes: plasma.storage.SparseSet<plasma.render_3d.Mesh3D>,
    id: plasma.entity.EntityId,
    visible: bool,
) -> bool needs {} {
    let res: Result<(), plasma.storage.StorageError> = try meshes.get_mut(id) { mut mesh =>
        mesh.visible = visible
    }
    res.is_ok()
}
```

## Damped movement and forgiving hitboxes

Combine `clamp_i32`, `damp`, and `Transform3D.with_yaw_pitch_roll` for frame-rate-independent lane movement, and `Aabb3D.expand` to shrink hazard hitboxes or pad pickups cleanly.

```blood
pub fn LaneRunner.step(mut runner: LaneRunner, lane_width: f32, dt: f32) needs {} {
    let target_x: f32 = runner.lane.to_f32() * lane_width
    let next_x: f32 = plasma.math.damp(runner.x, target_x, 12.0f32, dt)
    let lateral_vel: f32 = if dt > 0.0f32 { (next_x - runner.x) / dt } else { 0.0f32 }
    let target_roll: f32 = plasma.math.clamp_f32(-lateral_vel * 0.04f32, -0.35f32, 0.35f32)
    runner.roll = plasma.math.damp(runner.roll, target_roll, 14.0f32, dt)
    runner.x = next_x
    runner.transform.position.x = next_x
    runner.transform = runner.transform.with_yaw_pitch_roll(0.0f32, 0.0f32, runner.roll)
}

pub fn hazard_hitbox(
    center: plasma.math.Vec3,
    half_extents: plasma.math.Vec3,
    shrink: plasma.math.Vec3,
) -> plasma.math.Aabb3D needs {} {
    let visual: plasma.math.Aabb3D = plasma.math.Aabb3D.from_center_half_extents(center, half_extents)
    plasma.math.Aabb3D.expand(visual, plasma.math.Vec3.neg(shrink))
}
```
