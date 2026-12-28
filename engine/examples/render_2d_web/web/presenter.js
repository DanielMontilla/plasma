// Thin zero-dependency WebGPU / WebGL2 / Canvas 2D presenter for `examples/render_2d_web`.

export const DRAW_LIST_MAGIC = 0x504c3247;
export const DRAW_LIST_VERSION = 1;
export const WEBGPU_ROW_ALIGN = 256;
export const DRAW_LIST_HEADER_BYTES = 64;
export const SCENE_UNIFORMS_BYTES = 64;
export const INSTANCE_2D_BYTES = 64;

export const INSTANCE_KIND_RECT = 0;
export const INSTANCE_KIND_CIRCLE = 1;
export const INSTANCE_KIND_RING = 2;
export const INSTANCE_KIND_SPRITE = 3;
export const INSTANCE_KIND_LINE = 4;

export const DRAW_LIST_SECTION_TEXTURE_UPLOADS = 1;
export const DRAW_LIST_SECTION_BYTES = 16;
export const TEXTURE_UPLOAD_DESC_BYTES = 48;
export const TEXTURE_ID_PROCEDURAL_ATLAS = 0;

export const TEX_FILTER_NEAREST = 0;
export const TEX_FILTER_LINEAR = 1;

export const TEX_WRAP_CLAMP_TO_EDGE = 0;
export const TEX_WRAP_REPEAT = 1;
export const TEX_WRAP_MIRRORED_REPEAT = 2;

export const TEX_FORMAT_RGBA8_UNORM = 0;
export const TEX_FORMAT_RGBA8_SRGB = 1;

export const TEX_UPLOAD_FLAG_REMOVE = 1;

export const ATLAS_SIZE = 256;
export const ATLAS_GRID_COLS = 4;
export const ATLAS_GRID_ROWS = 4;

/**
 * Reads a zero-copy view of `[DrawListHeader | SceneUniforms | Instance2D[] | Optional Sections]`
 * directly from WASM linear memory.
 */
export function readDrawListView(memory, headerPtr) {
  const ptr = headerPtr >>> 0;
  if (ptr === 0) return null;

  const hdr = new Uint32Array(memory.buffer, ptr, 16);
  const magic = hdr[0];
  const version = hdr[1];
  if (magic !== DRAW_LIST_MAGIC || version !== DRAW_LIST_VERSION) {
    throw new Error(
      `Invalid DrawListHeader magic=0x${magic.toString(16)} version=${version} (expected 0x${DRAW_LIST_MAGIC.toString(16)} v${DRAW_LIST_VERSION})`,
    );
  }

  const uniformOffsetBytes = hdr[7];
  const uniformBytes = hdr[8];
  const instanceOffsetBytes = hdr[9];
  const instanceCount = hdr[10];
  const instanceStrideBytes = hdr[11];

  if (uniformOffsetBytes % WEBGPU_ROW_ALIGN !== 0) {
    throw new Error(
      `DrawListHeader uniformOffsetBytes=${uniformOffsetBytes} is not aligned to ${WEBGPU_ROW_ALIGN}`,
    );
  }
  if (instanceOffsetBytes % WEBGPU_ROW_ALIGN !== 0) {
    throw new Error(
      `DrawListHeader instanceOffsetBytes=${instanceOffsetBytes} is not aligned to ${WEBGPU_ROW_ALIGN}`,
    );
  }
  if (uniformBytes !== SCENE_UNIFORMS_BYTES) {
    throw new Error(
      `DrawListHeader uniformBytes=${uniformBytes} does not match expected ${SCENE_UNIFORMS_BYTES}`,
    );
  }
  if (instanceStrideBytes !== INSTANCE_2D_BYTES) {
    throw new Error(
      `DrawListHeader instanceStrideBytes=${instanceStrideBytes} does not match expected ${INSTANCE_2D_BYTES}`,
    );
  }

  const header = {
    magic,
    version,
    revision: hdr[2],
    flags: hdr[3],
    viewportWidth: hdr[4],
    viewportHeight: hdr[5],
    clearRgba: hdr[6],
    uniformOffsetBytes,
    uniformBytes,
    instanceOffsetBytes,
    instanceCount,
    instanceStrideBytes,
    culledCount: hdr[12],
    totalBytes: hdr[13],
    pad0: hdr[14],
    pad1: hdr[15],
  };

  const uniformBytesView = new Uint8Array(memory.buffer, ptr + uniformOffsetBytes, uniformBytes);
  const uniformF32 = new Float32Array(memory.buffer, ptr + uniformOffsetBytes, uniformBytes >>> 2);

  const instanceByteLength = instanceCount * instanceStrideBytes;
  const instanceWords = instanceByteLength >>> 2;
  const instanceBytesView = new Uint8Array(
    memory.buffer,
    ptr + instanceOffsetBytes,
    instanceByteLength,
  );
  const instanceF32 = new Float32Array(memory.buffer, ptr + instanceOffsetBytes, instanceWords);
  const instanceU32 = new Uint32Array(memory.buffer, ptr + instanceOffsetBytes, instanceWords);

  const textureUploads = [];
  if (header.pad0 !== 0 && header.pad1 > 0) {
    const secTable = new Uint32Array(memory.buffer, ptr + header.pad0, header.pad1 * 4);
    for (let s = 0; s < header.pad1; s++) {
      const sOff = s * 4;
      const kind = secTable[sOff];
      const offsetBytes = secTable[sOff + 1];
      const count = secTable[sOff + 3];
      if (kind === DRAW_LIST_SECTION_TEXTURE_UPLOADS && count > 0) {
        const descWords = new Uint32Array(memory.buffer, ptr + offsetBytes, count * 12);
        for (let i = 0; i < count; i++) {
          const d = i * 12;
          const dataOffsetBytes = descWords[d + 8];
          const dataBytes = descWords[d + 9];
          const flags = descWords[d + 11];
          const isRemove = (flags & TEX_UPLOAD_FLAG_REMOVE) !== 0;
          const pixels =
            !isRemove && dataBytes > 0 && dataOffsetBytes > 0
              ? new Uint8Array(memory.buffer, ptr + dataOffsetBytes, dataBytes)
              : null;
          textureUploads.push({
            textureSlot: descWords[d],
            generation: descWords[d + 1],
            width: descWords[d + 2],
            height: descWords[d + 3],
            format: descWords[d + 4],
            filterMode: descWords[d + 5],
            wrapU: descWords[d + 6],
            wrapV: descWords[d + 7],
            dataOffsetBytes,
            dataBytes,
            revision: descWords[d + 10],
            flags,
            pixels,
          });
        }
      }
    }
  }

  return {
    header,
    uniformBytesView,
    uniformF32,
    instanceBytesView,
    instanceF32,
    instanceU32,
    textureUploads,
  };
}

/**
 * Groups contiguous instances into z-order-preserving draw batches keyed by sprite `atlas_id`.
 * Non-sprite SDF primitives are texture-agnostic and coalesce with the active batch.
 */
function buildTextureBatches(instanceCount, instanceU32) {
  if (instanceCount === 0) return [];
  const batches = [];
  let batchStart = 0;
  let batchSlot = -1;

  for (let i = 0; i < instanceCount; i++) {
    const off = i * 16;
    const kind = instanceU32[off + 13];
    if (kind === INSTANCE_KIND_SPRITE) {
      const slot = instanceU32[off + 14];
      if (batchSlot === -1) {
        batchSlot = slot;
      } else if (slot !== batchSlot) {
        batches.push({
          firstInstance: batchStart,
          count: i - batchStart,
          textureSlot: batchSlot,
        });
        batchStart = i;
        batchSlot = slot;
      }
    }
  }

  batches.push({
    firstInstance: batchStart,
    count: instanceCount - batchStart,
    textureSlot: batchSlot === -1 ? TEXTURE_ID_PROCEDURAL_ATLAS : batchSlot,
  });
  return batches;
}

// --- Procedural 4x4 Geometric Sprite Atlas ---

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const denom = bax * bax + bay * bay;
  const h = denom > 0 ? Math.max(0, Math.min(1, (pax * bax + pay * bay) / denom)) : 0;
  const dx = pax - bax * h;
  const dy = pay - bay * h;
  return Math.hypot(dx, dy);
}

function sdBox(px, py, bx, by) {
  const dx = Math.abs(px) - bx;
  const dy = Math.abs(py) - by;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0);
}

function sdRegularPolygon(px, py, radius, sides, angleOffset = -Math.PI * 0.5) {
  const an = (Math.PI * 2) / sides;
  const half = an * 0.5;
  const ang = Math.atan2(py, px) - angleOffset;
  const sector = (((ang % an) + an) % an) - half;
  const r = Math.hypot(px, py);
  return r * Math.cos(sector) - radius * Math.cos(half);
}

function sdStar(px, py, outerR, innerR, points) {
  const an = Math.PI / points;
  let ang = Math.atan2(py, px) + Math.PI * 0.5;
  ang = ((ang % (an * 2)) + an * 2) % (an * 2);
  if (ang > an) ang = an * 2 - ang;
  const r = Math.hypot(px, py);
  const vx = r * Math.cos(ang);
  const vy = r * Math.sin(ang);
  const ax = outerR;
  const ay = 0;
  const bx = innerR * Math.cos(an);
  const by = innerR * Math.sin(an);
  const ex = bx - ax;
  const ey = by - ay;
  const d = sdSegment(vx, vy, ax, ay, bx, by);
  const cross = (vx - ax) * ey - (vy - ay) * ex;
  return cross > 0 ? -d : d;
}

function evalAtlasTileSdf(tileIndex, x, y) {
  const ax = Math.abs(x);
  const ay = Math.abs(y);

  switch (tileIndex) {
    case 0: // 5-point star
      return sdStar(x, y, 0.84, 0.36, 5);
    case 1: // Diamond
      return (ax + ay - 0.78) * 0.70710678;
    case 2: { // Chevron / Ship
      const nose = sdSegment(ax, y, 0.0, -0.8, 0.72, 0.68);
      const wing = sdSegment(ax, y, 0.72, 0.68, 0.0, 0.28);
      const inside = y >= -0.8 + (ax / 0.72) * 1.48 && y <= 0.28 + (ax / 0.72) * 0.4 && ax <= 0.72;
      const dist = Math.min(nose, wing);
      return inside ? -dist : dist;
    }
    case 3: { // Crosshair / Target
      const ring = Math.abs(Math.hypot(x, y) - 0.58) - 0.09;
      const dot = Math.hypot(x, y) - 0.14;
      const hTick = sdBox(ax - 0.64, y, 0.2, 0.06);
      const vTick = sdBox(x, ay - 0.64, 0.06, 0.2);
      return Math.min(ring, dot, hTick, vTick);
    }
    case 4: // Hexagon
      return sdRegularPolygon(x, y, 0.82, 6, 0);
    case 5: { // Shield
      const top = -0.78 - y;
      const side = ax - (y < 0.05 ? 0.68 : 0.68 * Math.max(0, 1 - (y - 0.05) / 0.8));
      const bottom = y - 0.82;
      return Math.max(top, side, bottom);
    }
    case 6: { // Lightning bolt
      const s1 = sdSegment(x, y, 0.14, -0.82, -0.34, 0.04) - 0.16;
      const s2 = sdSegment(x, y, -0.34, 0.04, 0.28, -0.04) - 0.14;
      const s3 = sdSegment(x, y, 0.28, -0.04, -0.14, 0.82) - 0.16;
      return Math.min(s1, s2, s3);
    }
    case 7: // Faceted crystal
      return (ax * 1.35 + ay * 0.85 - 0.74) * 0.62;
    case 8: { // Plus / Cross
      const hBar = sdBox(x, y, 0.78, 0.24);
      const vBar = sdBox(x, y, 0.24, 0.78);
      return Math.min(hBar, vBar);
    }
    case 9: // Upward triangle
      return sdRegularPolygon(x, y + 0.12, 0.82, 3, -Math.PI * 0.5);
    case 10: // Bold ring
      return Math.abs(Math.hypot(x, y) - 0.56) - 0.22;
    case 11: // Octagon
      return sdRegularPolygon(x, y, 0.82, 8, Math.PI / 8);
    case 12: { // Heart
      const hx = ax;
      const hy = -y + 0.18;
      if (hx + hy > 0.72) {
        return Math.hypot(hx - 0.28, hy - 0.44) - 0.36;
      }
      const d1 = Math.hypot(hx - 0.28, hy - 0.44) - 0.36;
      const d2 = (hx - hy - 0.48) * 0.70710678;
      return Math.max(Math.min(d1, d2), -0.68 - hy);
    }
    case 13: { // Hourglass
      const topTri = Math.max(-0.76 - y, y - 0.02, ax - Math.max(0.08, -y * 0.92));
      const botTri = Math.max(y - 0.76, -0.02 - y, ax - Math.max(0.08, y * 0.92));
      return Math.min(topTri, botTri);
    }
    case 14: // 8-point starburst
      return sdStar(x, y, 0.84, 0.42, 8);
    default: { // Corner brackets / reticle frame
      const outer = sdBox(x, y, 0.78, 0.78);
      const inner = sdBox(x, y, 0.56, 0.56);
      const frame = Math.max(outer, -inner);
      const cutX = sdBox(x, y, 0.32, 0.9);
      const cutY = sdBox(x, y, 0.9, 0.32);
      return Math.max(frame, -cutX, -cutY);
    }
  }
}

/**
 * Generates a pure RGBA8 procedural 4x4 geometric sprite atlas (`size * size * 4` bytes).
 * Default `size = 256` yields `bytesPerRow = 1024`, aligned to `WEBGPU_ROW_ALIGN` (256).
 */
export function buildProceduralAtlasPixels(size = ATLAS_SIZE) {
  const pixels = new Uint8Array(size * size * 4);
  const tileW = size / ATLAS_GRID_COLS;
  const tileH = size / ATLAS_GRID_ROWS;
  const aa = 2.4 / Math.min(tileW, tileH);

  for (let py = 0; py < size; py++) {
    const row = Math.min(ATLAS_GRID_ROWS - 1, Math.floor(py / tileH));
    const localY = ((py - row * tileH + 0.5) / tileH) * 2.0 - 1.0;

    for (let px = 0; px < size; px++) {
      const col = Math.min(ATLAS_GRID_COLS - 1, Math.floor(px / tileW));
      const localX = ((px - col * tileW + 0.5) / tileW) * 2.0 - 1.0;

      const tileIndex = row * ATLAS_GRID_COLS + col;
      const dist = evalAtlasTileSdf(tileIndex, localX, localY);
      const alpha = 1.0 - smoothstep(-aa, aa, dist);
      const off = (py * size + px) * 4;

      if (alpha > 0.002) {
        pixels[off] = 255;
        pixels[off + 1] = 255;
        pixels[off + 2] = 255;
        pixels[off + 3] = Math.round(alpha * 255);
      }
    }
  }

  return pixels;
}

// --- WGSL Instanced 2D Shader ---

export const WGSL_SHADER = /* wgsl */ `
struct SceneUniforms {
  viewport_w: f32,
  viewport_h: f32,
  cam_x: f32,
  cam_y: f32,
  cam_zoom: f32,
  cam_cos: f32,
  cam_sin: f32,
  time_sec: f32,
  clear_r: f32,
  clear_g: f32,
  clear_b: f32,
  clear_a: f32,
  instance_count: u32,
  revision: u32,
  pad0: u32,
  pad1: u32,
};

struct Instance2D {
  pos_x: f32,
  pos_y: f32,
  half_w: f32,
  half_h: f32,
  cos_rot: f32,
  sin_rot: f32,
  corner_radius: f32,
  stroke_width: f32,
  uv_x: f32,
  uv_y: f32,
  uv_w: f32,
  uv_h: f32,
  rgba: u32,
  kind: u32,
  atlas_id: u32,
  flags: u32,
};

@group(0) @binding(0) var<uniform> u: SceneUniforms;
@group(0) @binding(1) var<storage, read> instances: array<Instance2D>;
@group(0) @binding(2) var atlasTex: texture_2d<f32>;
@group(0) @binding(3) var atlasSamp: sampler;

struct VertexOut {
  @builtin(position) clip_pos: vec4<f32>,
  @location(0) local_pos: vec2<f32>,
  @location(1) half_size: vec2<f32>,
  @location(2) atlas_uv: vec2<f32>,
  @location(3) color: vec4<f32>,
  @location(4) params: vec2<f32>,
  @location(5) @interpolate(flat) kind: u32,
};

fn unpack_rgba(rgba: u32) -> vec4<f32> {
  let r = f32((rgba >> 24u) & 0xffu) / 255.0;
  let g = f32((rgba >> 16u) & 0xffu) / 255.0;
  let b = f32((rgba >> 8u) & 0xffu) / 255.0;
  let a = f32(rgba & 0xffu) / 255.0;
  return vec4<f32>(r, g, b, a);
}

@vertex
fn vs_main(
  @builtin(vertex_index) vertex_index: u32,
  @builtin(instance_index) instance_index: u32,
) -> VertexOut {
  var quad = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 1.0, -1.0),
    vec2<f32>( 1.0,  1.0),
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 1.0,  1.0),
    vec2<f32>(-1.0,  1.0),
  );

  let corner = quad[vertex_index];
  let inst = instances[instance_index];

  // Line instances expand local X by the capsule radius so round caps fit inside the quad.
  let line_expand = select(0.0, inst.half_h, inst.kind == 4u);
  let lx = corner.x * (inst.half_w + line_expand);
  let ly = corner.y * inst.half_h;

  let wx = inst.pos_x + lx * inst.cos_rot - ly * inst.sin_rot;
  let wy = inst.pos_y + lx * inst.sin_rot + ly * inst.cos_rot;

  let dx = wx - u.cam_x;
  let dy = wy - u.cam_y;
  let rx = dx * u.cam_cos + dy * u.cam_sin;
  let ry = -dx * u.cam_sin + dy * u.cam_cos;
  let sx = rx * u.cam_zoom + u.viewport_w * 0.5;
  let sy = ry * u.cam_zoom + u.viewport_h * 0.5;

  let vw = max(u.viewport_w, 1.0);
  let vh = max(u.viewport_h, 1.0);
  let ndc_x = (sx / vw) * 2.0 - 1.0;
  let ndc_y = 1.0 - (sy / vh) * 2.0;

  let local_uv = corner * 0.5 + vec2<f32>(0.5, 0.5);
  let atlas_uv = vec2<f32>(
    inst.uv_x + local_uv.x * inst.uv_w,
    inst.uv_y + local_uv.y * inst.uv_h,
  );

  var out: VertexOut;
  out.clip_pos = vec4<f32>(ndc_x, ndc_y, 0.0, 1.0);
  out.local_pos = vec2<f32>(lx, ly);
  out.half_size = vec2<f32>(inst.half_w, inst.half_h);
  out.atlas_uv = atlas_uv;
  out.color = unpack_rgba(inst.rgba);
  out.params = vec2<f32>(inst.corner_radius, inst.stroke_width);
  out.kind = inst.kind;
  return out;
}

@fragment
fn fs_main(in: VertexOut) -> @location(0) vec4<f32> {
  // Sample unconditionally in uniform control flow to satisfy WGSL uniformity analysis.
  let tex_color = textureSample(atlasTex, atlasSamp, in.atlas_uv);
  let aa = max(0.75 / max(u.cam_zoom, 0.0001), 0.001);

  var out_color = in.color;

  if (in.kind == 0u) {
    let r = clamp(in.params.x, 0.0, min(in.half_size.x, in.half_size.y));
    let q = abs(in.local_pos) - (in.half_size - vec2<f32>(r, r));
    let dist = length(max(q, vec2<f32>(0.0, 0.0))) + min(max(q.x, q.y), 0.0) - r;
    let alpha = 1.0 - smoothstep(-aa, aa, dist);
    out_color = vec4<f32>(in.color.rgb, in.color.a * alpha);
  } else if (in.kind == 1u) {
    let radius = min(in.half_size.x, in.half_size.y);
    let dist = length(in.local_pos) - radius;
    let alpha = 1.0 - smoothstep(-aa, aa, dist);
    out_color = vec4<f32>(in.color.rgb, in.color.a * alpha);
  } else if (in.kind == 2u) {
    let outer_r = min(in.half_size.x, in.half_size.y);
    let sw = clamp(in.params.y, 0.5, outer_r);
    let mid_r = outer_r - sw * 0.5;
    let dist = abs(length(in.local_pos) - mid_r) - sw * 0.5;
    let alpha = 1.0 - smoothstep(-aa, aa, dist);
    out_color = vec4<f32>(in.color.rgb, in.color.a * alpha);
  } else if (in.kind == 4u) {
    let a = vec2<f32>(-in.half_size.x, 0.0);
    let b = vec2<f32>(in.half_size.x, 0.0);
    let pa = in.local_pos - a;
    let ba = b - a;
    let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
    let dist = length(pa - ba * h) - in.half_size.y;
    let alpha = 1.0 - smoothstep(-aa, aa, dist);
    out_color = vec4<f32>(in.color.rgb, in.color.a * alpha);
  } else {
    out_color = vec4<f32>(in.color.rgb * tex_color.rgb, in.color.a * tex_color.a);
  }

  if (out_color.a <= 0.001) {
    discard;
  }
  return out_color;
}
`;

// --- WebGPU Presenter ---

function nextPow2(n) {
  let v = 1;
  while (v < n) v <<= 1;
  return v;
}

function webgpuFilterMode(filterMode) {
  return filterMode === TEX_FILTER_LINEAR ? "linear" : "nearest";
}

function webgpuAddressMode(wrapMode) {
  if (wrapMode === TEX_WRAP_REPEAT) return "repeat";
  if (wrapMode === TEX_WRAP_MIRRORED_REPEAT) return "mirror-repeat";
  return "clamp-to-edge";
}

function webgpuTextureFormat(format) {
  return format === TEX_FORMAT_RGBA8_SRGB ? "rgba8unorm-srgb" : "rgba8unorm";
}

export async function createWebGpuPresenter(canvas) {
  if (typeof navigator === "undefined" || !navigator.gpu) {
    throw new Error("WebGPU is not available in this browser");
  }
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) {
    throw new Error("Failed to acquire a WebGPU adapter");
  }
  const device = await adapter.requestDevice();
  const context = canvas.getContext("webgpu");
  if (!context) {
    device.destroy();
    throw new Error("Failed to acquire a WebGPU canvas context");
  }

  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({
    device,
    format,
    alphaMode: "opaque",
  });

  const samplerCache = new Map();
  const getSampler = (filterMode, wrapU, wrapV) => {
    const key = `${filterMode}:${wrapU}:${wrapV}`;
    let s = samplerCache.get(key);
    if (s) return s;
    const f = webgpuFilterMode(filterMode);
    s = device.createSampler({
      magFilter: f,
      minFilter: f,
      addressModeU: webgpuAddressMode(wrapU),
      addressModeV: webgpuAddressMode(wrapV),
    });
    samplerCache.set(key, s);
    return s;
  };

  const atlasPixels = buildProceduralAtlasPixels(ATLAS_SIZE);
  const atlasTexture = device.createTexture({
    size: { width: ATLAS_SIZE, height: ATLAS_SIZE, depthOrArrayLayers: 1 },
    format: "rgba8unorm",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  device.queue.writeTexture(
    { texture: atlasTexture },
    atlasPixels,
    { bytesPerRow: ATLAS_SIZE * 4, rowsPerImage: ATLAS_SIZE },
    { width: ATLAS_SIZE, height: ATLAS_SIZE, depthOrArrayLayers: 1 },
  );

  const textures = new Map();
  textures.set(TEXTURE_ID_PROCEDURAL_ATLAS, {
    texture: atlasTexture,
    view: atlasTexture.createView(),
    sampler: getSampler(TEX_FILTER_LINEAR, TEX_WRAP_CLAMP_TO_EDGE, TEX_WRAP_CLAMP_TO_EDGE),
    bindGroup: null,
  });

  const uniformBuffer = device.createBuffer({
    size: WEBGPU_ROW_ALIGN,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });

  const shaderModule = device.createShaderModule({ code: WGSL_SHADER });
  const pipeline = device.createRenderPipeline({
    layout: "auto",
    vertex: {
      module: shaderModule,
      entryPoint: "vs_main",
    },
    fragment: {
      module: shaderModule,
      entryPoint: "fs_main",
      targets: [
        {
          format,
          blend: {
            color: {
              srcFactor: "src-alpha",
              dstFactor: "one-minus-src-alpha",
              operation: "add",
            },
            alpha: {
              srcFactor: "one",
              dstFactor: "one-minus-src-alpha",
              operation: "add",
            },
          },
        },
      ],
    },
    primitive: {
      topology: "triangle-list",
    },
  });

  const bindGroupLayout = pipeline.getBindGroupLayout(0);

  let instanceCapacity = 256;
  let instanceBuffer = device.createBuffer({
    size: instanceCapacity * INSTANCE_2D_BYTES,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });

  const invalidateBindGroups = () => {
    for (const entry of textures.values()) {
      entry.bindGroup = null;
    }
  };

  const getBindGroupForSlot = (slot) => {
    const entry = textures.get(slot) || textures.get(TEXTURE_ID_PROCEDURAL_ATLAS);
    if (!entry.bindGroup) {
      entry.bindGroup = device.createBindGroup({
        layout: bindGroupLayout,
        entries: [
          { binding: 0, resource: { buffer: uniformBuffer, offset: 0, size: SCENE_UNIFORMS_BYTES } },
          { binding: 1, resource: { buffer: instanceBuffer } },
          { binding: 2, resource: entry.view },
          { binding: 3, resource: entry.sampler },
        ],
      });
    }
    return entry.bindGroup;
  };

  const applyTextureUploads = (uploads) => {
    if (!uploads || uploads.length === 0) return;
    for (const up of uploads) {
      if (up.textureSlot === TEXTURE_ID_PROCEDURAL_ATLAS) continue;
      const existing = textures.get(up.textureSlot);
      if ((up.flags & TEX_UPLOAD_FLAG_REMOVE) !== 0) {
        if (existing) {
          existing.texture.destroy();
          textures.delete(up.textureSlot);
        }
        continue;
      }
      if (!up.pixels || up.width === 0 || up.height === 0) continue;
      if (existing) {
        existing.texture.destroy();
      }
      const gpuTex = device.createTexture({
        size: { width: up.width, height: up.height, depthOrArrayLayers: 1 },
        format: webgpuTextureFormat(up.format),
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
      });
      device.queue.writeTexture(
        { texture: gpuTex },
        up.pixels,
        { bytesPerRow: up.width * 4, rowsPerImage: up.height },
        { width: up.width, height: up.height, depthOrArrayLayers: 1 },
      );
      textures.set(up.textureSlot, {
        texture: gpuTex,
        view: gpuTex.createView(),
        sampler: getSampler(up.filterMode, up.wrapU, up.wrapV),
        bindGroup: null,
      });
    }
  };

  let destroyed = false;

  const ensureInstanceCapacity = (needed) => {
    if (needed <= instanceCapacity) return;
    instanceCapacity = nextPow2(Math.max(256, needed));
    instanceBuffer.destroy();
    instanceBuffer = device.createBuffer({
      size: instanceCapacity * INSTANCE_2D_BYTES,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    invalidateBindGroups();
  };

  const render = (scene, dpr = 1) => {
    if (destroyed || !scene) return;
    const { header, uniformBytesView, uniformF32, instanceBytesView, instanceU32, textureUploads } =
      scene;
    applyTextureUploads(textureUploads);

    const scale = dpr > 0 ? dpr : 1;
    const targetW = Math.max(1, Math.floor(header.viewportWidth * scale));
    const targetH = Math.max(1, Math.floor(header.viewportHeight * scale));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    device.queue.writeBuffer(uniformBuffer, 0, uniformBytesView);
    if (header.instanceCount > 0) {
      ensureInstanceCapacity(header.instanceCount);
      device.queue.writeBuffer(instanceBuffer, 0, instanceBytesView);
    }

    const encoder = device.createCommandEncoder();
    const view = context.getCurrentTexture().createView();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view,
          clearValue: {
            r: uniformF32[8],
            g: uniformF32[9],
            b: uniformF32[10],
            a: uniformF32[11],
          },
          loadOp: "clear",
          storeOp: "store",
        },
      ],
    });

    if (header.instanceCount > 0) {
      pass.setPipeline(pipeline);
      const batches = buildTextureBatches(header.instanceCount, instanceU32);
      for (const batch of batches) {
        pass.setBindGroup(0, getBindGroupForSlot(batch.textureSlot));
        pass.draw(6, batch.count, 0, batch.firstInstance);
      }
    }

    pass.end();
    device.queue.submit([encoder.finish()]);
  };

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    uniformBuffer.destroy();
    instanceBuffer.destroy();
    for (const entry of textures.values()) {
      entry.texture.destroy();
    }
    textures.clear();
    samplerCache.clear();
    device.destroy();
  };

  return { backend: "webgpu", render, destroy };
}

// --- WebGL2 Presenter ---

const GLSL_VERTEX_SHADER = `#version 300 es
precision highp float;

uniform vec4 u_viewport_cam; // viewport_w, viewport_h, cam_x, cam_y
uniform vec4 u_cam_xform;    // cam_zoom, cam_cos, cam_sin, time_sec

layout(location = 0) in vec4 a_pos_half;   // pos_x, pos_y, half_w, half_h
layout(location = 1) in vec4 a_rot_params; // cos_rot, sin_rot, corner_radius, stroke_width
layout(location = 2) in vec4 a_uv;         // uv_x, uv_y, uv_w, uv_h
layout(location = 3) in uvec4 a_meta;      // rgba, kind, atlas_id, flags

out vec2 v_local_pos;
out vec2 v_half_size;
out vec2 v_atlas_uv;
out vec4 v_color;
out vec2 v_params;
flat out uint v_kind;

vec4 unpack_rgba(uint rgba) {
  float r = float((rgba >> 24u) & 0xffu) / 255.0;
  float g = float((rgba >> 16u) & 0xffu) / 255.0;
  float b = float((rgba >> 8u) & 0xffu) / 255.0;
  float a = float(rgba & 0xffu) / 255.0;
  return vec4(r, g, b, a);
}

void main() {
  const vec2 quad[6] = vec2[6](
    vec2(-1.0, -1.0),
    vec2( 1.0, -1.0),
    vec2( 1.0,  1.0),
    vec2(-1.0, -1.0),
    vec2( 1.0,  1.0),
    vec2(-1.0,  1.0)
  );

  vec2 corner = quad[gl_VertexID];
  vec2 half_size = a_pos_half.zw;
  float line_expand = a_meta.y == 4u ? half_size.y : 0.0;
  float lx = corner.x * (half_size.x + line_expand);
  float ly = corner.y * half_size.y;

  float cos_rot = a_rot_params.x;
  float sin_rot = a_rot_params.y;
  float wx = a_pos_half.x + lx * cos_rot - ly * sin_rot;
  float wy = a_pos_half.y + lx * sin_rot + ly * cos_rot;

  float dx = wx - u_viewport_cam.z;
  float dy = wy - u_viewport_cam.w;
  float cam_zoom = u_cam_xform.x;
  float cam_cos = u_cam_xform.y;
  float cam_sin = u_cam_xform.z;

  float rx = dx * cam_cos + dy * cam_sin;
  float ry = -dx * cam_sin + dy * cam_cos;
  float sx = rx * cam_zoom + u_viewport_cam.x * 0.5;
  float sy = ry * cam_zoom + u_viewport_cam.y * 0.5;

  float vw = max(u_viewport_cam.x, 1.0);
  float vh = max(u_viewport_cam.y, 1.0);
  float ndc_x = (sx / vw) * 2.0 - 1.0;
  float ndc_y = 1.0 - (sy / vh) * 2.0;

  vec2 local_uv = corner * 0.5 + vec2(0.5, 0.5);
  v_atlas_uv = vec2(a_uv.x + local_uv.x * a_uv.z, a_uv.y + local_uv.y * a_uv.w);
  v_local_pos = vec2(lx, ly);
  v_half_size = half_size;
  v_color = unpack_rgba(a_meta.x);
  v_params = a_rot_params.zw;
  v_kind = a_meta.y;

  gl_Position = vec4(ndc_x, ndc_y, 0.0, 1.0);
}
`;

const GLSL_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform vec4 u_cam_xform; // cam_zoom, cam_cos, cam_sin, time_sec
uniform sampler2D u_tex;

in vec2 v_local_pos;
in vec2 v_half_size;
in vec2 v_atlas_uv;
in vec4 v_color;
in vec2 v_params;
flat in uint v_kind;

out vec4 frag_color;

void main() {
  vec4 tex_color = texture(u_tex, v_atlas_uv);
  float aa = max(0.75 / max(u_cam_xform.x, 0.0001), 0.001);
  vec4 out_color = v_color;

  if (v_kind == 0u) {
    float r = clamp(v_params.x, 0.0, min(v_half_size.x, v_half_size.y));
    vec2 q = abs(v_local_pos) - (v_half_size - vec2(r, r));
    float dist = length(max(q, vec2(0.0, 0.0))) + min(max(q.x, q.y), 0.0) - r;
    float alpha = 1.0 - smoothstep(-aa, aa, dist);
    out_color = vec4(v_color.rgb, v_color.a * alpha);
  } else if (v_kind == 1u) {
    float radius = min(v_half_size.x, v_half_size.y);
    float dist = length(v_local_pos) - radius;
    float alpha = 1.0 - smoothstep(-aa, aa, dist);
    out_color = vec4(v_color.rgb, v_color.a * alpha);
  } else if (v_kind == 2u) {
    float outer_r = min(v_half_size.x, v_half_size.y);
    float sw = clamp(v_params.y, 0.5, outer_r);
    float mid_r = outer_r - sw * 0.5;
    float dist = abs(length(v_local_pos) - mid_r) - sw * 0.5;
    float alpha = 1.0 - smoothstep(-aa, aa, dist);
    out_color = vec4(v_color.rgb, v_color.a * alpha);
  } else if (v_kind == 4u) {
    vec2 a = vec2(-v_half_size.x, 0.0);
    vec2 b = vec2(v_half_size.x, 0.0);
    vec2 pa = v_local_pos - a;
    vec2 ba = b - a;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
    float dist = length(pa - ba * h) - v_half_size.y;
    float alpha = 1.0 - smoothstep(-aa, aa, dist);
    out_color = vec4(v_color.rgb, v_color.a * alpha);
  } else {
    out_color = vec4(v_color.rgb * tex_color.rgb, v_color.a * tex_color.a);
  }

  if (out_color.a <= 0.001) {
    discard;
  }
  frag_color = out_color;
}
`;

function compileGlShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Failed to allocate WebGL2 shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || "unknown error";
    gl.deleteShader(shader);
    throw new Error(`WebGL2 shader compile failed: ${info}`);
  }
  return shader;
}

function glFilterMode(gl, filterMode) {
  return filterMode === TEX_FILTER_LINEAR ? gl.LINEAR : gl.NEAREST;
}

function glWrapMode(gl, wrapMode) {
  if (wrapMode === TEX_WRAP_REPEAT) return gl.REPEAT;
  if (wrapMode === TEX_WRAP_MIRRORED_REPEAT) return gl.MIRRORED_REPEAT;
  return gl.CLAMP_TO_EDGE;
}

export function createWebGl2Presenter(canvas) {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    premultipliedAlpha: false,
  });
  if (!gl) {
    throw new Error("WebGL2 is not available in this browser");
  }

  const vs = compileGlShader(gl, gl.VERTEX_SHADER, GLSL_VERTEX_SHADER);
  const fs = compileGlShader(gl, gl.FRAGMENT_SHADER, GLSL_FRAGMENT_SHADER);
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program) || "unknown link error";
    gl.deleteProgram(program);
    throw new Error(`WebGL2 program link failed: ${info}`);
  }

  const uViewportCamLoc = gl.getUniformLocation(program, "u_viewport_cam");
  const uCamXformLoc = gl.getUniformLocation(program, "u_cam_xform");
  const uTexLoc = gl.getUniformLocation(program, "u_tex");

  const vao = gl.createVertexArray();
  const instanceBuffer = gl.createBuffer();

  const uploadGlTexture = (width, height, pixels, format, filterMode, wrapU, wrapV) => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    const internalFormat = format === TEX_FORMAT_RGBA8_SRGB ? gl.SRGB8_ALPHA8 : gl.RGBA8;
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    const f = glFilterMode(gl, filterMode);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, glWrapMode(gl, wrapU));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, glWrapMode(gl, wrapV));
    return tex;
  };

  const textures = new Map();
  const atlasPixels = buildProceduralAtlasPixels(ATLAS_SIZE);
  textures.set(
    TEXTURE_ID_PROCEDURAL_ATLAS,
    uploadGlTexture(
      ATLAS_SIZE,
      ATLAS_SIZE,
      atlasPixels,
      TEX_FORMAT_RGBA8_UNORM,
      TEX_FILTER_LINEAR,
      TEX_WRAP_CLAMP_TO_EDGE,
      TEX_WRAP_CLAMP_TO_EDGE,
    ),
  );

  const applyTextureUploads = (uploads) => {
    if (!uploads || uploads.length === 0) return;
    for (const up of uploads) {
      if (up.textureSlot === TEXTURE_ID_PROCEDURAL_ATLAS) continue;
      const existing = textures.get(up.textureSlot);
      if ((up.flags & TEX_UPLOAD_FLAG_REMOVE) !== 0) {
        if (existing) {
          gl.deleteTexture(existing);
          textures.delete(up.textureSlot);
        }
        continue;
      }
      if (!up.pixels || up.width === 0 || up.height === 0) continue;
      if (existing) {
        gl.deleteTexture(existing);
      }
      const tex = uploadGlTexture(
        up.width,
        up.height,
        up.pixels,
        up.format,
        up.filterMode,
        up.wrapU,
        up.wrapV,
      );
      textures.set(up.textureSlot, tex);
    }
  };

  let destroyed = false;

  const render = (scene, dpr = 1) => {
    if (destroyed || !scene) return;
    const { header, uniformF32, instanceBytesView, instanceU32, textureUploads } = scene;
    applyTextureUploads(textureUploads);

    const scale = dpr > 0 ? dpr : 1;
    const targetW = Math.max(1, Math.floor(header.viewportWidth * scale));
    const targetH = Math.max(1, Math.floor(header.viewportHeight * scale));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    gl.viewport(0, 0, targetW, targetH);
    gl.clearColor(uniformF32[8], uniformF32[9], uniformF32[10], uniformF32[11]);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if (header.instanceCount === 0) return;

    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    gl.useProgram(program);
    gl.uniform4f(uViewportCamLoc, uniformF32[0], uniformF32[1], uniformF32[2], uniformF32[3]);
    gl.uniform4f(uCamXformLoc, uniformF32[4], uniformF32[5], uniformF32[6], uniformF32[7]);
    gl.uniform1i(uTexLoc, 0);

    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, instanceBytesView, gl.STREAM_DRAW);

    gl.enableVertexAttribArray(0);
    gl.enableVertexAttribArray(1);
    gl.enableVertexAttribArray(2);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribDivisor(0, 1);
    gl.vertexAttribDivisor(1, 1);
    gl.vertexAttribDivisor(2, 1);
    gl.vertexAttribDivisor(3, 1);

    gl.activeTexture(gl.TEXTURE0);
    const batches = buildTextureBatches(header.instanceCount, instanceU32);
    for (const batch of batches) {
      const tex = textures.get(batch.textureSlot) || textures.get(TEXTURE_ID_PROCEDURAL_ATLAS);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      const baseOff = batch.firstInstance * INSTANCE_2D_BYTES;
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, INSTANCE_2D_BYTES, baseOff);
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, INSTANCE_2D_BYTES, baseOff + 16);
      gl.vertexAttribPointer(2, 4, gl.FLOAT, false, INSTANCE_2D_BYTES, baseOff + 32);
      gl.vertexAttribIPointer(3, 4, gl.UNSIGNED_INT, INSTANCE_2D_BYTES, baseOff + 48);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, batch.count);
    }

    gl.bindVertexArray(null);
  };

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    for (const tex of textures.values()) {
      gl.deleteTexture(tex);
    }
    textures.clear();
    gl.deleteBuffer(instanceBuffer);
    gl.deleteVertexArray(vao);
    gl.deleteProgram(program);
  };

  return { backend: "webgl2", render, destroy };
}

// --- Canvas 2D Fallback Presenter ---

const COLOR_CACHE = new Map();
function rgbaToCss(rgba) {
  let css = COLOR_CACHE.get(rgba);
  if (css !== undefined) return css;
  const r = (rgba >>> 24) & 0xff;
  const g = (rgba >>> 16) & 0xff;
  const b = (rgba >>> 8) & 0xff;
  const a = rgba & 0xff;
  css = a === 255 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${(a / 255).toFixed(3)})`;
  COLOR_CACHE.set(rgba, css);
  return css;
}

function makeOffscreenCanvas(width, height) {
  if (typeof OffscreenCanvas !== "undefined") {
    return new OffscreenCanvas(width, height);
  }
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  return c;
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  if (r <= 0.5) {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    return;
  }
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, w, h, rad);
  } else {
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
}

export function createCanvas2dPresenter(canvas) {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Failed to acquire a Canvas 2D context");
  }

  const makeTextureEntry = (width, height, pixels, filterMode, wrapU, wrapV) => {
    const surface = makeOffscreenCanvas(width, height);
    const sctx = surface.getContext("2d");
    const copy = new Uint8ClampedArray(width * height * 4);
    copy.set(pixels);
    sctx.putImageData(new ImageData(copy, width, height), 0, 0);
    return {
      surface,
      width,
      height,
      filterMode,
      wrapU,
      wrapV,
      tintedCache: new Map(),
    };
  };

  const textures = new Map();
  textures.set(
    TEXTURE_ID_PROCEDURAL_ATLAS,
    makeTextureEntry(
      ATLAS_SIZE,
      ATLAS_SIZE,
      buildProceduralAtlasPixels(ATLAS_SIZE),
      TEX_FILTER_LINEAR,
      TEX_WRAP_CLAMP_TO_EDGE,
      TEX_WRAP_CLAMP_TO_EDGE,
    ),
  );

  const MAX_TINT_CACHE = 64;
  const getTintedSurface = (entry, rgba) => {
    if (rgba === 0xffffffff) return entry.surface;
    let cached = entry.tintedCache.get(rgba);
    if (cached !== undefined) return cached;
    if (entry.tintedCache.size >= MAX_TINT_CACHE) {
      entry.tintedCache.clear();
    }
    const tinted = makeOffscreenCanvas(entry.width, entry.height);
    const tctx = tinted.getContext("2d");
    tctx.drawImage(entry.surface, 0, 0);
    tctx.globalCompositeOperation = "source-in";
    tctx.fillStyle = rgbaToCss(rgba);
    tctx.fillRect(0, 0, entry.width, entry.height);
    entry.tintedCache.set(rgba, tinted);
    return tinted;
  };

  const applyTextureUploads = (uploads) => {
    if (!uploads || uploads.length === 0) return;
    for (const up of uploads) {
      if (up.textureSlot === TEXTURE_ID_PROCEDURAL_ATLAS) continue;
      if ((up.flags & TEX_UPLOAD_FLAG_REMOVE) !== 0) {
        textures.delete(up.textureSlot);
        continue;
      }
      if (!up.pixels || up.width === 0 || up.height === 0) continue;
      textures.set(
        up.textureSlot,
        makeTextureEntry(up.width, up.height, up.pixels, up.filterMode, up.wrapU, up.wrapV),
      );
    }
  };

  let destroyed = false;

  const render = (scene, dpr = 1) => {
    if (destroyed || !scene) return;
    const { header, uniformF32, instanceF32, instanceU32, textureUploads } = scene;
    applyTextureUploads(textureUploads);

    const scale = dpr > 0 ? dpr : 1;
    const targetW = Math.max(1, Math.floor(header.viewportWidth * scale));
    const targetH = Math.max(1, Math.floor(header.viewportHeight * scale));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = rgbaToCss(header.clearRgba);
    ctx.fillRect(0, 0, header.viewportWidth, header.viewportHeight);

    const vw = uniformF32[0];
    const vh = uniformF32[1];
    const camX = uniformF32[2];
    const camY = uniformF32[3];
    const camZoom = uniformF32[4];
    const camCos = uniformF32[5];
    const camSin = uniformF32[6];
    const camRot = Math.atan2(camSin, camCos);

    ctx.save();
    ctx.translate(vw * 0.5, vh * 0.5);
    ctx.scale(camZoom, camZoom);
    ctx.rotate(-camRot);
    ctx.translate(-camX, -camY);

    const count = header.instanceCount;
    for (let i = 0; i < count; i++) {
      const off = i * 16;
      const posX = instanceF32[off];
      const posY = instanceF32[off + 1];
      const halfW = instanceF32[off + 2];
      const halfH = instanceF32[off + 3];
      const cosRot = instanceF32[off + 4];
      const sinRot = instanceF32[off + 5];
      const cornerRadius = instanceF32[off + 6];
      const strokeWidth = instanceF32[off + 7];
      const uvX = instanceF32[off + 8];
      const uvY = instanceF32[off + 9];
      const uvW = instanceF32[off + 10];
      const uvH = instanceF32[off + 11];
      const rgba = instanceU32[off + 12];
      const kind = instanceU32[off + 13];
      const atlasId = instanceU32[off + 14];

      ctx.save();
      ctx.transform(cosRot, sinRot, -sinRot, cosRot, posX, posY);

      if (kind === INSTANCE_KIND_RECT) {
        ctx.fillStyle = rgbaToCss(rgba);
        drawRoundedRectPath(ctx, -halfW, -halfH, halfW * 2, halfH * 2, cornerRadius);
        ctx.fill();
      } else if (kind === INSTANCE_KIND_CIRCLE) {
        const radius = Math.min(halfW, halfH);
        ctx.fillStyle = rgbaToCss(rgba);
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === INSTANCE_KIND_RING) {
        const outerR = Math.min(halfW, halfH);
        const sw = Math.max(0.5, Math.min(strokeWidth, outerR));
        ctx.strokeStyle = rgbaToCss(rgba);
        ctx.lineWidth = sw;
        ctx.beginPath();
        ctx.arc(0, 0, outerR - sw * 0.5, 0, Math.PI * 2);
        ctx.stroke();
      } else if (kind === INSTANCE_KIND_LINE) {
        ctx.strokeStyle = rgbaToCss(rgba);
        ctx.lineWidth = Math.max(0.5, halfH * 2);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-halfW, 0);
        ctx.lineTo(halfW, 0);
        ctx.stroke();
      } else if (kind === INSTANCE_KIND_SPRITE) {
        const entry = textures.get(atlasId) || textures.get(TEXTURE_ID_PROCEDURAL_ATLAS);
        const tinted = getTintedSurface(entry, rgba);
        ctx.imageSmoothingEnabled = entry.filterMode === TEX_FILTER_LINEAR;
        const wantsRepeat =
          (entry.wrapU === TEX_WRAP_REPEAT || entry.wrapV === TEX_WRAP_REPEAT) &&
          (uvW > 1.0001 || uvH > 1.0001 || uvX < -0.0001 || uvY < -0.0001);
        if (wantsRepeat) {
          const pattern = ctx.createPattern(tinted, "repeat");
          if (pattern && typeof pattern.setTransform === "function" && typeof DOMMatrix !== "undefined") {
            const tileW = (halfW * 2) / Math.max(uvW, 0.0001);
            const tileH = (halfH * 2) / Math.max(uvH, 0.0001);
            const m = new DOMMatrix();
            m.translateSelf(-halfW - uvX * tileW, -halfH - uvY * tileH);
            m.scaleSelf(tileW / entry.width, tileH / entry.height);
            pattern.setTransform(m);
            ctx.fillStyle = pattern;
            ctx.fillRect(-halfW, -halfH, halfW * 2, halfH * 2);
          } else {
            ctx.drawImage(tinted, -halfW, -halfH, halfW * 2, halfH * 2);
          }
        } else {
          ctx.drawImage(
            tinted,
            uvX * entry.width,
            uvY * entry.height,
            uvW * entry.width,
            uvH * entry.height,
            -halfW,
            -halfH,
            halfW * 2,
            halfH * 2,
          );
        }
      }

      ctx.restore();
    }

    ctx.restore();
  };

  const destroy = () => {
    destroyed = true;
    textures.clear();
  };

  return { backend: "canvas2d", render, destroy };
}

/**
 * Selects WebGPU -> WebGL2 -> Canvas 2D unless `forceBackend` specifies `"webgpu"`, `"webgl2"`, or `"canvas2d"`.
 */
export async function createPresenter(canvas, { forceBackend } = {}) {
  const tryWebGpu = forceBackend === undefined || forceBackend === "webgpu";
  const tryWebGl2 = forceBackend === undefined || forceBackend === "webgpu" || forceBackend === "webgl2";

  if (tryWebGpu && typeof navigator !== "undefined" && navigator.gpu) {
    try {
      return await createWebGpuPresenter(canvas);
    } catch (err) {
      console.warn("WebGPU presenter unavailable; falling back to WebGL2:", err);
    }
  }
  if (tryWebGl2) {
    try {
      return createWebGl2Presenter(canvas);
    } catch (err) {
      console.warn("WebGL2 presenter unavailable; falling back to Canvas 2D:", err);
    }
  }
  return createCanvas2dPresenter(canvas);
}
