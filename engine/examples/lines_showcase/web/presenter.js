// Thin zero-dependency WebGPU / WebGL2 / Canvas 2D presenter for `examples/lines_showcase`.

export const DRAW_LIST_MAGIC = 0x504c3247;
export const DRAW_LIST_VERSION = 1;
export const WEBGPU_ROW_ALIGN = 256;
export const DRAW_LIST_HEADER_BYTES = 64;
export const SCENE_UNIFORMS_BYTES = 64;
export const INSTANCE_2D_BYTES = 64;

export const INSTANCE_KIND_RECT = 0;
export const INSTANCE_KIND_CIRCLE = 1;
export const INSTANCE_KIND_RING = 2;
export const INSTANCE_KIND_LINE = 4;

/**
 * Reads a zero-copy view of `[DrawListHeader | SceneUniforms | Instance2D[]]`
 * directly from WASM linear memory.
 */
export function readSceneView(memory, headerPtr) {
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

struct VertexOut {
  @builtin(position) clip_pos: vec4<f32>,
  @location(0) local_pos: vec2<f32>,
  @location(1) half_size: vec2<f32>,
  @location(2) color: vec4<f32>,
  @location(3) params: vec2<f32>,
  @location(4) @interpolate(flat) kind: u32,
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

  var out: VertexOut;
  out.clip_pos = vec4<f32>(ndc_x, ndc_y, 0.0, 1.0);
  out.local_pos = vec2<f32>(lx, ly);
  out.half_size = vec2<f32>(inst.half_w, inst.half_h);
  out.color = unpack_rgba(inst.rgba);
  out.params = vec2<f32>(inst.corner_radius, inst.stroke_width);
  out.kind = inst.kind;
  return out;
}

@fragment
fn fs_main(in: VertexOut) -> @location(0) vec4<f32> {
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
    out_color = vec4<f32>(0.0, 0.0, 0.0, 0.0);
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
  context.configure({ device, format, alphaMode: "opaque" });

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
            color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha", operation: "add" },
            alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
          },
        },
      ],
    },
    primitive: { topology: "triangle-list" },
  });
  const bindGroupLayout = pipeline.getBindGroupLayout(0);

  let instanceCapacity = 512;
  let instanceBuffer = device.createBuffer({
    size: instanceCapacity * INSTANCE_2D_BYTES,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });
  let bindGroup = null;

  const ensureBindGroup = () => {
    if (bindGroup) return;
    bindGroup = device.createBindGroup({
      layout: bindGroupLayout,
      entries: [
        { binding: 0, resource: { buffer: uniformBuffer, offset: 0, size: SCENE_UNIFORMS_BYTES } },
        { binding: 1, resource: { buffer: instanceBuffer } },
      ],
    });
  };

  const ensureInstanceCapacity = (needed) => {
    if (needed <= instanceCapacity) return;
    instanceCapacity = nextPow2(Math.max(512, needed));
    instanceBuffer.destroy();
    instanceBuffer = device.createBuffer({
      size: instanceCapacity * INSTANCE_2D_BYTES,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    bindGroup = null;
  };

  let destroyed = false;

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
      ensureBindGroup();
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
      pass.draw(6, header.instanceCount, 0, 0);
    }

    pass.end();
    device.queue.submit([encoder.finish()]);
  };

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    uniformBuffer.destroy();
    instanceBuffer.destroy();
    device.destroy();
  };

  return { backend: "webgpu", render, destroy };
}

// --- WebGL2 Presenter ---

const GLSL_VERTEX_SHADER = `#version 300 es
precision highp float;

uniform vec4 u_viewport_cam;
uniform vec4 u_cam_xform;

layout(location = 0) in vec4 a_pos_half;
layout(location = 1) in vec4 a_rot_params;
layout(location = 2) in uvec4 a_meta;

out vec2 v_local_pos;
out vec2 v_half_size;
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

uniform vec4 u_cam_xform;

in vec2 v_local_pos;
in vec2 v_half_size;
in vec4 v_color;
in vec2 v_params;
flat in uint v_kind;

out vec4 out_color;

void main() {
  float aa = max(0.75 / max(u_cam_xform.x, 0.0001), 0.001);
  vec4 col = v_color;

  if (v_kind == 0u) {
    float r = clamp(v_params.x, 0.0, min(v_half_size.x, v_half_size.y));
    vec2 q = abs(v_local_pos) - (v_half_size - vec2(r, r));
    float dist = length(max(q, vec2(0.0, 0.0))) + min(max(q.x, q.y), 0.0) - r;
    float alpha = 1.0 - smoothstep(-aa, aa, dist);
    col = vec4(v_color.rgb, v_color.a * alpha);
  } else if (v_kind == 1u) {
    float radius = min(v_half_size.x, v_half_size.y);
    float dist = length(v_local_pos) - radius;
    float alpha = 1.0 - smoothstep(-aa, aa, dist);
    col = vec4(v_color.rgb, v_color.a * alpha);
  } else if (v_kind == 2u) {
    float outer_r = min(v_half_size.x, v_half_size.y);
    float sw = clamp(v_params.y, 0.5, outer_r);
    float mid_r = outer_r - sw * 0.5;
    float dist = abs(length(v_local_pos) - mid_r) - sw * 0.5;
    float alpha = 1.0 - smoothstep(-aa, aa, dist);
    col = vec4(v_color.rgb, v_color.a * alpha);
  } else if (v_kind == 4u) {
    vec2 a = vec2(-v_half_size.x, 0.0);
    vec2 b = vec2(v_half_size.x, 0.0);
    vec2 pa = v_local_pos - a;
    vec2 ba = b - a;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
    float dist = length(pa - ba * h) - v_half_size.y;
    float alpha = 1.0 - smoothstep(-aa, aa, dist);
    col = vec4(v_color.rgb, v_color.a * alpha);
  } else {
    col = vec4(0.0);
  }

  if (col.a <= 0.001) {
    discard;
  }
  out_color = col;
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

export function createWebGl2Presenter(canvas) {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    premultipliedAlpha: false,
  });
  if (!gl) throw new Error("WebGL2 is not available in this browser");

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

  const vao = gl.createVertexArray();
  const instanceBuffer = gl.createBuffer();
  let destroyed = false;

  const render = (scene, dpr = 1) => {
    if (destroyed || !scene) return;
    const { header, uniformF32, instanceBytesView } = scene;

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

    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, instanceBytesView, gl.STREAM_DRAW);

    gl.enableVertexAttribArray(0);
    gl.enableVertexAttribArray(1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribDivisor(0, 1);
    gl.vertexAttribDivisor(1, 1);
    gl.vertexAttribDivisor(2, 1);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, INSTANCE_2D_BYTES, 0);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, INSTANCE_2D_BYTES, 16);
    gl.vertexAttribIPointer(2, 4, gl.UNSIGNED_INT, INSTANCE_2D_BYTES, 48);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, header.instanceCount);
    gl.bindVertexArray(null);
  };

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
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
  if (!ctx) throw new Error("Failed to acquire a Canvas 2D context");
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

    for (let i = 0; i < header.instanceCount; i++) {
      const off = i * 16;
      const posX = instanceF32[off];
      const posY = instanceF32[off + 1];
      const halfW = instanceF32[off + 2];
      const halfH = instanceF32[off + 3];
      const cosRot = instanceF32[off + 4];
      const sinRot = instanceF32[off + 5];
      const cornerRadius = instanceF32[off + 6];
      const strokeWidth = instanceF32[off + 7];
      const rgba = instanceU32[off + 12];
      const kind = instanceU32[off + 13];

      ctx.save();
      ctx.transform(cosRot, sinRot, -sinRot, cosRot, posX, posY);

      if (kind === INSTANCE_KIND_RECT) {
        ctx.fillStyle = rgbaToCss(rgba);
        drawRoundedRectPath(ctx, -halfW, -halfH, halfW * 2, halfH * 2, cornerRadius);
        ctx.fill();
      } else if (kind === INSTANCE_KIND_CIRCLE) {
        ctx.fillStyle = rgbaToCss(rgba);
        ctx.beginPath();
        ctx.arc(0, 0, Math.min(halfW, halfH), 0, Math.PI * 2);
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
      }

      ctx.restore();
    }

    ctx.restore();
  };

  const destroy = () => {
    destroyed = true;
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
