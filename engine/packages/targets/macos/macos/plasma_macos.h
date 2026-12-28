#ifndef PLASMA_MACOS_H
#define PLASMA_MACOS_H

#include <stddef.h>
#include <stdint.h>

/*
 * Stable C ABI shared between the Blood plasma.target.macos package and the
 * Objective-C AppKit/Metal shim. This header intentionally includes only
 * standard C headers so it can be audited and checked without the macOS SDK.
 */

/* Native event kinds (plasma.target.native.NativeEvent). */
#define PLASMA_NATIVE_EVENT_KEY_DOWN 1u
#define PLASMA_NATIVE_EVENT_KEY_UP 2u
#define PLASMA_NATIVE_EVENT_KEY_REPEAT 3u
#define PLASMA_NATIVE_EVENT_MOUSE_MOVE 4u
#define PLASMA_NATIVE_EVENT_MOUSE_DOWN 5u
#define PLASMA_NATIVE_EVENT_MOUSE_UP 6u
#define PLASMA_NATIVE_EVENT_SCROLL_UP 7u
#define PLASMA_NATIVE_EVENT_SCROLL_DOWN 8u
#define PLASMA_NATIVE_EVENT_SCROLL_LEFT 9u
#define PLASMA_NATIVE_EVENT_SCROLL_RIGHT 10u
#define PLASMA_NATIVE_EVENT_FOCUS_GAINED 11u
#define PLASMA_NATIVE_EVENT_FOCUS_LOST 12u
#define PLASMA_NATIVE_EVENT_RESIZE 13u
#define PLASMA_NATIVE_EVENT_CLOSE 14u

/* Modifier bits in PlasmaNativeEvent.mods. */
#define PLASMA_MOD_SHIFT 1u
#define PLASMA_MOD_CTRL 2u
#define PLASMA_MOD_ALT 4u
#define PLASMA_MOD_SUPER 8u

/* Canonical non-printable key codes in PlasmaNativeEvent.code. */
#define PLASMA_KEY_ARROW_UP 0x00110001u
#define PLASMA_KEY_ARROW_DOWN 0x00110002u
#define PLASMA_KEY_ARROW_LEFT 0x00110003u
#define PLASMA_KEY_ARROW_RIGHT 0x00110004u
#define PLASMA_KEY_ENTER 0x00110005u
#define PLASMA_KEY_ESCAPE 0x00110006u
#define PLASMA_KEY_BACKSPACE 0x00110007u
#define PLASMA_KEY_TAB 0x00110008u
#define PLASMA_KEY_INSERT 0x00110009u
#define PLASMA_KEY_DELETE 0x0011000Au
#define PLASMA_KEY_HOME 0x0011000Bu
#define PLASMA_KEY_END 0x0011000Cu
#define PLASMA_KEY_PAGE_UP 0x0011000Du
#define PLASMA_KEY_PAGE_DOWN 0x0011000Eu
#define PLASMA_KEY_F1 0x00110010u
#define PLASMA_KEY_F12 0x0011001Bu

/* Canonical mouse button codes. */
#define PLASMA_MOUSE_LEFT 0u
#define PLASMA_MOUSE_MIDDLE 1u
#define PLASMA_MOUSE_RIGHT 2u

/* Draw-list ABI constants. */
#define PLASMA_DRAW_LIST_MAGIC 0x504C3247u /* "PL2G" */
#define PLASMA_DRAW_LIST_VERSION 1u
#define PLASMA_INSTANCE_KIND_RECT 0u
#define PLASMA_INSTANCE_KIND_CIRCLE 1u
#define PLASMA_INSTANCE_KIND_RING 2u
#define PLASMA_INSTANCE_KIND_SPRITE 3u

/* 3D draw-list ABI constants. */
#define PLASMA_DRAW_LIST_3D_MAGIC 0x504C3347u /* "PL3G" */
#define PLASMA_DRAW_LIST_3D_VERSION 2u
#define PLASMA_MESH_KIND_BOX 0u
#define PLASMA_MESH_KIND_SPHERE 1u
#define PLASMA_MESH_KIND_CUSTOM 2u
#define PLASMA_RENDER_FLAG_3D_MSAA_4X 1u
#define PLASMA_RENDER_FLAG_3D_BLUEPRINT_GRID 2u
#define PLASMA_RENDER_FLAG_3D_DEPTH_FOG 4u
#define PLASMA_RENDER_FLAG_3D_SPECULAR 8u
#define PLASMA_RENDER_FLAG_3D_BACKFACE_CULL 16u

/* Texture upload constants. */
#define PLASMA_TEX_FORMAT_RGBA8_UNORM 0u
#define PLASMA_TEX_FORMAT_RGBA8_SRGB 1u
#define PLASMA_TEX_FILTER_NEAREST 0u
#define PLASMA_TEX_FILTER_LINEAR 1u
#define PLASMA_TEX_WRAP_CLAMP 0u
#define PLASMA_TEX_WRAP_REPEAT 1u
#define PLASMA_TEX_WRAP_MIRROR 2u
#define PLASMA_TEX_UPLOAD_FLAG_REMOVE 1u

typedef struct PlasmaNativeEvent {
    uint32_t kind;
    uint32_t code;
    float x;
    float y;
    uint32_t mods;
    uint32_t reserved;
} PlasmaNativeEvent;

typedef struct PlasmaDrawListHeader {
    uint32_t magic;
    uint32_t version;
    uint32_t revision;
    uint32_t flags;
    uint32_t viewport_width;
    uint32_t viewport_height;
    uint32_t clear_rgba;
    uint32_t uniform_offset_bytes;
    uint32_t uniform_bytes;
    uint32_t instance_offset_bytes;
    uint32_t instance_count;
    uint32_t instance_stride_bytes;
    uint32_t culled_count;
    uint32_t total_bytes;
    uint32_t pad0;
    uint32_t pad1;
} PlasmaDrawListHeader;

typedef struct PlasmaSceneUniforms {
    float viewport_w;
    float viewport_h;
    float cam_x;
    float cam_y;
    float cam_zoom;
    float cam_cos;
    float cam_sin;
    float time_sec;
    float clear_r;
    float clear_g;
    float clear_b;
    float clear_a;
    uint32_t instance_count;
    uint32_t revision;
    uint32_t pad0;
    uint32_t pad1;
} PlasmaSceneUniforms;

typedef struct PlasmaInstance2D {
    float pos_x;
    float pos_y;
    float half_w;
    float half_h;
    float cos_rot;
    float sin_rot;
    float corner_radius;
    float stroke_width;
    float uv_x;
    float uv_y;
    float uv_w;
    float uv_h;
    uint32_t rgba;
    uint32_t kind;
    uint32_t atlas_id;
    uint32_t flags;
} PlasmaInstance2D;

typedef struct PlasmaTextureUploadDesc {
    uint32_t texture_slot;
    uint32_t generation;
    uint32_t width;
    uint32_t height;
    uint32_t format;
    uint32_t filter_mode;
    uint32_t wrap_u;
    uint32_t wrap_v;
    uint32_t data_offset_bytes;
    uint32_t data_bytes;
    uint32_t revision;
    uint32_t flags;
} PlasmaTextureUploadDesc;

typedef struct PlasmaTexel {
    uint8_t r;
    uint8_t g;
    uint8_t b;
    uint8_t a;
} PlasmaTexel;

typedef struct PlasmaDrawList3DHeader {
    uint32_t magic;
    uint32_t version;
    uint32_t revision;
    uint32_t flags;
    uint32_t viewport_width;
    uint32_t viewport_height;
    uint32_t clear_rgba;
    uint32_t uniform_offset_bytes;
    uint32_t uniform_bytes;
    uint32_t instance_offset_bytes;
    uint32_t instance_count;
    uint32_t instance_stride_bytes;
    uint32_t culled_count;
    uint32_t total_bytes;
    uint32_t section_table_offset_bytes;
    uint32_t section_count;
} PlasmaDrawList3DHeader;

typedef struct PlasmaPunctualLight3D {
    float position_x;
    float position_y;
    float position_z;
    float kind;
    float direction_x;
    float direction_y;
    float direction_z;
    float range;
    float color_r;
    float color_g;
    float color_b;
    float intensity;
    float inner_cone_cos;
    float outer_cone_cos;
    float pad0;
    float pad1;
} PlasmaPunctualLight3D;

typedef struct PlasmaSceneUniforms3D {
    float view_proj[16];
    float camera_pos_x;
    float camera_pos_y;
    float camera_pos_z;
    float camera_pad;
    float light_dir_x;
    float light_dir_y;
    float light_dir_z;
    float light_pad;
    float clear_r;
    float clear_g;
    float clear_b;
    float clear_a;
    float viewport_w;
    float viewport_h;
    float time_sec;
    uint32_t instance_count;
    float ambient_r;
    float ambient_g;
    float ambient_b;
    float ambient_intensity;
    PlasmaPunctualLight3D lights[4];
    uint32_t light_count;
    uint32_t pbr_flags;
    uint32_t pad0;
    uint32_t pad1;
} PlasmaSceneUniforms3D;

typedef struct PlasmaInstance3D {
    float model[16];
    uint32_t rgba;
    uint32_t mesh_kind;
    uint32_t material_flags;
    uint32_t mesh_id;
    uint32_t material_id;
    uint32_t pad0;
    uint32_t pad1;
    uint32_t pad2;
} PlasmaInstance3D;

typedef struct PlasmaMeshDesc3D {
    uint32_t first_vertex;
    uint32_t vertex_count;
    uint32_t first_index;
    uint32_t index_count;
} PlasmaMeshDesc3D;

typedef struct PlasmaVertex3D {
    float pos_x;
    float pos_y;
    float pos_z;
    float normal_x;
    float normal_y;
    float normal_z;
    float uv_x;
    float uv_y;
    float tangent_x;
    float tangent_y;
    float tangent_z;
    float tangent_w;
} PlasmaVertex3D;

/* ABI layout checks. */
static_assert(sizeof(PlasmaNativeEvent) == 24, "PlasmaNativeEvent must be 24 bytes");
static_assert(sizeof(PlasmaDrawListHeader) == 64, "PlasmaDrawListHeader must be 64 bytes");
static_assert(sizeof(PlasmaSceneUniforms) == 64, "PlasmaSceneUniforms must be 64 bytes");
static_assert(sizeof(PlasmaInstance2D) == 64, "PlasmaInstance2D must be 64 bytes");
static_assert(sizeof(PlasmaTextureUploadDesc) == 48, "PlasmaTextureUploadDesc must be 48 bytes");
static_assert(sizeof(PlasmaTexel) == 4, "PlasmaTexel must be 4 bytes");
static_assert(sizeof(PlasmaDrawList3DHeader) == 64, "PlasmaDrawList3DHeader must be 64 bytes");
static_assert(sizeof(PlasmaPunctualLight3D) == 64, "PlasmaPunctualLight3D must be 64 bytes");
static_assert(sizeof(PlasmaSceneUniforms3D) == 416, "PlasmaSceneUniforms3D must be 416 bytes");
static_assert(sizeof(PlasmaInstance3D) == 96, "PlasmaInstance3D must be 96 bytes");
static_assert(sizeof(PlasmaMeshDesc3D) == 16, "PlasmaMeshDesc3D must be 16 bytes");
static_assert(sizeof(PlasmaVertex3D) == 48, "PlasmaVertex3D must be 48 bytes");

static_assert(offsetof(PlasmaNativeEvent, mods) == 16, "PlasmaNativeEvent.mods offset");
static_assert(offsetof(PlasmaNativeEvent, reserved) == 20, "PlasmaNativeEvent.reserved offset");
static_assert(offsetof(PlasmaDrawListHeader, instance_count) == 40, "PlasmaDrawListHeader.instance_count offset");
static_assert(offsetof(PlasmaDrawListHeader, pad1) == 60, "PlasmaDrawListHeader.pad1 offset");
static_assert(offsetof(PlasmaSceneUniforms, instance_count) == 48, "PlasmaSceneUniforms.instance_count offset");
static_assert(offsetof(PlasmaInstance2D, rgba) == 48, "PlasmaInstance2D.rgba offset");
static_assert(offsetof(PlasmaInstance2D, kind) == 52, "PlasmaInstance2D.kind offset");
static_assert(offsetof(PlasmaInstance2D, atlas_id) == 56, "PlasmaInstance2D.atlas_id offset");
static_assert(offsetof(PlasmaInstance2D, flags) == 60, "PlasmaInstance2D.flags offset");
static_assert(offsetof(PlasmaTextureUploadDesc, flags) == 44, "PlasmaTextureUploadDesc.flags offset");
static_assert(offsetof(PlasmaDrawList3DHeader, instance_count) == 40, "PlasmaDrawList3DHeader.instance_count offset");
static_assert(offsetof(PlasmaDrawList3DHeader, instance_stride_bytes) == 44, "PlasmaDrawList3DHeader.instance_stride_bytes offset");
static_assert(offsetof(PlasmaDrawList3DHeader, section_count) == 60, "PlasmaDrawList3DHeader.section_count offset");
static_assert(offsetof(PlasmaSceneUniforms3D, camera_pos_x) == 64, "PlasmaSceneUniforms3D.camera_pos_x offset");
static_assert(offsetof(PlasmaSceneUniforms3D, light_dir_x) == 80, "PlasmaSceneUniforms3D.light_dir_x offset");
static_assert(offsetof(PlasmaSceneUniforms3D, clear_r) == 96, "PlasmaSceneUniforms3D.clear_r offset");
static_assert(offsetof(PlasmaSceneUniforms3D, viewport_w) == 112, "PlasmaSceneUniforms3D.viewport_w offset");
static_assert(offsetof(PlasmaSceneUniforms3D, instance_count) == 124, "PlasmaSceneUniforms3D.instance_count offset");
static_assert(offsetof(PlasmaInstance3D, rgba) == 64, "PlasmaInstance3D.rgba offset");
static_assert(offsetof(PlasmaInstance3D, mesh_kind) == 68, "PlasmaInstance3D.mesh_kind offset");
static_assert(offsetof(PlasmaInstance3D, material_flags) == 72, "PlasmaInstance3D.material_flags offset");
static_assert(offsetof(PlasmaInstance3D, mesh_id) == 76, "PlasmaInstance3D.mesh_id offset");
static_assert(offsetof(PlasmaInstance3D, material_id) == 80, "PlasmaInstance3D.material_id offset");
static_assert(offsetof(PlasmaSceneUniforms3D, ambient_r) == 128, "PlasmaSceneUniforms3D.ambient_r offset");
static_assert(offsetof(PlasmaSceneUniforms3D, lights) == 144, "PlasmaSceneUniforms3D.lights offset");
static_assert(offsetof(PlasmaSceneUniforms3D, light_count) == 400, "PlasmaSceneUniforms3D.light_count offset");
static_assert(offsetof(PlasmaMeshDesc3D, first_index) == 8, "PlasmaMeshDesc3D.first_index offset");
static_assert(offsetof(PlasmaVertex3D, normal_x) == 12, "PlasmaVertex3D.normal_x offset");
static_assert(offsetof(PlasmaVertex3D, uv_x) == 24, "PlasmaVertex3D.uv_x offset");
static_assert(offsetof(PlasmaVertex3D, tangent_x) == 32, "PlasmaVertex3D.tangent_x offset");

#ifdef __cplusplus
extern "C" {
#endif

/* Frameworks used by plasma_macos.m: Foundation, AppKit, Metal, QuartzCore, CoreGraphics. */

uint64_t plasma_macos_context_create(uint32_t headless, const char* title, uint32_t width, uint32_t height);
void plasma_macos_context_destroy(uint64_t handle);
uint32_t plasma_macos_width(uint64_t handle);
uint32_t plasma_macos_height(uint64_t handle);
uint32_t plasma_macos_poll_events(uint64_t handle, PlasmaNativeEvent* out, size_t cap);
int32_t plasma_macos_set_shader_msl(uint64_t handle, const char* vertex_source, const char* fragment_source);
int32_t plasma_macos_present_2d(uint64_t handle,
    const PlasmaDrawListHeader* header,
    const PlasmaSceneUniforms* uniforms,
    const PlasmaInstance2D* instances, size_t instance_count,
    const PlasmaTextureUploadDesc* uploads, size_t upload_count,
    const PlasmaTexel* pixels, size_t pixel_count);
int32_t plasma_macos_readback(uint64_t handle, PlasmaTexel* out, size_t count);
int32_t plasma_macos_present(uint64_t handle);
int32_t plasma_macos_present_3d(uint64_t handle,
    const PlasmaDrawList3DHeader* header,
    const PlasmaSceneUniforms3D* uniforms,
    const PlasmaInstance3D* instances, size_t instance_count,
    const PlasmaMeshDesc3D* mesh_descs, size_t mesh_desc_count,
    const PlasmaVertex3D* vertices, size_t vertex_count,
    const uint32_t* indices, size_t index_count);
/*
 * Installs 3D MSL vertex/fragment sources from the shader seam. Sources are
 * combined after "#include <metal_stdlib>" and "using namespace metal;".
 * Null or empty source for a stage falls back to the built-in 3D stage for
 * that stage. Built-in and custom shaders must define `plasma3d_vs` and
 * `plasma3d_fs`. Buffer bindings: vertex(0) = flat PlasmaMacVertex3D array
 * (48-byte stride, `vertex_id` indexed), vertex/fragment(1) = one
 * PlasmaMacInstance3D at [0] (80-byte stride), vertex/fragment(2) =
 * PlasmaMacScene3D (432 bytes: uint4 flags + PlasmaSceneUniforms3D).
 * `plasma3d_fs` receives `bool front_facing [[front_facing]]`; front faces are
 * counter-clockwise with `out.position = float4(clip.x, clip.y, clip.z, clip.w)`.
 * On compile failure the previous 3D pipeline stays active and a nonzero value
 * is returned.
 */
int32_t plasma_macos_set_shader_3d_msl(uint64_t handle,
    const char* vertex_source, const char* fragment_source);
int32_t plasma_macos_metal_available(void);

#ifdef __cplusplus
}
#endif

#endif /* PLASMA_MACOS_H */
