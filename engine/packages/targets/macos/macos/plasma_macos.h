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

/* ABI layout checks. */
static_assert(sizeof(PlasmaNativeEvent) == 24, "PlasmaNativeEvent must be 24 bytes");
static_assert(sizeof(PlasmaDrawListHeader) == 64, "PlasmaDrawListHeader must be 64 bytes");
static_assert(sizeof(PlasmaSceneUniforms) == 64, "PlasmaSceneUniforms must be 64 bytes");
static_assert(sizeof(PlasmaInstance2D) == 64, "PlasmaInstance2D must be 64 bytes");
static_assert(sizeof(PlasmaTextureUploadDesc) == 48, "PlasmaTextureUploadDesc must be 48 bytes");
static_assert(sizeof(PlasmaTexel) == 4, "PlasmaTexel must be 4 bytes");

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
int32_t plasma_macos_metal_available(void);

#ifdef __cplusplus
}
#endif

#endif /* PLASMA_MACOS_H */
