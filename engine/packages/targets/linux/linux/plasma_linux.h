#ifndef PLASMA_LINUX_H
#define PLASMA_LINUX_H

#include <assert.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/* Native input event kinds. */
#define PLASMA_EVENT_KEY_DOWN 1u
#define PLASMA_EVENT_KEY_UP 2u
#define PLASMA_EVENT_KEY_REPEAT 3u
#define PLASMA_EVENT_MOUSE_MOVE 4u
#define PLASMA_EVENT_MOUSE_DOWN 5u
#define PLASMA_EVENT_MOUSE_UP 6u
#define PLASMA_EVENT_SCROLL_UP 7u
#define PLASMA_EVENT_SCROLL_DOWN 8u
#define PLASMA_EVENT_SCROLL_LEFT 9u
#define PLASMA_EVENT_SCROLL_RIGHT 10u
#define PLASMA_EVENT_FOCUS_GAINED 11u
#define PLASMA_EVENT_FOCUS_LOST 12u
#define PLASMA_EVENT_RESIZE 13u
#define PLASMA_EVENT_CLOSE 14u

/* Modifier bits. */
#define PLASMA_MOD_SHIFT 1u
#define PLASMA_MOD_CTRL 2u
#define PLASMA_MOD_ALT 4u
#define PLASMA_MOD_SUPER 8u

/* Canonical non-printable key codes. */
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

/* Draw-list ABI magic/version. */
#define PLASMA_DRAW_LIST_MAGIC 0x504C3247u
#define PLASMA_DRAW_LIST_VERSION 1u
#define PLASMA_DRAW_LIST_3D_MAGIC 0x504C3347u
#define PLASMA_DRAW_LIST_3D_VERSION 2u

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

static_assert(sizeof(PlasmaNativeEvent) == 24, "PlasmaNativeEvent ABI size");
static_assert(sizeof(PlasmaDrawListHeader) == 64, "PlasmaDrawListHeader ABI size");
static_assert(sizeof(PlasmaSceneUniforms) == 64, "PlasmaSceneUniforms ABI size");
static_assert(sizeof(PlasmaInstance2D) == 64, "PlasmaInstance2D ABI size");
static_assert(sizeof(PlasmaTextureUploadDesc) == 48, "PlasmaTextureUploadDesc ABI size");
static_assert(sizeof(PlasmaTexel) == 4, "PlasmaTexel ABI size");
static_assert(sizeof(PlasmaDrawList3DHeader) == 64, "PlasmaDrawList3DHeader ABI size");
static_assert(sizeof(PlasmaPunctualLight3D) == 64, "PlasmaPunctualLight3D ABI size");
static_assert(sizeof(PlasmaSceneUniforms3D) == 416, "PlasmaSceneUniforms3D ABI size");
static_assert(sizeof(PlasmaInstance3D) == 96, "PlasmaInstance3D ABI size");
static_assert(sizeof(PlasmaMeshDesc3D) == 16, "PlasmaMeshDesc3D ABI size");
static_assert(sizeof(PlasmaVertex3D) == 48, "PlasmaVertex3D ABI size");

uint64_t plasma_linux_context_create(uint32_t headless, const char *title, uint32_t width, uint32_t height);
void plasma_linux_context_destroy(uint64_t handle);
uint32_t plasma_linux_width(uint64_t handle);
uint32_t plasma_linux_height(uint64_t handle);
uint32_t plasma_linux_poll_events(uint64_t handle, PlasmaNativeEvent *out, size_t cap);
int32_t plasma_linux_set_shader_glsl(uint64_t handle, const char *vertex_source, const char *fragment_source);
int32_t plasma_linux_set_shader_3d_glsl(uint64_t handle, const char *vertex_source, const char *fragment_source);
int32_t plasma_linux_present_2d(uint64_t handle,
                                const PlasmaDrawListHeader *header,
                                const PlasmaSceneUniforms *uniforms,
                                const PlasmaInstance2D *instances, size_t instance_count,
                                const PlasmaTextureUploadDesc *uploads, size_t upload_count,
                                const PlasmaTexel *pixels, size_t pixel_count);
int32_t plasma_linux_present_3d(uint64_t handle,
                                const PlasmaDrawList3DHeader *header,
                                const PlasmaSceneUniforms3D *uniforms,
                                const PlasmaInstance3D *instances, size_t instance_count,
                                const PlasmaMeshDesc3D *mesh_descs, size_t mesh_desc_count,
                                const PlasmaVertex3D *vertices, size_t vertex_count,
                                const uint32_t *indices, size_t index_count);
int32_t plasma_linux_readback(uint64_t handle, PlasmaTexel *out, size_t count);
int32_t plasma_linux_present(uint64_t handle);
int32_t plasma_linux_vulkan_available(void);

#ifdef __cplusplus
}
#endif

#endif /* PLASMA_LINUX_H */
