// Thin zero-dependency WebGPU 3D presenter for `examples/paddle_3d_webgpu`.

export const DRAW_LIST_3D_MAGIC = 0x504c3347;
export const DRAW_LIST_3D_VERSION = 2;
export const WEBGPU_ROW_ALIGN = 256;
export const DRAW_LIST_3D_HEADER_BYTES = 64;
export const SCENE_UNIFORMS_3D_BYTES = 416;
export const INSTANCE_3D_BYTES = 96;
export const RENDER_EXTRA_UNIFORMS_BYTES = 80;

export const MESH_KIND_BOX = 0;
export const MESH_KIND_SPHERE = 1;

export const RENDER_FLAG_3D_MSAA_4X = 1;
export const RENDER_FLAG_3D_BLUEPRINT_GRID = 2;
export const RENDER_FLAG_3D_DEPTH_FOG = 4;
export const RENDER_FLAG_3D_SPECULAR = 8;
export const RENDER_FLAG_3D_BACKFACE_CULL = 16;
export const RENDER_FLAGS_3D_DEFAULT = 31;

export const SECTION_KIND_POST_FX_3D = 5;
export const POST_FX_PASS_BYTES = 32;

export const POST_FX_KIND_PASSTHROUGH = 0;
export const POST_FX_KIND_BLOOM = 1;
export const POST_FX_KIND_CRT_SCANLINE = 2;
export const POST_FX_KIND_CHROMATIC_ABERRATION = 3;
export const POST_FX_KIND_VIGNETTE_GRADE = 4;
export const POST_FX_KIND_AGX_TONEMAP = 5;
export const POST_FX_KIND_DUAL_KAWASE_DOWN = 6;
export const POST_FX_KIND_DUAL_KAWASE_UP = 7;

export const DEFAULT_RENDERER_SETTINGS = Object.freeze({
  msaa4x: true,
  blueprintGrid: true,
  depthFog: true,
  specular: true,
  backfaceCull: true,
  exposure: 1.0,
  resolutionScale: 1.0,
  floorY: -2.6,
  postFxPreset: 1,
});

export function settingsToFlags(settings) {
  let flags = 0;
  if (settings.msaa4x) flags |= RENDER_FLAG_3D_MSAA_4X;
  if (settings.blueprintGrid) flags |= RENDER_FLAG_3D_BLUEPRINT_GRID;
  if (settings.depthFog) flags |= RENDER_FLAG_3D_DEPTH_FOG;
  if (settings.specular) flags |= RENDER_FLAG_3D_SPECULAR;
  if (settings.backfaceCull) flags |= RENDER_FLAG_3D_BACKFACE_CULL;
  return flags >>> 0;
}

/**
 * Reads a zero-copy view of `[DrawList3DHeader | SceneUniforms3D | Instance3D[]]` from WASM linear memory.
 */
export function readDrawList3DView(memory, headerPtr) {
  const ptr = headerPtr >>> 0;
  if (ptr === 0) return null;

  const hdr = new Uint32Array(memory.buffer, ptr, 16);
  const magic = hdr[0];
  const version = hdr[1];
  if (magic !== DRAW_LIST_3D_MAGIC || version !== DRAW_LIST_3D_VERSION) {
    throw new Error(
      `Invalid DrawList3DHeader magic=0x${magic.toString(16)} version=${version} (expected 0x${DRAW_LIST_3D_MAGIC.toString(16)} v${DRAW_LIST_3D_VERSION})`,
    );
  }

  const uniformOffsetBytes = hdr[7];
  const uniformBytes = hdr[8];
  const instanceOffsetBytes = hdr[9];
  const instanceCount = hdr[10];
  const instanceStrideBytes = hdr[11];

  if (uniformOffsetBytes % WEBGPU_ROW_ALIGN !== 0) {
    throw new Error(
      `DrawList3DHeader uniformOffsetBytes=${uniformOffsetBytes} is not aligned to ${WEBGPU_ROW_ALIGN}`,
    );
  }
  if (instanceOffsetBytes % WEBGPU_ROW_ALIGN !== 0) {
    throw new Error(
      `DrawList3DHeader instanceOffsetBytes=${instanceOffsetBytes} is not aligned to ${WEBGPU_ROW_ALIGN}`,
    );
  }
  if (uniformBytes !== SCENE_UNIFORMS_3D_BYTES) {
    throw new Error(
      `DrawList3DHeader uniformBytes=${uniformBytes} does not match expected ${SCENE_UNIFORMS_3D_BYTES}`,
    );
  }
  if (instanceStrideBytes !== INSTANCE_3D_BYTES) {
    throw new Error(
      `DrawList3DHeader instanceStrideBytes=${instanceStrideBytes} does not match expected ${INSTANCE_3D_BYTES}`,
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
    sectionTableOffsetBytes: hdr[14],
    sectionCount: hdr[15],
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
  const instanceU32 = new Uint32Array(memory.buffer, ptr + instanceOffsetBytes, instanceWords);

  let postFxPasses = [];
  if (header.sectionCount > 0 && header.sectionTableOffsetBytes > 0) {
    const secWords = new Uint32Array(memory.buffer, ptr + header.sectionTableOffsetBytes, header.sectionCount * 4);
    for (let s = 0; s < header.sectionCount; s++) {
      const kind = secWords[s * 4];
      const offsetBytes = secWords[s * 4 + 1];
      const count = secWords[s * 4 + 2];
      const strideBytes = secWords[s * 4 + 3];
      if (kind === SECTION_KIND_POST_FX_3D && strideBytes === POST_FX_PASS_BYTES && count > 0) {
        const passBytes = count * POST_FX_PASS_BYTES;
        const passU32 = new Uint32Array(memory.buffer, ptr + offsetBytes, passBytes >>> 2);
        const passF32 = new Float32Array(memory.buffer, ptr + offsetBytes, passBytes >>> 2);
        const parsed = [];
        for (let i = 0; i < count; i++) {
          const o = i * 8;
          parsed.push({
            kind: passU32[o],
            flags: passU32[o + 1],
            p0: passF32[o + 2],
            p1: passF32[o + 3],
            p2: passF32[o + 4],
            p3: passF32[o + 5],
            tintRgba: passU32[o + 6],
            pad: passU32[o + 7],
          });
        }
        postFxPasses = parsed;
      }
    }
  }

  return {
    header,
    uniformBytesView,
    uniformF32,
    instanceBytesView,
    instanceU32,
    postFxPasses,
  };
}

/**
 * Inverts a column-major 4x4 matrix `m` into `out` (16 floats). Falls back to identity if singular.
 */
export function invertMat4(m, out) {
  const m00 = m[0], m01 = m[1], m02 = m[2], m03 = m[3];
  const m10 = m[4], m11 = m[5], m12 = m[6], m13 = m[7];
  const m20 = m[8], m21 = m[9], m22 = m[10], m23 = m[11];
  const m30 = m[12], m31 = m[13], m32 = m[14], m33 = m[15];

  const b00 = m00 * m11 - m01 * m10;
  const b01 = m00 * m12 - m02 * m10;
  const b02 = m00 * m13 - m03 * m10;
  const b03 = m01 * m12 - m02 * m11;
  const b04 = m01 * m13 - m03 * m11;
  const b05 = m02 * m13 - m03 * m12;
  const b06 = m20 * m31 - m21 * m30;
  const b07 = m20 * m32 - m22 * m30;
  const b08 = m20 * m33 - m23 * m30;
  const b09 = m21 * m32 - m22 * m31;
  const b10 = m21 * m33 - m23 * m31;
  const b11 = m22 * m33 - m23 * m32;

  const det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-8) {
    out.fill(0);
    out[0] = out[5] = out[10] = out[15] = 1;
    return out;
  }

  const invDet = 1.0 / det;
  out[0] = (m11 * b11 - m12 * b10 + m13 * b09) * invDet;
  out[1] = (m02 * b10 - m01 * b11 - m03 * b09) * invDet;
  out[2] = (m31 * b05 - m32 * b04 + m33 * b03) * invDet;
  out[3] = (m22 * b04 - m21 * b05 - m23 * b03) * invDet;
  out[4] = (m12 * b08 - m10 * b11 - m13 * b07) * invDet;
  out[5] = (m00 * b11 - m02 * b08 + m03 * b07) * invDet;
  out[6] = (m32 * b02 - m30 * b05 - m33 * b01) * invDet;
  out[7] = (m20 * b05 - m22 * b02 + m23 * b01) * invDet;
  out[8] = (m10 * b10 - m11 * b08 + m13 * b06) * invDet;
  out[9] = (m01 * b08 - m00 * b10 - m03 * b06) * invDet;
  out[10] = (m30 * b04 - m31 * b02 + m33 * b00) * invDet;
  out[11] = (m21 * b02 - m20 * b04 - m23 * b00) * invDet;
  out[12] = (m11 * b07 - m10 * b09 - m12 * b06) * invDet;
  out[13] = (m00 * b09 - m01 * b07 + m02 * b06) * invDet;
  out[14] = (m31 * b01 - m30 * b03 - m32 * b00) * invDet;
  out[15] = (m20 * b03 - m21 * b01 + m22 * b00) * invDet;
  return out;
}

// --- Procedural Unit Meshes (interleaved `[px, py, pz, nx, ny, nz]`, CCW outward winding) ---

/**
 * Generates a unit cube `[-0.5, 0.5]^3` (36 vertices) with flat outward normals.
 */
export function buildUnitBoxVertices() {
  const h = 0.5;
  const faces = [
    // +Z
    { n: [0, 0, 1], v: [[-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h]] },
    // -Z
    { n: [0, 0, -1], v: [[h, -h, -h], [-h, -h, -h], [-h, h, -h], [h, h, -h]] },
    // +X
    { n: [1, 0, 0], v: [[h, -h, h], [h, -h, -h], [h, h, -h], [h, h, h]] },
    // -X
    { n: [-1, 0, 0], v: [[-h, -h, -h], [-h, -h, h], [-h, h, h], [-h, h, -h]] },
    // +Y
    { n: [0, 1, 0], v: [[-h, h, h], [h, h, h], [h, h, -h], [-h, h, -h]] },
    // -Y
    { n: [0, -1, 0], v: [[-h, -h, -h], [h, -h, -h], [h, -h, h], [-h, -h, h]] },
  ];

  const data = new Float32Array(36 * 6);
  let out = 0;
  const push = (pos, norm) => {
    data[out++] = pos[0];
    data[out++] = pos[1];
    data[out++] = pos[2];
    data[out++] = norm[0];
    data[out++] = norm[1];
    data[out++] = norm[2];
  };

  for (const face of faces) {
    const [a, b, c, d] = face.v;
    push(a, face.n);
    push(b, face.n);
    push(c, face.n);
    push(a, face.n);
    push(c, face.n);
    push(d, face.n);
  }
  return data;
}

/**
 * Generates a unit sphere of radius `0.5` (diameter `1.0`) with smooth outward normals.
 */
export function buildUnitSphereVertices(stacks = 24, slices = 32) {
  const radius = 0.5;
  const triVerts = stacks * slices * 6;
  const data = new Float32Array(triVerts * 6);
  let out = 0;

  const sample = (phi, theta) => {
    const sinPhi = Math.sin(phi);
    const nx = sinPhi * Math.cos(theta);
    const ny = Math.cos(phi);
    const nz = sinPhi * Math.sin(theta);
    return [radius * nx, radius * ny, radius * nz, nx, ny, nz];
  };

  const push = (v) => {
    for (let i = 0; i < 6; i++) {
      data[out++] = v[i];
    }
  };

  for (let st = 0; st < stacks; st++) {
    const phi0 = (st / stacks) * Math.PI;
    const phi1 = ((st + 1) / stacks) * Math.PI;
    for (let sl = 0; sl < slices; sl++) {
      const theta0 = (sl / slices) * Math.PI * 2;
      const theta1 = ((sl + 1) / slices) * Math.PI * 2;

      const p00 = sample(phi0, theta0);
      const p10 = sample(phi1, theta0);
      const p01 = sample(phi0, theta1);
      const p11 = sample(phi1, theta1);

      // CCW outward winding for right-handed coordinates.
      push(p00);
      push(p01);
      push(p10);

      push(p01);
      push(p11);
      push(p10);
    }
  }
  return data;
}

// --- WGSL 3D Blueprint Background Shader ---

export const WGSL_BLUEPRINT_3D = /* wgsl */ `
struct PunctualLight3D {
  position_kind: vec4<f32>,
  direction_range: vec4<f32>,
  color_intensity: vec4<f32>,
  cone_params: vec4<f32>,
};

struct SceneUniforms3D {
  view_proj: mat4x4<f32>,
  camera_pos: vec4<f32>,
  light_dir: vec4<f32>,
  clear_color: vec4<f32>,
  viewport_w: f32,
  viewport_h: f32,
  time_sec: f32,
  instance_count: u32,
  ambient: vec4<f32>,
  lights: array<PunctualLight3D, 4>,
  light_count: u32,
  pbr_flags: u32,
  pad0: u32,
  pad1: u32,
};

struct RenderExtraUniforms {
  inv_view_proj: mat4x4<f32>,
  flags: u32,
  exposure: f32,
  floor_y: f32,
  post_fx_active: f32,
};

@group(0) @binding(0) var<uniform> u: SceneUniforms3D;
@group(0) @binding(1) var<uniform> r: RenderExtraUniforms;

struct BgVertexOut {
  @builtin(position) clip_pos: vec4<f32>,
  @location(0) ndc: vec2<f32>,
};

@vertex
fn vs_bg(@builtin(vertex_index) vid: u32) -> BgVertexOut {
  var pos = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>(3.0, -1.0),
    vec2<f32>(-1.0, 3.0),
  );
  let p = pos[vid];
  var out: BgVertexOut;
  out.clip_pos = vec4<f32>(p, 1.0, 1.0);
  out.ndc = p;
  return out;
}

fn aa_line_zero(val: f32, thickness: f32) -> f32 {
  let fw = max(fwidth(val), 1e-4);
  return 1.0 - smoothstep(thickness * fw, (thickness + 1.15) * fw, abs(val));
}

fn grid_2d(coord: vec2<f32>, thickness: f32) -> f32 {
  let fw = max(fwidth(coord), vec2<f32>(1e-4));
  let cell = abs(fract(coord - 0.5) - 0.5) / fw;
  let d = min(cell.x, cell.y);
  return 1.0 - smoothstep(thickness, thickness + 1.15, d);
}

@fragment
fn fs_bg(in: BgVertexOut) -> @location(0) vec4<f32> {
  let world_far_h = r.inv_view_proj * vec4<f32>(in.ndc, 1.0, 1.0);
  let w_sign = select(1.0, -1.0, world_far_h.w < 0.0);
  let world_far = world_far_h.xyz / (max(abs(world_far_h.w), 1e-5) * w_sign);
  let ray_origin = u.camera_pos.xyz;
  let ray_dir = normalize(world_far - ray_origin);

  // Evaluate all screen-space derivative (fwidth) terms in uniform control flow.
  let azimuth = atan2(ray_dir.x, -ray_dir.z);
  let elevation = asin(clamp(ray_dir.y, -1.0, 1.0));
  let pole_fade = smoothstep(0.96, 0.70, abs(ray_dir.y));

  let mer_minor = aa_line_zero(sin(azimuth * 12.0), 0.45) * pole_fade;
  let mer_major = aa_line_zero(sin(azimuth * 4.0), 0.72) * pole_fade;
  let lat_minor = aa_line_zero(sin(elevation * 12.0), 0.45);
  let lat_major = aa_line_zero(sin(elevation * 4.0), 0.72);
  let horizon_line = aa_line_zero(ray_dir.y, 0.95);

  let safe_ry = min(ray_dir.y, -0.002);
  let raw_t = (r.floor_y - ray_origin.y) / safe_ry;
  let t = clamp(raw_t, 0.0, 140.0);
  let hit = ray_origin + ray_dir * t;
  let minor = grid_2d(hit.xz, 0.45);
  let major = grid_2d(hit.xz * 0.2, 0.75);
  let fw_xz = max(fwidth(hit.xz), vec2<f32>(1e-4));
  let axis_x = 1.0 - smoothstep(0.8, 2.0, abs(hit.z) / fw_xz.y);
  let axis_z = 1.0 - smoothstep(0.8, 2.0, abs(hit.x) / fw_xz.x);

  let base = u.clear_color.rgb;
  let horizon_band = exp(-abs(ray_dir.y) * 5.2);
  let zenith_dark = mix(base * 1.05, base * 0.62, clamp(abs(ray_dir.y), 0.0, 1.0));
  var color = mix(zenith_dark, base + vec3<f32>(0.032, 0.044, 0.062), horizon_band);

  let blueprint_on = (r.flags & 2u) != 0u;
  let fog_on = (r.flags & 4u) != 0u;

  if (blueprint_on) {
    let sky_minor_col = vec3<f32>(0.15, 0.24, 0.34);
    let sky_major_col = vec3<f32>(0.24, 0.38, 0.52);
    let horizon_col = vec3<f32>(0.34, 0.54, 0.70);

    color = mix(color, sky_minor_col, max(mer_minor, lat_minor) * 0.26);
    color = mix(color, sky_major_col, max(mer_major, lat_major) * 0.44);
    color = mix(color, horizon_col, horizon_line * 0.58);

    let hit_floor = ray_dir.y < -0.002 && raw_t > 0.0 && raw_t < 140.0;
    let dist = length(hit.xz - ray_origin.xz);
    let fade_far = select(125.0, 52.0, fog_on);
    let dist_fade = 1.0 - smoothstep(8.0, fade_far, dist);
    let grazing_fade = smoothstep(0.002, 0.055, -ray_dir.y);
    let floor_mask = select(0.0, dist_fade * grazing_fade, hit_floor);

    var floor_col = base * 0.92;
    floor_col = mix(floor_col, vec3<f32>(0.16, 0.26, 0.37), minor * 0.38);
    floor_col = mix(floor_col, vec3<f32>(0.28, 0.46, 0.62), major * 0.68);
    floor_col = mix(floor_col, vec3<f32>(0.42, 0.76, 0.88), max(axis_x, axis_z) * 0.82);

    color = mix(color, floor_col, floor_mask);
  }

  if (r.post_fx_active > 0.5) {
    return vec4<f32>(max(color, vec3<f32>(0.0)), 1.0);
  }
  let exposed = color * r.exposure;
  return vec4<f32>(clamp(exposed, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}
`;

// --- WGSL 3D Lit Mesh Shader ---

export const WGSL_SHADER_3D = /* wgsl */ `
struct PunctualLight3D {
  position_kind: vec4<f32>,
  direction_range: vec4<f32>,
  color_intensity: vec4<f32>,
  cone_params: vec4<f32>,
};

struct SceneUniforms3D {
  view_proj: mat4x4<f32>,
  camera_pos: vec4<f32>,
  light_dir: vec4<f32>,
  clear_color: vec4<f32>,
  viewport_w: f32,
  viewport_h: f32,
  time_sec: f32,
  instance_count: u32,
  ambient: vec4<f32>,
  lights: array<PunctualLight3D, 4>,
  light_count: u32,
  pbr_flags: u32,
  pad0: u32,
  pad1: u32,
};

struct Instance3D {
  model: mat4x4<f32>,
  rgba: u32,
  mesh_kind: u32,
  material_flags: u32,
  mesh_id: u32,
  material_id: u32,
  pad0: u32,
  pad1: u32,
  pad2: u32,
};

struct RenderExtraUniforms {
  inv_view_proj: mat4x4<f32>,
  flags: u32,
  exposure: f32,
  floor_y: f32,
  post_fx_active: f32,
};

@group(0) @binding(0) var<uniform> u: SceneUniforms3D;
@group(0) @binding(1) var<storage, read> instances: array<Instance3D>;
@group(0) @binding(2) var<uniform> r: RenderExtraUniforms;

struct VertexIn {
  @location(0) position: vec3<f32>,
  @location(1) normal: vec3<f32>,
};

struct VertexOut {
  @builtin(position) clip_pos: vec4<f32>,
  @location(0) world_pos: vec3<f32>,
  @location(1) world_normal: vec3<f32>,
  @location(2) color: vec4<f32>,
};

fn unpack_rgba(rgba: u32) -> vec4<f32> {
  let red = f32((rgba >> 24u) & 0xffu) / 255.0;
  let green = f32((rgba >> 16u) & 0xffu) / 255.0;
  let blue = f32((rgba >> 8u) & 0xffu) / 255.0;
  let alpha = f32(rgba & 0xffu) / 255.0;
  return vec4<f32>(red, green, blue, alpha);
}

@vertex
fn vs_main(
  in: VertexIn,
  @builtin(instance_index) instance_index: u32,
) -> VertexOut {
  let inst = instances[instance_index];
  let world = inst.model * vec4<f32>(in.position, 1.0);
  let normal_mat = mat3x3<f32>(
    inst.model[0].xyz,
    inst.model[1].xyz,
    inst.model[2].xyz,
  );

  var out: VertexOut;
  out.clip_pos = u.view_proj * world;
  out.world_pos = world.xyz;
  out.world_normal = normalize(normal_mat * in.normal);
  out.color = unpack_rgba(inst.rgba);
  return out;
}

@fragment
fn fs_main(in: VertexOut) -> @location(0) vec4<f32> {
  let n = normalize(in.world_normal);
  let l = normalize(u.light_dir.xyz);
  let view_vec = u.camera_pos.xyz - in.world_pos;
  let dist = length(view_vec);
  let v = view_vec / max(dist, 1e-5);
  let h = normalize(l + v);

  let hemi = 0.5 * n.y + 0.5;
  let ambient = mix(vec3<f32>(0.22, 0.25, 0.31), vec3<f32>(0.42, 0.46, 0.54), hemi);

  let ndl = max(dot(n, l), 0.0);
  let diffuse = vec3<f32>(0.78, 0.77, 0.75) * ndl;

  let specular_on = (r.flags & 8u) != 0u;
  var highlight = vec3<f32>(0.0);
  if (specular_on) {
    let spec = pow(max(dot(n, h), 0.0), 42.0) * 0.32;
    let rim = pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.16;
    highlight = vec3<f32>(spec) + vec3<f32>(0.55, 0.78, 0.95) * rim;
  }

  var lit = in.color.rgb * (ambient + diffuse) + highlight;

  let fog_on = (r.flags & 4u) != 0u;
  if (fog_on) {
    let fog_factor = clamp((dist - 12.0) / 48.0, 0.0, 0.85);
    lit = mix(lit, u.clear_color.rgb, fog_factor);
  }

  if (r.post_fx_active > 0.5) {
    return vec4<f32>(max(lit, vec3<f32>(0.0)), in.color.a);
  }
  lit = lit * r.exposure;
  return vec4<f32>(clamp(lit, vec3<f32>(0.0), vec3<f32>(1.0)), in.color.a);
}
`;

export const WGSL_POST_FX = /* wgsl */ `
struct PostFxPass {
  kind: u32,
  flags: u32,
  p0: f32,
  p1: f32,
  p2: f32,
  p3: f32,
  tint_rgba: u32,
  pad: u32,
};

struct FullscreenOut {
  @builtin(position) clip_pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@group(0) @binding(0) var src_tex: texture_2d<f32>;
@group(0) @binding(1) var src_sampler: sampler;
@group(0) @binding(2) var<uniform> fx: PostFxPass;

@vertex
fn vs_fullscreen(@builtin(vertex_index) vid: u32) -> FullscreenOut {
  var pos = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>(3.0, -1.0),
    vec2<f32>(-1.0, 3.0),
  );
  let p = pos[vid];
  var out: FullscreenOut;
  out.clip_pos = vec4<f32>(p, 0.0, 1.0);
  out.uv = vec2<f32>(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return out;
}

fn pfx_soft_extract(rgb: vec3<f32>, threshold: f32, knee: f32) -> vec3<f32> {
  let lum = max(rgb.r, max(rgb.g, rgb.b));
  let soft_raw = clamp(lum - threshold + knee, 0.0, 2.0 * knee);
  let soft = (soft_raw * soft_raw) / (4.0 * knee + 1e-5);
  let contrib = clamp(max(soft, lum - threshold) / max(lum, 1e-4), 0.0, 1.0);
  return rgb * contrib;
}

fn pfx_agx_curve(x: f32) -> f32 {
  let x2 = x * x;
  let x4 = x2 * x2;
  let y = 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4
    - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
  return clamp(y, 0.0, 1.0);
}

fn pfx_unpack_tint(rgba: u32) -> vec3<f32> {
  let r = f32((rgba >> 24u) & 0xffu) / 255.0;
  let g = f32((rgba >> 16u) & 0xffu) / 255.0;
  let b = f32((rgba >> 8u) & 0xffu) / 255.0;
  return vec3<f32>(r, g, b);
}

@fragment
fn fs_postfx(in: FullscreenOut) -> @location(0) vec4<f32> {
  let dims_u = textureDimensions(src_tex, 0);
  let dims = vec2<f32>(f32(dims_u.x), f32(dims_u.y));
  let base = textureSampleLevel(src_tex, src_sampler, in.uv, 0.0);
  switch (fx.kind) {
    case 0u: {
      return base;
    }
    case 1u: {
      let threshold = fx.p0;
      let intensity = fx.p1;
      let radius = clamp(fx.p2, 0.5, 16.0);
      let base_bright = pfx_soft_extract(base.rgb, threshold, 0.1);
      var sum = base_bright * 4.0;
      let r = radius;
      var taps = array<vec2<f32>, 8>(
        vec2<f32>(r, 0.0), vec2<f32>(-r, 0.0),
        vec2<f32>(0.0, r), vec2<f32>(0.0, -r),
        vec2<f32>(r, r), vec2<f32>(-r, r),
        vec2<f32>(r, -r), vec2<f32>(-r, -r),
      );
      for (var i = 0u; i < 8u; i = i + 1u) {
        let uv = in.uv + taps[i] / dims;
        let s = textureSampleLevel(src_tex, src_sampler, uv, 0.0).rgb;
        sum = sum + pfx_soft_extract(s, threshold, 0.1);
      }
      let glow = sum / 12.0;
      let result = base.rgb + glow * intensity;
      return vec4<f32>(max(result, vec3<f32>(0.0)), base.a);
    }
    case 2u: {
      let uv0 = in.uv * 2.0 - vec2<f32>(1.0);
      let r2 = dot(uv0, uv0);
      let warp = 1.0 + fx.p1 * r2;
      let suv = uv0 * warp * 0.5 + vec2<f32>(0.5);
      if (suv.x < 0.0 || suv.x >= 1.0 || suv.y < 0.0 || suv.y >= 1.0) {
        return vec4<f32>(0.0, 0.0, 0.0, 1.0);
      }
      let c = textureSampleLevel(src_tex, src_sampler, suv, 0.0);
      let sy = suv.y * dims.y;
      let wave = 0.5 + 0.5 * sin(sy * 3.141592653589793);
      let scan = 1.0 - fx.p0 * 0.5 * wave;
      let vig = 1.0 - fx.p2 * min(1.0, r2 * 0.5);
      return vec4<f32>(c.rgb * scan * vig, c.a);
    }
    case 3u: {
      let centered = in.uv - vec2<f32>(0.5);
      let len = length(centered);
      var dir = vec2<f32>(0.0);
      if (len > 1e-6) {
        dir = centered / len;
      }
      let shift = fx.p0 * (len / 0.70710678);
      let delta = dir * shift / dims;
      let r = textureSampleLevel(src_tex, src_sampler, in.uv + delta, 0.0).r;
      let g = base.g;
      let b = textureSampleLevel(src_tex, src_sampler, in.uv - delta, 0.0).b;
      return vec4<f32>(r, g, b, base.a);
    }
    case 4u: {
      var c = base.rgb * fx.p0;
      c = (c - vec3<f32>(0.5)) * fx.p1 + vec3<f32>(0.5);
      let luma = dot(c, vec3<f32>(0.2126, 0.7152, 0.0722));
      c = vec3<f32>(luma) + (c - vec3<f32>(luma)) * fx.p2;
      let px = in.uv * 2.0 - vec2<f32>(1.0);
      let vig = 1.0 - fx.p3 * min(1.0, dot(px, px) * 0.5);
      let tint = pfx_unpack_tint(fx.tint_rgba);
      c = c * tint * vig;
      return vec4<f32>(clamp(c, vec3<f32>(0.0), vec3<f32>(1.0)), base.a);
    }
    case 5u: {
      let inset = mat3x3<f32>(
        vec3<f32>(0.842479062253094, 0.0423282422610123, 0.0423756549057051),
        vec3<f32>(0.0784335999999992, 0.878468636469772, 0.0784336),
        vec3<f32>(0.0792237451477643, 0.0791661274605434, 0.879142973793104)
      );
      let outset = mat3x3<f32>(
        vec3<f32>(1.19687900512017, -0.0528968517574562, -0.0529716355144438),
        vec3<f32>(-0.0980208811401368, 1.15190312990417, -0.0980434501171241),
        vec3<f32>(-0.0990297440797205, -0.0989611768448433, 1.15107367264116)
      );
      let min_ev = -12.47393;
      let max_ev = 4.026069;
      var c = max(base.rgb, vec3<f32>(0.0)) * fx.p0;
      c = inset * max(c, vec3<f32>(0.0));
      let e = clamp((log2(max(c, vec3<f32>(1e-10))) - vec3<f32>(min_ev)) / (max_ev - min_ev), vec3<f32>(0.0), vec3<f32>(1.0));
      let curve = vec3<f32>(pfx_agx_curve(e.r), pfx_agx_curve(e.g), pfx_agx_curve(e.b));
      var o = outset * curve;
      o = pow(max(o, vec3<f32>(0.0)), vec3<f32>(2.2));
      o = pow(max(o, vec3<f32>(0.0)), vec3<f32>(fx.p3));
      let luma = dot(o, vec3<f32>(0.2126, 0.7152, 0.0722));
      o = clamp(vec3<f32>(luma) + (o - vec3<f32>(luma)) * fx.p1, vec3<f32>(0.0), vec3<f32>(1.0));
      o = pow(max(o, vec3<f32>(0.0)), vec3<f32>(1.0 / fx.p2));
      return vec4<f32>(clamp(o, vec3<f32>(0.0), vec3<f32>(1.0)), base.a);
    }
    case 6u: {
      let offset = clamp(fx.p2, 0.5, 8.0);
      let center = pfx_soft_extract(base.rgb, fx.p0, fx.p1);
      var sum = center * 4.0;
      let uvo = offset / dims;
      sum = sum + pfx_soft_extract(textureSampleLevel(src_tex, src_sampler, in.uv + vec2<f32>(-uvo.x, -uvo.y), 0.0).rgb, fx.p0, fx.p1);
      sum = sum + pfx_soft_extract(textureSampleLevel(src_tex, src_sampler, in.uv + vec2<f32>(uvo.x, -uvo.y), 0.0).rgb, fx.p0, fx.p1);
      sum = sum + pfx_soft_extract(textureSampleLevel(src_tex, src_sampler, in.uv + vec2<f32>(-uvo.x, uvo.y), 0.0).rgb, fx.p0, fx.p1);
      sum = sum + pfx_soft_extract(textureSampleLevel(src_tex, src_sampler, in.uv + vec2<f32>(uvo.x, uvo.y), 0.0).rgb, fx.p0, fx.p1);
      return vec4<f32>(sum / 8.0, base.a);
    }
    case 7u: {
      let offset = clamp(fx.p1, 0.5, 8.0);
      let uvo = offset / dims;
      var sum = vec3<f32>(0.0);
      var axis = array<vec2<f32>, 4>(
        vec2<f32>(uvo.x, 0.0), vec2<f32>(-uvo.x, 0.0),
        vec2<f32>(0.0, uvo.y), vec2<f32>(0.0, -uvo.y),
      );
      for (var i = 0u; i < 4u; i = i + 1u) {
        sum = sum + textureSampleLevel(src_tex, src_sampler, in.uv + axis[i], 0.0).rgb * 2.0;
      }
      var diag = array<vec2<f32>, 4>(
        vec2<f32>(uvo.x, uvo.y), vec2<f32>(-uvo.x, uvo.y),
        vec2<f32>(uvo.x, -uvo.y), vec2<f32>(-uvo.x, -uvo.y),
      );
      for (var i = 0u; i < 4u; i = i + 1u) {
        sum = sum + textureSampleLevel(src_tex, src_sampler, in.uv + diag[i], 0.0).rgb;
      }
      let result = base.rgb + sum * (fx.p0 / 12.0);
      return vec4<f32>(max(result, vec3<f32>(0.0)), base.a);
    }
    default: {
      return base;
    }
  }
}
`;

export const WGSL_BLIT = /* wgsl */ `
struct FullscreenOut {
  @builtin(position) clip_pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@group(0) @binding(0) var src_tex: texture_2d<f32>;
@group(0) @binding(1) var src_sampler: sampler;

@vertex
fn vs_fullscreen(@builtin(vertex_index) vid: u32) -> FullscreenOut {
  var pos = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>(3.0, -1.0),
    vec2<f32>(-1.0, 3.0),
  );
  let p = pos[vid];
  var out: FullscreenOut;
  out.clip_pos = vec4<f32>(p, 0.0, 1.0);
  out.uv = vec2<f32>(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return out;
}

@fragment
fn fs_blit(in: FullscreenOut) -> @location(0) vec4<f32> {
  return textureSampleLevel(src_tex, src_sampler, in.uv, 0.0);
}
`;

// --- WebGPU 3D Presenter ---

function nextPow2(n) {
  let v = 1;
  while (v < n) v <<= 1;
  return v;
}

export async function createWebGpu3DPresenter(canvas, initialSettings = {}) {
  if (typeof navigator === "undefined" || !navigator.gpu) {
    throw new Error("WebGPU is not available in this browser");
  }
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) {
    throw new Error("Failed to acquire a WebGPU adapter");
  }
  const device = await adapter.requestDevice();
  device.addEventListener("uncapturederror", (ev) => {
    console.error("[WebGPU 3D]", ev.error?.message || ev.error);
  });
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

  const maxTexDim = device.limits?.maxTextureDimension2D || 4096;

  const settings = {
    ...DEFAULT_RENDERER_SETTINGS,
    ...initialSettings,
  };

  const boxData = buildUnitBoxVertices();
  const boxVertexCount = boxData.length / 6;
  const boxBuffer = device.createBuffer({
    size: boxData.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(boxBuffer, 0, boxData);

  const sphereData = buildUnitSphereVertices(24, 32);
  const sphereVertexCount = sphereData.length / 6;
  const sphereBuffer = device.createBuffer({
    size: sphereData.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(sphereBuffer, 0, sphereData);

  const uniformBufferSize = Math.ceil(SCENE_UNIFORMS_3D_BYTES / WEBGPU_ROW_ALIGN) * WEBGPU_ROW_ALIGN;
  const uniformBuffer = device.createBuffer({
    size: uniformBufferSize,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });

  const extraUniformBuffer = device.createBuffer({
    size: WEBGPU_ROW_ALIGN,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const extraUniformRaw = new ArrayBuffer(RENDER_EXTRA_UNIFORMS_BYTES);
  const extraUniformF32 = new Float32Array(extraUniformRaw);
  const extraUniformU32 = new Uint32Array(extraUniformRaw);

  const bgShaderModule = device.createShaderModule({ code: WGSL_BLUEPRINT_3D });
  const meshShaderModule = device.createShaderModule({ code: WGSL_SHADER_3D });
  const postFxShaderModule = device.createShaderModule({ code: WGSL_POST_FX });
  const blitShaderModule = device.createShaderModule({ code: WGSL_BLIT });
  const postFxPipeline = device.createRenderPipeline({
    layout: "auto",
    vertex: { module: postFxShaderModule, entryPoint: "vs_fullscreen" },
    fragment: { module: postFxShaderModule, entryPoint: "fs_postfx", targets: [{ format: "rgba16float" }] },
    primitive: { topology: "triangle-list", cullMode: "none" },
  });
  const blitPipeline = device.createRenderPipeline({
    layout: "auto",
    vertex: { module: blitShaderModule, entryPoint: "vs_fullscreen" },
    fragment: { module: blitShaderModule, entryPoint: "fs_blit", targets: [{ format }] },
    primitive: { topology: "triangle-list", cullMode: "none" },
  });
  const postFxSampler = device.createSampler({
    magFilter: "linear",
    minFilter: "linear",
    addressModeU: "clamp-to-edge",
    addressModeV: "clamp-to-edge",
  });
  const postFxPassBuffers = [];
  const postFxPassScratch = new ArrayBuffer(POST_FX_PASS_BYTES);
  const postFxPassU32 = new Uint32Array(postFxPassScratch);
  const postFxPassF32 = new Float32Array(postFxPassScratch);

  let instanceCapacity = 64;
  let instanceBuffer = device.createBuffer({
    size: instanceCapacity * INSTANCE_3D_BYTES,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });

  let currentSampleCount = 0;
  let currentCullMode = "";
  let currentSceneFormat = "";
  let bgPipeline = null;
  let meshPipeline = null;
  let bgBindGroup = null;
  let meshBindGroup = null;

  let msaaColorTexture = null;
  let depthTexture = null;
  let sceneColorTexture = null;
  let sceneColorView = null;
  let postFxTexA = null;
  let postFxTexB = null;
  let postFxViewA = null;
  let postFxViewB = null;
  let texWidth = 0;
  let texHeight = 0;
  let texSampleCount = 0;
  let texPostFx = false;
  let texSceneFormat = "";
  let destroyed = false;

  const rebuildBindGroups = () => {
    if (!bgPipeline || !meshPipeline) return;
    bgBindGroup = device.createBindGroup({
      layout: bgPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: uniformBuffer, offset: 0, size: SCENE_UNIFORMS_3D_BYTES } },
        { binding: 1, resource: { buffer: extraUniformBuffer, offset: 0, size: RENDER_EXTRA_UNIFORMS_BYTES } },
      ],
    });
    meshBindGroup = device.createBindGroup({
      layout: meshPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: uniformBuffer, offset: 0, size: SCENE_UNIFORMS_3D_BYTES } },
        { binding: 1, resource: { buffer: instanceBuffer } },
        { binding: 2, resource: { buffer: extraUniformBuffer, offset: 0, size: RENDER_EXTRA_UNIFORMS_BYTES } },
      ],
    });
  };

  const ensurePipelines = (sampleCount, cullMode, sceneFormat) => {
    if (
      bgPipeline && meshPipeline
      && currentSampleCount === sampleCount
      && currentCullMode === cullMode
      && currentSceneFormat === sceneFormat
    ) {
      return;
    }
    currentSampleCount = sampleCount;
    currentCullMode = cullMode;
    currentSceneFormat = sceneFormat;

    bgPipeline = device.createRenderPipeline({
      layout: "auto",
      vertex: {
        module: bgShaderModule,
        entryPoint: "vs_bg",
      },
      fragment: {
        module: bgShaderModule,
        entryPoint: "fs_bg",
        targets: [{ format: sceneFormat }],
      },
      primitive: {
        topology: "triangle-list",
        cullMode: "none",
      },
      depthStencil: {
        format: "depth24plus",
        depthWriteEnabled: false,
        depthCompare: "always",
      },
      multisample: {
        count: sampleCount,
      },
    });

    meshPipeline = device.createRenderPipeline({
      layout: "auto",
      vertex: {
        module: meshShaderModule,
        entryPoint: "vs_main",
        buffers: [
          {
            arrayStride: 24,
            attributes: [
              { shaderLocation: 0, offset: 0, format: "float32x3" },
              { shaderLocation: 1, offset: 12, format: "float32x3" },
            ],
          },
        ],
      },
      fragment: {
        module: meshShaderModule,
        entryPoint: "fs_main",
        targets: [{ format: sceneFormat }],
      },
      primitive: {
        topology: "triangle-list",
        cullMode,
        frontFace: "ccw",
      },
      depthStencil: {
        format: "depth24plus",
        depthWriteEnabled: true,
        depthCompare: "less",
      },
      multisample: {
        count: sampleCount,
      },
    });

    rebuildBindGroups();
  };

  const ensureInstanceCapacity = (needed) => {
    if (needed <= instanceCapacity) return;
    instanceCapacity = nextPow2(Math.max(64, needed));
    instanceBuffer.destroy();
    instanceBuffer = device.createBuffer({
      size: instanceCapacity * INSTANCE_3D_BYTES,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    rebuildBindGroups();
  };

  const destroyTextures = () => {
    if (msaaColorTexture) {
      msaaColorTexture.destroy();
      msaaColorTexture = null;
    }
    if (depthTexture) {
      depthTexture.destroy();
      depthTexture = null;
    }
    if (sceneColorTexture) {
      sceneColorTexture.destroy();
      sceneColorTexture = null;
      sceneColorView = null;
    }
    if (postFxTexA) {
      postFxTexA.destroy();
      postFxTexA = null;
      postFxViewA = null;
    }
    if (postFxTexB) {
      postFxTexB.destroy();
      postFxTexB = null;
      postFxViewB = null;
    }
  };

  const ensureAttachments = (width, height, sampleCount, usePostFx, sceneFormat) => {
    if (
      depthTexture
      && texWidth === width
      && texHeight === height
      && texSampleCount === sampleCount
      && texPostFx === usePostFx
      && texSceneFormat === sceneFormat
    ) {
      return;
    }
    destroyTextures();
    texWidth = width;
    texHeight = height;
    texSampleCount = sampleCount;
    texPostFx = usePostFx;
    texSceneFormat = sceneFormat;

    if (usePostFx) {
      sceneColorTexture = device.createTexture({
        size: { width, height, depthOrArrayLayers: 1 },
        format: "rgba16float",
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
      });
      sceneColorView = sceneColorTexture.createView();
      const makePostFxTexture = () => device.createTexture({
        size: { width, height, depthOrArrayLayers: 1 },
        format: "rgba16float",
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
      });
      postFxTexA = makePostFxTexture();
      postFxViewA = postFxTexA.createView();
      postFxTexB = makePostFxTexture();
      postFxViewB = postFxTexB.createView();
    }
    if (sampleCount > 1) {
      msaaColorTexture = device.createTexture({
        size: { width, height, depthOrArrayLayers: 1 },
        sampleCount,
        format: sceneFormat,
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
      });
    }
    depthTexture = device.createTexture({
      size: { width, height, depthOrArrayLayers: 1 },
      sampleCount,
      format: "depth24plus",
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });
  };

  const getSettings = () => ({ ...settings });

  const updateSettings = (partial = {}) => {
    if (typeof partial.msaa4x === "boolean") settings.msaa4x = partial.msaa4x;
    if (typeof partial.blueprintGrid === "boolean") settings.blueprintGrid = partial.blueprintGrid;
    if (typeof partial.depthFog === "boolean") settings.depthFog = partial.depthFog;
    if (typeof partial.specular === "boolean") settings.specular = partial.specular;
    if (typeof partial.backfaceCull === "boolean") settings.backfaceCull = partial.backfaceCull;
    if (typeof partial.exposure === "number" && Number.isFinite(partial.exposure)) {
      settings.exposure = Math.min(1.8, Math.max(0.5, partial.exposure));
    }
    if (typeof partial.resolutionScale === "number" && Number.isFinite(partial.resolutionScale)) {
      settings.resolutionScale = Math.min(2.0, Math.max(0.5, partial.resolutionScale));
    }
    if (typeof partial.floorY === "number" && Number.isFinite(partial.floorY)) {
      settings.floorY = partial.floorY;
    }
    if (typeof partial.postFxPreset === "number" && Number.isFinite(partial.postFxPreset)) {
      settings.postFxPreset = Math.min(5, Math.max(0, Math.round(partial.postFxPreset)));
    }
    return getSettings();
  };

  const render = (scene, dpr = 1) => {
    if (destroyed || !scene) return;
    const { header, uniformBytesView, uniformF32, instanceBytesView, instanceU32 } = scene;
    const postFxPasses = scene.postFxPasses || [];
    const usePostFx = postFxPasses.length > 0;

    const effectiveFlags = header.flags >>> 0;
    const useMsaa = (effectiveFlags & RENDER_FLAG_3D_MSAA_4X) !== 0;
    const useBackfaceCull = (effectiveFlags & RENDER_FLAG_3D_BACKFACE_CULL) !== 0;
    const sampleCount = useMsaa ? 4 : 1;
    const cullMode = useBackfaceCull ? "back" : "none";
    const sceneFormat = usePostFx ? "rgba16float" : format;

    const sceneExposure = uniformF32[23];
    const effectiveExposure = Number.isFinite(sceneExposure) && sceneExposure > 0 ? sceneExposure : settings.exposure;

    const baseScale = dpr > 0 ? dpr : 1;
    const pixelScale = baseScale * settings.resolutionScale;
    const targetW = Math.min(maxTexDim, Math.max(1, Math.floor(header.viewportWidth * pixelScale)));
    const targetH = Math.min(maxTexDim, Math.max(1, Math.floor(header.viewportHeight * pixelScale)));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ensurePipelines(sampleCount, cullMode, sceneFormat);
    ensureAttachments(targetW, targetH, sampleCount, usePostFx, sceneFormat);

    invertMat4(uniformF32, extraUniformF32);
    extraUniformU32[16] = effectiveFlags;
    extraUniformF32[17] = effectiveExposure;
    extraUniformF32[18] = settings.floorY;
    extraUniformF32[19] = usePostFx ? 1.0 : 0.0;

    device.queue.writeBuffer(uniformBuffer, 0, uniformBytesView);
    device.queue.writeBuffer(extraUniformBuffer, 0, extraUniformRaw);
    if (header.instanceCount > 0) {
      ensureInstanceCapacity(header.instanceCount);
      device.queue.writeBuffer(instanceBuffer, 0, instanceBytesView);
    }
    for (let i = 0; i < postFxPasses.length; i++) {
      const fx = postFxPasses[i];
      postFxPassU32.fill(0);
      postFxPassU32[0] = fx.kind >>> 0;
      postFxPassU32[1] = fx.flags >>> 0;
      postFxPassF32[2] = fx.p0;
      postFxPassF32[3] = fx.p1;
      postFxPassF32[4] = fx.p2;
      postFxPassF32[5] = fx.p3;
      postFxPassU32[6] = fx.tintRgba >>> 0;
      postFxPassU32[7] = fx.pad >>> 0;
      if (!postFxPassBuffers[i]) {
        postFxPassBuffers[i] = device.createBuffer({
          size: POST_FX_PASS_BYTES,
          usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });
      }
      device.queue.writeBuffer(postFxPassBuffers[i], 0, postFxPassScratch);
    }

    const encoder = device.createCommandEncoder();
    const swapchainView = context.getCurrentTexture().createView();
    const depthView = depthTexture.createView();

    const clearValue = {
      r: uniformF32[24],
      g: uniformF32[25],
      b: uniformF32[26],
      a: uniformF32[27],
    };

    const sceneTargetView = usePostFx ? sceneColorView : swapchainView;
    const colorAttachment = sampleCount > 1
      ? {
          view: msaaColorTexture.createView(),
          resolveTarget: sceneTargetView,
          clearValue,
          loadOp: "clear",
          storeOp: "discard",
        }
      : {
          view: sceneTargetView,
          clearValue,
          loadOp: "clear",
          storeOp: "store",
        };

    const pass = encoder.beginRenderPass({
      colorAttachments: [colorAttachment],
      depthStencilAttachment: {
        view: depthView,
        depthClearValue: 1.0,
        depthLoadOp: "clear",
        depthStoreOp: "store",
      },
    });

    // Pass 1: 3D procedural neutral-dark / blueprint reference background.
    pass.setPipeline(bgPipeline);
    pass.setBindGroup(0, bgBindGroup);
    pass.draw(3, 1, 0, 0);

    // Pass 2: 3D instanced meshes with depth testing.
    if (header.instanceCount > 0) {
      pass.setPipeline(meshPipeline);
      pass.setBindGroup(0, meshBindGroup);
      let activeKind = -1;
      for (let i = 0; i < header.instanceCount; i++) {
        const meshKind = instanceU32[i * 24 + 17];
        if (meshKind === MESH_KIND_SPHERE) {
          if (activeKind !== MESH_KIND_SPHERE) {
            pass.setVertexBuffer(0, sphereBuffer);
            activeKind = MESH_KIND_SPHERE;
          }
          pass.draw(sphereVertexCount, 1, 0, i);
        } else {
          if (activeKind !== MESH_KIND_BOX) {
            pass.setVertexBuffer(0, boxBuffer);
            activeKind = MESH_KIND_BOX;
          }
          pass.draw(boxVertexCount, 1, 0, i);
        }
      }
    }

    pass.end();

    if (usePostFx) {
      let finalView = sceneColorView;
      const clearBlack = { r: 0, g: 0, b: 0, a: 0 };
      for (let i = 0; i < postFxPasses.length; i++) {
        const srcView = i === 0 ? sceneColorView : (i % 2 === 1 ? postFxViewA : postFxViewB);
        const destView = i % 2 === 0 ? postFxViewA : postFxViewB;
        const fxBindGroup = device.createBindGroup({
          layout: postFxPipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: srcView },
            { binding: 1, resource: postFxSampler },
            { binding: 2, resource: { buffer: postFxPassBuffers[i], offset: 0, size: POST_FX_PASS_BYTES } },
          ],
        });
        const fxPass = encoder.beginRenderPass({
          colorAttachments: [{
            view: destView,
            clearValue: clearBlack,
            loadOp: "clear",
            storeOp: "store",
          }],
        });
        fxPass.setPipeline(postFxPipeline);
        fxPass.setBindGroup(0, fxBindGroup);
        fxPass.draw(3, 1, 0, 0);
        fxPass.end();
        finalView = destView;
      }
      const blitBindGroup = device.createBindGroup({
        layout: blitPipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: finalView },
          { binding: 1, resource: postFxSampler },
        ],
      });
      const blitPass = encoder.beginRenderPass({
        colorAttachments: [{
          view: swapchainView,
          clearValue: clearBlack,
          loadOp: "clear",
          storeOp: "store",
        }],
      });
      blitPass.setPipeline(blitPipeline);
      blitPass.setBindGroup(0, blitBindGroup);
      blitPass.draw(3, 1, 0, 0);
      blitPass.end();
    }
    device.queue.submit([encoder.finish()]);
  };

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    destroyTextures();
    for (const buffer of postFxPassBuffers) {
      if (buffer) buffer.destroy();
    }
    boxBuffer.destroy();
    sphereBuffer.destroy();
    uniformBuffer.destroy();
    extraUniformBuffer.destroy();
    instanceBuffer.destroy();
    device.destroy();
  };

  return {
    backend: "webgpu",
    getSettings,
    updateSettings,
    render,
    destroy,
  };
}
