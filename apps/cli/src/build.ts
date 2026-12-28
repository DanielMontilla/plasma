import * as crypto from "node:crypto"
import * as fs from "node:fs"
import * as path from "node:path"
import { Effect } from "effect"
import type { CliError } from "effect/cli"
import type { BuildResult, BuildSpec } from "./model.ts"
import { userError } from "./project.ts"

const WEB_RUNTIME_FILES = ["index.html", "index.js"] as const

export const generateWebShimPackage = (params: {
  readonly shimPackageName: string
  readonly gamePackageName: string
}): { readonly packageBlood: string; readonly mainBlood: string } => {
  const { shimPackageName, gamePackageName } = params

  const packageBlood = `Package {
    name: "${shimPackageName}"
    caps: []
    ffi: Ffi {
        symbols: ["plasma_*", "blood_alloc", "blood_free"]
    }
    deps: [
        Dep { name: "${gamePackageName}" }
        Dep { name: "plasma.app" }
        Dep { name: "plasma.platform.web" }
        Dep { name: "plasma.rhi" }
        Dep { name: "plasma.rhi.drawlist" }
    ]
}
`

  const mainBlood = `namespace ${shimPackageName}

extern service WasmAlloc {
    fn alloc(bytes: std.ffi.CSize, align: std.ffi.CSize) -> std.ffi.MutPtr<u8> = "blood_alloc"
    fn free(ptr: std.ffi.MutPtr<u8>, bytes: std.ffi.CSize) = "blood_free"
}

priv struct WasmAppHost {
    app: plasma.app.App
    state: ${gamePackageName}.GameState
    export_ptr: std.ffi.MutPtr<u8>
    export_bytes: u64
    title_ptr: std.ffi.MutPtr<u8>
    title_bytes: u64
}

priv fn ensure_export_buffer(mut host: WasmAppHost, needed: u64) needs { WasmAlloc, std.Unsafe } {
    let align: u64 = plasma.rhi.WEBGPU_ROW_ALIGN.to_u64()
    if host.export_ptr.is_null() || host.export_bytes < needed {
        if !host.export_ptr.is_null() {
            WasmAlloc.free(host.export_ptr, std.ffi.CSize.from_u64(host.export_bytes))
        }
        let alloc_bytes: u64 = if needed < 4096u64 { 4096u64 } else { needed }
        let next_ptr: std.ffi.MutPtr<u8> = WasmAlloc.alloc(
            std.ffi.CSize.from_u64(alloc_bytes),
            std.ffi.CSize.from_u64(align),
        )
        host.export_ptr = next_ptr
        host.export_bytes = if next_ptr.is_null() { 0u64 } else { alloc_bytes }
    }
}

priv fn sync_draw_list_2d(mut host: WasmAppHost) needs { WasmAlloc, std.Unsafe } {
    let needed: u64 = host.app.draw_list_2d.total_bytes()
    ensure_export_buffer(mut host, needed)
    if host.export_ptr.is_null() {
        return
    }

    let base_addr: u64 = host.export_ptr.raw()
    let header: plasma.rhi.drawlist.DrawListHeader = host.app.draw_list_2d.header()
    let hdr_ptr: std.ffi.MutPtr<plasma.rhi.drawlist.DrawListHeader> = std.ffi.MutPtr.from_raw<plasma.rhi.drawlist.DrawListHeader>(base_addr)
    hdr_ptr.write(header)

    let uniforms_addr: u64 = base_addr + header.uniform_offset_bytes.to_u64()
    let uniforms_ptr: std.ffi.MutPtr<plasma.rhi.drawlist.SceneUniforms> = std.ffi.MutPtr.from_raw<plasma.rhi.drawlist.SceneUniforms>(uniforms_addr)
    uniforms_ptr.write(host.app.draw_list_2d.uniforms())

    let inst_addr: u64 = base_addr + header.instance_offset_bytes.to_u64()
    let inst_ptr: std.ffi.MutPtr<plasma.rhi.drawlist.Instance2D> = std.ffi.MutPtr.from_raw<plasma.rhi.drawlist.Instance2D>(inst_addr)
    let instances: [plasma.rhi.drawlist.Instance2D] = host.app.draw_list_2d.instances_view()
    for i in 0..instances.len() {
        inst_ptr.write_at(i, instances[i])
    }
}

priv fn sync_draw_list_3d(mut host: WasmAppHost) needs { WasmAlloc, std.Unsafe } {
    let needed: u64 = host.app.draw_list_3d.total_bytes()
    ensure_export_buffer(mut host, needed)
    if host.export_ptr.is_null() {
        return
    }

    let base_addr: u64 = host.export_ptr.raw()
    let header: plasma.rhi.drawlist.DrawList3DHeader = host.app.draw_list_3d.header()
    let hdr_ptr: std.ffi.MutPtr<plasma.rhi.drawlist.DrawList3DHeader> = std.ffi.MutPtr.from_raw<plasma.rhi.drawlist.DrawList3DHeader>(base_addr)
    hdr_ptr.write(header)

    let uniforms_addr: u64 = base_addr + header.uniform_offset_bytes.to_u64()
    let u_f32: std.ffi.MutPtr<f32> = std.ffi.MutPtr.from_raw<f32>(uniforms_addr)
    let u_u32: std.ffi.MutPtr<u32> = std.ffi.MutPtr.from_raw<u32>(uniforms_addr)
    let u: view plasma.rhi.drawlist.SceneUniforms3D = host.app.draw_list_3d.uniforms()
    for i in 0..16u64 {
        u_f32.write_at(i, u.view_proj[i])
    }
    u_f32.write_at(16u64, u.camera_pos_x)
    u_f32.write_at(17u64, u.camera_pos_y)
    u_f32.write_at(18u64, u.camera_pos_z)
    u_f32.write_at(19u64, u.camera_pad)
    u_f32.write_at(20u64, u.light_dir_x)
    u_f32.write_at(21u64, u.light_dir_y)
    u_f32.write_at(22u64, u.light_dir_z)
    u_f32.write_at(23u64, u.light_pad)
    u_f32.write_at(24u64, u.clear_r)
    u_f32.write_at(25u64, u.clear_g)
    u_f32.write_at(26u64, u.clear_b)
    u_f32.write_at(27u64, u.clear_a)
    u_f32.write_at(28u64, u.viewport_w)
    u_f32.write_at(29u64, u.viewport_h)
    u_f32.write_at(30u64, u.time_sec)
    u_u32.write_at(31u64, u.instance_count)

    let inst_base: u64 = base_addr + header.instance_offset_bytes.to_u64()
    let inst_stride: u64 = header.instance_stride_bytes.to_u64()
    let instances: [plasma.rhi.drawlist.Instance3D] = host.app.draw_list_3d.instances_view()
    for i in 0..instances.len() {
        let row_addr: u64 = inst_base + i * inst_stride
        let row_f32: std.ffi.MutPtr<f32> = std.ffi.MutPtr.from_raw<f32>(row_addr)
        let row_u32: std.ffi.MutPtr<u32> = std.ffi.MutPtr.from_raw<u32>(row_addr)
        for m in 0..16u64 {
            row_f32.write_at(m, instances[i].model[m])
        }
        row_u32.write_at(16u64, instances[i].rgba)
        row_u32.write_at(17u64, instances[i].mesh_kind)
        row_u32.write_at(18u64, instances[i].material_flags)
        row_u32.write_at(19u64, instances[i].mesh_id)
    }

    let sections: [plasma.rhi.drawlist.DrawListSectionDesc] = host.app.draw_list_3d.sections_view()
    if header.section_count > 0u32 && header.section_table_offset_bytes > 0u32 {
        let sec_ptr: std.ffi.MutPtr<plasma.rhi.drawlist.DrawListSectionDesc> = std.ffi.MutPtr.from_raw<plasma.rhi.drawlist.DrawListSectionDesc>(
            base_addr + header.section_table_offset_bytes.to_u64(),
        )
        for s in 0..sections.len() {
            sec_ptr.write_at(s, sections[s])
            let sec: plasma.rhi.drawlist.DrawListSectionDesc = sections[s]
            let sec_addr: u64 = base_addr + sec.offset_bytes.to_u64()
            if sec.kind == plasma.rhi.drawlist.SECTION_KIND_MESH_DESCS_3D {
                let descs: [plasma.rhi.drawlist.MeshDesc3D] = host.app.mesh_registry.descs_view()
                let dst: std.ffi.MutPtr<plasma.rhi.drawlist.MeshDesc3D> = std.ffi.MutPtr.from_raw<plasma.rhi.drawlist.MeshDesc3D>(sec_addr)
                for di in 0..descs.len() {
                    dst.write_at(di, descs[di])
                }
            } else if sec.kind == plasma.rhi.drawlist.SECTION_KIND_VERTICES_3D {
                let verts: [plasma.rhi.drawlist.Vertex3D] = host.app.mesh_registry.vertices_view()
                let dst: std.ffi.MutPtr<plasma.rhi.drawlist.Vertex3D> = std.ffi.MutPtr.from_raw<plasma.rhi.drawlist.Vertex3D>(sec_addr)
                for vi in 0..verts.len() {
                    dst.write_at(vi, verts[vi])
                }
            } else if sec.kind == plasma.rhi.drawlist.SECTION_KIND_INDICES_3D {
                let idxs: [u32] = host.app.mesh_registry.indices_view()
                let dst: std.ffi.MutPtr<u32> = std.ffi.MutPtr.from_raw<u32>(sec_addr)
                for ii in 0..idxs.len() {
                    dst.write_at(ii, idxs[ii])
                }
            } else if sec.kind == plasma.rhi.drawlist.SECTION_KIND_POST_FX_3D {
                let passes: [plasma.rhi.drawlist.PostFxPass] = host.app.draw_list_3d.post_fx_view()
                let dst: std.ffi.MutPtr<plasma.rhi.drawlist.PostFxPass> = std.ffi.MutPtr.from_raw<plasma.rhi.drawlist.PostFxPass>(sec_addr)
                for pi in 0..passes.len() {
                    dst.write_at(pi, passes[pi])
                }
            }
        }
    }
}

priv fn sync_draw_list(mut host: WasmAppHost) needs { WasmAlloc, std.Unsafe } {
    match host.app.active_draw_mode {
        .Mode2D => sync_draw_list_2d(mut host),
        .Mode3D => sync_draw_list_3d(mut host),
    }
}

priv fn sync_title_buffer(mut host: WasmAppHost) needs { WasmAlloc, std.Unsafe } {
    let title: str = host.app.config.title
    let len: u64 = title.len()
    if len == 0u64 {
        return
    }
    if host.title_ptr.is_null() || host.title_bytes < len {
        if !host.title_ptr.is_null() {
            WasmAlloc.free(host.title_ptr, std.ffi.CSize.from_u64(host.title_bytes))
        }
        let next_ptr: std.ffi.MutPtr<u8> = WasmAlloc.alloc(
            std.ffi.CSize.from_u64(len),
            std.ffi.CSize.from_u64(1u64),
        )
        host.title_ptr = next_ptr
        host.title_bytes = if next_ptr.is_null() { 0u64 } else { len }
    }
    if host.title_ptr.is_null() {
        return
    }
    for i in 0..len {
        host.title_ptr.write_at(i, title.byte(i))
    }
}

@export("plasma_init")
pub fn plasma_init(width_px: u32, height_px: u32) -> u64 {
    provide { WasmAlloc, std.Unsafe } {
        let (app, state): (plasma.app.App, ${gamePackageName}.GameState) = ${gamePackageName}.init()
        if width_px > 0u32 && height_px > 0u32 {
            app.resize(width_px, height_px)
        }
        let _ = (try app.render_frame(.Web, .WebGpu)).ok()
        let host: WasmAppHost = WasmAppHost {
            app: move app,
            state: move state,
            export_ptr: std.ffi.MutPtr.null<u8>(),
            export_bytes: 0u64,
            title_ptr: std.ffi.MutPtr.null<u8>(),
            title_bytes: 0u64,
        }
        sync_draw_list(mut host)
        sync_title_buffer(mut host)
        std.hot.box_new(move host)
    }
}

@export("plasma_resize")
pub fn plasma_resize(handle: u64, width_px: u32, height_px: u32) -> u32 {
    provide { WasmAlloc, std.Unsafe } {
        std.hot.with_box_mut<WasmAppHost, u32>(handle) { mut host =>
            host.app.resize(width_px, height_px)
            let _ = (try host.app.render_frame(.Web, .WebGpu)).ok()
            sync_draw_list(mut host)
            1u32
        }
    }
}

@export("plasma_push_key")
pub fn plasma_push_key(handle: u64, key_code: u32, phase: u32, mods: u32) -> u32 {
    std.hot.with_box_mut<WasmAppHost, u32>(handle) { mut host =>
        if plasma.platform.web.translate_key_event(key_code, phase, mods) is .Some(ev) {
            host.app.ingest_key(ev)
            1u32
        } else {
            0u32
        }
    }
}

@export("plasma_push_focus")
pub fn plasma_push_focus(handle: u64, gained: u32) -> u32 {
    std.hot.with_box_mut<WasmAppHost, u32>(handle) { mut host =>
        host.app.ingest_focus(plasma.platform.web.translate_focus_event(gained != 0u32))
        1u32
    }
}

@export("plasma_step")
pub fn plasma_step(handle: u64, now_ns: u64) -> u32 {
    provide { WasmAlloc, std.Unsafe } {
        std.hot.with_box_mut<WasmAppHost, u32>(handle) { mut host =>
            let ticks: u64 = host.app.advance_clock(now_ns)
            let dt: f32 = host.app.fixed_dt()
            for _ in 0..ticks {
                ${gamePackageName}.update(mut host.app, mut host.state, dt)
                host.app.end_tick()
            }
            if ticks > 0u64 || host.app.is_dirty() {
                let _ = (try host.app.render_frame(.Web, .WebGpu)).ok()
                sync_draw_list(mut host)
                1u32
            } else {
                0u32
            }
        }
    }
}

@export("plasma_draw_list_ptr")
pub fn plasma_draw_list_ptr(handle: u64) -> u32 {
    std.hot.with_box<WasmAppHost, u32>(handle) { host =>
        host.export_ptr.raw().to_u32()
    }
}

@export("plasma_set_render_flags")
pub fn plasma_set_render_flags(handle: u64, flags: u32) -> u32 {
    provide { WasmAlloc, std.Unsafe } {
        std.hot.with_box_mut<WasmAppHost, u32>(handle) { mut host =>
            host.app.set_render_flags_3d(flags)
            let _ = (try host.app.render_frame(.Web, .WebGpu)).ok()
            sync_draw_list(mut host)
            1u32
        }
    }
}

@export("plasma_render_flags")
pub fn plasma_render_flags(handle: u64) -> u32 {
    std.hot.with_box<WasmAppHost, u32>(handle) { host =>
        host.app.config.render_settings_3d.to_flags()
    }
}

@export("plasma_set_exposure_milli")
pub fn plasma_set_exposure_milli(handle: u64, exposure_milli: u32) -> u32 {
    provide { WasmAlloc, std.Unsafe } {
        std.hot.with_box_mut<WasmAppHost, u32>(handle) { mut host =>
            host.app.set_exposure_3d(exposure_milli.to_f32() / 1000.0f32)
            let _ = (try host.app.render_frame(.Web, .WebGpu)).ok()
            sync_draw_list(mut host)
            1u32
        }
    }
}

@export("plasma_exposure_milli")
pub fn plasma_exposure_milli(handle: u64) -> u32 {
    std.hot.with_box<WasmAppHost, u32>(handle) { host =>
        (host.app.config.render_settings_3d.exposure * 1000.0f32).to_u32()
    }
}

@export("plasma_set_post_fx_preset")
pub fn plasma_set_post_fx_preset(handle: u64, preset_code: u32) -> u32 {
    provide { WasmAlloc, std.Unsafe } {
        std.hot.with_box_mut<WasmAppHost, u32>(handle) { mut host =>
            host.app.set_post_fx_preset(plasma.rhi.drawlist.PostFxPreset.from_code(preset_code))
            let _ = (try host.app.render_frame(.Web, .WebGpu)).ok()
            sync_draw_list(mut host)
            1u32
        }
    }
}

@export("plasma_post_fx_preset")
pub fn plasma_post_fx_preset(handle: u64) -> u32 {
    std.hot.with_box<WasmAppHost, u32>(handle) { host =>
        host.app.post_fx_preset().code()
    }
}

@export("plasma_floor_y_milli")
pub fn plasma_floor_y_milli(handle: u64) -> i32 {
    std.hot.with_box<WasmAppHost, i32>(handle) { host =>
        (host.app.config.floor_y * 1000.0f32).to_i32()
    }
}

@export("plasma_title_ptr")
pub fn plasma_title_ptr(handle: u64) -> u32 {
    std.hot.with_box<WasmAppHost, u32>(handle) { host =>
        host.title_ptr.raw().to_u32()
    }
}

@export("plasma_title_len")
pub fn plasma_title_len(handle: u64) -> u32 {
    std.hot.with_box<WasmAppHost, u32>(handle) { host =>
        if host.title_ptr.is_null() {
            0u32
        } else {
            host.app.config.title.len().to_u32()
        }
    }
}

@export("plasma_destroy")
pub fn plasma_destroy(handle: u64) {
    provide { WasmAlloc } {
        let host: WasmAppHost = std.hot.box_into_inner<WasmAppHost>(handle)
        if !host.export_ptr.is_null() {
            WasmAlloc.free(host.export_ptr, std.ffi.CSize.from_u64(host.export_bytes))
        }
        if !host.title_ptr.is_null() {
            WasmAlloc.free(host.title_ptr, std.ffi.CSize.from_u64(host.title_bytes))
        }
    }
}
`

  return { packageBlood, mainBlood }
}

const sanitizeIdentifier = (raw: string): string => {
  const cleaned = raw.replace(/[^a-zA-Z0-9_]/g, "_").toLowerCase()
  return cleaned.length > 0 && /^[a-z]/.test(cleaned)
    ? cleaned
    : `g_${cleaned}`
}

export const buildGame = (
  spec: BuildSpec,
): Effect.Effect<BuildResult, CliError.UserError> =>
  Effect.gen(function* () {
    switch (spec.target) {
      case "web": {
        const startedAt = performance.now()
        const resolvedOutDir = path.resolve(spec.outDir)
        const wasmPath = path.join(resolvedOutDir, spec.project.wasmFilename)
        const nonce = crypto.randomBytes(4).toString("hex")
        const safeSlug = sanitizeIdentifier(spec.project.slug)
        const shimDirName = `${safeSlug}_web_${process.pid}_${nonce}`
        const shimRelDir = `.plasma/shims/${shimDirName}`
        const shimAbsDir = path.join(
          spec.project.workspaceRoot,
          ".plasma",
          "shims",
          shimDirName,
        )
        const shimPackageName = `plasma.shim.${shimDirName}`
        const webRuntimeDir = path.join(
          spec.project.workspaceRoot,
          "engine",
          "packages",
          "targets",
          "web",
        )

        const buildAndPackage = Effect.gen(function* () {
          yield* Effect.try({
            try: () => {
              fs.mkdirSync(resolvedOutDir, { recursive: true })
              fs.mkdirSync(shimAbsDir, { recursive: true })
              const { packageBlood, mainBlood } = generateWebShimPackage({
                shimPackageName,
                gamePackageName: spec.project.packageName,
              })
              fs.writeFileSync(
                path.join(shimAbsDir, "package.blood"),
                packageBlood,
                "utf8",
              )
              fs.writeFileSync(
                path.join(shimAbsDir, "main.blood"),
                mainBlood,
                "utf8",
              )
            },
            catch: (cause) =>
              userError(
                `Failed to prepare web shim or output directory: ${cause instanceof Error ? cause.message : String(cause)}`,
              ),
          })

          const args: Array<string> = [
            "build",
            shimRelDir,
            "--target",
            "wasm32-unknown-unknown",
            "--emit",
            "cdylib",
          ]
          if (spec.mode === "release") {
            args.push("--release")
          }
          args.push("-o", wasmPath)

          const exitCode = yield* Effect.tryPromise({
            try: async () => {
              const proc = Bun.spawn(["blood", ...args], {
                cwd: spec.project.workspaceRoot,
                stdin: "inherit",
                stdout: "inherit",
                stderr: "inherit",
                env: { ...process.env, NIX_HARDENING_ENABLE: "" },
              })
              return await proc.exited
            },
            catch: (cause) =>
              userError(
                `Failed to spawn blood build: ${cause instanceof Error ? cause.message : String(cause)}`,
              ),
          })

          if (exitCode !== 0) {
            return yield* Effect.fail(
              userError(
                `\`blood ${args.join(" ")}\` exited with code ${exitCode}.`,
              ),
            )
          }

          const copiedAssets = yield* Effect.try({
            try: () => {
              const copied: Array<string> = []
              for (const filename of WEB_RUNTIME_FILES) {
                const srcPath = path.join(webRuntimeDir, filename)
                if (!fs.existsSync(srcPath)) {
                  throw new Error(`Missing canonical web runtime file: ${srcPath}`)
                }
                fs.copyFileSync(srcPath, path.join(resolvedOutDir, filename))
                copied.push(filename)
              }
              return copied
            },
            catch: (cause) =>
              userError(
                `Failed to copy canonical web runtime into ${resolvedOutDir}: ${cause instanceof Error ? cause.message : String(cause)}`,
              ),
          })

          const durationMs = Math.max(
            0,
            Math.round(performance.now() - startedAt),
          )
          return {
            outDir: resolvedOutDir,
            wasmPath,
            copiedAssets,
            durationMs,
          } satisfies BuildResult
        })

        return yield* buildAndPackage.pipe(
          Effect.ensuring(
            Effect.sync(() => {
              fs.rmSync(shimAbsDir, { recursive: true, force: true })
            }),
          ),
        )
      }
      default: {
        const _exhaustive: never = spec.target
        return _exhaustive
      }
    }
  })
