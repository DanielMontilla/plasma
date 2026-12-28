/*
 * plasma_linux.c - native Linux presenter for the Plasma 2D draw-list ABI.
 *
 * Runtime-loads libvulkan.so.1, libX11.so.6 and shaderc with dlopen; no system
 * headers are required. Rendering goes to an offscreen RGBA8 Vulkan target and
 * matches the plasma.rhi.software raster_2d semantics. Windowed contexts
 * present the last rendered frame with XPutImage (32-bit ZPIXMAP BGRX).
 *
 * Shader seam layout (GLSL 450):
 *   set 0 binding 0: combined image sampler (current texture slot)
 *   set 1 binding 0: std430 readonly storage buffer of 64-byte Instance2D
 *   push constants:  64-byte SceneUniforms
 *
 * Shaderc is required to compile the built-in shaders. If shaderc cannot be
 * loaded (or built-in compilation fails), plasma_linux_context_create returns
 * 0 cleanly. Texture pixels are sampled as raw RGBA8 UNORM for both format 0
 * and format 1 to stay pixel-compatible with the 2D software rasterizer.
 */
#include "plasma_linux.h"
#include "plasma_vk_min.h"

#include <dlfcn.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#define PLASMA_MAX_SLOTS 64u
#define PLASMA_TEXTURE_SETS (PLASMA_MAX_SLOTS + 1u)
#define PLASMA_MAX_RENDER_DIM 16384u

/* --- Vulkan runtime API --------------------------------------------------- */

typedef struct VkApi {
    void *lib;
    VkResult (*CreateInstance)(const VkInstanceCreateInfo *, const void *, VkInstance *);
    void (*DestroyInstance)(VkInstance, const void *);
    VkResult (*EnumeratePhysicalDevices)(VkInstance, uint32_t *, VkPhysicalDevice *);
    void (*GetPhysicalDeviceQueueFamilyProperties)(VkPhysicalDevice, uint32_t *, VkQueueFamilyProperties *);
    void (*GetPhysicalDeviceFeatures)(VkPhysicalDevice, VkPhysicalDeviceFeatures *);
    void (*GetPhysicalDeviceMemoryProperties)(VkPhysicalDevice, VkPhysicalDeviceMemoryProperties *);
    VkResult (*CreateDevice)(VkPhysicalDevice, const VkDeviceCreateInfo *, const void *, VkDevice *);
    void (*DestroyDevice)(VkDevice, const void *);
    void (*GetDeviceQueue)(VkDevice, uint32_t, uint32_t, VkQueue *);
    VkResult (*DeviceWaitIdle)(VkDevice);
    VkResult (*QueueSubmit)(VkQueue, uint32_t, const VkSubmitInfo *, VkFence);
    VkResult (*QueueWaitIdle)(VkQueue);
    VkResult (*CreateCommandPool)(VkDevice, const VkCommandPoolCreateInfo *, const void *, VkCommandPool *);
    void (*DestroyCommandPool)(VkDevice, VkCommandPool, const void *);
    VkResult (*AllocateCommandBuffers)(VkDevice, const VkCommandBufferAllocateInfo *, VkCommandBuffer *);
    VkResult (*ResetCommandBuffer)(VkCommandBuffer, uint32_t);
    VkResult (*BeginCommandBuffer)(VkCommandBuffer, const VkCommandBufferBeginInfo *);
    VkResult (*EndCommandBuffer)(VkCommandBuffer);
    void (*CmdBeginRenderPass)(VkCommandBuffer, const VkRenderPassBeginInfo *, uint32_t);
    void (*CmdEndRenderPass)(VkCommandBuffer);
    void (*CmdBindPipeline)(VkCommandBuffer, uint32_t, VkPipeline);
    void (*CmdBindDescriptorSets)(VkCommandBuffer, uint32_t, VkPipelineLayout, uint32_t, uint32_t,
                                  const VkDescriptorSet *, uint32_t, const uint32_t *);
    void (*CmdPushConstants)(VkCommandBuffer, VkPipelineLayout, uint32_t, uint32_t, uint32_t, const void *);
    void (*CmdSetViewport)(VkCommandBuffer, uint32_t, uint32_t, const VkViewport *);
    void (*CmdSetScissor)(VkCommandBuffer, uint32_t, uint32_t, const VkRect2D *);
    void (*CmdDraw)(VkCommandBuffer, uint32_t, uint32_t, uint32_t, uint32_t);
    void (*CmdPipelineBarrier)(VkCommandBuffer, uint32_t, uint32_t, uint32_t, uint32_t, const void *,
                               uint32_t, const void *, uint32_t, const VkImageMemoryBarrier *);
    void (*CmdCopyImageToBuffer)(VkCommandBuffer, VkImage, uint32_t, VkBuffer, uint32_t, const VkBufferImageCopy *);
    void (*CmdCopyBufferToImage)(VkCommandBuffer, VkBuffer, VkImage, uint32_t, uint32_t, const VkBufferImageCopy *);
    VkResult (*CreateImage)(VkDevice, const VkImageCreateInfo *, const void *, VkImage *);
    void (*DestroyImage)(VkDevice, VkImage, const void *);
    void (*GetImageMemoryRequirements)(VkDevice, VkImage, VkMemoryRequirements *);
    VkResult (*BindImageMemory)(VkDevice, VkImage, VkDeviceMemory, VkDeviceSize);
    VkResult (*CreateBuffer)(VkDevice, const VkBufferCreateInfo *, const void *, VkBuffer *);
    void (*DestroyBuffer)(VkDevice, VkBuffer, const void *);
    void (*GetBufferMemoryRequirements)(VkDevice, VkBuffer, VkMemoryRequirements *);
    VkResult (*BindBufferMemory)(VkDevice, VkBuffer, VkDeviceMemory, VkDeviceSize);
    VkResult (*AllocateMemory)(VkDevice, const VkMemoryAllocateInfo *, const void *, VkDeviceMemory *);
    void (*FreeMemory)(VkDevice, VkDeviceMemory, const void *);
    VkResult (*MapMemory)(VkDevice, VkDeviceMemory, VkDeviceSize, VkDeviceSize, uint32_t, void **);
    void (*UnmapMemory)(VkDevice, VkDeviceMemory);
    VkResult (*CreateImageView)(VkDevice, const VkImageViewCreateInfo *, const void *, VkImageView *);
    void (*DestroyImageView)(VkDevice, VkImageView, const void *);
    VkResult (*CreateRenderPass)(VkDevice, const VkRenderPassCreateInfo *, const void *, VkRenderPass *);
    void (*DestroyRenderPass)(VkDevice, VkRenderPass, const void *);
    VkResult (*CreateFramebuffer)(VkDevice, const VkFramebufferCreateInfo *, const void *, VkFramebuffer *);
    void (*DestroyFramebuffer)(VkDevice, VkFramebuffer, const void *);
    VkResult (*CreateShaderModule)(VkDevice, const VkShaderModuleCreateInfo *, const void *, VkShaderModule *);
    void (*DestroyShaderModule)(VkDevice, VkShaderModule, const void *);
    VkResult (*CreateDescriptorSetLayout)(VkDevice, const VkDescriptorSetLayoutCreateInfo *, const void *,
                                          VkDescriptorSetLayout *);
    void (*DestroyDescriptorSetLayout)(VkDevice, VkDescriptorSetLayout, const void *);
    VkResult (*CreatePipelineLayout)(VkDevice, const VkPipelineLayoutCreateInfo *, const void *, VkPipelineLayout *);
    void (*DestroyPipelineLayout)(VkDevice, VkPipelineLayout, const void *);
    VkResult (*CreateGraphicsPipelines)(VkDevice, VkPipelineCache, uint32_t, const VkGraphicsPipelineCreateInfo *,
                                        const void *, VkPipeline *);
    void (*DestroyPipeline)(VkDevice, VkPipeline, const void *);
    VkResult (*CreateDescriptorPool)(VkDevice, const VkDescriptorPoolCreateInfo *, const void *, VkDescriptorPool *);
    void (*DestroyDescriptorPool)(VkDevice, VkDescriptorPool, const void *);
    VkResult (*AllocateDescriptorSets)(VkDevice, const VkDescriptorSetAllocateInfo *, VkDescriptorSet *);
    void (*UpdateDescriptorSets)(VkDevice, uint32_t, const VkWriteDescriptorSet *, uint32_t, const void *);
    VkResult (*CreateSampler)(VkDevice, const VkSamplerCreateInfo *, const void *, VkSampler *);
    void (*DestroySampler)(VkDevice, VkSampler, const void *);
} VkApi;

#define VKLOAD(api, field, name)                                                 \
    do {                                                                         \
        (api)->field = (__typeof__((api)->field))dlsym((api)->lib, name);        \
        if (!(api)->field) {                                                     \
            goto fail;                                                           \
        }                                                                        \
    } while (0)

static int vk_load(VkApi *api) {
    memset(api, 0, sizeof(*api));
    api->lib = dlopen("libvulkan.so.1", RTLD_NOW | RTLD_LOCAL);
    if (!api->lib) {
        return 0;
    }
    VKLOAD(api, CreateInstance, "vkCreateInstance");
    VKLOAD(api, DestroyInstance, "vkDestroyInstance");
    VKLOAD(api, EnumeratePhysicalDevices, "vkEnumeratePhysicalDevices");
    VKLOAD(api, GetPhysicalDeviceQueueFamilyProperties, "vkGetPhysicalDeviceQueueFamilyProperties");
    VKLOAD(api, GetPhysicalDeviceFeatures, "vkGetPhysicalDeviceFeatures");
    VKLOAD(api, GetPhysicalDeviceMemoryProperties, "vkGetPhysicalDeviceMemoryProperties");
    VKLOAD(api, CreateDevice, "vkCreateDevice");
    VKLOAD(api, DestroyDevice, "vkDestroyDevice");
    VKLOAD(api, GetDeviceQueue, "vkGetDeviceQueue");
    VKLOAD(api, DeviceWaitIdle, "vkDeviceWaitIdle");
    VKLOAD(api, QueueSubmit, "vkQueueSubmit");
    VKLOAD(api, QueueWaitIdle, "vkQueueWaitIdle");
    VKLOAD(api, CreateCommandPool, "vkCreateCommandPool");
    VKLOAD(api, DestroyCommandPool, "vkDestroyCommandPool");
    VKLOAD(api, AllocateCommandBuffers, "vkAllocateCommandBuffers");
    VKLOAD(api, ResetCommandBuffer, "vkResetCommandBuffer");
    VKLOAD(api, BeginCommandBuffer, "vkBeginCommandBuffer");
    VKLOAD(api, EndCommandBuffer, "vkEndCommandBuffer");
    VKLOAD(api, CmdBeginRenderPass, "vkCmdBeginRenderPass");
    VKLOAD(api, CmdEndRenderPass, "vkCmdEndRenderPass");
    VKLOAD(api, CmdBindPipeline, "vkCmdBindPipeline");
    VKLOAD(api, CmdBindDescriptorSets, "vkCmdBindDescriptorSets");
    VKLOAD(api, CmdPushConstants, "vkCmdPushConstants");
    VKLOAD(api, CmdSetViewport, "vkCmdSetViewport");
    VKLOAD(api, CmdSetScissor, "vkCmdSetScissor");
    VKLOAD(api, CmdDraw, "vkCmdDraw");
    VKLOAD(api, CmdPipelineBarrier, "vkCmdPipelineBarrier");
    VKLOAD(api, CmdCopyImageToBuffer, "vkCmdCopyImageToBuffer");
    VKLOAD(api, CmdCopyBufferToImage, "vkCmdCopyBufferToImage");
    VKLOAD(api, CreateImage, "vkCreateImage");
    VKLOAD(api, DestroyImage, "vkDestroyImage");
    VKLOAD(api, GetImageMemoryRequirements, "vkGetImageMemoryRequirements");
    VKLOAD(api, BindImageMemory, "vkBindImageMemory");
    VKLOAD(api, CreateBuffer, "vkCreateBuffer");
    VKLOAD(api, DestroyBuffer, "vkDestroyBuffer");
    VKLOAD(api, GetBufferMemoryRequirements, "vkGetBufferMemoryRequirements");
    VKLOAD(api, BindBufferMemory, "vkBindBufferMemory");
    VKLOAD(api, AllocateMemory, "vkAllocateMemory");
    VKLOAD(api, FreeMemory, "vkFreeMemory");
    VKLOAD(api, MapMemory, "vkMapMemory");
    VKLOAD(api, UnmapMemory, "vkUnmapMemory");
    VKLOAD(api, CreateImageView, "vkCreateImageView");
    VKLOAD(api, DestroyImageView, "vkDestroyImageView");
    VKLOAD(api, CreateRenderPass, "vkCreateRenderPass");
    VKLOAD(api, DestroyRenderPass, "vkDestroyRenderPass");
    VKLOAD(api, CreateFramebuffer, "vkCreateFramebuffer");
    VKLOAD(api, DestroyFramebuffer, "vkDestroyFramebuffer");
    VKLOAD(api, CreateShaderModule, "vkCreateShaderModule");
    VKLOAD(api, DestroyShaderModule, "vkDestroyShaderModule");
    VKLOAD(api, CreateDescriptorSetLayout, "vkCreateDescriptorSetLayout");
    VKLOAD(api, DestroyDescriptorSetLayout, "vkDestroyDescriptorSetLayout");
    VKLOAD(api, CreatePipelineLayout, "vkCreatePipelineLayout");
    VKLOAD(api, DestroyPipelineLayout, "vkDestroyPipelineLayout");
    VKLOAD(api, CreateGraphicsPipelines, "vkCreateGraphicsPipelines");
    VKLOAD(api, DestroyPipeline, "vkDestroyPipeline");
    VKLOAD(api, CreateDescriptorPool, "vkCreateDescriptorPool");
    VKLOAD(api, DestroyDescriptorPool, "vkDestroyDescriptorPool");
    VKLOAD(api, AllocateDescriptorSets, "vkAllocateDescriptorSets");
    VKLOAD(api, UpdateDescriptorSets, "vkUpdateDescriptorSets");
    VKLOAD(api, CreateSampler, "vkCreateSampler");
    VKLOAD(api, DestroySampler, "vkDestroySampler");
    return 1;

fail:
    dlclose(api->lib);
    memset(api, 0, sizeof(*api));
    return 0;
}

/* --- shaderc runtime API -------------------------------------------------- */

typedef struct ShadercApi {
    void *lib;
    void *(*compiler_initialize)(void);
    void (*compiler_release)(void *);
    void *(*compile_into_spv)(void *, const char *, size_t, int, const char *, const char *, void *);
    void (*result_release)(void *);
    int (*result_get_compilation_status)(const void *);
    size_t (*result_get_length)(const void *);
    const char *(*result_get_bytes)(const void *);
} ShadercApi;

static int shaderc_load(ShadercApi *sc) {
    static const char *const names[] = {
        "libshaderc_shared.so.1",
        "libshaderc.so.1",
        "libshaderc.so",
        "libshaderc_shared.so",
    };
    memset(sc, 0, sizeof(*sc));
    for (size_t i = 0; i < sizeof(names) / sizeof(names[0]); i++) {
        sc->lib = dlopen(names[i], RTLD_NOW | RTLD_LOCAL);
        if (sc->lib) {
            break;
        }
    }
    if (!sc->lib) {
        return 0;
    }
#define SCLOAD(field, name)                                                      \
    do {                                                                         \
        sc->field = (__typeof__(sc->field))dlsym(sc->lib, name);                 \
        if (!sc->field) {                                                        \
            goto fail;                                                           \
        }                                                                        \
    } while (0)
    SCLOAD(compiler_initialize, "shaderc_compiler_initialize");
    SCLOAD(compiler_release, "shaderc_compiler_release");
    SCLOAD(compile_into_spv, "shaderc_compile_into_spv");
    SCLOAD(result_release, "shaderc_result_release");
    SCLOAD(result_get_compilation_status, "shaderc_result_get_compilation_status");
    SCLOAD(result_get_length, "shaderc_result_get_length");
    SCLOAD(result_get_bytes, "shaderc_result_get_bytes");
#undef SCLOAD
    return 1;

fail:
    dlclose(sc->lib);
    memset(sc, 0, sizeof(*sc));
    return 0;
}

/* --- X11 runtime API ------------------------------------------------------ */

typedef struct X11Api {
    void *lib;
    void *(*open_display)(const char *);
    int (*close_display)(void *);
    int (*default_screen)(void *);
    int (*default_depth)(void *, int);
    void *(*default_visual)(void *, int);
    unsigned long (*default_root_window)(void *);
    unsigned long (*create_simple_window)(void *, unsigned long, int, int, unsigned int, unsigned int,
                                          unsigned int, unsigned long, unsigned long);
    int (*destroy_window)(void *, unsigned long);
    int (*store_name)(void *, unsigned long, const char *);
    int (*select_input)(void *, unsigned long, long);
    int (*map_window)(void *, unsigned long);
    int (*flush)(void *);
    int (*pending)(void *);
    int (*next_event)(void *, void *);
    unsigned long (*intern_atom)(void *, const char *, int);
    int (*set_wm_protocols)(void *, unsigned long, unsigned long *, int);
    void *(*create_gc)(void *, unsigned long, unsigned long, void *);
    int (*free_gc)(void *, void *);
    void *(*create_image)(void *, void *, unsigned int, int, int, char *, unsigned int, unsigned int, int, int);
    int (*destroy_image)(void *);
    int (*put_image)(void *, unsigned long, void *, void *, int, int, int, int, unsigned int, unsigned int);
    int (*lookup_string)(const void *, char *, int, unsigned long *, void *);
} X11Api;

static int x11_load(X11Api *x) {
    memset(x, 0, sizeof(*x));
    x->lib = dlopen("libX11.so.6", RTLD_NOW | RTLD_LOCAL);
    if (!x->lib) {
        return 0;
    }
#define XLOAD(field, name)                                                       \
    do {                                                                         \
        x->field = (__typeof__(x->field))dlsym(x->lib, name);                    \
        if (!x->field) {                                                         \
            goto fail;                                                           \
        }                                                                        \
    } while (0)
    XLOAD(open_display, "XOpenDisplay");
    XLOAD(close_display, "XCloseDisplay");
    XLOAD(default_screen, "XDefaultScreen");
    XLOAD(default_depth, "XDefaultDepth");
    XLOAD(default_visual, "XDefaultVisual");
    XLOAD(default_root_window, "XDefaultRootWindow");
    XLOAD(create_simple_window, "XCreateSimpleWindow");
    XLOAD(destroy_window, "XDestroyWindow");
    XLOAD(store_name, "XStoreName");
    XLOAD(select_input, "XSelectInput");
    XLOAD(map_window, "XMapWindow");
    XLOAD(flush, "XFlush");
    XLOAD(pending, "XPending");
    XLOAD(next_event, "XNextEvent");
    XLOAD(intern_atom, "XInternAtom");
    XLOAD(set_wm_protocols, "XSetWMProtocols");
    XLOAD(create_gc, "XCreateGC");
    XLOAD(free_gc, "XFreeGC");
    XLOAD(create_image, "XCreateImage");
    XLOAD(destroy_image, "XDestroyImage");
    XLOAD(put_image, "XPutImage");
    XLOAD(lookup_string, "XLookupString");
#undef XLOAD
    return 1;

fail:
    dlclose(x->lib);
    memset(x, 0, sizeof(*x));
    return 0;
}

/* Xlib event layouts (XEvent is a union padded to 24 longs on LP64). */
typedef struct XKeyEventLike {
    int type;
    int _pad0;
    unsigned long serial;
    int send_event;
    int _pad1;
    void *display;
    unsigned long window;
    unsigned long root;
    unsigned long subwindow;
    unsigned long time;
    int x;
    int y;
    int x_root;
    int y_root;
    unsigned int state;
    unsigned int keycode;
    int same_screen;
} XKeyEventLike;

typedef struct XPointerEventLike {
    int type;
    int _pad0;
    unsigned long serial;
    int send_event;
    int _pad1;
    void *display;
    unsigned long window;
    unsigned long root;
    unsigned long subwindow;
    unsigned long time;
    int x;
    int y;
    int x_root;
    int y_root;
    unsigned int state;
    unsigned int detail;
    int same_screen;
} XPointerEventLike;

typedef struct XConfigureEventLike {
    int type;
    int _pad0;
    unsigned long serial;
    int send_event;
    int _pad1;
    void *display;
    unsigned long event;
    unsigned long window;
    int x;
    int y;
    int width;
    int height;
    int border_width;
    int _pad2;
    unsigned long above;
    int override_redirect;
} XConfigureEventLike;

typedef struct XFocusChangeEventLike {
    int type;
    int _pad0;
    unsigned long serial;
    int send_event;
    int _pad1;
    void *display;
    unsigned long window;
    int mode;
    int detail;
} XFocusChangeEventLike;

typedef struct XClientMessageEventLike {
    int type;
    int _pad0;
    unsigned long serial;
    int send_event;
    int _pad1;
    void *display;
    unsigned long window;
    unsigned long message_type;
    int format;
    int _pad2;
    long data[5];
} XClientMessageEventLike;

typedef union XEventLike {
    long pad[24];
    XKeyEventLike key;
    XPointerEventLike pointer;
    XConfigureEventLike configure;
    XFocusChangeEventLike focus;
    XClientMessageEventLike client;
} XEventLike;

static_assert(sizeof(XKeyEventLike) == 96, "XKeyEvent layout");
static_assert(sizeof(XPointerEventLike) == 96, "XButtonEvent layout");
static_assert(sizeof(XConfigureEventLike) == 88, "XConfigureEvent layout");
static_assert(sizeof(XFocusChangeEventLike) == 48, "XFocusChangeEvent layout");
static_assert(sizeof(XClientMessageEventLike) == 96, "XClientMessageEvent layout");
static_assert(sizeof(XEventLike) == 192, "XEvent size");
static_assert(offsetof(XKeyEventLike, x) == 64, "XKeyEvent.x");
static_assert(offsetof(XKeyEventLike, state) == 80, "XKeyEvent.state");
static_assert(offsetof(XPointerEventLike, detail) == 84, "XButtonEvent.button");
static_assert(offsetof(XConfigureEventLike, width) == 56, "XConfigureEvent.width");
static_assert(offsetof(XClientMessageEventLike, message_type) == 40, "XClientMessageEvent.message_type");
static_assert(offsetof(XClientMessageEventLike, data) == 56, "XClientMessageEvent.data");

typedef struct XImagePrefix {
    int width;
    int height;
    int xoffset;
    int format;
    char *data;
} XImagePrefix;

static_assert(sizeof(XImagePrefix) == 24, "XImage prefix layout");

/* --- Context -------------------------------------------------------------- */

typedef struct GpuTexture {
    VkImage image;
    VkImageView view;
    VkDeviceMemory memory;
    VkSampler sampler;
    uint32_t width;
    uint32_t height;
    int present;
} GpuTexture;

typedef struct TextureSlot {
    GpuTexture gpu;
    uint32_t revision;
    uint32_t generation;
} TextureSlot;

typedef struct Run {
    uint32_t atlas_id;
    uint32_t first;
    uint32_t count;
} Run;

typedef struct Context {
    int headless;
    uint32_t window_w;
    uint32_t window_h;
    uint32_t render_w;
    uint32_t render_h;

    VkApi vk;
    ShadercApi sc;
    X11Api x11;

    void *x_display;
    unsigned long x_window;
    void *x_gc;
    void *x_visual;
    int x_depth;
    void *x_image;
    uint32_t x_image_w;
    uint32_t x_image_h;
    unsigned long wm_protocols;
    unsigned long wm_delete_window;

    VkInstance instance;
    VkPhysicalDevice phys;
    VkDevice device;
    VkQueue queue;
    uint32_t queue_family;
    VkPhysicalDeviceMemoryProperties mem_props;
    VkCommandPool cmd_pool;
    VkCommandBuffer cmd;

    VkRenderPass render_pass;
    VkDescriptorSetLayout tex_layout;
    VkDescriptorSetLayout inst_layout;
    VkPipelineLayout pipe_layout;
    VkDescriptorPool desc_pool;
    VkDescriptorSet white_set;
    VkDescriptorSet slot_sets[PLASMA_MAX_SLOTS];
    VkDescriptorSet inst_set;

    VkPipeline pipeline;
    VkShaderModule vs_module;
    VkShaderModule fs_module;
    void *shader_compiler;

    GpuTexture white_tex;
    TextureSlot slots[PLASMA_MAX_SLOTS];

    VkImage target_image;
    VkImageView target_view;
    VkDeviceMemory target_memory;
    VkFramebuffer framebuffer;
    VkBuffer readback_buffer;
    VkDeviceMemory readback_memory;
    VkDeviceSize readback_size;
    PlasmaTexel *last_frame;

    VkBuffer inst_buffer;
    VkDeviceMemory inst_memory;
    void *inst_mapped;
    VkDeviceSize inst_capacity;
} Context;

static Context *context_from_handle(uint64_t handle) {
    return (Context *)(uintptr_t)handle;
}

static uint64_t handle_from_context(Context *ctx) {
    return (uint64_t)(uintptr_t)ctx;
}

/* --- Built-in GLSL 450 shaders -------------------------------------------- */

static const char *const BUILTIN_VERTEX_GLSL =
    "#version 450\n"
    "layout(location = 0) out vec2 v_pos;\n"
    "layout(location = 1) out vec2 v_rot;\n"
    "layout(location = 2) out vec2 v_half_size;\n"
    "layout(location = 3) out vec4 v_color;\n"
    "layout(location = 4) out vec4 v_uv_rect;\n"
    "layout(location = 5) out vec2 v_params;\n"
    "layout(location = 6) flat out uint v_kind;\n"
    "struct Instance2D {\n"
    "    float pos_x, pos_y, half_w, half_h;\n"
    "    float cos_rot, sin_rot, corner_radius, stroke_width;\n"
    "    float uv_x, uv_y, uv_w, uv_h;\n"
    "    uint rgba, kind, atlas_id, flags;\n"
    "};\n"
    "layout(std430, set = 1, binding = 0) readonly buffer InstanceBlock { Instance2D instances[]; };\n"
    "layout(push_constant) uniform Scene {\n"
    "    float viewport_w, viewport_h;\n"
    "    float cam_x, cam_y, cam_zoom, cam_cos, cam_sin, time_sec;\n"
    "    float clear_r, clear_g, clear_b, clear_a;\n"
    "    uint instance_count, revision, pad0, pad1;\n"
    "} u;\n"
    "void main() {\n"
    "    vec2 corners[6] = vec2[6](\n"
    "        vec2(-1.0, -1.0), vec2(1.0, -1.0), vec2(1.0, 1.0),\n"
    "        vec2(-1.0, -1.0), vec2(1.0, 1.0), vec2(-1.0, 1.0));\n"
    "    vec2 corner = corners[gl_VertexIndex];\n"
    "    Instance2D inst = instances[gl_InstanceIndex];\n"
    "    float aa = max(0.75 / max(u.cam_zoom, 0.0001), 0.001);\n"
    "    vec2 local = corner * vec2(inst.half_w + aa, inst.half_h + aa);\n"
    "    float wx = inst.pos_x + local.x * inst.cos_rot - local.y * inst.sin_rot;\n"
    "    float wy = inst.pos_y + local.x * inst.sin_rot + local.y * inst.cos_rot;\n"
    "    float dx = wx - u.cam_x;\n"
    "    float dy = wy - u.cam_y;\n"
    "    float rx = dx * u.cam_cos + dy * u.cam_sin;\n"
    "    float ry = -dx * u.cam_sin + dy * u.cam_cos;\n"
    "    float sx = rx * u.cam_zoom + u.viewport_w * 0.5;\n"
    "    float sy = ry * u.cam_zoom + u.viewport_h * 0.5;\n"
    "    float vw = max(u.viewport_w, 1.0);\n"
    "    float vh = max(u.viewport_h, 1.0);\n"
    "    float ndc_x = (sx / vw) * 2.0 - 1.0;\n"
    "    float ndc_y = (sy / vh) * 2.0 - 1.0;\n"
    "    gl_Position = vec4(ndc_x, ndc_y, 0.0, 1.0);\n"
    "    v_pos = vec2(inst.pos_x, inst.pos_y);\n"
    "    v_rot = vec2(inst.cos_rot, inst.sin_rot);\n"
    "    v_half_size = vec2(inst.half_w, inst.half_h);\n"
    "    uint rgba = inst.rgba;\n"
    "    v_color = vec4(\n"
    "        float((rgba >> 24u) & 0xffu),\n"
    "        float((rgba >> 16u) & 0xffu),\n"
    "        float((rgba >> 8u) & 0xffu),\n"
    "        float(rgba & 0xffu)) / 255.0;\n"
    "    v_uv_rect = vec4(inst.uv_x, inst.uv_y, inst.uv_w, inst.uv_h);\n"
    "    v_params = vec2(inst.corner_radius, inst.stroke_width);\n"
    "    v_kind = inst.kind;\n"
    "}\n";

static const char *const BUILTIN_FRAGMENT_GLSL =
    "#version 450\n"
    "layout(set = 0, binding = 0) uniform sampler2D u_texture;\n"
    "layout(push_constant) uniform Scene {\n"
    "    float viewport_w, viewport_h;\n"
    "    float cam_x, cam_y, cam_zoom, cam_cos, cam_sin, time_sec;\n"
    "    float clear_r, clear_g, clear_b, clear_a;\n"
    "    uint instance_count, revision, pad0, pad1;\n"
    "} u;\n"
    "layout(location = 0) in vec2 v_pos;\n"
    "layout(location = 1) in vec2 v_rot;\n"
    "layout(location = 2) in vec2 v_half_size;\n"
    "layout(location = 3) in vec4 v_color;\n"
    "layout(location = 4) in vec4 v_uv_rect;\n"
    "layout(location = 5) in vec2 v_params;\n"
    "layout(location = 6) flat in uint v_kind;\n"
    "layout(location = 0) out vec4 out_color;\n"
    "float plasma_smoothstep(float e0, float e1, float x) {\n"
    "    float denom = e1 - e0;\n"
    "    if (abs(denom) < 0.0000001) {\n"
    "        return x < e0 ? 0.0 : 1.0;\n"
    "    }\n"
    "    float t = clamp((x - e0) / denom, 0.0, 1.0);\n"
    "    return t * t * (3.0 - 2.0 * t);\n"
    "}\n"
    "void main() {\n"
    "    float rx = (gl_FragCoord.x - u.viewport_w * 0.5) / u.cam_zoom;\n"
    "    float ry = (gl_FragCoord.y - u.viewport_h * 0.5) / u.cam_zoom;\n"
    "    float wx = rx * u.cam_cos - ry * u.cam_sin + u.cam_x;\n"
    "    float wy = rx * u.cam_sin + ry * u.cam_cos + u.cam_y;\n"
    "    float ox = wx - v_pos.x;\n"
    "    float oy = wy - v_pos.y;\n"
    "    float lx = ox * v_rot.x + oy * v_rot.y;\n"
    "    float ly = -ox * v_rot.y + oy * v_rot.x;\n"
    "    float aa = max(0.75 / max(u.cam_zoom, 0.0001), 0.001);\n"
    "    float min_half = min(v_half_size.x, v_half_size.y);\n"
    "    vec4 out_c = v_color;\n"
    "    if (v_kind == 0u) {\n"
    "        if (v_params.x <= 0.0 && abs(v_rot.y) < 0.00001 && abs(u.cam_sin) < 0.00001 && v_color.a >= 0.999999) {\n"
    "            float dx = v_pos.x - u.cam_x;\n"
    "            float dy = v_pos.y - u.cam_y;\n"
    "            float frx = dx * u.cam_cos + dy * u.cam_sin;\n"
    "            float fry = -dx * u.cam_sin + dy * u.cam_cos;\n"
    "            float cx = frx * u.cam_zoom + u.viewport_w * 0.5;\n"
    "            float cy = fry * u.cam_zoom + u.viewport_h * 0.5;\n"
    "            float shw = v_half_size.x * u.cam_zoom;\n"
    "            float shh = v_half_size.y * u.cam_zoom;\n"
    "            float ix0 = ceil(cx - shw - 0.5);\n"
    "            float ix1 = floor(cx + shw - 0.5) + 1.0;\n"
    "            float iy0 = ceil(cy - shh - 0.5);\n"
    "            float iy1 = floor(cy + shh - 0.5) + 1.0;\n"
    "            float pxf = floor(gl_FragCoord.x);\n"
    "            float pyf = floor(gl_FragCoord.y);\n"
    "            if (pxf < ix0 || pxf >= ix1 || pyf < iy0 || pyf >= iy1) {\n"
    "                discard;\n"
    "            }\n"
    "            out_color = vec4(v_color.rgb, 1.0);\n"
    "            return;\n"
    "        }\n"
    "        float r = clamp(v_params.x, 0.0, min_half);\n"
    "        vec2 q = abs(vec2(lx, ly)) - (v_half_size - vec2(r, r));\n"
    "        float dist = length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - r;\n"
    "        float cov = 1.0 - plasma_smoothstep(-aa, aa, dist);\n"
    "        float out_a = v_color.a * cov;\n"
    "        if (out_a <= 0.001) {\n"
    "            discard;\n"
    "        }\n"
    "        out_c = vec4(v_color.rgb, out_a);\n"
    "    } else if (v_kind == 1u) {\n"
    "        float dist = length(vec2(lx, ly)) - min_half;\n"
    "        float cov = 1.0 - plasma_smoothstep(-aa, aa, dist);\n"
    "        float out_a = v_color.a * cov;\n"
    "        if (out_a <= 0.001) {\n"
    "            discard;\n"
    "        }\n"
    "        out_c = vec4(v_color.rgb, out_a);\n"
    "    } else if (v_kind == 2u) {\n"
    "        float sw = clamp(v_params.y, 0.5, min_half);\n"
    "        float mid_r = min_half - sw * 0.5;\n"
    "        float dist = abs(length(vec2(lx, ly)) - mid_r) - sw * 0.5;\n"
    "        float cov = 1.0 - plasma_smoothstep(-aa, aa, dist);\n"
    "        float out_a = v_color.a * cov;\n"
    "        if (out_a <= 0.001) {\n"
    "            discard;\n"
    "        }\n"
    "        out_c = vec4(v_color.rgb, out_a);\n"
    "    } else {\n"
    "        if (abs(lx) > v_half_size.x || abs(ly) > v_half_size.y) {\n"
    "            discard;\n"
    "        }\n"
    "        float local_u = lx / (2.0 * v_half_size.x) + 0.5;\n"
    "        float local_v = ly / (2.0 * v_half_size.y) + 0.5;\n"
    "        vec2 uv = vec2(v_uv_rect.x + local_u * v_uv_rect.z,\n"
    "                       v_uv_rect.y + local_v * v_uv_rect.w);\n"
    "        vec4 tex = texture(u_texture, uv);\n"
    "        vec4 c = vec4(v_color.rgb * tex.rgb, v_color.a * tex.a);\n"
    "        if (c.a <= 0.0) {\n"
    "            discard;\n"
    "        }\n"
    "        out_c = c;\n"
    "    }\n"
    "    out_color = out_c;\n"
    "}\n";

/* --- Small helpers -------------------------------------------------------- */

static int find_memory_type(const VkPhysicalDeviceMemoryProperties *mp, uint32_t type_bits,
                            uint32_t required, uint32_t *out_index) {
    for (uint32_t i = 0; i < mp->memoryTypeCount && i < VK_MAX_MEMORY_TYPES; i++) {
        if ((type_bits & (1u << i)) != 0u &&
            (mp->memoryTypes[i].propertyFlags & required) == required) {
            *out_index = i;
            return 1;
        }
    }
    return 0;
}

static int begin_commands(Context *c) {
    if (c->vk.ResetCommandBuffer(c->cmd, 0) != VK_SUCCESS) {
        return 0;
    }
    VkCommandBufferBeginInfo bi = {0};
    bi.sType = VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO;
    bi.flags = VK_COMMAND_BUFFER_USAGE_ONE_TIME_SUBMIT_BIT;
    return c->vk.BeginCommandBuffer(c->cmd, &bi) == VK_SUCCESS;
}

static int submit_and_wait(Context *c) {
    VkSubmitInfo si = {0};
    si.sType = VK_STRUCTURE_TYPE_SUBMIT_INFO;
    si.commandBufferCount = 1;
    si.pCommandBuffers = &c->cmd;
    if (c->vk.QueueSubmit(c->queue, 1, &si, VK_NULL_HANDLE) != VK_SUCCESS) {
        return 0;
    }
    return c->vk.QueueWaitIdle(c->queue) == VK_SUCCESS;
}

static void cmd_image_barrier(Context *c, VkImage image, uint32_t old_layout, uint32_t new_layout,
                              uint32_t src_stage, uint32_t dst_stage, uint32_t src_access,
                              uint32_t dst_access) {
    VkImageMemoryBarrier barrier = {0};
    barrier.sType = VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER;
    barrier.srcAccessMask = src_access;
    barrier.dstAccessMask = dst_access;
    barrier.oldLayout = old_layout;
    barrier.newLayout = new_layout;
    barrier.srcQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED;
    barrier.dstQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED;
    barrier.image = image;
    barrier.subresourceRange.aspectMask = VK_IMAGE_ASPECT_COLOR_BIT;
    barrier.subresourceRange.baseMipLevel = 0;
    barrier.subresourceRange.levelCount = 1;
    barrier.subresourceRange.baseArrayLayer = 0;
    barrier.subresourceRange.layerCount = 1;
    c->vk.CmdPipelineBarrier(c->cmd, src_stage, dst_stage, 0, 0, NULL, 0, NULL, 1, &barrier);
}

static int create_buffer(Context *c, VkDeviceSize size, uint32_t usage, uint32_t mem_flags,
                         VkBuffer *out_buffer, VkDeviceMemory *out_memory) {
    VkBufferCreateInfo bci = {0};
    bci.sType = VK_STRUCTURE_TYPE_BUFFER_CREATE_INFO;
    bci.size = size;
    bci.usage = usage;
    bci.sharingMode = VK_SHARING_MODE_EXCLUSIVE;
    if (c->vk.CreateBuffer(c->device, &bci, NULL, out_buffer) != VK_SUCCESS) {
        return 0;
    }
    VkMemoryRequirements req;
    c->vk.GetBufferMemoryRequirements(c->device, *out_buffer, &req);
    uint32_t mti = 0;
    if (!find_memory_type(&c->mem_props, req.memoryTypeBits, mem_flags, &mti)) {
        c->vk.DestroyBuffer(c->device, *out_buffer, NULL);
        *out_buffer = VK_NULL_HANDLE;
        return 0;
    }
    VkMemoryAllocateInfo mai = {0};
    mai.sType = VK_STRUCTURE_TYPE_MEMORY_ALLOCATE_INFO;
    mai.allocationSize = req.size;
    mai.memoryTypeIndex = mti;
    if (c->vk.AllocateMemory(c->device, &mai, NULL, out_memory) != VK_SUCCESS) {
        c->vk.DestroyBuffer(c->device, *out_buffer, NULL);
        *out_buffer = VK_NULL_HANDLE;
        return 0;
    }
    if (c->vk.BindBufferMemory(c->device, *out_buffer, *out_memory, 0) != VK_SUCCESS) {
        c->vk.FreeMemory(c->device, *out_memory, NULL);
        c->vk.DestroyBuffer(c->device, *out_buffer, NULL);
        *out_buffer = VK_NULL_HANDLE;
        *out_memory = VK_NULL_HANDLE;
        return 0;
    }
    return 1;
}

static int create_image(Context *c, uint32_t width, uint32_t height, uint32_t usage,
                        VkImage *out_image, VkDeviceMemory *out_memory) {
    VkImageCreateInfo ici = {0};
    ici.sType = VK_STRUCTURE_TYPE_IMAGE_CREATE_INFO;
    ici.imageType = VK_IMAGE_TYPE_2D;
    ici.format = VK_FORMAT_R8G8B8A8_UNORM;
    ici.extent.width = width;
    ici.extent.height = height;
    ici.extent.depth = 1;
    ici.mipLevels = 1;
    ici.arrayLayers = 1;
    ici.samples = VK_SAMPLE_COUNT_1_BIT;
    ici.tiling = VK_IMAGE_TILING_OPTIMAL;
    ici.usage = usage;
    ici.sharingMode = VK_SHARING_MODE_EXCLUSIVE;
    ici.initialLayout = VK_IMAGE_LAYOUT_UNDEFINED;
    if (c->vk.CreateImage(c->device, &ici, NULL, out_image) != VK_SUCCESS) {
        return 0;
    }
    VkMemoryRequirements req;
    c->vk.GetImageMemoryRequirements(c->device, *out_image, &req);
    uint32_t mti = 0;
    if (!find_memory_type(&c->mem_props, req.memoryTypeBits, VK_MEMORY_PROPERTY_DEVICE_LOCAL_BIT, &mti)) {
        c->vk.DestroyImage(c->device, *out_image, NULL);
        *out_image = VK_NULL_HANDLE;
        return 0;
    }
    VkMemoryAllocateInfo mai = {0};
    mai.sType = VK_STRUCTURE_TYPE_MEMORY_ALLOCATE_INFO;
    mai.allocationSize = req.size;
    mai.memoryTypeIndex = mti;
    if (c->vk.AllocateMemory(c->device, &mai, NULL, out_memory) != VK_SUCCESS) {
        c->vk.DestroyImage(c->device, *out_image, NULL);
        *out_image = VK_NULL_HANDLE;
        return 0;
    }
    if (c->vk.BindImageMemory(c->device, *out_image, *out_memory, 0) != VK_SUCCESS) {
        c->vk.FreeMemory(c->device, *out_memory, NULL);
        c->vk.DestroyImage(c->device, *out_image, NULL);
        *out_image = VK_NULL_HANDLE;
        *out_memory = VK_NULL_HANDLE;
        return 0;
    }
    return 1;
}

static int create_image_view(Context *c, VkImage image, VkImageView *out_view) {
    VkImageViewCreateInfo vci = {0};
    vci.sType = VK_STRUCTURE_TYPE_IMAGE_VIEW_CREATE_INFO;
    vci.image = image;
    vci.viewType = VK_IMAGE_VIEW_TYPE_2D;
    vci.format = VK_FORMAT_R8G8B8A8_UNORM;
    vci.components.r = 0;
    vci.components.g = 0;
    vci.components.b = 0;
    vci.components.a = 0;
    vci.subresourceRange.aspectMask = VK_IMAGE_ASPECT_COLOR_BIT;
    vci.subresourceRange.baseMipLevel = 0;
    vci.subresourceRange.levelCount = 1;
    vci.subresourceRange.baseArrayLayer = 0;
    vci.subresourceRange.layerCount = 1;
    return c->vk.CreateImageView(c->device, &vci, NULL, out_view) == VK_SUCCESS;
}

static int create_sampler_for(Context *c, uint32_t filter_mode, uint32_t wrap_u, uint32_t wrap_v,
                              VkSampler *out_sampler) {
    uint32_t filter = filter_mode == 1u ? VK_FILTER_LINEAR : VK_FILTER_NEAREST;
    uint32_t address_u;
    if (wrap_u == 1u) {
        address_u = VK_SAMPLER_ADDRESS_MODE_REPEAT;
    } else if (wrap_u == 2u) {
        address_u = VK_SAMPLER_ADDRESS_MODE_MIRRORED_REPEAT;
    } else {
        address_u = VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE;
    }
    uint32_t address_v;
    if (wrap_v == 1u) {
        address_v = VK_SAMPLER_ADDRESS_MODE_REPEAT;
    } else if (wrap_v == 2u) {
        address_v = VK_SAMPLER_ADDRESS_MODE_MIRRORED_REPEAT;
    } else {
        address_v = VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE;
    }
    VkSamplerCreateInfo sci = {0};
    sci.sType = VK_STRUCTURE_TYPE_SAMPLER_CREATE_INFO;
    sci.magFilter = filter;
    sci.minFilter = filter;
    sci.mipmapMode = VK_SAMPLER_MIPMAP_MODE_NEAREST;
    sci.addressModeU = address_u;
    sci.addressModeV = address_v;
    sci.addressModeW = address_u;
    sci.mipLodBias = 0.0f;
    sci.anisotropyEnable = VK_FALSE;
    sci.maxAnisotropy = 1.0f;
    sci.compareEnable = VK_FALSE;
    sci.compareOp = 0;
    sci.minLod = 0.0f;
    sci.maxLod = 0.0f;
    sci.borderColor = 0;
    sci.unnormalizedCoordinates = VK_FALSE;
    return c->vk.CreateSampler(c->device, &sci, NULL, out_sampler) == VK_SUCCESS;
}

static void destroy_gpu_texture(Context *c, GpuTexture *tex) {
    if (c->device == VK_NULL_HANDLE) {
        return;
    }
    if (tex->view != VK_NULL_HANDLE) {
        c->vk.DestroyImageView(c->device, tex->view, NULL);
    }
    if (tex->sampler != VK_NULL_HANDLE) {
        c->vk.DestroySampler(c->device, tex->sampler, NULL);
    }
    if (tex->image != VK_NULL_HANDLE) {
        c->vk.DestroyImage(c->device, tex->image, NULL);
    }
    if (tex->memory != VK_NULL_HANDLE) {
        c->vk.FreeMemory(c->device, tex->memory, NULL);
    }
    memset(tex, 0, sizeof(*tex));
}

static int gpu_texture_upload(Context *c, GpuTexture *out, uint32_t width, uint32_t height,
                              const PlasmaTexel *pixels, uint32_t filter_mode, uint32_t wrap_u,
                              uint32_t wrap_v) {
    uint64_t bytes64 = (uint64_t)width * (uint64_t)height * 4u;
    if (bytes64 == 0u || bytes64 > (uint64_t)(SIZE_MAX / 2u)) {
        return 0;
    }
    size_t bytes = (size_t)bytes64;
    GpuTexture tex = {0};
    tex.width = width;
    tex.height = height;
    if (!create_image(c, width, height,
                      VK_IMAGE_USAGE_TRANSFER_DST_BIT | VK_IMAGE_USAGE_SAMPLED_BIT,
                      &tex.image, &tex.memory)) {
        return 0;
    }
    if (!create_image_view(c, tex.image, &tex.view) ||
        !create_sampler_for(c, filter_mode, wrap_u, wrap_v, &tex.sampler)) {
        destroy_gpu_texture(c, &tex);
        return 0;
    }
    VkBuffer staging_buffer = VK_NULL_HANDLE;
    VkDeviceMemory staging_memory = VK_NULL_HANDLE;
    if (!create_buffer(c, (VkDeviceSize)bytes,
                       VK_BUFFER_USAGE_TRANSFER_SRC_BIT,
                       VK_MEMORY_PROPERTY_HOST_VISIBLE_BIT | VK_MEMORY_PROPERTY_HOST_COHERENT_BIT,
                       &staging_buffer, &staging_memory)) {
        destroy_gpu_texture(c, &tex);
        return 0;
    }
    void *mapped = NULL;
    if (c->vk.MapMemory(c->device, staging_memory, 0, (VkDeviceSize)bytes, 0, &mapped) != VK_SUCCESS ||
        !mapped) {
        c->vk.DestroyBuffer(c->device, staging_buffer, NULL);
        c->vk.FreeMemory(c->device, staging_memory, NULL);
        destroy_gpu_texture(c, &tex);
        return 0;
    }
    memcpy(mapped, pixels, bytes);
    c->vk.UnmapMemory(c->device, staging_memory);

    int ok = 0;
    if (begin_commands(c)) {
        cmd_image_barrier(c, tex.image, VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL,
                          VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, VK_PIPELINE_STAGE_TRANSFER_BIT, 0,
                          VK_ACCESS_TRANSFER_WRITE_BIT);
        VkBufferImageCopy region = {0};
        region.bufferOffset = 0;
        region.bufferRowLength = 0;
        region.bufferImageHeight = 0;
        region.imageSubresource.aspectMask = VK_IMAGE_ASPECT_COLOR_BIT;
        region.imageSubresource.mipLevel = 0;
        region.imageSubresource.baseArrayLayer = 0;
        region.imageSubresource.layerCount = 1;
        region.imageOffsetX = 0;
        region.imageOffsetY = 0;
        region.imageOffsetZ = 0;
        region.imageExtentWidth = width;
        region.imageExtentHeight = height;
        region.imageExtentDepth = 1;
        c->vk.CmdCopyBufferToImage(c->cmd, staging_buffer, tex.image,
                                   VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, 1, &region);
        cmd_image_barrier(c, tex.image, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL,
                          VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL, VK_PIPELINE_STAGE_TRANSFER_BIT,
                          VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT, VK_ACCESS_TRANSFER_WRITE_BIT,
                          VK_ACCESS_SHADER_READ_BIT);
        if (c->vk.EndCommandBuffer(c->cmd) == VK_SUCCESS && submit_and_wait(c)) {
            ok = 1;
        }
    }
    c->vk.DestroyBuffer(c->device, staging_buffer, NULL);
    c->vk.FreeMemory(c->device, staging_memory, NULL);
    if (!ok) {
        destroy_gpu_texture(c, &tex);
        return 0;
    }
    tex.present = 1;
    *out = tex;
    return 1;
}

static void update_texture_descriptor(Context *c, VkDescriptorSet set, VkImageView view, VkSampler sampler) {
    VkDescriptorImageInfo info = {0};
    info.sampler = sampler;
    info.imageView = view;
    info.imageLayout = VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL;
    VkWriteDescriptorSet write = {0};
    write.sType = VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET;
    write.dstSet = set;
    write.dstBinding = 0;
    write.dstArrayElement = 0;
    write.descriptorCount = 1;
    write.descriptorType = VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER;
    write.pImageInfo = &info;
    c->vk.UpdateDescriptorSets(c->device, 1, &write, 0, NULL);
}

static void update_instance_descriptor(Context *c) {
    VkDescriptorBufferInfo info = {0};
    info.buffer = c->inst_buffer;
    info.offset = 0;
    info.range = c->inst_capacity;
    VkWriteDescriptorSet write = {0};
    write.sType = VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET;
    write.dstSet = c->inst_set;
    write.dstBinding = 0;
    write.dstArrayElement = 0;
    write.descriptorCount = 1;
    write.descriptorType = VK_DESCRIPTOR_TYPE_STORAGE_BUFFER;
    write.pBufferInfo = &info;
    c->vk.UpdateDescriptorSets(c->device, 1, &write, 0, NULL);
}

/* --- Pipeline and shaders ------------------------------------------------- */

static int compile_stage(Context *c, const char *source, int shader_kind, const char *file_name,
                         VkShaderModule *out_module) {
    if (!c->shader_compiler || !source) {
        return 0;
    }
    void *result = c->sc.compile_into_spv(c->shader_compiler, source, strlen(source), shader_kind,
                                          file_name, "main", NULL);
    if (!result) {
        return 0;
    }
    if (c->sc.result_get_compilation_status(result) != 0) {
        c->sc.result_release(result);
        return 0;
    }
    size_t length = c->sc.result_get_length(result);
    const char *bytes = c->sc.result_get_bytes(result);
    if (!bytes || length == 0u || (length % 4u) != 0u) {
        c->sc.result_release(result);
        return 0;
    }
    VkShaderModuleCreateInfo smci = {0};
    smci.sType = VK_STRUCTURE_TYPE_SHADER_MODULE_CREATE_INFO;
    smci.codeSize = length;
    smci.pCode = (const uint32_t *)(const void *)bytes;
    VkResult res = c->vk.CreateShaderModule(c->device, &smci, NULL, out_module);
    c->sc.result_release(result);
    return res == VK_SUCCESS;
}

static int build_graphics_pipeline(Context *c, VkShaderModule vs, VkShaderModule fs,
                                   VkPipeline *out_pipeline) {
    VkPipelineShaderStageCreateInfo stages[2] = {0};
    stages[0].sType = VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO;
    stages[0].stage = VK_SHADER_STAGE_VERTEX_BIT;
    stages[0].module = vs;
    stages[0].pName = "main";
    stages[1].sType = VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO;
    stages[1].stage = VK_SHADER_STAGE_FRAGMENT_BIT;
    stages[1].module = fs;
    stages[1].pName = "main";

    VkPipelineVertexInputStateCreateInfo vertex_input = {0};
    vertex_input.sType = VK_STRUCTURE_TYPE_PIPELINE_VERTEX_INPUT_STATE_CREATE_INFO;

    VkPipelineInputAssemblyStateCreateInfo input_assembly = {0};
    input_assembly.sType = VK_STRUCTURE_TYPE_PIPELINE_INPUT_ASSEMBLY_STATE_CREATE_INFO;
    input_assembly.topology = VK_PRIMITIVE_TOPOLOGY_TRIANGLE_LIST;
    input_assembly.primitiveRestartEnable = VK_FALSE;

    VkPipelineViewportStateCreateInfo viewport_state = {0};
    viewport_state.sType = VK_STRUCTURE_TYPE_PIPELINE_VIEWPORT_STATE_CREATE_INFO;
    viewport_state.viewportCount = 1;
    viewport_state.scissorCount = 1;

    VkPipelineRasterizationStateCreateInfo raster = {0};
    raster.sType = VK_STRUCTURE_TYPE_PIPELINE_RASTERIZATION_STATE_CREATE_INFO;
    raster.depthClampEnable = VK_FALSE;
    raster.rasterizerDiscardEnable = VK_FALSE;
    raster.polygonMode = VK_POLYGON_MODE_FILL;
    raster.cullMode = VK_CULL_MODE_NONE;
    raster.frontFace = VK_FRONT_FACE_COUNTER_CLOCKWISE;
    raster.depthBiasEnable = VK_FALSE;
    raster.lineWidth = 1.0f;

    VkPipelineMultisampleStateCreateInfo multisample = {0};
    multisample.sType = VK_STRUCTURE_TYPE_PIPELINE_MULTISAMPLE_STATE_CREATE_INFO;
    multisample.rasterizationSamples = VK_SAMPLE_COUNT_1_BIT;
    multisample.sampleShadingEnable = VK_FALSE;

    VkPipelineColorBlendAttachmentState blend_attachment = {0};
    blend_attachment.blendEnable = VK_TRUE;
    blend_attachment.srcColorBlendFactor = VK_BLEND_FACTOR_SRC_ALPHA;
    blend_attachment.dstColorBlendFactor = VK_BLEND_FACTOR_ONE_MINUS_SRC_ALPHA;
    blend_attachment.colorBlendOp = VK_BLEND_OP_ADD;
    blend_attachment.srcAlphaBlendFactor = VK_BLEND_FACTOR_ONE;
    blend_attachment.dstAlphaBlendFactor = VK_BLEND_FACTOR_ONE_MINUS_SRC_ALPHA;
    blend_attachment.alphaBlendOp = VK_BLEND_OP_ADD;
    blend_attachment.colorWriteMask =
        VK_COLOR_COMPONENT_R_BIT | VK_COLOR_COMPONENT_G_BIT | VK_COLOR_COMPONENT_B_BIT |
        VK_COLOR_COMPONENT_A_BIT;

    VkPipelineColorBlendStateCreateInfo color_blend = {0};
    color_blend.sType = VK_STRUCTURE_TYPE_PIPELINE_COLOR_BLEND_STATE_CREATE_INFO;
    color_blend.logicOpEnable = VK_FALSE;
    color_blend.logicOp = 0;
    color_blend.attachmentCount = 1;
    color_blend.pAttachments = &blend_attachment;

    static const uint32_t dynamic_states[2] = {VK_DYNAMIC_STATE_VIEWPORT, VK_DYNAMIC_STATE_SCISSOR};
    VkPipelineDynamicStateCreateInfo dynamic_state = {0};
    dynamic_state.sType = VK_STRUCTURE_TYPE_PIPELINE_DYNAMIC_STATE_CREATE_INFO;
    dynamic_state.dynamicStateCount = 2;
    dynamic_state.pDynamicStates = dynamic_states;

    VkGraphicsPipelineCreateInfo gpci = {0};
    gpci.sType = VK_STRUCTURE_TYPE_GRAPHICS_PIPELINE_CREATE_INFO;
    gpci.stageCount = 2;
    gpci.pStages = stages;
    gpci.pVertexInputState = &vertex_input;
    gpci.pInputAssemblyState = &input_assembly;
    gpci.pTessellationState = NULL;
    gpci.pViewportState = &viewport_state;
    gpci.pRasterizationState = &raster;
    gpci.pMultisampleState = &multisample;
    gpci.pDepthStencilState = NULL;
    gpci.pColorBlendState = &color_blend;
    gpci.pDynamicState = &dynamic_state;
    gpci.layout = c->pipe_layout;
    gpci.renderPass = c->render_pass;
    gpci.subpass = 0;
    gpci.basePipelineHandle = VK_NULL_HANDLE;
    gpci.basePipelineIndex = -1;
    return c->vk.CreateGraphicsPipelines(c->device, VK_NULL_HANDLE, 1, &gpci, NULL,
                                         out_pipeline) == VK_SUCCESS;
}

static int install_shaders(Context *c, const char *vertex_source, const char *fragment_source) {
    VkShaderModule vs = VK_NULL_HANDLE;
    VkShaderModule fs = VK_NULL_HANDLE;
    if (!compile_stage(c, vertex_source, 0, "plasma_vertex.glsl", &vs)) {
        return 0;
    }
    if (!compile_stage(c, fragment_source, 1, "plasma_fragment.glsl", &fs)) {
        c->vk.DestroyShaderModule(c->device, vs, NULL);
        return 0;
    }
    VkPipeline pipeline = VK_NULL_HANDLE;
    if (!build_graphics_pipeline(c, vs, fs, &pipeline)) {
        c->vk.DestroyShaderModule(c->device, vs, NULL);
        c->vk.DestroyShaderModule(c->device, fs, NULL);
        return 0;
    }
    c->vk.DeviceWaitIdle(c->device);
    if (c->pipeline != VK_NULL_HANDLE) {
        c->vk.DestroyPipeline(c->device, c->pipeline, NULL);
    }
    if (c->vs_module != VK_NULL_HANDLE) {
        c->vk.DestroyShaderModule(c->device, c->vs_module, NULL);
    }
    if (c->fs_module != VK_NULL_HANDLE) {
        c->vk.DestroyShaderModule(c->device, c->fs_module, NULL);
    }
    c->pipeline = pipeline;
    c->vs_module = vs;
    c->fs_module = fs;
    return 1;
}

/* --- Vulkan resource setup ------------------------------------------------ */

static int create_render_pass(Context *c) {
    VkAttachmentDescription attachment = {0};
    attachment.format = VK_FORMAT_R8G8B8A8_UNORM;
    attachment.samples = VK_SAMPLE_COUNT_1_BIT;
    attachment.loadOp = VK_ATTACHMENT_LOAD_OP_CLEAR;
    attachment.storeOp = VK_ATTACHMENT_STORE_OP_STORE;
    attachment.stencilLoadOp = 1; /* DONT_CARE */
    attachment.stencilStoreOp = 1;
    attachment.initialLayout = VK_IMAGE_LAYOUT_UNDEFINED;
    attachment.finalLayout = VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL;

    VkAttachmentReference color_ref = {0};
    color_ref.attachment = 0;
    color_ref.layout = VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL;

    VkSubpassDescription subpass = {0};
    subpass.flags = 0;
    subpass.pipelineBindPoint = 0; /* GRAPHICS */
    subpass.inputAttachmentCount = 0;
    subpass.colorAttachmentCount = 1;
    subpass.pColorAttachments = &color_ref;

    VkSubpassDependency dependencies[2] = {0};
    dependencies[0].srcSubpass = VK_SUBPASS_EXTERNAL;
    dependencies[0].dstSubpass = 0;
    dependencies[0].srcStageMask = VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT;
    dependencies[0].dstStageMask = VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT;
    dependencies[0].srcAccessMask = 0;
    dependencies[0].dstAccessMask = VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT;
    dependencies[1].srcSubpass = 0;
    dependencies[1].dstSubpass = VK_SUBPASS_EXTERNAL;
    dependencies[1].srcStageMask = VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT;
    dependencies[1].dstStageMask = VK_PIPELINE_STAGE_TRANSFER_BIT;
    dependencies[1].srcAccessMask = VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT;
    dependencies[1].dstAccessMask = VK_ACCESS_TRANSFER_READ_BIT;

    VkRenderPassCreateInfo rpci = {0};
    rpci.sType = VK_STRUCTURE_TYPE_RENDER_PASS_CREATE_INFO;
    rpci.attachmentCount = 1;
    rpci.pAttachments = &attachment;
    rpci.subpassCount = 1;
    rpci.pSubpasses = &subpass;
    rpci.dependencyCount = 2;
    rpci.pDependencies = dependencies;
    return c->vk.CreateRenderPass(c->device, &rpci, NULL, &c->render_pass) == VK_SUCCESS;
}

static int create_descriptor_resources(Context *c) {
    VkDescriptorSetLayoutBinding tex_binding = {0};
    tex_binding.binding = 0;
    tex_binding.descriptorType = VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER;
    tex_binding.descriptorCount = 1;
    tex_binding.stageFlags = VK_SHADER_STAGE_ALL_GRAPHICS;
    VkDescriptorSetLayoutCreateInfo tex_layout_info = {0};
    tex_layout_info.sType = VK_STRUCTURE_TYPE_DESCRIPTOR_SET_LAYOUT_CREATE_INFO;
    tex_layout_info.bindingCount = 1;
    tex_layout_info.pBindings = &tex_binding;
    if (c->vk.CreateDescriptorSetLayout(c->device, &tex_layout_info, NULL, &c->tex_layout) != VK_SUCCESS) {
        return 0;
    }

    VkDescriptorSetLayoutBinding inst_binding = {0};
    inst_binding.binding = 0;
    inst_binding.descriptorType = VK_DESCRIPTOR_TYPE_STORAGE_BUFFER;
    inst_binding.descriptorCount = 1;
    inst_binding.stageFlags = VK_SHADER_STAGE_ALL_GRAPHICS;
    VkDescriptorSetLayoutCreateInfo inst_layout_info = {0};
    inst_layout_info.sType = VK_STRUCTURE_TYPE_DESCRIPTOR_SET_LAYOUT_CREATE_INFO;
    inst_layout_info.bindingCount = 1;
    inst_layout_info.pBindings = &inst_binding;
    if (c->vk.CreateDescriptorSetLayout(c->device, &inst_layout_info, NULL, &c->inst_layout) != VK_SUCCESS) {
        return 0;
    }

    VkPushConstantRange push_range = {0};
    push_range.stageFlags = VK_SHADER_STAGE_ALL_GRAPHICS;
    push_range.offset = 0;
    push_range.size = 64;
    VkDescriptorSetLayout set_layouts[2] = {c->tex_layout, c->inst_layout};
    VkPipelineLayoutCreateInfo plci = {0};
    plci.sType = VK_STRUCTURE_TYPE_PIPELINE_LAYOUT_CREATE_INFO;
    plci.setLayoutCount = 2;
    plci.pSetLayouts = set_layouts;
    plci.pushConstantRangeCount = 1;
    plci.pPushConstantRanges = &push_range;
    if (c->vk.CreatePipelineLayout(c->device, &plci, NULL, &c->pipe_layout) != VK_SUCCESS) {
        return 0;
    }

    VkDescriptorPoolSize pool_sizes[2] = {0};
    pool_sizes[0].type = VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER;
    pool_sizes[0].descriptorCount = PLASMA_TEXTURE_SETS;
    pool_sizes[1].type = VK_DESCRIPTOR_TYPE_STORAGE_BUFFER;
    pool_sizes[1].descriptorCount = 1;
    VkDescriptorPoolCreateInfo dpci = {0};
    dpci.sType = VK_STRUCTURE_TYPE_DESCRIPTOR_POOL_CREATE_INFO;
    dpci.maxSets = PLASMA_TEXTURE_SETS + 1u;
    dpci.poolSizeCount = 2;
    dpci.pPoolSizes = pool_sizes;
    if (c->vk.CreateDescriptorPool(c->device, &dpci, NULL, &c->desc_pool) != VK_SUCCESS) {
        return 0;
    }

    VkDescriptorSetAllocateInfo dsai = {0};
    dsai.sType = VK_STRUCTURE_TYPE_DESCRIPTOR_SET_ALLOCATE_INFO;
    dsai.descriptorPool = c->desc_pool;
    dsai.descriptorSetCount = 1;
    dsai.pSetLayouts = &c->inst_layout;
    if (c->vk.AllocateDescriptorSets(c->device, &dsai, &c->inst_set) != VK_SUCCESS) {
        return 0;
    }

    VkDescriptorSetLayout tex_layouts[PLASMA_TEXTURE_SETS];
    for (uint32_t i = 0; i < PLASMA_TEXTURE_SETS; i++) {
        tex_layouts[i] = c->tex_layout;
    }
    VkDescriptorSet tex_sets[PLASMA_TEXTURE_SETS];
    dsai.descriptorSetCount = PLASMA_TEXTURE_SETS;
    dsai.pSetLayouts = tex_layouts;
    if (c->vk.AllocateDescriptorSets(c->device, &dsai, tex_sets) != VK_SUCCESS) {
        return 0;
    }
    c->white_set = tex_sets[0];
    for (uint32_t i = 0; i < PLASMA_MAX_SLOTS; i++) {
        c->slot_sets[i] = tex_sets[i + 1u];
    }
    return 1;
}

static int ensure_target(Context *c, uint32_t width, uint32_t height) {
    if (c->target_image != VK_NULL_HANDLE && c->render_w == width && c->render_h == height &&
        c->last_frame != NULL) {
        return 1;
    }
    c->vk.DeviceWaitIdle(c->device);
    if (c->framebuffer != VK_NULL_HANDLE) {
        c->vk.DestroyFramebuffer(c->device, c->framebuffer, NULL);
        c->framebuffer = VK_NULL_HANDLE;
    }
    if (c->target_view != VK_NULL_HANDLE) {
        c->vk.DestroyImageView(c->device, c->target_view, NULL);
        c->target_view = VK_NULL_HANDLE;
    }
    if (c->target_image != VK_NULL_HANDLE) {
        c->vk.DestroyImage(c->device, c->target_image, NULL);
        c->target_image = VK_NULL_HANDLE;
    }
    if (c->target_memory != VK_NULL_HANDLE) {
        c->vk.FreeMemory(c->device, c->target_memory, NULL);
        c->target_memory = VK_NULL_HANDLE;
    }
    if (c->readback_buffer != VK_NULL_HANDLE) {
        c->vk.DestroyBuffer(c->device, c->readback_buffer, NULL);
        c->readback_buffer = VK_NULL_HANDLE;
    }
    if (c->readback_memory != VK_NULL_HANDLE) {
        c->vk.FreeMemory(c->device, c->readback_memory, NULL);
        c->readback_memory = VK_NULL_HANDLE;
    }
    free(c->last_frame);
    c->last_frame = NULL;
    c->readback_size = 0;
    c->render_w = 0;
    c->render_h = 0;

    uint64_t bytes64 = (uint64_t)width * (uint64_t)height * 4u;
    if (bytes64 == 0u || bytes64 > (uint64_t)(SIZE_MAX / 2u)) {
        return 0;
    }
    size_t bytes = (size_t)bytes64;
    if (!create_image(c, width, height,
                      VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT,
                      &c->target_image, &c->target_memory)) {
        return 0;
    }
    if (!create_image_view(c, c->target_image, &c->target_view)) {
        return 0;
    }
    VkFramebufferCreateInfo fbci = {0};
    fbci.sType = VK_STRUCTURE_TYPE_FRAMEBUFFER_CREATE_INFO;
    fbci.renderPass = c->render_pass;
    fbci.attachmentCount = 1;
    fbci.pAttachments = &c->target_view;
    fbci.width = width;
    fbci.height = height;
    fbci.layers = 1;
    if (c->vk.CreateFramebuffer(c->device, &fbci, NULL, &c->framebuffer) != VK_SUCCESS) {
        return 0;
    }
    if (!create_buffer(c, (VkDeviceSize)bytes, VK_BUFFER_USAGE_TRANSFER_DST_BIT,
                       VK_MEMORY_PROPERTY_HOST_VISIBLE_BIT | VK_MEMORY_PROPERTY_HOST_COHERENT_BIT,
                       &c->readback_buffer, &c->readback_memory)) {
        return 0;
    }
    c->readback_size = (VkDeviceSize)bytes;
    c->last_frame = (PlasmaTexel *)calloc((size_t)width * (size_t)height, sizeof(PlasmaTexel));
    if (!c->last_frame) {
        return 0;
    }
    c->render_w = width;
    c->render_h = height;
    return 1;
}

static int ensure_instance_buffer(Context *c, size_t count) {
    VkDeviceSize needed = (VkDeviceSize)(count ? count : 1u) * 64u;
    if (c->inst_buffer != VK_NULL_HANDLE && c->inst_capacity >= needed) {
        return 1;
    }
    if (c->inst_mapped != NULL && c->inst_memory != VK_NULL_HANDLE) {
        c->vk.UnmapMemory(c->device, c->inst_memory);
        c->inst_mapped = NULL;
    }
    if (c->inst_buffer != VK_NULL_HANDLE) {
        c->vk.DestroyBuffer(c->device, c->inst_buffer, NULL);
        c->inst_buffer = VK_NULL_HANDLE;
    }
    if (c->inst_memory != VK_NULL_HANDLE) {
        c->vk.FreeMemory(c->device, c->inst_memory, NULL);
        c->inst_memory = VK_NULL_HANDLE;
    }
    c->inst_capacity = 0;
    if (!create_buffer(c, needed, VK_BUFFER_USAGE_STORAGE_BUFFER_BIT,
                       VK_MEMORY_PROPERTY_HOST_VISIBLE_BIT | VK_MEMORY_PROPERTY_HOST_COHERENT_BIT,
                       &c->inst_buffer, &c->inst_memory)) {
        return 0;
    }
    if (c->vk.MapMemory(c->device, c->inst_memory, 0, needed, 0, &c->inst_mapped) != VK_SUCCESS ||
        !c->inst_mapped) {
        c->vk.DestroyBuffer(c->device, c->inst_buffer, NULL);
        c->vk.FreeMemory(c->device, c->inst_memory, NULL);
        c->inst_buffer = VK_NULL_HANDLE;
        c->inst_memory = VK_NULL_HANDLE;
        c->inst_mapped = NULL;
        return 0;
    }
    c->inst_capacity = needed;
    update_instance_descriptor(c);
    return 1;
}

static void remove_texture_slot(Context *c, uint32_t slot) {
    destroy_gpu_texture(c, &c->slots[slot].gpu);
    update_texture_descriptor(c, c->slot_sets[slot], c->white_tex.view, c->white_tex.sampler);
    c->slots[slot].revision = 0;
    c->slots[slot].generation = 0;
}

static int upload_texture_slot(Context *c, const PlasmaTextureUploadDesc *desc, const PlasmaTexel *pixels) {
    uint32_t slot = desc->texture_slot;
    /* Pixel format 0/1 is accepted; 2D samples raw bytes as UNORM for software parity. */
    GpuTexture next = {0};
    if (!gpu_texture_upload(c, &next, desc->width, desc->height, pixels, desc->filter_mode,
                            desc->wrap_u, desc->wrap_v)) {
        return 0;
    }
    destroy_gpu_texture(c, &c->slots[slot].gpu);
    c->slots[slot].gpu = next;
    c->slots[slot].revision = desc->revision;
    c->slots[slot].generation = desc->generation;
    update_texture_descriptor(c, c->slot_sets[slot], next.view, next.sampler);
    return 1;
}

/* --- Device setup --------------------------------------------------------- */

static int select_physical_device(Context *c) {
    uint32_t count = 0;
    if (c->vk.EnumeratePhysicalDevices(c->instance, &count, NULL) != VK_SUCCESS || count == 0u) {
        return 0;
    }
    if (count > 8u) {
        count = 8u;
    }
    VkPhysicalDevice devices[8];
    if (c->vk.EnumeratePhysicalDevices(c->instance, &count, devices) != VK_SUCCESS) {
        return 0;
    }
    for (uint32_t d = 0; d < count; d++) {
        uint32_t family_count = 0;
        c->vk.GetPhysicalDeviceQueueFamilyProperties(devices[d], &family_count, NULL);
        if (family_count == 0u) {
            continue;
        }
        if (family_count > 16u) {
            family_count = 16u;
        }
        VkQueueFamilyProperties families[16];
        c->vk.GetPhysicalDeviceQueueFamilyProperties(devices[d], &family_count, families);
        for (uint32_t f = 0; f < family_count; f++) {
            if ((families[f].queueFlags & VK_QUEUE_GRAPHICS_BIT) != 0u && families[f].queueCount > 0u) {
                c->phys = devices[d];
                c->queue_family = f;
                return 1;
            }
        }
    }
    return 0;
}

static int create_device(Context *c) {
    if (!select_physical_device(c)) {
        return 0;
    }
    VkPhysicalDeviceFeatures available = {0};
    c->vk.GetPhysicalDeviceFeatures(c->phys, &available);
    VkPhysicalDeviceFeatures enabled = {0};
    /* index 25 = vertexPipelineStoresAndAtomics */
    enabled.features[25] = available.features[25];

    c->vk.GetPhysicalDeviceMemoryProperties(c->phys, &c->mem_props);

    float priority = 1.0f;
    VkDeviceQueueCreateInfo qci = {0};
    qci.sType = VK_STRUCTURE_TYPE_DEVICE_QUEUE_CREATE_INFO;
    qci.queueFamilyIndex = c->queue_family;
    qci.queueCount = 1;
    qci.pQueuePriorities = &priority;
    VkDeviceCreateInfo dci = {0};
    dci.sType = VK_STRUCTURE_TYPE_DEVICE_CREATE_INFO;
    dci.queueCreateInfoCount = 1;
    dci.pQueueCreateInfos = &qci;
    dci.pEnabledFeatures = &enabled;
    if (c->vk.CreateDevice(c->phys, &dci, NULL, &c->device) != VK_SUCCESS) {
        return 0;
    }
    c->vk.GetDeviceQueue(c->device, c->queue_family, 0, &c->queue);
    if (!c->queue) {
        return 0;
    }
    return 1;
}

/* --- X11 setup and input translation -------------------------------------- */

static uint32_t map_keysym(unsigned long keysym) {
    if (keysym >= (unsigned long)'a' && keysym <= (unsigned long)'z') {
        return (uint32_t)keysym;
    }
    if (keysym >= (unsigned long)'A' && keysym <= (unsigned long)'Z') {
        return (uint32_t)(keysym - (unsigned long)'A' + (unsigned long)'a');
    }
    if (keysym >= 0x20ul && keysym <= 0x7Eul) {
        return (uint32_t)keysym;
    }
    if (keysym >= 0xFFBEul && keysym <= 0xFFC9ul) {
        return PLASMA_KEY_F1 + (uint32_t)(keysym - 0xFFBEul);
    }
    switch (keysym) {
    case 0xFF52ul: return PLASMA_KEY_ARROW_UP;
    case 0xFF54ul: return PLASMA_KEY_ARROW_DOWN;
    case 0xFF51ul: return PLASMA_KEY_ARROW_LEFT;
    case 0xFF53ul: return PLASMA_KEY_ARROW_RIGHT;
    case 0xFF0Dul:
    case 0xFF8Dul: return PLASMA_KEY_ENTER;
    case 0xFF1Bul: return PLASMA_KEY_ESCAPE;
    case 0xFF08ul: return PLASMA_KEY_BACKSPACE;
    case 0xFF09ul: return PLASMA_KEY_TAB;
    case 0xFF63ul: return PLASMA_KEY_INSERT;
    case 0xFFFFul: return PLASMA_KEY_DELETE;
    case 0xFF50ul: return PLASMA_KEY_HOME;
    case 0xFF57ul: return PLASMA_KEY_END;
    case 0xFF55ul: return PLASMA_KEY_PAGE_UP;
    case 0xFF56ul: return PLASMA_KEY_PAGE_DOWN;
    default: break;
    }
    if (keysym >= 0x01000000ul && keysym <= 0x0110FFFFul) {
        return (uint32_t)(keysym - 0x01000000ul);
    }
    if (keysym >= 0xA0ul && keysym <= 0xFFul) {
        return (uint32_t)keysym;
    }
    return 0;
}

static uint32_t translate_mods(unsigned int state) {
    uint32_t mods = 0;
    if ((state & (1u << 0)) != 0u) { /* ShiftMask */
        mods |= PLASMA_MOD_SHIFT;
    }
    if ((state & (1u << 2)) != 0u) { /* ControlMask */
        mods |= PLASMA_MOD_CTRL;
    }
    if ((state & (1u << 3)) != 0u) { /* Mod1Mask */
        mods |= PLASMA_MOD_ALT;
    }
    if ((state & (1u << 6)) != 0u) { /* Mod4Mask */
        mods |= PLASMA_MOD_SUPER;
    }
    return mods;
}

static int translate_xevent(Context *c, const XEventLike *ev, PlasmaNativeEvent *out) {
    memset(out, 0, sizeof(*out));
    const int type = ev->key.type;
    switch (type) {
    case 2: /* KeyPress */
    case 3: { /* KeyRelease */
        char buf[16];
        unsigned long keysym = 0;
        c->x11.lookup_string(&ev->key, buf, (int)sizeof(buf), &keysym, NULL);
        uint32_t code = map_keysym(keysym);
        if (code == 0u) {
            return 0;
        }
        out->kind = type == 2 ? PLASMA_EVENT_KEY_DOWN : PLASMA_EVENT_KEY_UP;
        out->code = code;
        out->mods = translate_mods(ev->key.state);
        return 1;
    }
    case 4: /* ButtonPress */
    case 5: { /* ButtonRelease */
        unsigned int button = ev->pointer.detail;
        if (button >= 4u && button <= 7u) {
            if (type == 5) {
                return 0;
            }
            static const uint32_t scroll_kinds[4] = {
                PLASMA_EVENT_SCROLL_UP,
                PLASMA_EVENT_SCROLL_DOWN,
                PLASMA_EVENT_SCROLL_LEFT,
                PLASMA_EVENT_SCROLL_RIGHT,
            };
            out->kind = scroll_kinds[button - 4u];
            out->code = 0;
            out->x = (float)ev->pointer.x;
            out->y = (float)ev->pointer.y;
            out->mods = translate_mods(ev->pointer.state);
            return 1;
        }
        if (button >= 1u && button <= 3u) {
            out->kind = type == 4 ? PLASMA_EVENT_MOUSE_DOWN : PLASMA_EVENT_MOUSE_UP;
            out->code = button - 1u;
            out->x = (float)ev->pointer.x;
            out->y = (float)ev->pointer.y;
            out->mods = translate_mods(ev->pointer.state);
            return 1;
        }
        return 0;
    }
    case 6: /* MotionNotify */
        out->kind = PLASMA_EVENT_MOUSE_MOVE;
        out->code = 0;
        out->x = (float)ev->pointer.x;
        out->y = (float)ev->pointer.y;
        out->mods = translate_mods(ev->pointer.state);
        return 1;
    case 9: /* FocusIn */
        out->kind = PLASMA_EVENT_FOCUS_GAINED;
        return 1;
    case 10: /* FocusOut */
        out->kind = PLASMA_EVENT_FOCUS_LOST;
        return 1;
    case 22: /* ConfigureNotify */
        out->kind = PLASMA_EVENT_RESIZE;
        out->x = (float)ev->configure.width;
        out->y = (float)ev->configure.height;
        if (ev->configure.width > 0 && ev->configure.height > 0) {
            c->window_w = (uint32_t)ev->configure.width;
            c->window_h = (uint32_t)ev->configure.height;
        }
        return 1;
    case 33: /* ClientMessage */
        if (ev->client.message_type == c->wm_protocols &&
            (unsigned long)ev->client.data[0] == c->wm_delete_window) {
            out->kind = PLASMA_EVENT_CLOSE;
            return 1;
        }
        return 0;
    default:
        return 0;
    }
}

static int x11_setup(Context *c, const char *title) {
    if (!x11_load(&c->x11)) {
        return 0;
    }
    c->x_display = c->x11.open_display(NULL);
    if (!c->x_display) {
        return 0;
    }
    int screen = c->x11.default_screen(c->x_display);
    c->x_depth = c->x11.default_depth(c->x_display, screen);
    c->x_visual = c->x11.default_visual(c->x_display, screen);
    unsigned long root = c->x11.default_root_window(c->x_display);
    c->x_window = c->x11.create_simple_window(c->x_display, root, 0, 0, c->window_w, c->window_h,
                                              0, 0, 0);
    if (!c->x_window) {
        return 0;
    }
    c->x11.store_name(c->x_display, c->x_window, title ? title : "Plasma");
    long mask = (1L << 0) | (1L << 1) | (1L << 2) | (1L << 3) | (1L << 6) | (1L << 15) |
                (1L << 17) | (1L << 21);
    c->x11.select_input(c->x_display, c->x_window, mask);
    c->wm_protocols = c->x11.intern_atom(c->x_display, "WM_PROTOCOLS", 0);
    c->wm_delete_window = c->x11.intern_atom(c->x_display, "WM_DELETE_WINDOW", 0);
    if (c->wm_delete_window != 0ul) {
        c->x11.set_wm_protocols(c->x_display, c->x_window, &c->wm_delete_window, 1);
    }
    c->x11.map_window(c->x_display, c->x_window);
    c->x_gc = c->x11.create_gc(c->x_display, c->x_window, 0, NULL);
    if (!c->x_gc) {
        return 0;
    }
    c->x11.flush(c->x_display);
    return 1;
}

/* --- Teardown ------------------------------------------------------------- */

static void destroy_context(Context *c) {
    if (!c) {
        return;
    }
    if (c->device != VK_NULL_HANDLE) {
        c->vk.DeviceWaitIdle(c->device);
    }
    if (c->device != VK_NULL_HANDLE) {
        if (c->pipeline != VK_NULL_HANDLE) {
            c->vk.DestroyPipeline(c->device, c->pipeline, NULL);
        }
        if (c->vs_module != VK_NULL_HANDLE) {
            c->vk.DestroyShaderModule(c->device, c->vs_module, NULL);
        }
        if (c->fs_module != VK_NULL_HANDLE) {
            c->vk.DestroyShaderModule(c->device, c->fs_module, NULL);
        }
        if (c->framebuffer != VK_NULL_HANDLE) {
            c->vk.DestroyFramebuffer(c->device, c->framebuffer, NULL);
        }
        if (c->target_view != VK_NULL_HANDLE) {
            c->vk.DestroyImageView(c->device, c->target_view, NULL);
        }
        if (c->target_image != VK_NULL_HANDLE) {
            c->vk.DestroyImage(c->device, c->target_image, NULL);
        }
        if (c->target_memory != VK_NULL_HANDLE) {
            c->vk.FreeMemory(c->device, c->target_memory, NULL);
        }
        if (c->readback_buffer != VK_NULL_HANDLE) {
            c->vk.DestroyBuffer(c->device, c->readback_buffer, NULL);
        }
        if (c->readback_memory != VK_NULL_HANDLE) {
            c->vk.FreeMemory(c->device, c->readback_memory, NULL);
        }
        if (c->inst_mapped != NULL && c->inst_memory != VK_NULL_HANDLE) {
            c->vk.UnmapMemory(c->device, c->inst_memory);
        }
        if (c->inst_buffer != VK_NULL_HANDLE) {
            c->vk.DestroyBuffer(c->device, c->inst_buffer, NULL);
        }
        if (c->inst_memory != VK_NULL_HANDLE) {
            c->vk.FreeMemory(c->device, c->inst_memory, NULL);
        }
        destroy_gpu_texture(c, &c->white_tex);
        for (uint32_t i = 0; i < PLASMA_MAX_SLOTS; i++) {
            destroy_gpu_texture(c, &c->slots[i].gpu);
        }
        if (c->desc_pool != VK_NULL_HANDLE) {
            c->vk.DestroyDescriptorPool(c->device, c->desc_pool, NULL);
        }
        if (c->pipe_layout != VK_NULL_HANDLE) {
            c->vk.DestroyPipelineLayout(c->device, c->pipe_layout, NULL);
        }
        if (c->inst_layout != VK_NULL_HANDLE) {
            c->vk.DestroyDescriptorSetLayout(c->device, c->inst_layout, NULL);
        }
        if (c->tex_layout != VK_NULL_HANDLE) {
            c->vk.DestroyDescriptorSetLayout(c->device, c->tex_layout, NULL);
        }
        if (c->render_pass != VK_NULL_HANDLE) {
            c->vk.DestroyRenderPass(c->device, c->render_pass, NULL);
        }
        if (c->cmd_pool != VK_NULL_HANDLE) {
            c->vk.DestroyCommandPool(c->device, c->cmd_pool, NULL);
        }
        if (c->device != VK_NULL_HANDLE) {
            c->vk.DestroyDevice(c->device, NULL);
        }
    }
    if (c->instance != VK_NULL_HANDLE) {
        c->vk.DestroyInstance(c->instance, NULL);
    }
    free(c->last_frame);
    if (c->x11.lib) {
        if (c->x_image) {
            c->x11.destroy_image(c->x_image);
        }
        if (c->x_gc && c->x_display) {
            c->x11.free_gc(c->x_display, c->x_gc);
        }
        if (c->x_window && c->x_display) {
            c->x11.destroy_window(c->x_display, c->x_window);
        }
        if (c->x_display) {
            c->x11.close_display(c->x_display);
        }
        dlclose(c->x11.lib);
    }
    if (c->shader_compiler && c->sc.compiler_release) {
        c->sc.compiler_release(c->shader_compiler);
    }
    if (c->sc.lib) {
        dlclose(c->sc.lib);
    }
    if (c->vk.lib) {
        dlclose(c->vk.lib);
    }
    free(c);
}

/* --- Exported API --------------------------------------------------------- */

int32_t plasma_linux_vulkan_available(void) {
    VkApi api;
    if (!vk_load(&api)) {
        return 0;
    }
    int available = 0;
    VkInstance instance = VK_NULL_HANDLE;
    VkApplicationInfo app = {0};
    app.sType = VK_STRUCTURE_TYPE_APPLICATION_INFO;
    app.pApplicationName = "plasma";
    app.applicationVersion = 1;
    app.pEngineName = "plasma";
    app.engineVersion = 1;
    app.apiVersion = VK_API_VERSION_1_0;
    VkInstanceCreateInfo ici = {0};
    ici.sType = VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO;
    ici.pApplicationInfo = &app;
    if (api.CreateInstance(&ici, NULL, &instance) != VK_SUCCESS) {
        goto done;
    }
    uint32_t count = 0;
    if (api.EnumeratePhysicalDevices(instance, &count, NULL) != VK_SUCCESS || count == 0u) {
        goto done;
    }
    if (count > 8u) {
        count = 8u;
    }
    VkPhysicalDevice devices[8];
    if (api.EnumeratePhysicalDevices(instance, &count, devices) != VK_SUCCESS) {
        goto done;
    }
    for (uint32_t d = 0; d < count && !available; d++) {
        uint32_t family_count = 0;
        api.GetPhysicalDeviceQueueFamilyProperties(devices[d], &family_count, NULL);
        if (family_count == 0u) {
            continue;
        }
        if (family_count > 16u) {
            family_count = 16u;
        }
        VkQueueFamilyProperties families[16];
        api.GetPhysicalDeviceQueueFamilyProperties(devices[d], &family_count, families);
        uint32_t chosen = 0;
        int found = 0;
        for (uint32_t f = 0; f < family_count; f++) {
            if ((families[f].queueFlags & VK_QUEUE_GRAPHICS_BIT) != 0u && families[f].queueCount > 0u) {
                chosen = f;
                found = 1;
                break;
            }
        }
        if (!found) {
            continue;
        }
        float priority = 1.0f;
        VkDeviceQueueCreateInfo qci = {0};
        qci.sType = VK_STRUCTURE_TYPE_DEVICE_QUEUE_CREATE_INFO;
        qci.queueFamilyIndex = chosen;
        qci.queueCount = 1;
        qci.pQueuePriorities = &priority;
        VkDeviceCreateInfo dci = {0};
        dci.sType = VK_STRUCTURE_TYPE_DEVICE_CREATE_INFO;
        dci.queueCreateInfoCount = 1;
        dci.pQueueCreateInfos = &qci;
        VkDevice device = VK_NULL_HANDLE;
        if (api.CreateDevice(devices[d], &dci, NULL, &device) == VK_SUCCESS) {
            VkQueue queue = VK_NULL_HANDLE;
            api.GetDeviceQueue(device, chosen, 0, &queue);
            available = queue != VK_NULL_HANDLE;
            api.DestroyDevice(device, NULL);
        }
    }
done:
    if (instance != VK_NULL_HANDLE) {
        api.DestroyInstance(instance, NULL);
    }
    dlclose(api.lib);
    return available;
}

uint64_t plasma_linux_context_create(uint32_t headless, const char *title, uint32_t width, uint32_t height) {
    Context *c = (Context *)calloc(1, sizeof(Context));
    if (!c) {
        return 0;
    }
    c->headless = headless != 0u;
    c->window_w = width > 0u ? width : 640u;
    c->window_h = height > 0u ? height : 360u;
    if (c->window_w > PLASMA_MAX_RENDER_DIM || c->window_h > PLASMA_MAX_RENDER_DIM) {
        free(c);
        return 0;
    }

    if (!vk_load(&c->vk)) {
        destroy_context(c);
        return 0;
    }
    VkApplicationInfo app = {0};
    app.sType = VK_STRUCTURE_TYPE_APPLICATION_INFO;
    app.pApplicationName = "plasma";
    app.applicationVersion = 1;
    app.pEngineName = "plasma";
    app.engineVersion = 1;
    app.apiVersion = VK_API_VERSION_1_0;
    VkInstanceCreateInfo ici = {0};
    ici.sType = VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO;
    ici.pApplicationInfo = &app;
    if (c->vk.CreateInstance(&ici, NULL, &c->instance) != VK_SUCCESS) {
        destroy_context(c);
        return 0;
    }
    if (!create_device(c)) {
        destroy_context(c);
        return 0;
    }

    VkCommandPoolCreateInfo cpci = {0};
    cpci.sType = VK_STRUCTURE_TYPE_COMMAND_POOL_CREATE_INFO;
    cpci.flags = VK_COMMAND_POOL_CREATE_RESET_COMMAND_BUFFER_BIT;
    cpci.queueFamilyIndex = c->queue_family;
    if (c->vk.CreateCommandPool(c->device, &cpci, NULL, &c->cmd_pool) != VK_SUCCESS) {
        destroy_context(c);
        return 0;
    }
    VkCommandBufferAllocateInfo cbai = {0};
    cbai.sType = VK_STRUCTURE_TYPE_COMMAND_BUFFER_ALLOCATE_INFO;
    cbai.commandPool = c->cmd_pool;
    cbai.level = VK_COMMAND_BUFFER_LEVEL_PRIMARY;
    cbai.commandBufferCount = 1;
    if (c->vk.AllocateCommandBuffers(c->device, &cbai, &c->cmd) != VK_SUCCESS) {
        destroy_context(c);
        return 0;
    }

    if (!shaderc_load(&c->sc)) {
        destroy_context(c);
        return 0;
    }
    c->shader_compiler = c->sc.compiler_initialize();
    if (!c->shader_compiler) {
        destroy_context(c);
        return 0;
    }

    if (!create_render_pass(c) || !create_descriptor_resources(c)) {
        destroy_context(c);
        return 0;
    }

    PlasmaTexel white_pixel = {255u, 255u, 255u, 255u};
    if (!gpu_texture_upload(c, &c->white_tex, 1, 1, &white_pixel, 0, 0, 0)) {
        destroy_context(c);
        return 0;
    }
    update_texture_descriptor(c, c->white_set, c->white_tex.view, c->white_tex.sampler);
    for (uint32_t i = 0; i < PLASMA_MAX_SLOTS; i++) {
        update_texture_descriptor(c, c->slot_sets[i], c->white_tex.view, c->white_tex.sampler);
    }

    if (!install_shaders(c, BUILTIN_VERTEX_GLSL, BUILTIN_FRAGMENT_GLSL)) {
        destroy_context(c);
        return 0;
    }

    if (!c->headless && !x11_setup(c, title)) {
        destroy_context(c);
        return 0;
    }
    return handle_from_context(c);
}

void plasma_linux_context_destroy(uint64_t handle) {
    destroy_context(context_from_handle(handle));
}

uint32_t plasma_linux_width(uint64_t handle) {
    Context *c = context_from_handle(handle);
    return c ? c->window_w : 0u;
}

uint32_t plasma_linux_height(uint64_t handle) {
    Context *c = context_from_handle(handle);
    return c ? c->window_h : 0u;
}

uint32_t plasma_linux_poll_events(uint64_t handle, PlasmaNativeEvent *out, size_t cap) {
    Context *c = context_from_handle(handle);
    if (!c || c->headless || !c->x11.lib || !c->x_display || !out || cap == 0u) {
        return 0u;
    }
    uint32_t count = 0;
    while ((size_t)count < cap && c->x11.pending(c->x_display) > 0) {
        XEventLike event = {0};
        c->x11.next_event(c->x_display, &event);
        PlasmaNativeEvent translated;
        if (translate_xevent(c, &event, &translated)) {
            out[count++] = translated;
        }
    }
    return count;
}

int32_t plasma_linux_set_shader_glsl(uint64_t handle, const char *vertex_source, const char *fragment_source) {
    Context *c = context_from_handle(handle);
    if (!c) {
        return -1;
    }
    const char *vs = (vertex_source && vertex_source[0] != '\0') ? vertex_source : BUILTIN_VERTEX_GLSL;
    const char *fs = (fragment_source && fragment_source[0] != '\0') ? fragment_source : BUILTIN_FRAGMENT_GLSL;
    return install_shaders(c, vs, fs) ? 0 : -1;
}

int32_t plasma_linux_present_2d(uint64_t handle,
                                const PlasmaDrawListHeader *header,
                                const PlasmaSceneUniforms *uniforms,
                                const PlasmaInstance2D *instances, size_t instance_count,
                                const PlasmaTextureUploadDesc *uploads, size_t upload_count,
                                const PlasmaTexel *pixels, size_t pixel_count) {
    Context *c = context_from_handle(handle);
    if (!c || !header || !uniforms) {
        return -1;
    }
    if (header->magic != PLASMA_DRAW_LIST_MAGIC || header->version != PLASMA_DRAW_LIST_VERSION) {
        return -1;
    }
    if ((instance_count > 0u && !instances) || (upload_count > 0u && !uploads)) {
        return -1;
    }
    if (instance_count > (size_t)UINT32_MAX) {
        return -1;
    }
    if (c->vk.DeviceWaitIdle(c->device) != VK_SUCCESS) {
        return -1;
    }

    /* Apply texture uploads/removals in order with a sequential pixel cursor. */
    size_t cursor = 0;
    for (size_t i = 0; i < upload_count; i++) {
        const PlasmaTextureUploadDesc *desc = &uploads[i];
        if ((desc->flags & 1u) != 0u) {
            if (desc->texture_slot < PLASMA_MAX_SLOTS) {
                remove_texture_slot(c, desc->texture_slot);
            }
            continue;
        }
        if (desc->width > 0u && desc->height > 0u) {
            uint64_t count64 = (uint64_t)desc->width * (uint64_t)desc->height;
            if (count64 > (uint64_t)SIZE_MAX ||
                cursor > pixel_count ||
                (size_t)count64 > pixel_count - cursor) {
                return -1;
            }
            size_t texels = (size_t)count64;
            if (texels > 0u && !pixels) {
                return -1;
            }
            const PlasmaTexel *source = texels > 0u ? pixels + cursor : NULL;
            if (desc->texture_slot < PLASMA_MAX_SLOTS) {
                if (!upload_texture_slot(c, desc, source)) {
                    return -1;
                }
            }
            cursor += texels;
        }
    }

    uint32_t rw = header->viewport_width;
    uint32_t rh = header->viewport_height;
    if (rw == 0u || rh == 0u) {
        rw = c->window_w;
        rh = c->window_h;
    }
    if (rw == 0u || rh == 0u || rw > PLASMA_MAX_RENDER_DIM || rh > PLASMA_MAX_RENDER_DIM) {
        return -1;
    }
    if (!ensure_target(c, rw, rh)) {
        return -1;
    }

    size_t valid_count = 0;
    for (size_t i = 0; i < instance_count; i++) {
        const PlasmaInstance2D *inst = &instances[i];
        if (!(inst->half_w > 0.0f) || !(inst->half_h > 0.0f)) {
            continue;
        }
        if ((inst->rgba & 0xFFu) == 0u) {
            continue;
        }
        valid_count++;
    }

    Run *runs = NULL;
    size_t run_count = 0;
    if (valid_count > 0u) {
        if (!ensure_instance_buffer(c, valid_count)) {
            return -1;
        }
        runs = (Run *)malloc(valid_count * sizeof(Run));
        if (!runs) {
            return -1;
        }
        PlasmaInstance2D *dst = (PlasmaInstance2D *)c->inst_mapped;
        size_t out_index = 0;
        for (size_t i = 0; i < instance_count; i++) {
            const PlasmaInstance2D *inst = &instances[i];
            if (!(inst->half_w > 0.0f) || !(inst->half_h > 0.0f)) {
                continue;
            }
            if ((inst->rgba & 0xFFu) == 0u) {
                continue;
            }
            memcpy(&dst[out_index], inst, sizeof(*inst));
            if (run_count > 0u && runs[run_count - 1u].atlas_id == inst->atlas_id) {
                runs[run_count - 1u].count++;
            } else {
                runs[run_count].atlas_id = inst->atlas_id;
                runs[run_count].first = (uint32_t)out_index;
                runs[run_count].count = 1;
                run_count++;
            }
            out_index++;
        }
    }

    uint32_t rgba = header->clear_rgba;
    VkClearValue clear = {0};
    clear.color[0] = (float)((rgba >> 24) & 0xFFu) / 255.0f;
    clear.color[1] = (float)((rgba >> 16) & 0xFFu) / 255.0f;
    clear.color[2] = (float)((rgba >> 8) & 0xFFu) / 255.0f;
    clear.color[3] = (float)(rgba & 0xFFu) / 255.0f;

    int ok = 0;
    if (begin_commands(c)) {
        VkRenderPassBeginInfo rpbi = {0};
        rpbi.sType = VK_STRUCTURE_TYPE_RENDER_PASS_BEGIN_INFO;
        rpbi.renderPass = c->render_pass;
        rpbi.framebuffer = c->framebuffer;
        rpbi.renderArea.offset.x = 0;
        rpbi.renderArea.offset.y = 0;
        rpbi.renderArea.extent.width = rw;
        rpbi.renderArea.extent.height = rh;
        rpbi.clearValueCount = 1;
        rpbi.pClearValues = &clear;
        c->vk.CmdBeginRenderPass(c->cmd, &rpbi, VK_SUBPASS_CONTENTS_INLINE);
        if (valid_count > 0u) {
            c->vk.CmdBindPipeline(c->cmd, 0, c->pipeline);
            VkViewport viewport = {0};
            viewport.x = 0.0f;
            viewport.y = 0.0f;
            viewport.width = (float)rw;
            viewport.height = (float)rh;
            viewport.minDepth = 0.0f;
            viewport.maxDepth = 1.0f;
            c->vk.CmdSetViewport(c->cmd, 0, 1, &viewport);
            VkRect2D scissor = {0};
            scissor.offset.x = 0;
            scissor.offset.y = 0;
            scissor.extent.width = rw;
            scissor.extent.height = rh;
            c->vk.CmdSetScissor(c->cmd, 0, 1, &scissor);
            c->vk.CmdPushConstants(c->cmd, c->pipe_layout, VK_SHADER_STAGE_ALL_GRAPHICS, 0, 64, uniforms);
            c->vk.CmdBindDescriptorSets(c->cmd, 0, c->pipe_layout, 1, 1, &c->inst_set, 0, NULL);
            for (size_t r = 0; r < run_count; r++) {
                uint32_t atlas_id = runs[r].atlas_id;
                VkDescriptorSet set = (atlas_id < PLASMA_MAX_SLOTS && c->slots[atlas_id].gpu.present)
                                          ? c->slot_sets[atlas_id]
                                          : c->white_set;
                c->vk.CmdBindDescriptorSets(c->cmd, 0, c->pipe_layout, 0, 1, &set, 0, NULL);
                c->vk.CmdDraw(c->cmd, 6, runs[r].count, 0, runs[r].first);
            }
        }
        c->vk.CmdEndRenderPass(c->cmd);
        cmd_image_barrier(c, c->target_image, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL,
                          VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT,
                          VK_PIPELINE_STAGE_TRANSFER_BIT, VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT,
                          VK_ACCESS_TRANSFER_READ_BIT);
        VkBufferImageCopy copy = {0};
        copy.bufferOffset = 0;
        copy.bufferRowLength = 0;
        copy.bufferImageHeight = 0;
        copy.imageSubresource.aspectMask = VK_IMAGE_ASPECT_COLOR_BIT;
        copy.imageSubresource.mipLevel = 0;
        copy.imageSubresource.baseArrayLayer = 0;
        copy.imageSubresource.layerCount = 1;
        copy.imageOffsetX = 0;
        copy.imageOffsetY = 0;
        copy.imageOffsetZ = 0;
        copy.imageExtentWidth = rw;
        copy.imageExtentHeight = rh;
        copy.imageExtentDepth = 1;
        c->vk.CmdCopyImageToBuffer(c->cmd, c->target_image, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL,
                                   c->readback_buffer, 1, &copy);
        if (c->vk.EndCommandBuffer(c->cmd) == VK_SUCCESS && submit_and_wait(c)) {
            void *mapped = NULL;
            if (c->vk.MapMemory(c->device, c->readback_memory, 0, c->readback_size, 0, &mapped) ==
                    VK_SUCCESS &&
                mapped) {
                memcpy(c->last_frame, mapped, (size_t)c->readback_size);
                c->vk.UnmapMemory(c->device, c->readback_memory);
                ok = 1;
            }
        }
    }
    free(runs);
    return ok ? 0 : -1;
}

int32_t plasma_linux_readback(uint64_t handle, PlasmaTexel *out, size_t count) {
    Context *c = context_from_handle(handle);
    if (!c || !out || c->render_w == 0u || c->render_h == 0u || !c->last_frame) {
        return -1;
    }
    size_t needed = (size_t)c->render_w * (size_t)c->render_h;
    if (count < needed) {
        return -1;
    }
    memcpy(out, c->last_frame, needed * sizeof(PlasmaTexel));
    return 0;
}

int32_t plasma_linux_present(uint64_t handle) {
    Context *c = context_from_handle(handle);
    if (!c) {
        return -1;
    }
    if (c->headless) {
        return 0;
    }
    if (!c->last_frame || c->render_w == 0u || c->render_h == 0u) {
        return 0;
    }
    if (!c->x11.lib || !c->x_display || !c->x_gc || !c->x_window) {
        return -1;
    }
    uint32_t ww = c->window_w;
    uint32_t wh = c->window_h;
    if (ww == 0u || wh == 0u) {
        return -1;
    }
    if (!c->x_image || c->x_image_w != ww || c->x_image_h != wh) {
        if (c->x_image) {
            c->x11.destroy_image(c->x_image);
            c->x_image = NULL;
        }
        if ((size_t)ww > SIZE_MAX / 4u || (size_t)wh > SIZE_MAX / ((size_t)ww * 4u)) {
            return -1;
        }
        size_t graw_bytes = (size_t)ww * (size_t)wh * 4u;
        char *pixels = (char *)calloc(1u, graw_bytes);
        if (!pixels) {
            return -1;
        }
        c->x_image = c->x11.create_image(c->x_display, c->x_visual, (unsigned int)c->x_depth, 2, 0,
                                         pixels, ww, wh, 32, (int)(ww * 4u));
        if (!c->x_image) {
            free(pixels);
            return -1;
        }
        c->x_image_w = ww;
        c->x_image_h = wh;
    }
    XImagePrefix *image = (XImagePrefix *)c->x_image;
    char *dst = image->data;
    if (!dst) {
        return -1;
    }
    for (uint32_t y = 0; y < wh; y++) {
        uint32_t sy = (uint32_t)(((uint64_t)y * (uint64_t)c->render_h) / (uint64_t)wh);
        if (sy >= c->render_h) {
            sy = c->render_h - 1u;
        }
        for (uint32_t x = 0; x < ww; x++) {
            uint32_t sx = (uint32_t)(((uint64_t)x * (uint64_t)c->render_w) / (uint64_t)ww);
            if (sx >= c->render_w) {
                sx = c->render_w - 1u;
            }
            const PlasmaTexel *src = &c->last_frame[(size_t)sy * c->render_w + sx];
            size_t offset = ((size_t)y * ww + x) * 4u;
            dst[offset + 0u] = (char)src->b;
            dst[offset + 1u] = (char)src->g;
            dst[offset + 2u] = (char)src->r;
            dst[offset + 3u] = (char)255;
        }
    }
    c->x11.put_image(c->x_display, c->x_window, c->x_gc, c->x_image, 0, 0, 0, 0, ww, wh);
    c->x11.flush(c->x_display);
    return 0;
}
