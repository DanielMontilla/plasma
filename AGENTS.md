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

The root [workspace.blood](workspace.blood) declares segregated library packages under `engine/packages/**`, runnable example binaries under `engine/examples/*`, standalone games under `games/*`, and cookbook tests under `docs/cookbook`. Tooling and web apps live under `apps/*` (`apps/cli`, `apps/mcp`, `apps/website`).

| Path | Namespace | Responsibility | Allowed Internal Dependencies |
|---|---|---|---|
| `engine/packages/math` | `plasma.math` | Pure 2D/3D vector, matrix, quaternion, AABB, plane/frustum culling, RNG, and transform primitives (`Vec2`, `Transform2D`, `Vec3`, `Mat4`, `Quat`, `Transform3D`, `Aabb3D`, `Plane`, `Frustum`, `Rng`; `caps: []`) | None |
| `engine/packages/core/entity` | `plasma.entity` | Generational `EntityId`, `EntityError`, and free-list `EntityAllocator` (`caps: []`) | None |
| `engine/packages/core/storage` | `plasma.storage` | Typed sparse-set component columns (`SparseSet<T>`, `retain`, `retain_mut`, `delete_all`; `caps: []`) | `plasma.entity` |
| `engine/packages/core/command` | `plasma.command` | Deterministic deferred command queues (`caps: []`) | `plasma.entity` |
| `engine/packages/core/event` | `plasma.event` | Pure double-buffered typed event queues (`EventQueue<T>`, `EventCursor`; `caps: []`) | None |
| `engine/packages/core/schedule` | `plasma.schedule` | Explicit pipeline phases and deterministic system scheduling (`caps: []`) | `plasma.entity`, `plasma.command` |
| `engine/packages/core/simulation` | `plasma.simulation` | Top-level simulation harness composing all ECS layers (`despawn_1..4`; `caps: []`) | `plasma.entity`, `plasma.storage`, `plasma.command`, `plasma.schedule` |
| `engine/packages/platform/input` | `plasma.input` | Pure keyboard & mouse input state (`KeyCode`, `KeyboardEvent`, `MouseEvent`, `FocusEvent`, `KeyboardState` & `MouseState`, `DirectionalDas`, `HoldRepeat`, `ActionMap`, `InputBuffer`; `caps: []`) | None |
| `engine/packages/platform/web` | `plasma.platform.web` | Pure numeric browser input translator (`KEY_*`, `MOUSE_*`, `MOD_*`, `translate_key_event`, `translate_mouse_event`, `translate_focus_event`; `caps: []`, zero FFI) | `plasma.input` |
| `engine/packages/rhi/core` | `plasma.rhi` | Pure GPU alignment helpers (`WEBGPU_ROW_ALIGN`, `WEBGPU_COPY_ALIGN`, `align_up_*`) and color packing (`pack_rgba`, `unpack_rgba_f32`; `caps: []`) | None |
| `engine/packages/rhi/drawlist` | `plasma.rhi.drawlist` | Pure `@repr(C)` backend-neutral 2D/3D draw-list ABI with `@derive(abi.C, abi.Wgsl)` layout checks (`DrawListHeader`, `SceneUniforms`, `Instance2D`, `DrawListSection`, `TextureUploadDesc`, `ShaderMaterialBinding`, `DRAW_LIST_*`, `INSTANCE_KIND_*`, `INSTANCE_2D_FLAG_*`, `TEX_*`, `DrawList3DHeader`, `SceneUniforms3D` v2 with ambient + 4 `PunctualLight3D`, `Instance3D` with `material_id`, `PbrMaterial3D`, `DrawListSectionDesc`, `MeshDesc3D`, `Vertex3D`, `PostFxPass`, `PostFxPreset`, `DRAW_LIST_3D_*`, `MESH_KIND_*`, `SECTION_KIND_*`, `SECTION_KIND_PBR_MATERIALS_3D`, `SECTION_KIND_TEXTURE_UPLOADS_3D`, `SHADER_MATERIAL_BINDING_BYTES`, `MATERIAL_FLAG_3D_*`, `LIGHT_KIND_3D_*`, `POST_FX_*`; `caps: []`, zero FFI) | `plasma.rhi` (plus `abi` from `.Blood`) |
| `engine/packages/rhi/texture` | `plasma.rhi.texture` | Pure generational texture registry, image decoder, sRGB helpers, and filter/wrap software sampler (`TextureId`, `TextureFilter`, `TextureWrap`, `TextureColorSpace`, `TextureSampler`, `Texel`, `TextureMeta`, `TextureRegistry`, `srgb_u8_to_linear`, `linear_to_srgb_u8`; `caps: []`, zero FFI) | `plasma.rhi`, `plasma.rhi.drawlist` (plus `image` from `.Blood`) |
| `engine/packages/rhi/canvas2d` | `plasma.rhi.canvas2d` | Pure `@repr(C)` 2D canvas quad surface export ABI (`CanvasHeader`, `CanvasQuad`, `WebCanvasSurface`; `caps: []`, zero FFI) | `plasma.rhi` |
| `engine/packages/rhi/software` | `plasma.rhi.software` | Pure deterministic 2D/3D software rasterizer, CPU custom shader material layers, PBR metallic-roughness/GGX shading with five glTF maps and up to 4 punctual lights, CPU post-processing passes, and golden-frame test helpers (`Rgba8`, `BlendMode`, `SampleFilter`, `AtlasBinding`, `Framebuffer`, `SpriteAtlas`, `MaterialLayer`, `rasterize_2d`, `rasterize_2d_with_atlas`, `rasterize_2d_with_atlases`, `rasterize_2d_with_textures` including `INSTANCE_KIND_LINE` round-cap SDF rendering, `rasterize_2d_with_materials`, `rasterize_3d`, `rasterize_3d_with_meshes`, `rasterize_3d_with_materials`, `rasterize_3d_with_meshes_and_materials`, `rasterize_3d_with_scene`, `rasterize_3d_frame_with_scene`, `rasterize_3d_with_post_fx`, `rasterize_3d_with_meshes_and_post_fx`, `apply_post_fx_chain`, `GoldenExpectation`, `GoldenResult`, `verify_golden`, `encode_golden_png`; `caps: []`, zero FFI) | `plasma.math`, `plasma.rhi`, `plasma.rhi.drawlist`, `plasma.rhi.texture`, `plasma.render_shaders` (plus `image` from `.Blood`) |
| `engine/packages/renderer/2d` | `plasma.render_2d` | Pure 2D ECS render components and systems with line/polyline/Bézier/spline/debug-draw primitives and optional custom shader material slots on `Quad`/`Sprite` (`Quad`, `Sprite`, `Line2D`, `Polyline2D`, `Bezier2D`, `Spline2D`, `DebugDraw2D`, `Camera2D`, `DrawList2D`, `sys_collect_quads`, `sys_collect_sprites`, `sys_collect_lines`, `sys_collect_polylines`, `sys_collect_beziers`, `sys_collect_splines`, `sys_collect_debug_draw`, `sys_build_draw_list`, `sys_build_draw_list_with_textures`; `caps: []`, zero FFI) | `plasma.entity`, `plasma.storage`, `plasma.math`, `plasma.rhi`, `plasma.rhi.drawlist`, `plasma.rhi.texture`, `plasma.render_shaders` |
| `engine/packages/renderer/shaders` | `plasma.render_shaders` | Pure generational custom WGSL shader pipeline: `ShaderId` registry (`ShaderRegistry`, `ShaderError`, `PackedUniforms`) over Blood's `shader` package, schema param/uniform packing, CPU reference rendering, native WGSL/MSL source exposure, and deterministic snapshot-tested transpilation (`ShaderTarget`, `TranspiledShader`, `transpile_msl`) to MSL, GLSL 450, HLSL 5.0, and GLSL ES 3.00; `caps: []`, zero FFI | `plasma.rhi.drawlist` (plus `shader` from `.Blood`) |
| `engine/packages/renderer/text` | `plasma.render_text` | Pure embedded 8x8 bitmap font, TrueType (`glyf`) and OpenType CFF (`CFF `) glyph atlas builders, text layout (alignment, wrapping, GPOS/`kern` kerning, GSUB ligatures, basic bidi), and `Text2D` ECS component + `sys_collect_text` (`FontAtlas`, `FontRegistry`, `FontId`, `TextAlign`, `TextDirection`, `TextLayoutOptions`, `TextLayout`, `Text2D`, `build_bitmap_font_atlas`, `build_font_atlas`, `layout_text`, `sys_collect_text`; `caps: []`, zero FFI) | `plasma.entity`, `plasma.storage`, `plasma.math`, `plasma.rhi`, `plasma.rhi.drawlist`, `plasma.render_2d` |
| `engine/packages/renderer/3d` | `plasma.render_3d` | Pure 3D ECS render components, custom mesh registry, OBJ/GLB model loaders (including GLB embedded PBR texture decoding), tangent/bounds helpers, PBR materials/lights, custom shader material slot on `Material3D`, post-FX chain configuration, frustum-culled draw-list systems, and pure input-driven camera controllers (`Mesh3D`, `PbrMaterial`, `Material3D`, `Light3D`, `AmbientLight`, `MeshId`, `MeshData`, `MeshRegistry`, `Model3D`, `ModelPart`, `parse_obj`, `parse_glb`, `parse_glb_with_textures`, `generate_tangents`, `Camera3D`, `PitchOptions`, `CameraController`, `DrawList3D`, `sys_build_draw_list_3d`, `sys_build_draw_list_3d_with_registry`, `sys_build_draw_list_3d_with_lighting_and_textures`, `sys_update_camera_controllers`; `caps: []`, zero FFI) | `plasma.entity`, `plasma.storage`, `plasma.math`, `plasma.input`, `plasma.rhi`, `plasma.rhi.drawlist`, `plasma.rhi.texture`, `plasma.render_shaders` |
| `engine/packages/app` | `plasma.app` | Target-agnostic pure application harness composing ECS columns, unified 2D/3D `Camera`, 2D line/polyline/Bézier/spline columns, immediate-mode `DebugDraw2D`, input, fixed-step clock, textures, 3D lights/ambient light, post-FX preset wiring, and draw-list builders (`App`, `AppConfig`, `Camera`, `sys_update_app_cameras`; `caps: []`, zero FFI) | `plasma.entity`, `plasma.storage`, `plasma.math`, `plasma.schedule`, `plasma.input`, `plasma.rhi`, `plasma.rhi.drawlist`, `plasma.rhi.texture`, `plasma.render_2d`, `plasma.render_3d` |
| `engine/packages/targets/tui` | `plasma.render.tui` | Terminal TUI presenter and input adapter (`InputEvent`, `translate_terminal_event`, and thin effectful `TuiPresenter` over Blood's `tui`; `caps: [.Env]`, `ffi: Ffi {}`) | `plasma.input` (plus `tui`, `terminal`, and `ui.tokens` from `.Blood`) |
| `engine/packages/targets/native` | `plasma.target.native` | Pure native event ABI, canonical input translation into `plasma.input`, and 2D/3D draw-list ABI validation (`NativeEvent`, `TargetInputEvent`, `translate_event`, `validate_draw_list_2d_abi`, `validate_draw_list_3d_abi`, `validate_draw_list_3d_sections`; `caps: []`, zero FFI) | `plasma.input`, `plasma.rhi.drawlist` (plus `abi` from `.Blood`) |
| `engine/packages/targets/linux` | `plasma.target.linux` | Native Linux X11 windowing and Vulkan 2D/3D draw-list presenter with a shaderc GLSL 450 seam (`LinuxPresenter`, `is_vulkan_available`; `caps: []`, `ffi: Ffi { symbols: ["plasma_linux_*"] }`, runtime-loaded Vulkan/X11/shaderc) | `plasma.target.native`, `plasma.rhi.drawlist`, `plasma.rhi.texture` |
| `engine/packages/targets/macos` | `plasma.target.macos` | Native macOS AppKit windowing and Metal 2D/3D draw-list presenter with an MSL seam (`MacosPresenter`, `is_metal_available`; `caps: []`, `ffi: Ffi { symbols: ["plasma_macos_*"] }`) | `plasma.target.native`, `plasma.rhi.drawlist`, `plasma.rhi.texture` |
| `engine/examples/*` (e.g., `engine/examples/tetris_core`, `engine/examples/tetris_tui`, `engine/examples/tetris_web`, `engine/examples/pong_web`, `engine/examples/render_2d_web`, `engine/examples/lines_showcase`, `engine/examples/custom_shader_web`, `engine/examples/dino_run_webgpu`, `engine/examples/model_3d_web`, `engine/examples/pbr_showcase`, `engine/examples/paddle_3d_webgpu`, `engine/examples/native_2d`, `engine/examples/native_3d`, `engine/examples/text_showcase`, `engine/examples/web_server`) | `examples.*` | Shared pure example simulations (`examples.tetris_core`, `caps: []`), runnable target frontends (`examples.tetris_tui` with `caps: [.Env, .Stdio]`, `examples.native_2d` and `examples.native_3d` with `caps: [.Env, .Stdio]` presenting ECS 2D/3D draw lists via Vulkan on Linux or Metal on macOS, `examples.text_showcase` with `caps: [.Env, .Fs, .Stdio]`, `examples.pong_web`, `examples.tetris_web`, `examples.render_2d_web` (lines/polylines/Bézier/spline and debug-draw showcase), `examples.lines_showcase` (focused lines/curves/debug-draw browser showcase), `examples.custom_shader_web` (native WGSL custom shader + CPU golden parity), `examples.dino_run_webgpu`, `examples.model_3d_web` PBR GLB showcase, `examples.pbr_showcase` four-light PBR example, and `examples.paddle_3d_webgpu` WASM32 cdylibs with `caps: []` and zero WASM imports + HTML/JS WebGPU/Canvas 2D hosts, including post-processing preset controls in `paddle_3d_webgpu`), and the native Blood `http` dev server (`examples.web_server`) hosting engine web examples locally | `plasma.*` (and `http` if needed) |
| `games/*` (e.g., `games/runner_3d`) | `games.*` | Standalone games built on Plasma and run via `plsm` from inside each game directory | `plasma.*` |
| `apps/*` (`apps/cli`, `apps/mcp`, `apps/website`) | `@plasma/*` | Developer CLI (`plsm`), MCP placeholder (`apps/mcp`), and static Astro website (`apps/website`) | Workspace JS/TS |

### Allowed Dependency DAG

```text
plasma.rhi                 (no deps)
  ├─▶ plasma.rhi.canvas2d
  └─▶ plasma.rhi.drawlist
        ├─▶ plasma.rhi.texture             (plus image from .Blood)
        └─▶ plasma.render_shaders          (plus shader from .Blood)

plasma.entity              (no deps)
  ├─▶ plasma.storage
  └─▶ plasma.command ──▶ plasma.schedule ──▶ plasma.simulation

plasma.render_shaders + plasma.rhi.texture + plasma.rhi.drawlist + plasma.math
  └─▶ plasma.rhi.software                  (plus image from .Blood)

plasma.entity + plasma.storage + plasma.math + plasma.rhi + plasma.rhi.drawlist
  + plasma.rhi.texture + plasma.render_shaders
  └─▶ plasma.render_2d ──▶ plasma.render_text

plasma.entity + plasma.storage + plasma.math + plasma.input + plasma.rhi
  + plasma.rhi.drawlist + plasma.rhi.texture + plasma.render_shaders
  └─▶ plasma.render_3d

plasma.entity + plasma.storage + plasma.math + plasma.schedule + plasma.input
  + plasma.rhi + plasma.rhi.drawlist + plasma.rhi.texture + plasma.render_2d + plasma.render_3d
  └─▶ plasma.app

plasma.input               (no deps)
  ├─▶ plasma.platform.web
  ├─▶ plasma.render_3d
  └─▶ plasma.render.tui                    (plus tui, terminal, ui.tokens from .Blood)

plasma.input + plasma.rhi.drawlist
  └─▶ plasma.target.native

plasma.target.native + plasma.rhi.drawlist + plasma.rhi.texture
  ├─▶ plasma.target.linux
  └─▶ plasma.target.macos

plasma.app / plasma.simulation / engine/examples/* / games/* consume the packages above.
```

- Edges are strictly acyclic and enforced in each package's `package.blood` `deps` list.
- Future platform/RHI/renderer/target slots follow the same hierarchy without empty placeholder packages (`platform/{linux,macos,windows}`, `rhi/{vulkan,metal,d3d12}`, `targets/{web,linux,macos,windows}`).
- All library packages except `engine/packages/targets/{tui,linux,macos}` remain pure (`caps: []`, zero FFI). `engine/packages/targets/tui` declares `caps: [.Env]` and `ffi: Ffi {}` strictly for Blood's `tui` terminal backend while keeping `translate_terminal_event` pure (`needs {}`). `engine/packages/targets/{linux,macos}` declare `caps: []` with minimal audited `ffi` (`plasma_linux_*` Vulkan/X11/shaderc C shim, `plasma_macos_*` AppKit/Metal shim) while `plasma.target.native` keeps event ABI, input translation, and draw-list validation pure.
- Runnable targets under `engine/examples/*` declare only the explicit host capabilities they require (`engine/examples/tetris_tui`: `caps: [.Env, .Stdio]`; `engine/examples/tetris_web`: `caps: []` with zero WASM imports), while keeping shared simulation systems pure (`engine/examples/tetris_core`, `caps: []`, `needs {}`).
- Test-only verification dependencies (such as `verify` from `.Blood`) belong strictly in `test_deps`, never in `deps`.
