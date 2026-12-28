/*
 * plasma_macos.m - Objective-C AppKit/Metal native shim for plasma.target.macos.
 *
 * Frameworks: Foundation, AppKit, Metal, QuartzCore, CoreGraphics.
 * Build flags: -std=c23 -fobjc-arc -Wall -Wextra.
 *
 * The shim owns one Metal device/command queue per context. 2D draw lists are
 * rendered into an offscreen RGBA8Unorm texture, then blitted into a shared
 * MTLBuffer for readback and window presentation. Non-headless contexts also
 * own an NSWindow/NSImageView (an NSView subclass) that collects AppKit input
 * events into a queue drained by plasma_macos_poll_events.
 */

#import <Foundation/Foundation.h>
#import <AppKit/AppKit.h>
#import <Metal/Metal.h>
#import <QuartzCore/QuartzCore.h>
#import <CoreGraphics/CoreGraphics.h>

#include "plasma_macos.h"

#include <math.h>
#include <stdbool.h>
#include <stdlib.h>
#include <string.h>

#define PLASMA_MACOS_MAX_TEXTURE_SLOTS 64u

@class PlasmaMacContext;
@class PlasmaMacView;

/* Plain C metadata per texture slot (no Objective-C object pointers in C structs under ARC). */
typedef struct PlasmaMacSlotInfo {
    uint32_t occupied;
    uint32_t generation;
    uint32_t width;
    uint32_t height;
    uint32_t format;
    uint32_t filter;
    uint32_t wrap_u;
    uint32_t wrap_v;
    uint32_t revision;
} PlasmaMacSlotInfo;

/*
 * Built-in Metal Shading Language sources.
 *
 * The shim prepends "#include <metal_stdlib>" and "using namespace metal;"
 * once before combining the vertex and fragment sources. Each built-in stage
 * is self-contained and guarded so that combining two built-in stages (or one
 * built-in stage with a user-supplied stage) does not duplicate declarations.
 * The built-in MSL struct names are intentionally shim-internal; their field
 * order matches PlasmaSceneUniforms and PlasmaInstance2D byte-for-byte.
 */
static const char * const kBuiltinVertexSource =
    "#ifndef PLASMA_MACOS_SHARED_TYPES\n"
    "#define PLASMA_MACOS_SHARED_TYPES\n"
    "struct PlasmaMacUniforms {\n"
    "    float viewport_w;\n"
    "    float viewport_h;\n"
    "    float cam_x;\n"
    "    float cam_y;\n"
    "    float cam_zoom;\n"
    "    float cam_cos;\n"
    "    float cam_sin;\n"
    "    float time_sec;\n"
    "    float clear_r;\n"
    "    float clear_g;\n"
    "    float clear_b;\n"
    "    float clear_a;\n"
    "    uint instance_count;\n"
    "    uint revision;\n"
    "    uint pad0;\n"
    "    uint pad1;\n"
    "};\n"
    "struct PlasmaMacInstance {\n"
    "    float pos_x;\n"
    "    float pos_y;\n"
    "    float half_w;\n"
    "    float half_h;\n"
    "    float cos_rot;\n"
    "    float sin_rot;\n"
    "    float corner_radius;\n"
    "    float stroke_width;\n"
    "    float uv_x;\n"
    "    float uv_y;\n"
    "    float uv_w;\n"
    "    float uv_h;\n"
    "    uint rgba;\n"
    "    uint kind;\n"
    "    uint atlas_id;\n"
    "    uint flags;\n"
    "};\n"
    "struct PlasmaMacVertexOut {\n"
    "    float4 position [[position]];\n"
    "    float2 local;\n"
    "};\n"
    "#endif\n"
    "vertex PlasmaMacVertexOut plasma_vs(uint vertex_id [[vertex_id]],\n"
    "                                   constant PlasmaMacUniforms &u [[buffer(0)]],\n"
    "                                   device const PlasmaMacInstance *instances [[buffer(1)]]) {\n"
    "    const PlasmaMacInstance inst = instances[0];\n"
    "    float2 corner;\n"
    "    if (vertex_id == 0u || vertex_id == 3u) {\n"
    "        corner = float2(-1.0, -1.0);\n"
    "    } else if (vertex_id == 1u) {\n"
    "        corner = float2(1.0, -1.0);\n"
    "    } else if (vertex_id == 2u || vertex_id == 4u) {\n"
    "        corner = float2(1.0, 1.0);\n"
    "    } else {\n"
    "        corner = float2(-1.0, 1.0);\n"
    "    }\n"
    "    float aa = max(0.75 / max(u.cam_zoom, 0.0001), 0.001);\n"
    "    float2 extent = float2(inst.half_w + aa, inst.half_h + aa);\n"
    "    float2 local = corner * extent;\n"
    "    float ox = local.x * inst.cos_rot - local.y * inst.sin_rot;\n"
    "    float oy = local.x * inst.sin_rot + local.y * inst.cos_rot;\n"
    "    float wx = inst.pos_x + ox;\n"
    "    float wy = inst.pos_y + oy;\n"
    "    float dx = wx - u.cam_x;\n"
    "    float dy = wy - u.cam_y;\n"
    "    float rx = dx * u.cam_cos + dy * u.cam_sin;\n"
    "    float ry = -dx * u.cam_sin + dy * u.cam_cos;\n"
    "    float sx = rx * u.cam_zoom + u.viewport_w * 0.5;\n"
    "    float sy = ry * u.cam_zoom + u.viewport_h * 0.5;\n"
    "    PlasmaMacVertexOut out;\n"
    "    out.position = float4(sx / u.viewport_w * 2.0 - 1.0,\n"
    "                          1.0 - sy / u.viewport_h * 2.0,\n"
    "                          0.0, 1.0);\n"
    "    out.local = local;\n"
    "    return out;\n"
    "}\n";

static const char * const kBuiltinFragmentSource =
    "#ifndef PLASMA_MACOS_SHARED_TYPES\n"
    "#define PLASMA_MACOS_SHARED_TYPES\n"
    "struct PlasmaMacUniforms {\n"
    "    float viewport_w;\n"
    "    float viewport_h;\n"
    "    float cam_x;\n"
    "    float cam_y;\n"
    "    float cam_zoom;\n"
    "    float cam_cos;\n"
    "    float cam_sin;\n"
    "    float time_sec;\n"
    "    float clear_r;\n"
    "    float clear_g;\n"
    "    float clear_b;\n"
    "    float clear_a;\n"
    "    uint instance_count;\n"
    "    uint revision;\n"
    "    uint pad0;\n"
    "    uint pad1;\n"
    "};\n"
    "struct PlasmaMacInstance {\n"
    "    float pos_x;\n"
    "    float pos_y;\n"
    "    float half_w;\n"
    "    float half_h;\n"
    "    float cos_rot;\n"
    "    float sin_rot;\n"
    "    float corner_radius;\n"
    "    float stroke_width;\n"
    "    float uv_x;\n"
    "    float uv_y;\n"
    "    float uv_w;\n"
    "    float uv_h;\n"
    "    uint rgba;\n"
    "    uint kind;\n"
    "    uint atlas_id;\n"
    "    uint flags;\n"
    "};\n"
    "struct PlasmaMacVertexOut {\n"
    "    float4 position [[position]];\n"
    "    float2 local;\n"
    "};\n"
    "#endif\n"
    "inline float plasma_mac_smoothstep(float edge0, float edge1, float x) {\n"
    "    float denom = edge1 - edge0;\n"
    "    if (fabs(denom) < 1e-7) {\n"
    "        return x < edge0 ? 0.0 : 1.0;\n"
    "    }\n"
    "    float t = clamp((x - edge0) / denom, 0.0, 1.0);\n"
    "    return t * t * (3.0 - 2.0 * t);\n"
    "}\n"
    "fragment float4 plasma_fs(PlasmaMacVertexOut in [[stage_in]],\n"
    "                          constant PlasmaMacUniforms &u [[buffer(0)]],\n"
    "                          device const PlasmaMacInstance *instances [[buffer(1)]],\n"
    "                          texture2d<float> tex [[texture(0)]],\n"
    "                          sampler samp [[sampler(0)]]) {\n"
    "    const PlasmaMacInstance inst = instances[0];\n"
    "    float sx = in.position.x;\n"
    "    float sy = in.position.y;\n"
    "    float rx = (sx - u.viewport_w * 0.5) / u.cam_zoom;\n"
    "    float ry = (sy - u.viewport_h * 0.5) / u.cam_zoom;\n"
    "    float wx = rx * u.cam_cos - ry * u.cam_sin + u.cam_x;\n"
    "    float wy = rx * u.cam_sin + ry * u.cam_cos + u.cam_y;\n"
    "    float ox = wx - inst.pos_x;\n"
    "    float oy = wy - inst.pos_y;\n"
    "    float lx = ox * inst.cos_rot + oy * inst.sin_rot;\n"
    "    float ly = -ox * inst.sin_rot + oy * inst.cos_rot;\n"
    "    float base_r = float((inst.rgba >> 24) & 255u) / 255.0;\n"
    "    float base_g = float((inst.rgba >> 16) & 255u) / 255.0;\n"
    "    float base_b = float((inst.rgba >> 8) & 255u) / 255.0;\n"
    "    float base_a = float(inst.rgba & 255u) / 255.0;\n"
    "    float aa = max(0.75 / max(u.cam_zoom, 0.0001), 0.001);\n"
    "    float pad_w = inst.half_w + aa;\n"
    "    float pad_h = inst.half_h + aa;\n"
    "    if (fabs(lx) > pad_w || fabs(ly) > pad_h) {\n"
    "        discard_fragment();\n"
    "    }\n"
    "    if (inst.kind == 0u && inst.corner_radius <= 0.0\n"
    "        && (inst.rgba & 255u) == 255u\n"
    "        && fabs(inst.sin_rot) < 1e-5 && fabs(u.cam_sin) < 1e-5) {\n"
    "        if (fabs(lx) <= inst.half_w && fabs(ly) <= inst.half_h) {\n"
    "            return float4(base_r, base_g, base_b, 1.0);\n"
    "        }\n"
    "        discard_fragment();\n"
    "    }\n"
    "    float min_half = min(inst.half_w, inst.half_h);\n"
    "    if (inst.kind == 0u) {\n"
    "        float corner_r = clamp(inst.corner_radius, 0.0, min_half);\n"
    "        float qx = fabs(lx) - (inst.half_w - corner_r);\n"
    "        float qy = fabs(ly) - (inst.half_h - corner_r);\n"
    "        float mx = max(qx, 0.0);\n"
    "        float my = max(qy, 0.0);\n"
    "        float dist = sqrt(mx * mx + my * my) + min(max(qx, qy), 0.0) - corner_r;\n"
    "        float cov = 1.0 - plasma_mac_smoothstep(-aa, aa, dist);\n"
    "        float out_a = base_a * cov;\n"
    "        if (out_a <= 0.001) {\n"
    "            discard_fragment();\n"
    "        }\n"
    "        return float4(base_r, base_g, base_b, out_a);\n"
    "    } else if (inst.kind == 1u) {\n"
    "        float dist = sqrt(lx * lx + ly * ly) - min_half;\n"
    "        float cov = 1.0 - plasma_mac_smoothstep(-aa, aa, dist);\n"
    "        float out_a = base_a * cov;\n"
    "        if (out_a <= 0.001) {\n"
    "            discard_fragment();\n"
    "        }\n"
    "        return float4(base_r, base_g, base_b, out_a);\n"
    "    } else if (inst.kind == 2u) {\n"
    "        float ring_sw = clamp(inst.stroke_width, 0.5, min_half);\n"
    "        float ring_mid_r = min_half - ring_sw * 0.5;\n"
    "        float dist = fabs(sqrt(lx * lx + ly * ly) - ring_mid_r) - ring_sw * 0.5;\n"
    "        float cov = 1.0 - plasma_mac_smoothstep(-aa, aa, dist);\n"
    "        float out_a = base_a * cov;\n"
    "        if (out_a <= 0.001) {\n"
    "            discard_fragment();\n"
    "        }\n"
    "        return float4(base_r, base_g, base_b, out_a);\n"
    "    } else if (inst.kind == 3u) {\n"
    "        if (fabs(lx) > inst.half_w || fabs(ly) > inst.half_h) {\n"
    "            discard_fragment();\n"
    "        }\n"
    "        float local_u = lx / (2.0 * inst.half_w) + 0.5;\n"
    "        float local_v = ly / (2.0 * inst.half_h) + 0.5;\n"
    "        float u_coord = inst.uv_x + local_u * inst.uv_w;\n"
    "        float v_coord = inst.uv_y + local_v * inst.uv_h;\n"
    "        float4 texel = tex.sample(samp, float2(u_coord, v_coord));\n"
    "        float out_a = base_a * texel.a;\n"
    "        if (out_a <= 0.0) {\n"
    "            discard_fragment();\n"
    "        }\n"
    "        return float4(base_r * texel.r, base_g * texel.g, base_b * texel.b, out_a);\n"
    "    }\n"
    "    discard_fragment();\n"
    "    return float4(0.0, 0.0, 0.0, 0.0);\n"
    "}\n";

static MTLSamplerAddressMode plasma_address_mode(uint32_t wrap) {
    switch (wrap) {
        case PLASMA_TEX_WRAP_REPEAT:
            return MTLSamplerAddressModeRepeat;
        case PLASMA_TEX_WRAP_MIRROR:
            return MTLSamplerAddressModeMirrorRepeat;
        case PLASMA_TEX_WRAP_CLAMP:
        default:
            return MTLSamplerAddressModeClampToEdge;
    }
}

@interface PlasmaMacContext : NSObject {
    BOOL _headless;
    uint32_t _windowWidth;
    uint32_t _windowHeight;
    uint32_t _renderWidth;
    uint32_t _renderHeight;
    NSUInteger _readbackRowBytes;
    BOOL _hasFrame;
    id<MTLDevice> _device;
    id<MTLCommandQueue> _queue;
    id<MTLRenderPipelineState> _pipeline;
    id<MTLTexture> _colorTexture;
    id<MTLBuffer> _readbackBuffer;
    id<MTLTexture> _whiteTexture;
    id<MTLSamplerState> _whiteSampler;
    NSMutableArray * _textures;
    NSMutableArray * _samplers;
    PlasmaMacSlotInfo _slotInfo[PLASMA_MACOS_MAX_TEXTURE_SLOTS];
    NSWindow * _window;
    PlasmaMacView * _view;
    PlasmaNativeEvent * _events;
    size_t _eventHead;
    size_t _eventCount;
    size_t _eventCap;
}

- (instancetype)initWithHeadless:(BOOL)headless
                           title:(NSString *)title
                           width:(uint32_t)width
                          height:(uint32_t)height;
- (void)shutdown;
- (uint32_t)renderWidth;
- (uint32_t)renderHeight;
- (void)pumpAppEvents;
- (uint32_t)drainEventsInto:(PlasmaNativeEvent *)out capacity:(size_t)cap;
- (void)pushEventKind:(uint32_t)kind
                 code:(uint32_t)code
                    x:(float)x
                    y:(float)y
                 mods:(uint32_t)mods;
- (void)handleWindowResizeWidth:(uint32_t)width height:(uint32_t)height;
- (int32_t)setShaderMSLVertex:(const char *)vertexSource fragment:(const char *)fragmentSource;
- (int32_t)present2DWithHeader:(const PlasmaDrawListHeader *)header
                      uniforms:(const PlasmaSceneUniforms *)uniforms
                     instances:(const PlasmaInstance2D *)instances
                 instanceCount:(size_t)instanceCount
                       uploads:(const PlasmaTextureUploadDesc *)uploads
                   uploadCount:(size_t)uploadCount
                        pixels:(const PlasmaTexel *)pixels
                    pixelCount:(size_t)pixelCount;
- (int32_t)readbackInto:(PlasmaTexel *)out count:(size_t)count;
- (int32_t)presentFrame;

@end

@interface PlasmaMacContext ()
- (BOOL)initializeMetal;
- (BOOL)createWindowWithTitle:(NSString *)title;
- (BOOL)ensureTargetWidth:(uint32_t)width height:(uint32_t)height;
- (BOOL)uploadSource:(const uint8_t *)source
      sourceRowBytes:(NSUInteger)sourceRowBytes
               width:(uint32_t)width
              height:(uint32_t)height
           toTexture:(id<MTLTexture>)texture;
- (id<MTLSamplerState>)makeSamplerWithFilter:(uint32_t)filter
                                      wrapU:(uint32_t)wrapU
                                      wrapV:(uint32_t)wrapV;
- (BOOL)compileVertexSource:(const char *)vertexSource
             fragmentSource:(const char *)fragmentSource;
@end

/* NSImageView is an NSView subclass: it displays the last CGImage upright and
 * overrides all input handlers below without forwarding to the cell's editing path. */
@interface PlasmaMacView : NSImageView <NSWindowDelegate> {
    NSTrackingArea * _trackingArea;
}
@property (nonatomic, weak) PlasmaMacContext * context;
@end

static PlasmaMacContext * plasma_context_from_handle(uint64_t handle) {
    if (handle == 0u) {
        return nil;
    }
    return (__bridge PlasmaMacContext *)(void *)(uintptr_t)handle;
}

static uint32_t plasma_mods_from_flags(NSEventModifierFlags flags) {
    uint32_t mods = 0u;
    if ((flags & NSEventModifierFlagShift) != 0u) {
        mods |= PLASMA_MOD_SHIFT;
    }
    if ((flags & NSEventModifierFlagControl) != 0u) {
        mods |= PLASMA_MOD_CTRL;
    }
    if ((flags & NSEventModifierFlagOption) != 0u) {
        mods |= PLASMA_MOD_ALT;
    }
    if ((flags & NSEventModifierFlagCommand) != 0u) {
        mods |= PLASMA_MOD_SUPER;
    }
    return mods;
}

static uint32_t plasma_special_key_code(unsigned short keyCode) {
    switch (keyCode) {
        case 0x7Eu: return PLASMA_KEY_ARROW_UP;
        case 0x7Du: return PLASMA_KEY_ARROW_DOWN;
        case 0x7Bu: return PLASMA_KEY_ARROW_LEFT;
        case 0x7Cu: return PLASMA_KEY_ARROW_RIGHT;
        case 0x24u: /* Return */
        case 0x4Cu: /* Keypad Enter */
            return PLASMA_KEY_ENTER;
        case 0x35u: return PLASMA_KEY_ESCAPE;
        case 0x33u: return PLASMA_KEY_BACKSPACE;
        case 0x30u: return PLASMA_KEY_TAB;
        case 0x72u: return PLASMA_KEY_INSERT;
        case 0x75u: return PLASMA_KEY_DELETE;
        case 0x73u: return PLASMA_KEY_HOME;
        case 0x77u: return PLASMA_KEY_END;
        case 0x74u: return PLASMA_KEY_PAGE_UP;
        case 0x79u: return PLASMA_KEY_PAGE_DOWN;
        case 0x7Au: return PLASMA_KEY_F1 + 0u;
        case 0x78u: return PLASMA_KEY_F1 + 1u;
        case 0x63u: return PLASMA_KEY_F1 + 2u;
        case 0x76u: return PLASMA_KEY_F1 + 3u;
        case 0x60u: return PLASMA_KEY_F1 + 4u;
        case 0x61u: return PLASMA_KEY_F1 + 5u;
        case 0x62u: return PLASMA_KEY_F1 + 6u;
        case 0x64u: return PLASMA_KEY_F1 + 7u;
        case 0x65u: return PLASMA_KEY_F1 + 8u;
        case 0x6Du: return PLASMA_KEY_F1 + 9u;
        case 0x67u: return PLASMA_KEY_F1 + 10u;
        case 0x6Fu: return PLASMA_KEY_F1 + 11u;
        case 0x31u: return 0x20u; /* Space */
        default: return 0u;
    }
}

static uint32_t plasma_key_code_from_event(NSEvent * event) {
    uint32_t special = plasma_special_key_code([event keyCode]);
    if (special != 0u) {
        return special;
    }
    NSString * chars = [event charactersIgnoringModifiers];
    if (chars.length == 0u) {
        chars = [event characters];
    }
    if (chars.length == 0u) {
        return 0u;
    }
    unichar first = [chars characterAtIndex:0];
    uint32_t scalar = (uint32_t)first;
    if (first >= 0xD800u && first <= 0xDBFFu && chars.length >= 2u) {
        unichar second = [chars characterAtIndex:1];
        if (second >= 0xDC00u && second <= 0xDFFFu) {
            scalar = 0x10000u
                + ((((uint32_t)first - 0xD800u) << 10)
                   | ((uint32_t)second - 0xDC00u));
        }
    }
    if (scalar >= (uint32_t)'A' && scalar <= (uint32_t)'Z') {
        scalar += (uint32_t)('a' - 'A');
    }
    return scalar;
}

static void plasma_push_key_event(PlasmaMacView * view, uint32_t kind, NSEvent * event) {
    PlasmaMacContext * context = view.context;
    if (!context) {
        return;
    }
    uint32_t code = plasma_key_code_from_event(event);
    if (code == 0u) {
        return;
    }
    [context pushEventKind:kind
                      code:code
                         x:0.0f
                         y:0.0f
                      mods:plasma_mods_from_flags(event.modifierFlags)];
}

static void plasma_push_mouse_event(PlasmaMacView * view,
                                    uint32_t kind,
                                    uint32_t button,
                                    NSEvent * event) {
    PlasmaMacContext * context = view.context;
    if (!context) {
        return;
    }
    NSPoint point = [view convertPoint:event.locationInWindow fromView:nil];
    NSRect bounds = view.bounds;
    float x = (float)(point.x - NSMinX(bounds));
    float y = [view isFlipped]
        ? (float)(point.y - NSMinY(bounds))
        : (float)(NSMaxY(bounds) - point.y);
    [context pushEventKind:kind
                      code:button
                         x:x
                         y:y
                      mods:plasma_mods_from_flags(event.modifierFlags)];
}

static uint32_t plasma_canonical_button(NSInteger buttonNumber) {
    switch (buttonNumber) {
        case 0: return PLASMA_MOUSE_LEFT;
        case 1: return PLASMA_MOUSE_RIGHT;
        case 2: return PLASMA_MOUSE_MIDDLE;
        default: return (uint32_t)buttonNumber;
    }
}

@implementation PlasmaMacContext

- (instancetype)initWithHeadless:(BOOL)headless
                           title:(NSString *)title
                           width:(uint32_t)width
                          height:(uint32_t)height {
    self = [super init];
    if (!self) {
        return nil;
    }
    if (width == 0u) {
        width = 1u;
    }
    if (height == 0u) {
        height = 1u;
    }
    _headless = headless;
    _windowWidth = width;
    _windowHeight = height;
    _renderWidth = width;
    _renderHeight = height;
    _hasFrame = NO;
    _events = NULL;
    _eventHead = 0u;
    _eventCount = 0u;
    _eventCap = 0u;
    if (![self initializeMetal]) {
        return nil;
    }
    if (!_headless) {
        if (![self createWindowWithTitle:title]) {
            return nil;
        }
    }
    return self;
}

- (void)dealloc {
    free(_events);
    _events = NULL;
}

- (BOOL)initializeMetal {
    _device = MTLCreateSystemDefaultDevice();
    if (!_device) {
        return NO;
    }
    _queue = [_device newCommandQueue];
    if (!_queue) {
        return NO;
    }
    _textures = [NSMutableArray arrayWithCapacity:PLASMA_MACOS_MAX_TEXTURE_SLOTS];
    _samplers = [NSMutableArray arrayWithCapacity:PLASMA_MACOS_MAX_TEXTURE_SLOTS];
    if (!_textures || !_samplers) {
        return NO;
    }
    for (NSUInteger i = 0u; i < PLASMA_MACOS_MAX_TEXTURE_SLOTS; i++) {
        [_textures addObject:[NSNull null]];
        [_samplers addObject:[NSNull null]];
    }
    memset(_slotInfo, 0, sizeof(_slotInfo));

    MTLTextureDescriptor * whiteDescriptor = [[MTLTextureDescriptor alloc] init];
    whiteDescriptor.textureType = MTLTextureType2D;
    whiteDescriptor.pixelFormat = MTLPixelFormatRGBA8Unorm;
    whiteDescriptor.width = 1u;
    whiteDescriptor.height = 1u;
    whiteDescriptor.depth = 1u;
    whiteDescriptor.mipmapLevelCount = 1u;
    whiteDescriptor.sampleCount = 1u;
    whiteDescriptor.storageMode = MTLStorageModePrivate;
    whiteDescriptor.usage = MTLTextureUsageShaderRead;
    id<MTLTexture> white = [_device newTextureWithDescriptor:whiteDescriptor];
    if (!white) {
        return NO;
    }
    const uint8_t whitePixel[4] = {255u, 255u, 255u, 255u};
    if (![self uploadSource:whitePixel
               sourceRowBytes:4u
                        width:1u
                       height:1u
                    toTexture:white]) {
        return NO;
    }
    _whiteTexture = white;
    _whiteSampler = [self makeSamplerWithFilter:PLASMA_TEX_FILTER_NEAREST
                                         wrapU:PLASMA_TEX_WRAP_CLAMP
                                         wrapV:PLASMA_TEX_WRAP_CLAMP];
    if (!_whiteSampler) {
        return NO;
    }
    if (![self compileVertexSource:NULL fragmentSource:NULL]) {
        return NO;
    }
    if (![self ensureTargetWidth:_renderWidth height:_renderHeight]) {
        return NO;
    }
    return YES;
}

- (BOOL)createWindowWithTitle:(NSString *)title {
    NSApplication * app = [NSApplication sharedApplication];
    if (!app) {
        return NO;
    }
    static BOOL prepared = NO;
    if (!prepared) {
        prepared = YES;
        [app setActivationPolicy:NSApplicationActivationPolicyRegular];
        [app finishLaunching];
    }
    NSRect contentRect = NSMakeRect(0.0, 0.0, (CGFloat)_windowWidth, (CGFloat)_windowHeight);
    NSWindowStyleMask style = NSWindowStyleMaskTitled
        | NSWindowStyleMaskClosable
        | NSWindowStyleMaskMiniaturizable
        | NSWindowStyleMaskResizable;
    NSWindow * window = [[NSWindow alloc] initWithContentRect:contentRect
                                                   styleMask:style
                                                     backing:NSBackingStoreBuffered
                                                       defer:NO];
    if (!window) {
        return NO;
    }
    window.title = title ? title : @"Plasma";
    window.releasedWhenClosed = NO;
    window.acceptsMouseMovedEvents = YES;

    PlasmaMacView * view = [[PlasmaMacView alloc] initWithFrame:contentRect];
    if (!view) {
        return NO;
    }
    view.context = self;
    view.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
    view.imageScaling = NSImageScaleAxesIndependently;
    view.imageAlignment = NSImageAlignTopLeft;
    view.imageFrameStyle = NSImageFrameNone;

    window.contentView = view;
    window.delegate = view;
    _window = window;
    _view = view;

    [window makeKeyAndOrderFront:nil];
    [window makeFirstResponder:view];
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
    [app activateIgnoringOtherApps:YES];
#pragma clang diagnostic pop
    return YES;
}

- (void)shutdown {
    if (_window) {
        _window.delegate = nil;
        if (_view) {
            _view.context = nil;
        }
        [_window orderOut:nil];
        [_window close];
        _window.contentView = nil;
        _window = nil;
    }
    _view = nil;
    _pipeline = nil;
    _textures = nil;
    _samplers = nil;
    _whiteTexture = nil;
    _whiteSampler = nil;
    _colorTexture = nil;
    _readbackBuffer = nil;
    _queue = nil;
    _device = nil;
    _hasFrame = NO;
}

- (BOOL)ensureTargetWidth:(uint32_t)width height:(uint32_t)height {
    if (width == 0u || height == 0u) {
        return NO;
    }
    if (_colorTexture && _readbackBuffer
        && _renderWidth == width && _renderHeight == height) {
        return YES;
    }
    MTLTextureDescriptor * descriptor = [[MTLTextureDescriptor alloc] init];
    descriptor.textureType = MTLTextureType2D;
    descriptor.pixelFormat = MTLPixelFormatRGBA8Unorm;
    descriptor.width = (NSUInteger)width;
    descriptor.height = (NSUInteger)height;
    descriptor.depth = 1u;
    descriptor.mipmapLevelCount = 1u;
    descriptor.sampleCount = 1u;
    descriptor.storageMode = MTLStorageModePrivate;
    descriptor.usage = MTLTextureUsageRenderTarget;
    id<MTLTexture> color = [_device newTextureWithDescriptor:descriptor];
    if (!color) {
        return NO;
    }
    NSUInteger rowBytes = (((NSUInteger)width * 4u) + 255u) / 256u * 256u;
    NSUInteger length = rowBytes * (NSUInteger)height;
    if (length == 0u) {
        return NO;
    }
    id<MTLBuffer> buffer = [_device newBufferWithLength:length
                                               options:MTLResourceStorageModeShared];
    if (!buffer) {
        return NO;
    }
    _colorTexture = color;
    _readbackBuffer = buffer;
    _readbackRowBytes = rowBytes;
    _renderWidth = width;
    _renderHeight = height;
    _hasFrame = NO;
    return YES;
}

- (BOOL)uploadSource:(const uint8_t *)source
      sourceRowBytes:(NSUInteger)sourceRowBytes
               width:(uint32_t)width
              height:(uint32_t)height
           toTexture:(id<MTLTexture>)texture {
    if (!source || !texture || width == 0u || height == 0u) {
        return NO;
    }
    NSUInteger pixelRowBytes = (NSUInteger)width * 4u;
    if (sourceRowBytes < pixelRowBytes) {
        return NO;
    }
    NSUInteger rowBytes = ((pixelRowBytes + 255u) / 256u) * 256u;
    NSUInteger length = rowBytes * (NSUInteger)height;
    if (length == 0u) {
        return NO;
    }
    id<MTLBuffer> staging = [_device newBufferWithLength:length
                                                options:MTLResourceStorageModeShared];
    if (!staging) {
        return NO;
    }
    uint8_t * destination = (uint8_t *)staging.contents;
    if (!destination) {
        return NO;
    }
    for (uint32_t y = 0u; y < height; y++) {
        memcpy(destination + (NSUInteger)y * rowBytes,
               source + (NSUInteger)y * sourceRowBytes,
               pixelRowBytes);
    }
    id<MTLCommandBuffer> commandBuffer = [_queue commandBuffer];
    if (!commandBuffer) {
        return NO;
    }
    id<MTLBlitCommandEncoder> blit = [commandBuffer blitCommandEncoder];
    if (!blit) {
        return NO;
    }
    [blit copyFromBuffer:staging
            sourceOffset:0u
       sourceBytesPerRow:rowBytes
     sourceBytesPerImage:rowBytes * (NSUInteger)height
              sourceSize:MTLSizeMake(width, height, 1u)
               toTexture:texture
        destinationSlice:0u
        destinationLevel:0u
       destinationOrigin:MTLOriginMake(0u, 0u, 0u)];
    [blit endEncoding];
    [commandBuffer commit];
    [commandBuffer waitUntilCompleted];
    if (commandBuffer.status != MTLCommandBufferStatusCompleted) {
        return NO;
    }
    return YES;
}

- (id<MTLSamplerState>)makeSamplerWithFilter:(uint32_t)filter
                                      wrapU:(uint32_t)wrapU
                                      wrapV:(uint32_t)wrapV {
    MTLSamplerDescriptor * descriptor = [[MTLSamplerDescriptor alloc] init];
    MTLSamplerMinMagFilter minMag =
        (filter == PLASMA_TEX_FILTER_LINEAR)
            ? MTLSamplerMinMagFilterLinear
            : MTLSamplerMinMagFilterNearest;
    descriptor.minFilter = minMag;
    descriptor.magFilter = minMag;
    descriptor.mipFilter = MTLSamplerMipFilterNotMipmapped;
    descriptor.sAddressMode = plasma_address_mode(wrapU);
    descriptor.tAddressMode = plasma_address_mode(wrapV);
    descriptor.rAddressMode = MTLSamplerAddressModeClampToEdge;
    descriptor.normalizedCoordinates = YES;
    return [_device newSamplerStateWithDescriptor:descriptor];
}

- (BOOL)compileVertexSource:(const char *)vertexSource
             fragmentSource:(const char *)fragmentSource {
    if (!_device) {
        return NO;
    }
    NSString * vertex = nil;
    if (vertexSource != NULL && vertexSource[0] != '\0') {
        vertex = [NSString stringWithUTF8String:vertexSource];
        if (!vertex) {
            return NO;
        }
    } else {
        vertex = [NSString stringWithUTF8String:kBuiltinVertexSource];
    }
    NSString * fragment = nil;
    if (fragmentSource != NULL && fragmentSource[0] != '\0') {
        fragment = [NSString stringWithUTF8String:fragmentSource];
        if (!fragment) {
            return NO;
        }
    } else {
        fragment = [NSString stringWithUTF8String:kBuiltinFragmentSource];
    }
    if (!vertex || !fragment) {
        return NO;
    }
    NSMutableString * combined =
        [NSMutableString stringWithString:@"#include <metal_stdlib>\nusing namespace metal;\n"];
    [combined appendString:vertex];
    [combined appendString:@"\n"];
    [combined appendString:fragment];

    NSError * error = nil;
    MTLCompileOptions * compileOptions = [[MTLCompileOptions alloc] init];
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
    compileOptions.fastMathEnabled = NO;
#pragma clang diagnostic pop
    id<MTLLibrary> library = [_device newLibraryWithSource:combined
                                                   options:compileOptions
                                                     error:&error];
    if (!library) {
        return NO;
    }
    id<MTLFunction> vertexFunction = [library newFunctionWithName:@"plasma_vs"];
    id<MTLFunction> fragmentFunction = [library newFunctionWithName:@"plasma_fs"];
    if (!vertexFunction || !fragmentFunction) {
        return NO;
    }
    MTLRenderPipelineDescriptor * descriptor = [[MTLRenderPipelineDescriptor alloc] init];
    descriptor.vertexFunction = vertexFunction;
    descriptor.fragmentFunction = fragmentFunction;
    descriptor.rasterSampleCount = 1u;
    MTLRenderPipelineColorAttachmentDescriptor * attachment = descriptor.colorAttachments[0];
    attachment.pixelFormat = MTLPixelFormatRGBA8Unorm;
    attachment.blendingEnabled = YES;
    attachment.sourceRGBBlendFactor = MTLBlendFactorSourceAlpha;
    attachment.destinationRGBBlendFactor = MTLBlendFactorOneMinusSourceAlpha;
    attachment.rgbBlendOperation = MTLBlendOperationAdd;
    attachment.sourceAlphaBlendFactor = MTLBlendFactorOne;
    attachment.destinationAlphaBlendFactor = MTLBlendFactorOneMinusSourceAlpha;
    attachment.alphaBlendOperation = MTLBlendOperationAdd;
    attachment.writeMask = MTLColorWriteMaskAll;
    error = nil;
    id<MTLRenderPipelineState> pipeline =
        [_device newRenderPipelineStateWithDescriptor:descriptor error:&error];
    if (!pipeline) {
        return NO;
    }
    _pipeline = pipeline;
    return YES;
}

- (uint32_t)renderWidth {
    return _renderWidth;
}

- (uint32_t)renderHeight {
    return _renderHeight;
}

- (void)pushEventKind:(uint32_t)kind
                 code:(uint32_t)code
                    x:(float)x
                    y:(float)y
                 mods:(uint32_t)mods {
    size_t needed = _eventHead + _eventCount + 1u;
    if (needed > _eventCap) {
        if (_eventHead > 0u) {
            memmove(_events,
                    _events + _eventHead,
                    _eventCount * sizeof(PlasmaNativeEvent));
            _eventHead = 0u;
            needed = _eventCount + 1u;
        }
        if (needed > _eventCap) {
            size_t newCap = _eventCap ? _eventCap * 2u : 64u;
            while (newCap < needed) {
                if (newCap > SIZE_MAX / 2u) {
                    newCap = needed;
                    break;
                }
                newCap *= 2u;
            }
            if (newCap > SIZE_MAX / sizeof(PlasmaNativeEvent)) {
                return;
            }
            PlasmaNativeEvent * grown =
                (PlasmaNativeEvent *)realloc(_events, newCap * sizeof(PlasmaNativeEvent));
            if (!grown) {
                return;
            }
            _events = grown;
            _eventCap = newCap;
        }
    }
    PlasmaNativeEvent event;
    event.kind = kind;
    event.code = code;
    event.x = x;
    event.y = y;
    event.mods = mods;
    event.reserved = 0u;
    _events[_eventHead + _eventCount] = event;
    _eventCount += 1u;
}

- (uint32_t)drainEventsInto:(PlasmaNativeEvent *)out capacity:(size_t)cap {
    if (!out || cap == 0u || _eventCount == 0u) {
        return 0u;
    }
    size_t count = _eventCount < cap ? _eventCount : cap;
    if (count > (size_t)UINT32_MAX) {
        count = (size_t)UINT32_MAX;
    }
    memcpy(out, _events + _eventHead, count * sizeof(PlasmaNativeEvent));
    size_t remaining = _eventCount - count;
    if (remaining > 0u) {
        memmove(_events,
                _events + _eventHead + count,
                remaining * sizeof(PlasmaNativeEvent));
    }
    _eventHead = 0u;
    _eventCount = remaining;
    return (uint32_t)count;
}

- (void)pumpAppEvents {
    if (_headless) {
        return;
    }
    NSApplication * app = NSApp;
    if (!app) {
        return;
    }
    for (;;) {
        NSEvent * event = [app nextEventMatchingMask:NSEventMaskAny
                                           untilDate:[NSDate distantPast]
                                              inMode:NSDefaultRunLoopMode
                                             dequeue:YES];
        if (!event) {
            break;
        }
        [app sendEvent:event];
    }
    [app updateWindows];
}

- (void)handleWindowResizeWidth:(uint32_t)width height:(uint32_t)height {
    if (width > 0u) {
        _windowWidth = width;
    }
    if (height > 0u) {
        _windowHeight = height;
    }
    [self pushEventKind:PLASMA_NATIVE_EVENT_RESIZE
                   code:0u
                      x:(float)width
                      y:(float)height
                   mods:0u];
}

- (int32_t)setShaderMSLVertex:(const char *)vertexSource
                     fragment:(const char *)fragmentSource {
    if (!_device) {
        return -1;
    }
    return [self compileVertexSource:vertexSource fragmentSource:fragmentSource] ? 0 : -1;
}

- (int32_t)present2DWithHeader:(const PlasmaDrawListHeader *)header
                      uniforms:(const PlasmaSceneUniforms *)uniforms
                     instances:(const PlasmaInstance2D *)instances
                 instanceCount:(size_t)instanceCount
                       uploads:(const PlasmaTextureUploadDesc *)uploads
                   uploadCount:(size_t)uploadCount
                        pixels:(const PlasmaTexel *)pixels
                    pixelCount:(size_t)pixelCount {
    if (!header || !uniforms) {
        return -1;
    }
    if (header->magic != PLASMA_DRAW_LIST_MAGIC
        || header->version != PLASMA_DRAW_LIST_VERSION) {
        return -1;
    }
    if (instanceCount > 0u && !instances) {
        return -1;
    }
    if (uploadCount > 0u && !uploads) {
        return -1;
    }
    if (!_device || !_queue || !_pipeline) {
        return -1;
    }

    size_t pixelCursor = 0u;
    for (size_t i = 0u; i < uploadCount; i++) {
        const PlasmaTextureUploadDesc * desc = &uploads[i];
        uint32_t slot = desc->texture_slot;
        if ((desc->flags & PLASMA_TEX_UPLOAD_FLAG_REMOVE) != 0u) {
            if (slot < PLASMA_MACOS_MAX_TEXTURE_SLOTS) {
                _textures[slot] = [NSNull null];
                _samplers[slot] = [NSNull null];
                memset(&_slotInfo[slot], 0, sizeof(_slotInfo[slot]));
            }
            continue;
        }
        if (desc->width == 0u || desc->height == 0u) {
            continue;
        }
        uint64_t need64 = (uint64_t)desc->width * (uint64_t)desc->height;
        if (need64 > (uint64_t)(SIZE_MAX - pixelCursor)) {
            return -1;
        }
        size_t need = (size_t)need64;
        if (pixelCursor > pixelCount || need > pixelCount - pixelCursor) {
            return -1;
        }
        if (need > 0u && !pixels) {
            return -1;
        }
        if (slot < PLASMA_MACOS_MAX_TEXTURE_SLOTS) {
            MTLTextureDescriptor * textureDescriptor = [[MTLTextureDescriptor alloc] init];
            textureDescriptor.textureType = MTLTextureType2D;
            textureDescriptor.pixelFormat = MTLPixelFormatRGBA8Unorm;
            textureDescriptor.width = (NSUInteger)desc->width;
            textureDescriptor.height = (NSUInteger)desc->height;
            textureDescriptor.depth = 1u;
            textureDescriptor.mipmapLevelCount = 1u;
            textureDescriptor.sampleCount = 1u;
            textureDescriptor.storageMode = MTLStorageModePrivate;
            textureDescriptor.usage = MTLTextureUsageShaderRead;
            id<MTLTexture> texture = [_device newTextureWithDescriptor:textureDescriptor];
            if (!texture) {
                return -1;
            }
            const uint8_t * sourceBytes =
                (const uint8_t *)(pixels + pixelCursor);
            if (![self uploadSource:sourceBytes
                     sourceRowBytes:(NSUInteger)desc->width * 4u
                              width:desc->width
                             height:desc->height
                          toTexture:texture]) {
                return -1;
            }
            id<MTLSamplerState> sampler =
                [self makeSamplerWithFilter:desc->filter_mode
                                      wrapU:desc->wrap_u
                                      wrapV:desc->wrap_v];
            if (!sampler) {
                return -1;
            }
            _textures[slot] = texture;
            _samplers[slot] = sampler;
            _slotInfo[slot].occupied = 1u;
            _slotInfo[slot].generation = desc->generation;
            _slotInfo[slot].width = desc->width;
            _slotInfo[slot].height = desc->height;
            _slotInfo[slot].format = desc->format;
            _slotInfo[slot].filter = desc->filter_mode;
            _slotInfo[slot].wrap_u = desc->wrap_u;
            _slotInfo[slot].wrap_v = desc->wrap_v;
            _slotInfo[slot].revision = desc->revision;
        }
        pixelCursor += need;
    }

    uint32_t targetWidth = _windowWidth;
    uint32_t targetHeight = _windowHeight;
    if (header->viewport_width > 0u && header->viewport_height > 0u) {
        targetWidth = header->viewport_width;
        targetHeight = header->viewport_height;
    }
    if (targetWidth == 0u || targetHeight == 0u) {
        return -1;
    }
    if (![self ensureTargetWidth:targetWidth height:targetHeight]) {
        return -1;
    }

    PlasmaSceneUniforms uniformCopy = *uniforms;
    if (!(isfinite(uniformCopy.viewport_w) && uniformCopy.viewport_w > 0.0f)) {
        uniformCopy.viewport_w = (header->viewport_width > 0u)
            ? (float)header->viewport_width
            : (float)targetWidth;
    }
    if (!(isfinite(uniformCopy.viewport_h) && uniformCopy.viewport_h > 0.0f)) {
        uniformCopy.viewport_h = (header->viewport_height > 0u)
            ? (float)header->viewport_height
            : (float)targetHeight;
    }

    id<MTLBuffer> instanceBuffer = nil;
    if (instanceCount > 0u) {
        if (instanceCount > SIZE_MAX / sizeof(PlasmaInstance2D)) {
            return -1;
        }
        NSUInteger bytes = (NSUInteger)instanceCount * sizeof(PlasmaInstance2D);
        instanceBuffer = [_device newBufferWithLength:bytes
                                              options:MTLResourceStorageModeShared];
        if (!instanceBuffer) {
            return -1;
        }
        memcpy(instanceBuffer.contents, instances, bytes);
    }

    id<MTLCommandBuffer> commandBuffer = [_queue commandBuffer];
    if (!commandBuffer) {
        return -1;
    }
    MTLRenderPassDescriptor * pass = [MTLRenderPassDescriptor renderPassDescriptor];
    MTLRenderPassColorAttachmentDescriptor * attachment = pass.colorAttachments[0];
    attachment.texture = _colorTexture;
    attachment.loadAction = MTLLoadActionClear;
    attachment.storeAction = MTLStoreActionStore;
    double clearR = (double)((header->clear_rgba >> 24) & 0xFFu) / 255.0;
    double clearG = (double)((header->clear_rgba >> 16) & 0xFFu) / 255.0;
    double clearB = (double)((header->clear_rgba >> 8) & 0xFFu) / 255.0;
    double clearA = (double)(header->clear_rgba & 0xFFu) / 255.0;
    attachment.clearColor = MTLClearColorMake(clearR, clearG, clearB, clearA);

    id<MTLRenderCommandEncoder> encoder =
        [commandBuffer renderCommandEncoderWithDescriptor:pass];
    if (!encoder) {
        return -1;
    }
    [encoder setRenderPipelineState:_pipeline];
    MTLViewport viewport;
    viewport.originX = 0.0;
    viewport.originY = 0.0;
    viewport.width = (double)targetWidth;
    viewport.height = (double)targetHeight;
    viewport.znear = 0.0;
    viewport.zfar = 1.0;
    [encoder setViewport:viewport];
    [encoder setVertexBytes:&uniformCopy length:sizeof(uniformCopy) atIndex:0];
    [encoder setFragmentBytes:&uniformCopy length:sizeof(uniformCopy) atIndex:0];
    for (size_t i = 0u; i < instanceCount; i++) {
        const PlasmaInstance2D * instance = &instances[i];
        if (!(instance->half_w > 0.0f) || !(instance->half_h > 0.0f)) {
            continue;
        }
        if ((instance->rgba & 0xFFu) == 0u) {
            continue;
        }
        NSUInteger offset = (NSUInteger)i * sizeof(PlasmaInstance2D);
        [encoder setVertexBuffer:instanceBuffer offset:offset atIndex:1];
        [encoder setFragmentBuffer:instanceBuffer offset:offset atIndex:1];
        id<MTLTexture> texture = _whiteTexture;
        id<MTLSamplerState> sampler = _whiteSampler;
        uint32_t slot = instance->atlas_id;
        if (slot < PLASMA_MACOS_MAX_TEXTURE_SLOTS && _slotInfo[slot].occupied != 0u) {
            texture = (id<MTLTexture>)_textures[slot];
            sampler = (id<MTLSamplerState>)_samplers[slot];
        }
        [encoder setFragmentTexture:texture atIndex:0];
        [encoder setFragmentSamplerState:sampler atIndex:0];
        [encoder drawPrimitives:MTLPrimitiveTypeTriangle
                   vertexStart:0u
                   vertexCount:6u
                 instanceCount:1u];
    }
    [encoder endEncoding];

    id<MTLBlitCommandEncoder> blit = [commandBuffer blitCommandEncoder];
    if (!blit) {
        return -1;
    }
    [blit copyFromTexture:_colorTexture
              sourceSlice:0u
              sourceLevel:0u
             sourceOrigin:MTLOriginMake(0u, 0u, 0u)
               sourceSize:MTLSizeMake(targetWidth, targetHeight, 1u)
                 toBuffer:_readbackBuffer
        destinationOffset:0u
   destinationBytesPerRow:_readbackRowBytes
 destinationBytesPerImage:_readbackRowBytes * (NSUInteger)targetHeight];
    [blit endEncoding];
    [commandBuffer commit];
    [commandBuffer waitUntilCompleted];
    if (commandBuffer.status != MTLCommandBufferStatusCompleted) {
        _hasFrame = NO;
        return -1;
    }
    _hasFrame = YES;
    return 0;
}

- (int32_t)readbackInto:(PlasmaTexel *)out count:(size_t)count {
    if (!out || !_hasFrame || !_readbackBuffer) {
        return -1;
    }
    if (_renderWidth == 0u || _renderHeight == 0u) {
        return -1;
    }
    uint64_t required64 = (uint64_t)_renderWidth * (uint64_t)_renderHeight;
    if (required64 > (uint64_t)SIZE_MAX) {
        return -1;
    }
    size_t required = (size_t)required64;
    if (count < required) {
        return -1;
    }
    const uint8_t * source = (const uint8_t *)_readbackBuffer.contents;
    if (!source) {
        return -1;
    }
    uint8_t * destination = (uint8_t *)out;
    size_t rowBytes = (size_t)_renderWidth * 4u;
    for (uint32_t y = 0u; y < _renderHeight; y++) {
        memcpy(destination + (size_t)y * rowBytes,
               source + (size_t)y * _readbackRowBytes,
               rowBytes);
    }
    return 0;
}

- (int32_t)presentFrame {
    if (_headless) {
        return 0;
    }
    if (!_window || !_view || !_hasFrame || !_readbackBuffer) {
        return 0;
    }
    uint32_t width = _renderWidth;
    uint32_t height = _renderHeight;
    if (width == 0u || height == 0u) {
        return 0;
    }
    const uint8_t * source = (const uint8_t *)_readbackBuffer.contents;
    if (!source) {
        return -1;
    }
    NSUInteger rowBytes = (NSUInteger)width * 4u;
    NSUInteger length = rowBytes * (NSUInteger)height;
    NSMutableData * tight = [NSMutableData dataWithLength:length];
    if (!tight) {
        return -1;
    }
    uint8_t * destination = (uint8_t *)tight.mutableBytes;
    for (uint32_t y = 0u; y < height; y++) {
        memcpy(destination + (NSUInteger)y * rowBytes,
               source + (NSUInteger)y * _readbackRowBytes,
               rowBytes);
    }
    CGDataProviderRef provider = CGDataProviderCreateWithCFData((__bridge CFDataRef)tight);
    CGColorSpaceRef colorSpace = CGColorSpaceCreateDeviceRGB();
    CGImageRef image = NULL;
    if (provider && colorSpace) {
        image = CGImageCreate((size_t)width,
                              (size_t)height,
                              8u,
                              32u,
                              rowBytes,
                              colorSpace,
                              (CGBitmapInfo)(kCGBitmapByteOrder32Big | kCGImageAlphaLast),
                              provider,
                              NULL,
                              false,
                              kCGRenderingIntentDefault);
    }
    if (!image) {
        if (provider) {
            CGDataProviderRelease(provider);
        }
        if (colorSpace) {
            CGColorSpaceRelease(colorSpace);
        }
        return -1;
    }
    NSImage * nsImage = [[NSImage alloc] initWithCGImage:image
                                                    size:NSMakeSize((CGFloat)width, (CGFloat)height)];
    CGImageRelease(image);
    CGColorSpaceRelease(colorSpace);
    CGDataProviderRelease(provider);
    if (!nsImage) {
        return -1;
    }
    _view.image = nsImage;
    [_view setNeedsDisplay:YES];
    [_window displayIfNeeded];
    return 0;
}

@end

@implementation PlasmaMacView

- (BOOL)acceptsFirstResponder {
    return YES;
}

- (BOOL)acceptsFirstMouse:(NSEvent *)event {
    (void)event;
    return YES;
}

- (void)updateTrackingAreas {
    [super updateTrackingAreas];
    if (_trackingArea) {
        [self removeTrackingArea:_trackingArea];
        _trackingArea = nil;
    }
    NSTrackingAreaOptions options = NSTrackingMouseMoved
        | NSTrackingActiveInKeyWindow
        | NSTrackingInVisibleRect;
    _trackingArea = [[NSTrackingArea alloc] initWithRect:self.bounds
                                                 options:options
                                                   owner:self
                                                userInfo:nil];
    if (_trackingArea) {
        [self addTrackingArea:_trackingArea];
    }
}

- (void)keyDown:(NSEvent *)event {
    uint32_t kind = [event isARepeat]
        ? PLASMA_NATIVE_EVENT_KEY_REPEAT
        : PLASMA_NATIVE_EVENT_KEY_DOWN;
    plasma_push_key_event(self, kind, event);
}

- (void)keyUp:(NSEvent *)event {
    plasma_push_key_event(self, PLASMA_NATIVE_EVENT_KEY_UP, event);
}

- (void)mouseMoved:(NSEvent *)event {
    plasma_push_mouse_event(self, PLASMA_NATIVE_EVENT_MOUSE_MOVE, 0u, event);
}

- (void)mouseDragged:(NSEvent *)event {
    plasma_push_mouse_event(self, PLASMA_NATIVE_EVENT_MOUSE_MOVE, 0u, event);
}

- (void)rightMouseDragged:(NSEvent *)event {
    plasma_push_mouse_event(self, PLASMA_NATIVE_EVENT_MOUSE_MOVE, 0u, event);
}

- (void)otherMouseDragged:(NSEvent *)event {
    plasma_push_mouse_event(self, PLASMA_NATIVE_EVENT_MOUSE_MOVE, 0u, event);
}

- (void)mouseDown:(NSEvent *)event {
    plasma_push_mouse_event(self, PLASMA_NATIVE_EVENT_MOUSE_DOWN,
                            PLASMA_MOUSE_LEFT, event);
}

- (void)mouseUp:(NSEvent *)event {
    plasma_push_mouse_event(self, PLASMA_NATIVE_EVENT_MOUSE_UP,
                            PLASMA_MOUSE_LEFT, event);
}

- (void)rightMouseDown:(NSEvent *)event {
    plasma_push_mouse_event(self, PLASMA_NATIVE_EVENT_MOUSE_DOWN,
                            PLASMA_MOUSE_RIGHT, event);
}

- (void)rightMouseUp:(NSEvent *)event {
    plasma_push_mouse_event(self, PLASMA_NATIVE_EVENT_MOUSE_UP,
                            PLASMA_MOUSE_RIGHT, event);
}

- (void)otherMouseDown:(NSEvent *)event {
    plasma_push_mouse_event(self, PLASMA_NATIVE_EVENT_MOUSE_DOWN,
                            plasma_canonical_button(event.buttonNumber), event);
}

- (void)otherMouseUp:(NSEvent *)event {
    plasma_push_mouse_event(self, PLASMA_NATIVE_EVENT_MOUSE_UP,
                            plasma_canonical_button(event.buttonNumber), event);
}

- (void)scrollWheel:(NSEvent *)event {
    CGFloat dx = event.scrollingDeltaX;
    CGFloat dy = event.scrollingDeltaY;
    if (dx == 0.0 && dy == 0.0) {
        dx = event.deltaX;
        dy = event.deltaY;
    }
    if (dx == 0.0 && dy == 0.0) {
        return;
    }
    uint32_t kind;
    if (fabs((double)dy) >= fabs((double)dx)) {
        kind = dy > 0.0
            ? PLASMA_NATIVE_EVENT_SCROLL_UP
            : PLASMA_NATIVE_EVENT_SCROLL_DOWN;
    } else {
        kind = dx > 0.0
            ? PLASMA_NATIVE_EVENT_SCROLL_RIGHT
            : PLASMA_NATIVE_EVENT_SCROLL_LEFT;
    }
    plasma_push_mouse_event(self, kind, 0u, event);
}

- (void)windowDidResize:(NSNotification *)notification {
    (void)notification;
    PlasmaMacContext * context = self.context;
    if (!context) {
        return;
    }
    NSRect bounds = self.bounds;
    double width = (double)bounds.size.width;
    double height = (double)bounds.size.height;
    uint32_t pixelWidth = width > 0.0 ? (uint32_t)(width + 0.5) : 0u;
    uint32_t pixelHeight = height > 0.0 ? (uint32_t)(height + 0.5) : 0u;
    [context handleWindowResizeWidth:pixelWidth height:pixelHeight];
}

- (void)windowDidBecomeKey:(NSNotification *)notification {
    (void)notification;
    PlasmaMacContext * context = self.context;
    if (!context) {
        return;
    }
    [context pushEventKind:PLASMA_NATIVE_EVENT_FOCUS_GAINED
                      code:0u
                         x:0.0f
                         y:0.0f
                      mods:0u];
}

- (void)windowDidResignKey:(NSNotification *)notification {
    (void)notification;
    PlasmaMacContext * context = self.context;
    if (!context) {
        return;
    }
    [context pushEventKind:PLASMA_NATIVE_EVENT_FOCUS_LOST
                      code:0u
                         x:0.0f
                         y:0.0f
                      mods:0u];
}

- (BOOL)windowShouldClose:(NSWindow *)sender {
    (void)sender;
    PlasmaMacContext * context = self.context;
    if (context) {
        [context pushEventKind:PLASMA_NATIVE_EVENT_CLOSE
                          code:0u
                             x:0.0f
                             y:0.0f
                          mods:0u];
    }
    return YES;
}

@end

uint64_t plasma_macos_context_create(uint32_t headless,
                                     const char * title,
                                     uint32_t width,
                                     uint32_t height) {
    uint64_t result = 0u;
    @autoreleasepool {
        NSString * windowTitle = nil;
        if (title != NULL && title[0] != '\0') {
            windowTitle = [NSString stringWithUTF8String:title];
        }
        if (!windowTitle) {
            windowTitle = @"Plasma";
        }
        PlasmaMacContext * context = [[PlasmaMacContext alloc] initWithHeadless:(headless != 0u)
                                                                           title:windowTitle
                                                                           width:width
                                                                          height:height];
        if (context) {
            result = (uint64_t)(uintptr_t)(__bridge_retained void *)context;
        }
    }
    return result;
}

void plasma_macos_context_destroy(uint64_t handle) {
    if (handle == 0u) {
        return;
    }
    @autoreleasepool {
        PlasmaMacContext * context =
            (__bridge_transfer PlasmaMacContext *)(void *)(uintptr_t)handle;
        [context shutdown];
    }
}

uint32_t plasma_macos_width(uint64_t handle) {
    PlasmaMacContext * context = plasma_context_from_handle(handle);
    if (!context) {
        return 0u;
    }
    return [context renderWidth];
}

uint32_t plasma_macos_height(uint64_t handle) {
    PlasmaMacContext * context = plasma_context_from_handle(handle);
    if (!context) {
        return 0u;
    }
    return [context renderHeight];
}

uint32_t plasma_macos_poll_events(uint64_t handle,
                                  PlasmaNativeEvent * out,
                                  size_t cap) {
    uint32_t result = 0u;
    @autoreleasepool {
        PlasmaMacContext * context = plasma_context_from_handle(handle);
        if (context) {
            [context pumpAppEvents];
            result = [context drainEventsInto:out capacity:cap];
        }
    }
    return result;
}

int32_t plasma_macos_set_shader_msl(uint64_t handle,
                                    const char * vertex_source,
                                    const char * fragment_source) {
    int32_t result = -1;
    @autoreleasepool {
        PlasmaMacContext * context = plasma_context_from_handle(handle);
        if (context) {
            result = [context setShaderMSLVertex:vertex_source fragment:fragment_source];
        }
    }
    return result;
}

int32_t plasma_macos_present_2d(uint64_t handle,
                                const PlasmaDrawListHeader * header,
                                const PlasmaSceneUniforms * uniforms,
                                const PlasmaInstance2D * instances,
                                size_t instance_count,
                                const PlasmaTextureUploadDesc * uploads,
                                size_t upload_count,
                                const PlasmaTexel * pixels,
                                size_t pixel_count) {
    int32_t result = -1;
    @autoreleasepool {
        PlasmaMacContext * context = plasma_context_from_handle(handle);
        if (context) {
            result = [context present2DWithHeader:header
                                         uniforms:uniforms
                                        instances:instances
                                    instanceCount:instance_count
                                          uploads:uploads
                                      uploadCount:upload_count
                                           pixels:pixels
                                       pixelCount:pixel_count];
        }
    }
    return result;
}

int32_t plasma_macos_readback(uint64_t handle, PlasmaTexel * out, size_t count) {
    int32_t result = -1;
    @autoreleasepool {
        PlasmaMacContext * context = plasma_context_from_handle(handle);
        if (context) {
            result = [context readbackInto:out count:count];
        }
    }
    return result;
}

int32_t plasma_macos_present(uint64_t handle) {
    int32_t result = -1;
    @autoreleasepool {
        PlasmaMacContext * context = plasma_context_from_handle(handle);
        if (context) {
            result = [context presentFrame];
        }
    }
    return result;
}

int32_t plasma_macos_metal_available(void) {
    int32_t available = 0;
    @autoreleasepool {
        id<MTLDevice> device = MTLCreateSystemDefaultDevice();
        available = device ? 1 : 0;
    }
    return available;
}
