// Thin zero-dependency WebGPU presenter (with automatic Canvas 2D fallback) for `examples/render_2d_web`.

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

export const ATLAS_SIZE = 256;
export const ATLAS_GRID_COLS = 4;
export const ATLAS_GRID_ROWS = 4;

/**
 * Reads a zero-copy view of `[DrawListHeader | SceneUniforms | Instance2D[]]` directly from WASM linear memory.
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

  return {
    header,
    uniformBytesView,
    uniformF32,
    instanceBytesView,
    instanceF32,
    instanceU32,
  };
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

  let lx = corner.x * inst.half_w;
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

  const atlasSampler = device.createSampler({
    magFilter: "linear",
    minFilter: "linear",
    addressModeU: "clamp-to-edge",
    addressModeV: "clamp-to-edge",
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
  const atlasView = atlasTexture.createView();

  let instanceCapacity = 256;
  let instanceBuffer = device.createBuffer({
    size: instanceCapacity * INSTANCE_2D_BYTES,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });

  const buildBindGroup = () =>
    device.createBindGroup({
      layout: bindGroupLayout,
      entries: [
        { binding: 0, resource: { buffer: uniformBuffer, offset: 0, size: SCENE_UNIFORMS_BYTES } },
        { binding: 1, resource: { buffer: instanceBuffer } },
        { binding: 2, resource: atlasView },
        { binding: 3, resource: atlasSampler },
      ],
    });

  let bindGroup = buildBindGroup();
  let destroyed = false;

  const ensureInstanceCapacity = (needed) => {
    if (needed <= instanceCapacity) return;
    instanceCapacity = nextPow2(Math.max(256, needed));
    instanceBuffer.destroy();
    instanceBuffer = device.createBuffer({
      size: instanceCapacity * INSTANCE_2D_BYTES,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    bindGroup = buildBindGroup();
  };

  const render = (scene, dpr = 1) => {
    if (destroyed || !scene) return;
    const { header, uniformBytesView, uniformF32, instanceBytesView } = scene;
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
      pass.setBindGroup(0, bindGroup);
      pass.draw(6, header.instanceCount);
    }

    pass.end();
    device.queue.submit([encoder.finish()]);
  };

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    uniformBuffer.destroy();
    instanceBuffer.destroy();
    atlasTexture.destroy();
    device.destroy();
  };

  return { backend: "webgpu", render, destroy };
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

  const atlasPixels = buildProceduralAtlasPixels(ATLAS_SIZE);
  const baseAtlas = makeOffscreenCanvas(ATLAS_SIZE, ATLAS_SIZE);
  const baseCtx = baseAtlas.getContext("2d");
  const imgData = new ImageData(new Uint8ClampedArray(atlasPixels.buffer), ATLAS_SIZE, ATLAS_SIZE);
  baseCtx.putImageData(imgData, 0, 0);

  const tintedCache = new Map();
  const MAX_TINT_CACHE = 64;

  const getTintedAtlas = (rgba) => {
    if (rgba === 0xffffffff) return baseAtlas;
    let cached = tintedCache.get(rgba);
    if (cached !== undefined) return cached;
    if (tintedCache.size >= MAX_TINT_CACHE) {
      tintedCache.clear();
    }
    const tinted = makeOffscreenCanvas(ATLAS_SIZE, ATLAS_SIZE);
    const tctx = tinted.getContext("2d");
    tctx.drawImage(baseAtlas, 0, 0);
    tctx.globalCompositeOperation = "source-in";
    tctx.fillStyle = rgbaToCss(rgba);
    tctx.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
    tintedCache.set(rgba, tinted);
    return tinted;
  };

  let destroyed = false;

  const render = (scene, dpr = 1) => {
    if (destroyed || !scene) return;
    const { header, uniformF32, instanceF32, instanceU32 } = scene;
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
      } else if (kind === INSTANCE_KIND_SPRITE) {
        const tinted = getTintedAtlas(rgba);
        ctx.drawImage(
          tinted,
          uvX * ATLAS_SIZE,
          uvY * ATLAS_SIZE,
          uvW * ATLAS_SIZE,
          uvH * ATLAS_SIZE,
          -halfW,
          -halfH,
          halfW * 2,
          halfH * 2,
        );
      }

      ctx.restore();
    }

    ctx.restore();
  };

  const destroy = () => {
    destroyed = true;
    tintedCache.clear();
  };

  return { backend: "canvas2d", render, destroy };
}

/**
 * Selects WebGPU when available (unless `forceBackend === 'canvas2d'`), automatically falling back to Canvas 2D.
 */
export async function createPresenter(canvas, { forceBackend } = {}) {
  if (forceBackend !== "canvas2d" && typeof navigator !== "undefined" && navigator.gpu) {
    try {
      return await createWebGpuPresenter(canvas);
    } catch (err) {
      console.warn("WebGPU presenter unavailable; falling back to Canvas 2D:", err);
    }
  }
  return createCanvas2dPresenter(canvas);
}
