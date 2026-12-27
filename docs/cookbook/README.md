# Plasma Cookbook

Concise, test-verified examples of Plasma core primitives. Each module lives in `namespace plasma.cookbook`, runs pure (`caps: []`, `needs {}`), and is verified by `blood test`.

## Patterns

| Pattern | File | Primitives covered |
|---|---|---|
| Lane movement & spawning | [`lane_movement.blood`](lane_movement.blood) | `clamp_i32`, `damp`, `Quat.from_yaw_pitch_roll`, `Transform3D.with_yaw_pitch_roll`, `Rng.range_u32`, `Rng.chance` |
| 3D AABB collision | [`aabb_collision.blood`](aabb_collision.blood) | `Aabb3D.from_center_half_extents`, `Aabb3D.from_min_max`, `Aabb3D.intersects`, `Aabb3D.contains_point`, `Aabb3D.expand` |
| Buffered input & actions | [`buffered_input.blood`](buffered_input.blood) | `ActionMap<A>`, `InputBuffer.update`, `InputBuffer.consume`, countdown expiry |
| Visibility toggling | [`visibility_toggling.blood`](visibility_toggling.blood) | `Mesh3D.visible`, `Mesh3D.with_visible`, `SparseSet.get_mut`, `sys_build_draw_list_3d` |
| Safe despawn & pruning | [`safe_despawn.blood`](safe_despawn.blood) | `SparseSet.retain`, `SparseSet.retain_mut`, `despawn_2`, `despawn_3` |

## Running the cookbook tests

Run only the cookbook package:

```sh
blood test docs/cookbook
```

Run the full workspace verification suite:

```sh
blood test
blood check
blood lint
```
