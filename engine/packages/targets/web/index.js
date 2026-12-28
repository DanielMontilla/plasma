// Canonical zero-dependency Plasma Web target runtime (WebGPU 2D/3D with WebGL2 3D & Canvas 2D fallbacks).

// --- Draw-List ABI Constants (matches `plasma.rhi.drawlist`) ---

export const DRAW_LIST_MAGIC = 0x504c3247;
export const DRAW_LIST_VERSION = 1;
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

export const DRAW_LIST_3D_MAGIC = 0x504c3347;
export const DRAW_LIST_3D_VERSION = 2;
export const DRAW_LIST_3D_HEADER_BYTES = 64;
export const SCENE_UNIFORMS_3D_BYTES = 416;
export const INSTANCE_3D_BYTES = 96;
export const PBR_MATERIAL_3D_BYTES = 80;
export const PUNCTUAL_LIGHT_3D_BYTES = 64;
export const NO_MATERIAL_3D = 0xffffffff;
export const MAX_LIGHTS_3D = 4;
export const MAX_PBR_TEXTURES_WEB = 8;
export const RENDER_EXTRA_UNIFORMS_BYTES = 80;

export const WEBGPU_ROW_ALIGN = 256;

export const MESH_KIND_BOX = 0;
export const MESH_KIND_SPHERE = 1;
export const MESH_KIND_CUSTOM = 2;

export const DRAW_LIST_SECTION_DESC_BYTES = 16;
export const MESH_DESC_3D_BYTES = 16;
export const VERTEX_3D_BYTES = 48;

export const SECTION_KIND_MESH_DESCS_3D = 1;
export const SECTION_KIND_VERTICES_3D = 2;
export const SECTION_KIND_INDICES_3D = 3;
export const SECTION_KIND_POST_FX_3D = 5;
export const SECTION_KIND_PBR_MATERIALS_3D = 6;
export const SECTION_KIND_TEXTURE_UPLOADS_3D = 7;
export const POST_FX_PASS_BYTES = 32;

export const POST_FX_KIND_PASSTHROUGH = 0;
export const POST_FX_KIND_BLOOM = 1;
export const POST_FX_KIND_CRT_SCANLINE = 2;
export const POST_FX_KIND_CHROMATIC_ABERRATION = 3;
export const POST_FX_KIND_VIGNETTE_GRADE = 4;
export const POST_FX_KIND_AGX_TONEMAP = 5;
export const POST_FX_KIND_DUAL_KAWASE_DOWN = 6;
export const POST_FX_KIND_DUAL_KAWASE_UP = 7;

export const MATERIAL_FLAG_3D_UNLIT = 1;
export const MATERIAL_FLAG_3D_PBR = 2;
export const MATERIAL_FLAG_3D_ALBEDO_MAP = 4;
export const MATERIAL_FLAG_3D_METALLIC_ROUGHNESS_MAP = 8;
export const MATERIAL_FLAG_3D_NORMAL_MAP = 16;
export const MATERIAL_FLAG_3D_OCCLUSION_MAP = 32;
export const MATERIAL_FLAG_3D_EMISSIVE_MAP = 64;
export const MATERIAL_FLAG_3D_EMISSIVE = 128;

export const LIGHT_KIND_3D_DIRECTIONAL = 0;
export const LIGHT_KIND_3D_POINT = 1;
export const LIGHT_KIND_3D_SPOT = 2;

export const RENDER_FLAG_3D_MSAA_4X = 1;
export const RENDER_FLAG_3D_BLUEPRINT_GRID = 2;
export const RENDER_FLAG_3D_DEPTH_FOG = 4;
export const RENDER_FLAG_3D_SPECULAR = 8;
export const RENDER_FLAG_3D_BACKFACE_CULL = 16;
export const RENDER_FLAGS_3D_DEFAULT = 31;

export const ATLAS_SIZE = 256;
export const ATLAS_GRID_COLS = 4;
export const ATLAS_GRID_ROWS = 4;

// --- Input ABI Constants (matches `plasma.platform.web`) ---

export const KEY_PHASE_RELEASE = 0;
export const KEY_PHASE_PRESS = 1;
export const KEY_PHASE_REPEAT = 2;

export const MOD_SHIFT = 1;
export const MOD_CTRL = 2;
export const MOD_ALT = 4;
export const MOD_SUPER = 8;

const SPECIAL_KEY_MAP = new Map([
  ["ArrowUp", 0x00110001],
  ["ArrowDown", 0x00110002],
  ["ArrowLeft", 0x00110003],
  ["ArrowRight", 0x00110004],
  ["Enter", 0x00110005],
  ["Escape", 0x00110006],
  ["Backspace", 0x00110007],
  ["Tab", 0x00110008],
  ["Insert", 0x00110009],
  ["Delete", 0x0011000a],
  ["Home", 0x0011000b],
  ["End", 0x0011000c],
  ["PageUp", 0x0011000d],
  ["PageDown", 0x0011000e],
  ["F1", 0x00110010],
  ["F2", 0x00110011],
  ["F3", 0x00110012],
  ["F4", 0x00110013],
  ["F5", 0x00110014],
  ["F6", 0x00110015],
  ["F7", 0x00110016],
  ["F8", 0x00110017],
  ["F9", 0x00110018],
  ["F10", 0x00110019],
  ["F11", 0x0011001a],
  ["F12", 0x0011001b],
]);

export function encodeDomKey(key) {
  const special = SPECIAL_KEY_MAP.get(key);
  if (special !== undefined) return special;
  if (typeof key === "string" && key.length > 0) {
    const cp = key.codePointAt(0);
    if (cp !== undefined && key === String.fromCodePoint(cp)) {
      return cp;
    }
  }
  return 0;
}

export function encodeModifiers(ev) {
  let mods = 0;
  if (ev.shiftKey) mods |= MOD_SHIFT;
  if (ev.ctrlKey) mods |= MOD_CTRL;
  if (ev.altKey) mods |= MOD_ALT;
  if (ev.metaKey) mods |= MOD_SUPER;
  return mods >>> 0;
}

// --- Shared Math & Helpers ---

function nextPow2(n) {
  let v = 1;
  while (v < n) v <<= 1;
  return v;
}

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

// --- Linear-Memory Draw-List Readers ---

export function readDrawList2DView(memory, headerPtr) {
  const ptr = headerPtr >>> 0;
  if (ptr === 0) return null;

  const hdr = new Uint32Array(memory.buffer, ptr, 16);
  const magic = hdr[0];
  const version = hdr[1];
  if (magic !== DRAW_LIST_MAGIC || version !== DRAW_LIST_VERSION) {
    throw new Error(
      `Invalid DrawListHeader magic=0x${magic.toString(16)} version=${version}`,
    );
  }

  const uniformOffsetBytes = hdr[7];
  const uniformBytes = hdr[8];
  const instanceOffsetBytes = hdr[9];
  const instanceCount = hdr[10];
  const instanceStrideBytes = hdr[11];

  if (uniformOffsetBytes % WEBGPU_ROW_ALIGN !== 0 || instanceOffsetBytes % WEBGPU_ROW_ALIGN !== 0) {
    throw new Error("DrawListHeader buffer offsets are not 256-byte aligned");
  }
  if (uniformBytes !== SCENE_UNIFORMS_BYTES || instanceStrideBytes !== INSTANCE_2D_BYTES) {
    throw new Error("DrawListHeader uniform or instance byte size mismatch");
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
  };

  const uniformBytesView = new Uint8Array(memory.buffer, ptr + uniformOffsetBytes, uniformBytes);
  const uniformF32 = new Float32Array(memory.buffer, ptr + uniformOffsetBytes, uniformBytes >>> 2);

  const instanceByteLength = instanceCount * instanceStrideBytes;
  const instanceWords = instanceByteLength >>> 2;
  const instanceBytesView = new Uint8Array(memory.buffer, ptr + instanceOffsetBytes, instanceByteLength);
  const instanceF32 = new Float32Array(memory.buffer, ptr + instanceOffsetBytes, instanceWords);
  const instanceU32 = new Uint32Array(memory.buffer, ptr + instanceOffsetBytes, instanceWords);

  const sectionTableOffsetBytes = hdr[14];
  const sectionCount = hdr[15];
  const textureUploads = [];

  if (sectionTableOffsetBytes !== 0 && sectionCount > 0) {
    const sections = new Uint32Array(
      memory.buffer,
      ptr + sectionTableOffsetBytes,
      sectionCount * (DRAW_LIST_SECTION_BYTES >>> 2),
    );
    for (let s = 0; s < sectionCount; s++) {
      const sOff = s * 4;
      const kind = sections[sOff];
      const offsetBytes = sections[sOff + 1];
      const byteLength = sections[sOff + 2];
      const count = sections[sOff + 3];
      if (kind !== DRAW_LIST_SECTION_TEXTURE_UPLOADS || count === 0) continue;
      if (byteLength < count * TEXTURE_UPLOAD_DESC_BYTES) {
        throw new Error("DrawListSection texture upload byteLength too small");
      }
      const descs = new Uint32Array(
        memory.buffer,
        ptr + offsetBytes,
        count * (TEXTURE_UPLOAD_DESC_BYTES >>> 2),
      );
      for (let i = 0; i < count; i++) {
        const dOff = i * 12;
        const textureSlot = descs[dOff];
        const generation = descs[dOff + 1];
        const width = descs[dOff + 2];
        const height = descs[dOff + 3];
        const format = descs[dOff + 4];
        const filterMode = descs[dOff + 5];
        const wrapU = descs[dOff + 6];
        const wrapV = descs[dOff + 7];
        const dataOffsetBytes = descs[dOff + 8];
        const dataBytes = descs[dOff + 9];
        const revision = descs[dOff + 10];
        const flags = descs[dOff + 11];
        const pixels =
          dataBytes > 0 && dataOffsetBytes > 0
            ? new Uint8Array(memory.buffer, ptr + dataOffsetBytes, dataBytes)
            : null;
        textureUploads.push({
          textureSlot,
          generation,
          width,
          height,
          format,
          filterMode,
          wrapU,
          wrapV,
          dataOffsetBytes,
          dataBytes,
          revision,
          flags,
          pixels,
        });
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

export function readDrawList3DView(memory, headerPtr) {
  const ptr = headerPtr >>> 0;
  if (ptr === 0) return null;

  const hdr = new Uint32Array(memory.buffer, ptr, 16);
  const magic = hdr[0];
  const version = hdr[1];
  if (magic !== DRAW_LIST_3D_MAGIC || version !== DRAW_LIST_3D_VERSION) {
    throw new Error(
      `Invalid DrawList3DHeader magic=0x${magic.toString(16)} version=${version}`,
    );
  }

  const uniformOffsetBytes = hdr[7];
  const uniformBytes = hdr[8];
  const instanceOffsetBytes = hdr[9];
  const instanceCount = hdr[10];
  const instanceStrideBytes = hdr[11];

  if (uniformOffsetBytes % WEBGPU_ROW_ALIGN !== 0 || instanceOffsetBytes % WEBGPU_ROW_ALIGN !== 0) {
    throw new Error("DrawList3DHeader buffer offsets are not 256-byte aligned");
  }
  if (uniformBytes !== SCENE_UNIFORMS_3D_BYTES || instanceStrideBytes !== INSTANCE_3D_BYTES) {
    throw new Error("DrawList3DHeader uniform or instance byte size mismatch");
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
  };

  const uniformBytesView = new Uint8Array(memory.buffer, ptr + uniformOffsetBytes, uniformBytes);
  const uniformF32 = new Float32Array(memory.buffer, ptr + uniformOffsetBytes, uniformBytes >>> 2);

  const instanceByteLength = instanceCount * instanceStrideBytes;
  const instanceWords = instanceByteLength >>> 2;
  const instanceBytesView = new Uint8Array(memory.buffer, ptr + instanceOffsetBytes, instanceByteLength);
  const instanceF32 = new Float32Array(memory.buffer, ptr + instanceOffsetBytes, instanceWords);
  const instanceU32 = new Uint32Array(memory.buffer, ptr + instanceOffsetBytes, instanceWords);

  let meshDescs = null;
  let meshVerticesBytes = null;
  let meshIndicesBytes = null;
  let pbrMaterialsBytes = null;
  let pbrMaterialsU32 = null;
  let pbrMaterialsF32 = null;
  const textureUploads = [];
  let postFxPasses = [];

  if (header.sectionCount > 0 && header.sectionTableOffsetBytes > 0) {
    if (header.sectionTableOffsetBytes % WEBGPU_ROW_ALIGN !== 0) {
      throw new Error("DrawList3DHeader sectionTableOffsetBytes is not 256-byte aligned");
    }
    const secWords = new Uint32Array(
      memory.buffer,
      ptr + header.sectionTableOffsetBytes,
      header.sectionCount * 4,
    );
    for (let s = 0; s < header.sectionCount; s++) {
      const kind = secWords[s * 4];
      const offsetBytes = secWords[s * 4 + 1];
      const count = secWords[s * 4 + 2];
      const strideBytes = secWords[s * 4 + 3];
      if (offsetBytes % WEBGPU_ROW_ALIGN !== 0) {
        throw new Error(`DrawList3D section ${s} offsetBytes is not 256-byte aligned`);
      }
      if (kind === SECTION_KIND_MESH_DESCS_3D && strideBytes === MESH_DESC_3D_BYTES && count > 0) {
        meshDescs = new Uint32Array(memory.buffer, ptr + offsetBytes, count * 4);
      } else if (kind === SECTION_KIND_VERTICES_3D && strideBytes === VERTEX_3D_BYTES && count > 0) {
        meshVerticesBytes = new Uint8Array(memory.buffer, ptr + offsetBytes, count * strideBytes);
      } else if (kind === SECTION_KIND_INDICES_3D && strideBytes === 4 && count > 0) {
        meshIndicesBytes = new Uint8Array(memory.buffer, ptr + offsetBytes, count * 4);
      } else if (kind === SECTION_KIND_PBR_MATERIALS_3D && strideBytes === PBR_MATERIAL_3D_BYTES && count > 0) {
        const byteLength = count * PBR_MATERIAL_3D_BYTES;
        if (offsetBytes + byteLength > header.totalBytes) {
          throw new Error("DrawList3D PBR materials section exceeds totalBytes");
        }
        pbrMaterialsBytes = new Uint8Array(memory.buffer, ptr + offsetBytes, byteLength);
        pbrMaterialsU32 = new Uint32Array(memory.buffer, ptr + offsetBytes, count * 20);
        pbrMaterialsF32 = new Float32Array(memory.buffer, ptr + offsetBytes, count * 20);
      } else if (kind === SECTION_KIND_TEXTURE_UPLOADS_3D && strideBytes === TEXTURE_UPLOAD_DESC_BYTES && count > 0) {
        const descs = new Uint32Array(
          memory.buffer,
          ptr + offsetBytes,
          count * (TEXTURE_UPLOAD_DESC_BYTES >>> 2),
        );
        for (let i = 0; i < count; i++) {
          const dOff = i * 12;
          const textureSlot = descs[dOff];
          const generation = descs[dOff + 1];
          const width = descs[dOff + 2];
          const height = descs[dOff + 3];
          const format = descs[dOff + 4];
          const filterMode = descs[dOff + 5];
          const wrapU = descs[dOff + 6];
          const wrapV = descs[dOff + 7];
          const dataOffsetBytes = descs[dOff + 8];
          const dataBytes = descs[dOff + 9];
          const revision = descs[dOff + 10];
          const flags = descs[dOff + 11];
          const pixels =
            dataBytes > 0 && dataOffsetBytes > 0 && dataOffsetBytes + dataBytes <= header.totalBytes
              ? new Uint8Array(memory.buffer, ptr + dataOffsetBytes, dataBytes)
              : null;
          textureUploads.push({
            textureSlot,
            generation,
            width,
            height,
            format,
            filterMode,
            wrapU,
            wrapV,
            dataOffsetBytes,
            dataBytes,
            revision,
            flags,
            pixels,
          });
        }
      } else if (kind === SECTION_KIND_POST_FX_3D && strideBytes === POST_FX_PASS_BYTES && count > 0) {
        const passBytes = count * POST_FX_PASS_BYTES;
        const passU32 = new Uint32Array(memory.buffer, ptr + offsetBytes, passBytes >>> 2);
        const passF32 = new Float32Array(memory.buffer, ptr + offsetBytes, passBytes >>> 2);
        const parsedPasses = [];
        for (let i = 0; i < count; i++) {
          const o = i * 8;
          parsedPasses.push({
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
        postFxPasses = parsedPasses;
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
    meshDescs,
    meshVerticesBytes,
    meshIndicesBytes,
    pbrMaterials: pbrMaterialsBytes,
    pbrMaterialsBytes,
    pbrMaterialsU32,
    pbrMaterialsF32,
    textureUploads,
    postFxPasses,
  };
}

// --- Procedural 3D Unit Meshes ---

function cross3(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function normalize3(v) {
  const len = Math.hypot(v[0], v[1], v[2]);
  return len > 1e-8 ? [v[0] / len, v[1] / len, v[2] / len] : [1, 0, 0];
}

function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function buildUnitBoxVertices() {
  const h = 0.5;
  const faces = [
    { n: [0, 0, 1], v: [[-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h]] },
    { n: [0, 0, -1], v: [[h, -h, -h], [-h, -h, -h], [-h, h, -h], [h, h, -h]] },
    { n: [1, 0, 0], v: [[h, -h, h], [h, -h, -h], [h, h, -h], [h, h, h]] },
    { n: [-1, 0, 0], v: [[-h, -h, -h], [-h, -h, h], [-h, h, h], [-h, h, -h]] },
    { n: [0, 1, 0], v: [[-h, h, h], [h, h, h], [h, h, -h], [-h, h, -h]] },
    { n: [0, -1, 0], v: [[-h, -h, -h], [h, -h, -h], [h, -h, h], [-h, -h, h]] },
  ];

  const data = new Float32Array(36 * 12);
  let out = 0;
  const push = (pos, norm, tangent, uv) => {
    data[out++] = pos[0];
    data[out++] = pos[1];
    data[out++] = pos[2];
    data[out++] = norm[0];
    data[out++] = norm[1];
    data[out++] = norm[2];
    data[out++] = uv[0];
    data[out++] = uv[1];
    data[out++] = tangent[0];
    data[out++] = tangent[1];
    data[out++] = tangent[2];
    data[out++] = 1.0;
  };

  for (const face of faces) {
    const n = face.n;
    const up = Math.abs(n[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0];
    const t = normalize3(cross3(up, n));
    const b = cross3(n, t);
    const [a, bb, c, d] = face.v;
    const verts = [a, bb, c, a, c, d];
    for (const pos of verts) {
      push(pos, n, t, [dot3(pos, t) + 0.5, dot3(pos, b) + 0.5]);
    }
  }
  return data;
}

export function buildUnitSphereVertices(stacks = 24, slices = 32) {
  const radius = 0.5;
  const data = new Float32Array(stacks * slices * 6 * 12);
  let out = 0;

  const sample = (phi, theta) => {
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    const sinTheta = Math.sin(theta);
    const cosTheta = Math.cos(theta);
    const nx = sinPhi * cosTheta;
    const ny = cosPhi;
    const nz = sinPhi * sinTheta;
    const uvX = theta / (Math.PI * 2);
    const uvY = phi / Math.PI;
    const tx = -sinTheta;
    const ty = 0.0;
    const tz = cosTheta;
    return [radius * nx, radius * ny, radius * nz, nx, ny, nz, uvX, uvY, tx, ty, tz, 1.0];
  };

  const push = (v) => {
    for (let i = 0; i < 12; i++) data[out++] = v[i];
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

// --- 3D WGSL Shaders ---

const WGSL_BLUEPRINT_3D = /* wgsl */ `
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

const WGSL_SHADER_3D = /* wgsl */ `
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

struct PbrMaterial3D {
  base_color: vec4<f32>,
  metallic_roughness: vec4<f32>,
  emissive: vec4<f32>,
  textures0: vec4<u32>,
  textures1: vec4<u32>,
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
@group(0) @binding(3) var<storage, read> materials: array<PbrMaterial3D>;
@group(0) @binding(4) var pbr_tex0: texture_2d<f32>;
@group(0) @binding(5) var pbr_tex1: texture_2d<f32>;
@group(0) @binding(6) var pbr_tex2: texture_2d<f32>;
@group(0) @binding(7) var pbr_tex3: texture_2d<f32>;
@group(0) @binding(8) var pbr_tex4: texture_2d<f32>;
@group(0) @binding(9) var pbr_tex5: texture_2d<f32>;
@group(0) @binding(10) var pbr_tex6: texture_2d<f32>;
@group(0) @binding(11) var pbr_tex7: texture_2d<f32>;
@group(0) @binding(12) var pbr_sampler: sampler;

struct VertexIn {
  @location(0) position: vec3<f32>,
  @location(1) normal: vec3<f32>,
  @location(2) uv: vec2<f32>,
  @location(3) tangent: vec4<f32>,
};

struct VertexOut {
  @builtin(position) clip_pos: vec4<f32>,
  @location(0) world_pos: vec3<f32>,
  @location(1) world_normal: vec3<f32>,
  @location(2) uv: vec2<f32>,
  @location(3) world_tangent: vec3<f32>,
  @location(4) tangent_w: f32,
  @location(5) color: vec4<f32>,
  @location(6) @interpolate(flat) material_id: u32,
  @location(7) @interpolate(flat) material_flags: u32,
};

fn unpack_rgba(rgba: u32) -> vec4<f32> {
  let red = f32((rgba >> 24u) & 0xffu) / 255.0;
  let green = f32((rgba >> 16u) & 0xffu) / 255.0;
  let blue = f32((rgba >> 8u) & 0xffu) / 255.0;
  let alpha = f32(rgba & 0xffu) / 255.0;
  return vec4<f32>(red, green, blue, alpha);
}

fn sample_pbr(slot: u32, uv: vec2<f32>) -> vec4<f32> {
  if (slot == 0u || slot > 8u) {
    return vec4<f32>(1.0);
  }
  if (slot == 1u) { return textureSampleLevel(pbr_tex0, pbr_sampler, uv, 0.0); }
  if (slot == 2u) { return textureSampleLevel(pbr_tex1, pbr_sampler, uv, 0.0); }
  if (slot == 3u) { return textureSampleLevel(pbr_tex2, pbr_sampler, uv, 0.0); }
  if (slot == 4u) { return textureSampleLevel(pbr_tex3, pbr_sampler, uv, 0.0); }
  if (slot == 5u) { return textureSampleLevel(pbr_tex4, pbr_sampler, uv, 0.0); }
  if (slot == 6u) { return textureSampleLevel(pbr_tex5, pbr_sampler, uv, 0.0); }
  if (slot == 7u) { return textureSampleLevel(pbr_tex6, pbr_sampler, uv, 0.0); }
  if (slot == 8u) { return textureSampleLevel(pbr_tex7, pbr_sampler, uv, 0.0); }
  return vec4<f32>(1.0);
}

fn linear_to_srgb_channel(c: f32) -> f32 {
  let clamped = clamp(c, 0.0, 1.0);
  if (clamped <= 0.0031308) {
    return clamped * 12.92;
  }
  return 1.055 * pow(clamped, 1.0 / 2.4) - 0.055;
}

fn linear_to_srgb(rgb: vec3<f32>) -> vec3<f32> {
  return vec3<f32>(
    linear_to_srgb_channel(rgb.x),
    linear_to_srgb_channel(rgb.y),
    linear_to_srgb_channel(rgb.z),
  );
}

fn pbr_finish(rgb_in: vec3<f32>, alpha: f32, dist: f32, clear_rgb: vec3<f32>, exposure: f32, fog_on: bool) -> vec4<f32> {
  var rgb = rgb_in;
  if (fog_on) {
    let fog_factor = clamp((dist - 12.0) / 48.0, 0.0, 0.85);
    rgb = mix(rgb, clear_rgb, fog_factor);
  }
  if (r.post_fx_active > 0.5) {
    return vec4<f32>(max(rgb, vec3<f32>(0.0)), clamp(alpha, 0.0, 1.0));
  }
  rgb = rgb * exposure;
  return vec4<f32>(linear_to_srgb(rgb), clamp(alpha, 0.0, 1.0));
}

fn light_smoothstep(edge0: f32, edge1: f32, x: f32) -> f32 {
  if (edge1 <= edge0) {
    return select(0.0, 1.0, x >= edge0);
  }
  let t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

@vertex
fn vs_main(
  in: VertexIn,
  @builtin(instance_index) instance_index: u32,
) -> VertexOut {
  let inst = instances[instance_index];
  let world = inst.model * vec4<f32>(in.position, 1.0);
  let linear_mat = mat3x3<f32>(
    inst.model[0].xyz,
    inst.model[1].xyz,
    inst.model[2].xyz,
  );

  var out: VertexOut;
  out.clip_pos = u.view_proj * world;
  out.world_pos = world.xyz;
  out.world_normal = normalize(linear_mat * in.normal);
  out.uv = in.uv;
  out.world_tangent = normalize(linear_mat * in.tangent.xyz);
  out.tangent_w = in.tangent.w;
  out.color = unpack_rgba(inst.rgba);
  out.material_id = inst.material_id;
  out.material_flags = inst.material_flags;
  return out;
}

@fragment
fn fs_main(in: VertexOut) -> @location(0) vec4<f32> {
  let legacy = in.material_id == 0xffffffffu || (in.material_flags & 2u) == 0u;
  if (legacy) {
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

  let mat = materials[in.material_id];
  let flags = in.material_flags;

  var am = vec4<f32>(1.0);
  if ((flags & 4u) != 0u) {
    am = sample_pbr(mat.textures0.x, in.uv);
  }
  let albedo = mat.base_color.rgb * am.rgb;
  let alpha = clamp(mat.base_color.a * am.a, 0.0, 1.0);

  let view_vec = u.camera_pos.xyz - in.world_pos;
  let dist = length(view_vec);
  let fog_on = (r.flags & 4u) != 0u;
  let exposure = r.exposure;

  if ((flags & 1u) != 0u) {
    return pbr_finish(albedo, alpha, dist, u.clear_color.rgb, exposure, fog_on);
  }

  var mr = vec4<f32>(1.0);
  if ((flags & 8u) != 0u) {
    mr = sample_pbr(mat.textures0.y, in.uv);
  }
  let metallic = clamp(mat.metallic_roughness.x * mr.b, 0.0, 1.0);
  let roughness = clamp(mat.metallic_roughness.y * mr.g, 0.04, 1.0);

  var ao_value = 1.0;
  if ((flags & 32u) != 0u) {
    let ao_sample = sample_pbr(mat.textures0.w, in.uv);
    ao_value = mix(1.0, ao_sample.r, clamp(mat.metallic_roughness.w, 0.0, 1.0));
  }

  var emissive = mat.emissive.rgb * mat.emissive.a;
  if ((flags & 64u) != 0u) {
    let em_sample = sample_pbr(mat.textures1.x, in.uv);
    emissive = emissive * em_sample.rgb;
  }

  var n = normalize(in.world_normal);
  if ((flags & 16u) != 0u && mat.textures0.z != 0u) {
    let ns = sample_pbr(mat.textures0.z, in.uv);
    let nx = (ns.x * 2.0 - 1.0) * mat.metallic_roughness.z;
    let ny = (ns.y * 2.0 - 1.0) * mat.metallic_roughness.z;
    let nz = ns.z * 2.0 - 1.0;

    var tangent = normalize(in.world_tangent);
    if (length(in.world_tangent) < 1e-5) {
      let ref_axis = select(vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(1.0, 0.0, 0.0), abs(n.y) >= 0.99);
      tangent = normalize(cross(ref_axis, n));
    }
    var ortho_t = tangent - n * dot(n, tangent);
    if (length(ortho_t) < 1e-5) {
      let ref_axis = select(vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(1.0, 0.0, 0.0), abs(n.y) >= 0.99);
      ortho_t = normalize(cross(ref_axis, n));
    }
    tangent = normalize(ortho_t);
    let bitangent = cross(n, tangent) * in.tangent_w;
    n = normalize(tangent * nx + bitangent * ny + n * nz);
  }

  let v = view_vec / max(dist, 1e-5);
  let ndotv = max(dot(n, v), 1e-4);
  let f0 = mix(vec3<f32>(0.04), albedo, vec3<f32>(metallic));
  let diffuse_color = albedo * (1.0 - metallic);
  let alpha_rough = roughness * roughness;
  let alpha2 = alpha_rough * alpha_rough;
  let k_rough = (roughness + 1.0) * (roughness + 1.0) / 8.0;

  var lo = vec3<f32>(0.0);
  let light_count = min(u.light_count, 4u);
  for (var li = 0u; li < light_count; li = li + 1u) {
    let light = u.lights[li];
    let kind = light.position_kind.w;
    let range = light.direction_range.w;
    let light_color = light.color_intensity.rgb;
    let intensity = light.color_intensity.w;

    var l = vec3<f32>(0.0, -1.0, 0.0);
    var atten = 0.0;
    var valid = true;
    if (kind == 0.0) {
      var dir = normalize(light.direction_range.xyz);
      if (length(light.direction_range.xyz) < 1e-5) {
        dir = vec3<f32>(0.0, -1.0, 0.0);
      }
      l = -dir;
      atten = 1.0;
    } else if (kind == 1.0 || kind == 2.0) {
      let to_light = light.position_kind.xyz - in.world_pos;
      let light_dist = length(to_light);
      let safe_dist = max(light_dist, 1e-4);
      l = to_light / safe_dist;
      let inv_d2 = 1.0 / (safe_dist * safe_dist);
      var mut_atten = inv_d2;
      if (range > 0.0) {
        let ratio = light_dist / range;
        let r2 = ratio * ratio;
        let r4 = r2 * r2;
        let window_base = clamp(1.0 - r4, 0.0, 1.0);
        mut_atten = inv_d2 * window_base * window_base;
      }
      if (kind == 2.0) {
        var dir = normalize(light.direction_range.xyz);
        if (length(light.direction_range.xyz) < 1e-5) {
          dir = vec3<f32>(0.0, -1.0, 0.0);
        }
        let from_light = normalize(in.world_pos - light.position_kind.xyz);
        let spot_cos = dot(dir, from_light);
        let cone = light_smoothstep(light.cone_params.y, light.cone_params.x, spot_cos);
        mut_atten = mut_atten * cone;
      }
      atten = mut_atten;
    } else {
      valid = false;
    }
    if (!valid || atten <= 0.0 || intensity <= 0.0) {
      continue;
    }
    let ndotl = dot(n, l);
    if (ndotl <= 0.0) {
      continue;
    }
    let radiance = light_color * intensity * atten;
    let h_raw = l + v;
    var h = normalize(h_raw);
    if (length(h_raw) < 1e-5) {
      h = l;
    }
    let ndoth = max(dot(n, h), 0.0);
    let vdoth = max(dot(v, h), 0.0);

    let ndoth2 = ndoth * ndoth;
    let d_den = ndoth2 * (alpha2 - 1.0) + 1.0;
    let d_term = alpha2 / max(3.14159265359 * d_den * d_den, 1e-6);

    let g1v = ndotv / (ndotv * (1.0 - k_rough) + k_rough);
    let g1l = ndotl / (ndotl * (1.0 - k_rough) + k_rough);
    let g_term = g1v * g1l;

    let one_minus_voh = clamp(1.0 - vdoth, 0.0, 1.0);
    let f2 = one_minus_voh * one_minus_voh;
    let f4 = f2 * f2;
    let fresnel = f0 + (vec3<f32>(1.0) - f0) * (f4 * one_minus_voh);
    let spec_den = max(4.0 * ndotv * ndotl, 1e-4);
    let spec = (d_term * g_term / spec_den) * fresnel;
    let kd = (vec3<f32>(1.0) - fresnel) * (1.0 - metallic);
    let diffuse = kd * albedo / 3.14159265359;
    lo = lo + (diffuse + spec) * radiance * ndotl;
  }

  let ambient_rgb = u.ambient.rgb * u.ambient.a;
  let ambient_light = ambient_rgb * (diffuse_color + f0 * 0.5) * ao_value;
  let out_rgb = lo + ambient_light + emissive;
  return pbr_finish(out_rgb, alpha, dist, u.clear_color.rgb, exposure, fog_on);
}
`;

const WGSL_POST_FX = /* wgsl */ `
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

const WGSL_BLIT = /* wgsl */ `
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

export async function createWebGpu3DPresenter(canvas, { floorY = -0.55 } = {}) {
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
  const maxTexDim = device.limits?.maxTextureDimension2D || 4096;

  const boxData = buildUnitBoxVertices();
  const boxVertexCount = boxData.length / 12;
  const boxBuffer = device.createBuffer({
    size: boxData.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(boxBuffer, 0, boxData);

  const sphereData = buildUnitSphereVertices(24, 32);
  const sphereVertexCount = sphereData.length / 12;
  const sphereBuffer = device.createBuffer({
    size: sphereData.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(sphereBuffer, 0, sphereData);

  const uniform3DBufferSize = Math.ceil(SCENE_UNIFORMS_3D_BYTES / WEBGPU_ROW_ALIGN) * WEBGPU_ROW_ALIGN;
  const uniformBuffer = device.createBuffer({
    size: uniform3DBufferSize,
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

  const pbrSampler = device.createSampler({
    magFilter: "linear",
    minFilter: "linear",
    mipmapFilter: "linear",
    addressModeU: "repeat",
    addressModeV: "repeat",
  });
  const whiteTexture = device.createTexture({
    size: { width: 1, height: 1, depthOrArrayLayers: 1 },
    format: "rgba8unorm",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  device.queue.writeTexture(
    { texture: whiteTexture },
    new Uint8Array([255, 255, 255, 255]),
    { bytesPerRow: 4, rowsPerImage: 1 },
    { width: 1, height: 1, depthOrArrayLayers: 1 },
  );
  const whiteTextureView = whiteTexture.createView();
  const pbrTextures = new Map();

  let instanceCapacity = 64;
  let instanceBuffer = device.createBuffer({
    size: instanceCapacity * INSTANCE_3D_BYTES,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });

  let materialCapacity = 16;
  let materialBuffer = device.createBuffer({
    size: materialCapacity * PBR_MATERIAL_3D_BYTES,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });

  let currentSampleCount = 0;
  let currentCullMode = "";
  let currentSceneFormat = "";
  let bgPipeline = null;
  let meshPipeline = null;
  let customMeshPipeline = null;
  let bgBindGroup = null;
  let meshBindGroup = null;
  let customMeshBindGroup = null;
  let customVertexBuffer = null;
  let customVertexCapacity = 0;
  let customIndexBuffer = null;
  let customIndexCapacity = 0;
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
    if (!bgPipeline || !meshPipeline || !customMeshPipeline) return;
    bgBindGroup = device.createBindGroup({
      layout: bgPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: uniformBuffer, offset: 0, size: SCENE_UNIFORMS_3D_BYTES } },
        { binding: 1, resource: { buffer: extraUniformBuffer, offset: 0, size: RENDER_EXTRA_UNIFORMS_BYTES } },
      ],
    });
    const meshEntries = (layout) => {
      const entries = [
        { binding: 0, resource: { buffer: uniformBuffer, offset: 0, size: SCENE_UNIFORMS_3D_BYTES } },
        { binding: 1, resource: { buffer: instanceBuffer } },
        { binding: 2, resource: { buffer: extraUniformBuffer, offset: 0, size: RENDER_EXTRA_UNIFORMS_BYTES } },
        { binding: 3, resource: { buffer: materialBuffer } },
        { binding: 12, resource: pbrSampler },
      ];
      for (let slot = 1; slot <= MAX_PBR_TEXTURES_WEB; slot++) {
        const entry = pbrTextures.get(slot);
        entries.push({
          binding: 3 + slot,
          resource: entry ? entry.view : whiteTextureView,
        });
      }
      return entries;
    };
    meshBindGroup = device.createBindGroup({
      layout: meshPipeline.getBindGroupLayout(0),
      entries: meshEntries(),
    });
    customMeshBindGroup = device.createBindGroup({
      layout: customMeshPipeline.getBindGroupLayout(0),
      entries: meshEntries(),
    });
  };

  const ensurePipelines = (sampleCount, cullMode, sceneFormat) => {
    if (
      bgPipeline && meshPipeline && customMeshPipeline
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
      vertex: { module: bgShaderModule, entryPoint: "vs_bg" },
      fragment: { module: bgShaderModule, entryPoint: "fs_bg", targets: [{ format: sceneFormat }] },
      primitive: { topology: "triangle-list", cullMode: "none" },
      depthStencil: { format: "depth24plus", depthWriteEnabled: false, depthCompare: "always" },
      multisample: { count: sampleCount },
    });

    meshPipeline = device.createRenderPipeline({
      layout: "auto",
      vertex: {
        module: meshShaderModule,
        entryPoint: "vs_main",
        buffers: [
          {
            arrayStride: VERTEX_3D_BYTES,
            attributes: [
              { shaderLocation: 0, offset: 0, format: "float32x3" },
              { shaderLocation: 1, offset: 12, format: "float32x3" },
              { shaderLocation: 2, offset: 24, format: "float32x2" },
              { shaderLocation: 3, offset: 32, format: "float32x4" },
            ],
          },
        ],
      },
      fragment: { module: meshShaderModule, entryPoint: "fs_main", targets: [{ format: sceneFormat }] },
      primitive: { topology: "triangle-list", cullMode, frontFace: "ccw" },
      depthStencil: { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less" },
      multisample: { count: sampleCount },
    });

    customMeshPipeline = device.createRenderPipeline({
      layout: "auto",
      vertex: {
        module: meshShaderModule,
        entryPoint: "vs_main",
        buffers: [
          {
            arrayStride: VERTEX_3D_BYTES,
            attributes: [
              { shaderLocation: 0, offset: 0, format: "float32x3" },
              { shaderLocation: 1, offset: 12, format: "float32x3" },
              { shaderLocation: 2, offset: 24, format: "float32x2" },
              { shaderLocation: 3, offset: 32, format: "float32x4" },
            ],
          },
        ],
      },
      fragment: { module: meshShaderModule, entryPoint: "fs_main", targets: [{ format: sceneFormat }] },
      primitive: { topology: "triangle-list", cullMode, frontFace: "ccw" },
      depthStencil: { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less" },
      multisample: { count: sampleCount },
    });

    rebuildBindGroups();
  };

  const ensureCustomMeshBuffers = (vertsBytes, indicesBytes) => {
    if (vertsBytes && vertsBytes.byteLength > 0) {
      const alignedLen = (vertsBytes.byteLength + 3) & ~3;
      if (!customVertexBuffer || alignedLen > customVertexCapacity) {
        if (customVertexBuffer) customVertexBuffer.destroy();
        customVertexCapacity = nextPow2(Math.max(4096, alignedLen));
        customVertexBuffer = device.createBuffer({
          size: customVertexCapacity,
          usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
        });
      }
      device.queue.writeBuffer(customVertexBuffer, 0, vertsBytes);
    }
    if (indicesBytes && indicesBytes.byteLength > 0) {
      const alignedLen = (indicesBytes.byteLength + 3) & ~3;
      if (!customIndexBuffer || alignedLen > customIndexCapacity) {
        if (customIndexBuffer) customIndexBuffer.destroy();
        customIndexCapacity = nextPow2(Math.max(1024, alignedLen));
        customIndexBuffer = device.createBuffer({
          size: customIndexCapacity,
          usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
        });
      }
      device.queue.writeBuffer(customIndexBuffer, 0, indicesBytes);
    }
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

  const ensureMaterialCapacity = (needed) => {
    if (needed <= materialCapacity) return;
    materialCapacity = nextPow2(Math.max(16, needed));
    materialBuffer.destroy();
    materialBuffer = device.createBuffer({
      size: materialCapacity * PBR_MATERIAL_3D_BYTES,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    rebuildBindGroups();
  };

  const syncTextureUploads = (uploads) => {
    if (!uploads || uploads.length === 0) return;
    let changed = false;
    for (const u of uploads) {
      const slot = u.textureSlot;
      if (slot === 0 || slot > MAX_PBR_TEXTURES_WEB) continue;
      const existing = pbrTextures.get(slot);
      if ((u.flags & TEX_UPLOAD_FLAG_REMOVE) !== 0) {
        if (existing) {
          existing.texture.destroy();
          pbrTextures.delete(slot);
          changed = true;
        }
        continue;
      }
      if (!u.pixels || u.width === 0 || u.height === 0 || u.pixels.byteLength < u.width * u.height * 4) {
        continue;
      }
      if (existing && existing.generation === u.generation && existing.revision === u.revision) {
        continue;
      }
      if (existing) existing.texture.destroy();
      const texture = device.createTexture({
        size: { width: u.width, height: u.height, depthOrArrayLayers: 1 },
        format: toWebGpuTextureFormat(u.format),
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
      });
      device.queue.writeTexture(
        { texture },
        u.pixels,
        { bytesPerRow: u.width * 4, rowsPerImage: u.height },
        { width: u.width, height: u.height, depthOrArrayLayers: 1 },
      );
      pbrTextures.set(slot, {
        texture,
        view: texture.createView(),
        generation: u.generation,
        revision: u.revision,
        width: u.width,
        height: u.height,
        format: u.format,
      });
      changed = true;
    }
    if (changed && bgPipeline && meshPipeline && customMeshPipeline) {
      rebuildBindGroups();
    }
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

  const render = (scene, dpr = 1) => {
    if (destroyed || !scene) return;
    const {
      header,
      uniformBytesView,
      uniformF32,
      instanceBytesView,
      instanceU32,
      meshDescs,
      meshVerticesBytes,
      meshIndicesBytes,
      pbrMaterialsBytes,
      textureUploads,
      postFxPasses,
    } = scene;

    const effectiveFlags = header.flags >>> 0;
    const sampleCount = (effectiveFlags & RENDER_FLAG_3D_MSAA_4X) !== 0 ? 4 : 1;
    const cullMode = (effectiveFlags & RENDER_FLAG_3D_BACKFACE_CULL) !== 0 ? "back" : "none";
    const sceneExposure = uniformF32[23];
    const effectiveExposure = Number.isFinite(sceneExposure) && sceneExposure > 0 ? sceneExposure : 1.0;
    const postFxChain = postFxPasses || [];
    const usePostFx = postFxChain.length > 0;
    const sceneFormat = usePostFx ? "rgba16float" : format;

    const scale = dpr > 0 ? dpr : 1;
    const targetW = Math.min(maxTexDim, Math.max(1, Math.floor(header.viewportWidth * scale)));
    const targetH = Math.min(maxTexDim, Math.max(1, Math.floor(header.viewportHeight * scale)));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ensurePipelines(sampleCount, cullMode, sceneFormat);
    ensureAttachments(targetW, targetH, sampleCount, usePostFx, sceneFormat);
    syncTextureUploads(textureUploads);
    if (pbrMaterialsBytes && pbrMaterialsBytes.byteLength > 0) {
      const needed = Math.ceil(pbrMaterialsBytes.byteLength / PBR_MATERIAL_3D_BYTES);
      ensureMaterialCapacity(needed);
    }

    invertMat4(uniformF32, extraUniformF32);
    extraUniformU32[16] = effectiveFlags;
    extraUniformF32[17] = effectiveExposure;
    extraUniformF32[18] = floorY;
    extraUniformF32[19] = usePostFx ? 1.0 : 0.0;

    device.queue.writeBuffer(uniformBuffer, 0, uniformBytesView);
    device.queue.writeBuffer(extraUniformBuffer, 0, extraUniformRaw);
    if (header.instanceCount > 0) {
      ensureInstanceCapacity(header.instanceCount);
      device.queue.writeBuffer(instanceBuffer, 0, instanceBytesView);
    }
    if (pbrMaterialsBytes && pbrMaterialsBytes.byteLength > 0) {
      device.queue.writeBuffer(materialBuffer, 0, pbrMaterialsBytes);
    }
    if (meshDescs && meshVerticesBytes && meshIndicesBytes) {
      ensureCustomMeshBuffers(meshVerticesBytes, meshIndicesBytes);
    }
    for (let i = 0; i < postFxChain.length; i++) {
      const fx = postFxChain[i];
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
    const clearValue = { r: uniformF32[24], g: uniformF32[25], b: uniformF32[26], a: uniformF32[27] };

    let sceneTargetView = swapchainView;
    if (usePostFx) {
      sceneTargetView = sceneColorView;
    }
    const colorAttachment = sampleCount > 1
      ? { view: msaaColorTexture.createView(), resolveTarget: sceneTargetView, clearValue, loadOp: "clear", storeOp: "discard" }
      : { view: sceneTargetView, clearValue, loadOp: "clear", storeOp: "store" };

    const pass = encoder.beginRenderPass({
      colorAttachments: [colorAttachment],
      depthStencilAttachment: {
        view: depthView,
        depthClearValue: 1.0,
        depthLoadOp: "clear",
        depthStoreOp: "store",
      },
    });

    pass.setPipeline(bgPipeline);
    pass.setBindGroup(0, bgBindGroup);
    pass.draw(3, 1, 0, 0);

    if (header.instanceCount > 0) {
      let activeKind = -1;
      let activePipeline = -1;
      for (let i = 0; i < header.instanceCount; i++) {
        const meshKind = instanceU32[i * 24 + 17];
        if (meshKind === MESH_KIND_CUSTOM) {
          if (!meshDescs || !customVertexBuffer || !customIndexBuffer) continue;
          const meshId = instanceU32[i * 24 + 19];
          const descBase = meshId * 4;
          if (descBase + 3 >= meshDescs.length) continue;
          const firstVertex = meshDescs[descBase];
          const firstIndex = meshDescs[descBase + 2];
          const indexCount = meshDescs[descBase + 3];
          if (indexCount === 0) continue;
          if (activePipeline !== 1) {
            pass.setPipeline(customMeshPipeline);
            pass.setBindGroup(0, customMeshBindGroup);
            pass.setVertexBuffer(0, customVertexBuffer);
            pass.setIndexBuffer(customIndexBuffer, "uint32");
            activePipeline = 1;
            activeKind = MESH_KIND_CUSTOM;
          }
          pass.drawIndexed(indexCount, 1, firstIndex, firstVertex, i);
        } else if (meshKind === MESH_KIND_SPHERE) {
          if (activePipeline !== 0) {
            pass.setPipeline(meshPipeline);
            pass.setBindGroup(0, meshBindGroup);
            activePipeline = 0;
            activeKind = -1;
          }
          if (activeKind !== MESH_KIND_SPHERE) {
            pass.setVertexBuffer(0, sphereBuffer);
            activeKind = MESH_KIND_SPHERE;
          }
          pass.draw(sphereVertexCount, 1, 0, i);
        } else {
          if (activePipeline !== 0) {
            pass.setPipeline(meshPipeline);
            pass.setBindGroup(0, meshBindGroup);
            activePipeline = 0;
            activeKind = -1;
          }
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
      for (let i = 0; i < postFxChain.length; i++) {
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
    if (customVertexBuffer) customVertexBuffer.destroy();
    if (customIndexBuffer) customIndexBuffer.destroy();
    for (const buffer of postFxPassBuffers) {
      if (buffer) buffer.destroy();
    }
    for (const entry of pbrTextures.values()) {
      entry.texture.destroy();
    }
    pbrTextures.clear();
    whiteTexture.destroy();
    boxBuffer.destroy();
    sphereBuffer.destroy();
    uniformBuffer.destroy();
    extraUniformBuffer.destroy();
    instanceBuffer.destroy();
    materialBuffer.destroy();
    device.destroy();
  };

  return { backend: "webgpu", render, destroy };
}

// --- WebGL2 3D Fallback Presenter ---

const GLSL_MESH_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 a_pos;
layout(location = 1) in vec3 a_norm;

uniform mat4 u_view_proj;
uniform mat4 u_model;

out vec3 v_world_pos;
out vec3 v_world_norm;

void main() {
  vec4 world = u_model * vec4(a_pos, 1.0);
  vec4 clip = u_view_proj * world;
  // Convert WebGPU [0, 1] clip-space depth into WebGL [-1, 1] clip-space depth.
  clip.z = clip.z * 2.0 - clip.w;
  gl_Position = clip;
  v_world_pos = world.xyz;
  v_world_norm = normalize(mat3(u_model) * a_norm);
}
`;

const GLSL_MESH_FS = `#version 300 es
precision highp float;

in vec3 v_world_pos;
in vec3 v_world_norm;

uniform vec3 u_camera_pos;
uniform vec3 u_light_dir;
uniform vec3 u_clear_color;
uniform vec4 u_color;
uniform float u_exposure;
uniform uint u_flags;

out vec4 out_color;

void main() {
  vec3 n = normalize(v_world_norm);
  vec3 l = normalize(u_light_dir);
  vec3 view_vec = u_camera_pos - v_world_pos;
  float dist = length(view_vec);
  vec3 v = view_vec / max(dist, 1e-5);
  vec3 h = normalize(l + v);

  float hemi = 0.5 * n.y + 0.5;
  vec3 ambient = mix(vec3(0.22, 0.25, 0.31), vec3(0.42, 0.46, 0.54), hemi);
  float ndl = max(dot(n, l), 0.0);
  vec3 diffuse = vec3(0.78, 0.77, 0.75) * ndl;

  vec3 highlight = vec3(0.0);
  if ((u_flags & 8u) != 0u) {
    float spec = pow(max(dot(n, h), 0.0), 42.0) * 0.32;
    float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.16;
    highlight = vec3(spec) + vec3(0.55, 0.78, 0.95) * rim;
  }

  vec3 lit = u_color.rgb * (ambient + diffuse) + highlight;
  if ((u_flags & 4u) != 0u) {
    float fog_factor = clamp((dist - 12.0) / 48.0, 0.0, 0.85);
    lit = mix(lit, u_clear_color, fog_factor);
  }
  lit = clamp(lit * u_exposure, vec3(0.0), vec3(1.0));
  out_color = vec4(lit, u_color.a);
}
`;

function compileGlShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Failed to create WebGL2 shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || "unknown error";
    gl.deleteShader(shader);
    throw new Error(`WebGL2 shader compile failed: ${info}`);
  }
  return shader;
}

export function createWebGl23DPresenter(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
  if (!gl) {
    throw new Error("WebGL2 is not available in this browser");
  }

  const vs = compileGlShader(gl, gl.VERTEX_SHADER, GLSL_MESH_VS);
  const fs = compileGlShader(gl, gl.FRAGMENT_SHADER, GLSL_MESH_FS);
  const program = gl.createProgram();
  if (!program) throw new Error("Failed to create WebGL2 program");
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program) || "unknown error";
    gl.deleteProgram(program);
    throw new Error(`WebGL2 program link failed: ${info}`);
  }

  const createMeshVao = (data) => {
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, VERTEX_3D_BYTES, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, VERTEX_3D_BYTES, 12);
    gl.bindVertexArray(null);
    return { vao, vbo, count: data.length / 12 };
  };

  const boxMesh = createMeshVao(buildUnitBoxVertices());
  const sphereMesh = createMeshVao(buildUnitSphereVertices(20, 24));
  const customVao = gl.createVertexArray();
  const customVbo = gl.createBuffer();
  const customEbo = gl.createBuffer();

  const uViewProj = gl.getUniformLocation(program, "u_view_proj");
  const uModel = gl.getUniformLocation(program, "u_model");
  const uCameraPos = gl.getUniformLocation(program, "u_camera_pos");
  const uLightDir = gl.getUniformLocation(program, "u_light_dir");
  const uClearColor = gl.getUniformLocation(program, "u_clear_color");
  const uColor = gl.getUniformLocation(program, "u_color");
  const uExposure = gl.getUniformLocation(program, "u_exposure");
  const uFlags = gl.getUniformLocation(program, "u_flags");

  const viewProjScratch = new Float32Array(16);
  const modelScratch = new Float32Array(16);
  let destroyed = false;

  const render = (scene, dpr = 1) => {
    if (destroyed || !scene) return;
    const {
      header,
      uniformF32,
      instanceF32,
      instanceU32,
      meshDescs,
      meshVerticesBytes,
      meshIndicesBytes,
    } = scene;
    const scale = dpr > 0 ? dpr : 1;
    const targetW = Math.max(1, Math.floor(header.viewportWidth * scale));
    const targetH = Math.max(1, Math.floor(header.viewportHeight * scale));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const flags = header.flags >>> 0;
    const sceneExposure = uniformF32[23];
    const exposure = Number.isFinite(sceneExposure) && sceneExposure > 0 ? sceneExposure : 1.0;

    gl.viewport(0, 0, targetW, targetH);
    gl.clearColor(uniformF32[24], uniformF32[25], uniformF32[26], uniformF32[27]);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    if ((flags & RENDER_FLAG_3D_BACKFACE_CULL) !== 0) {
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      gl.frontFace(gl.CCW);
    } else {
      gl.disable(gl.CULL_FACE);
    }
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    if (header.instanceCount === 0) return;

    gl.useProgram(program);
    viewProjScratch.set(uniformF32.subarray(0, 16));
    gl.uniformMatrix4fv(uViewProj, false, viewProjScratch);
    gl.uniform3f(uCameraPos, uniformF32[16], uniformF32[17], uniformF32[18]);
    gl.uniform3f(uLightDir, uniformF32[20], uniformF32[21], uniformF32[22]);
    gl.uniform3f(uClearColor, uniformF32[24], uniformF32[25], uniformF32[26]);
    gl.uniform1f(uExposure, exposure);
    gl.uniform1ui(uFlags, flags);

    if (meshDescs && meshVerticesBytes && meshIndicesBytes) {
      gl.bindVertexArray(customVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, customVbo);
      gl.bufferData(gl.ARRAY_BUFFER, meshVerticesBytes, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, customEbo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, meshIndicesBytes, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.enableVertexAttribArray(1);
      gl.bindVertexArray(null);
    }

    let activeKind = -1;
    for (let i = 0; i < header.instanceCount; i++) {
      const base = i * 24;
      modelScratch.set(instanceF32.subarray(base, base + 16));
      const rgba = instanceU32[base + 16];
      const meshKind = instanceU32[base + 17];

      const r = ((rgba >>> 24) & 0xff) / 255;
      const g = ((rgba >>> 16) & 0xff) / 255;
      const b = ((rgba >>> 8) & 0xff) / 255;
      const a = (rgba & 0xff) / 255;

      gl.uniformMatrix4fv(uModel, false, modelScratch);
      gl.uniform4f(uColor, r, g, b, a);

      if (meshKind === MESH_KIND_CUSTOM) {
        if (!meshDescs || !meshVerticesBytes || !meshIndicesBytes) continue;
        const meshId = instanceU32[base + 19];
        const descBase = meshId * 4;
        if (descBase + 3 >= meshDescs.length) continue;
        const firstVertex = meshDescs[descBase];
        const firstIndex = meshDescs[descBase + 2];
        const indexCount = meshDescs[descBase + 3];
        if (indexCount === 0) continue;
        if (activeKind !== MESH_KIND_CUSTOM) {
          gl.bindVertexArray(customVao);
          gl.bindBuffer(gl.ARRAY_BUFFER, customVbo);
          activeKind = MESH_KIND_CUSTOM;
        }
        const vertByteOffset = firstVertex * VERTEX_3D_BYTES;
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, VERTEX_3D_BYTES, vertByteOffset);
        gl.vertexAttribPointer(1, 3, gl.FLOAT, false, VERTEX_3D_BYTES, vertByteOffset + 12);
        gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_INT, firstIndex * 4);
      } else if (meshKind === MESH_KIND_SPHERE) {
        if (activeKind !== MESH_KIND_SPHERE) {
          gl.bindVertexArray(sphereMesh.vao);
          activeKind = MESH_KIND_SPHERE;
        }
        gl.drawArrays(gl.TRIANGLES, 0, sphereMesh.count);
      } else {
        if (activeKind !== MESH_KIND_BOX) {
          gl.bindVertexArray(boxMesh.vao);
          activeKind = MESH_KIND_BOX;
        }
        gl.drawArrays(gl.TRIANGLES, 0, boxMesh.count);
      }
    }
    gl.bindVertexArray(null);
  };

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    gl.deleteVertexArray(boxMesh.vao);
    gl.deleteBuffer(boxMesh.vbo);
    gl.deleteVertexArray(sphereMesh.vao);
    gl.deleteBuffer(sphereMesh.vbo);
    gl.deleteVertexArray(customVao);
    gl.deleteBuffer(customVbo);
    gl.deleteBuffer(customEbo);
    gl.deleteProgram(program);
  };

  return { backend: "webgl2", render, destroy };
}

export async function create3DPresenter(canvas, options = {}) {
  if (typeof navigator !== "undefined" && navigator.gpu) {
    try {
      return await createWebGpu3DPresenter(canvas, options);
    } catch (err) {
      console.warn("WebGPU 3D unavailable; falling back to WebGL2 3D:", err);
    }
  }
  return createWebGl23DPresenter(canvas);
}

// --- Procedural 4x4 2D Sprite Atlas ---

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
  return Math.hypot(pax - bax * h, pay - bay * h);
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
  return Math.hypot(px, py) * Math.cos(sector) - radius * Math.cos(half);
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
  const d = sdSegment(vx, vy, ax, ay, bx, by);
  const cross = (vx - ax) * (by - ay) - (vy - ay) * (bx - ax);
  return cross > 0 ? -d : d;
}

function evalAtlasTileSdf(tileIndex, x, y) {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  switch (tileIndex) {
    case 0:
      return sdStar(x, y, 0.84, 0.36, 5);
    case 1:
      return (ax + ay - 0.78) * 0.70710678;
    case 2: {
      const nose = sdSegment(ax, y, 0.0, -0.8, 0.72, 0.68);
      const wing = sdSegment(ax, y, 0.72, 0.68, 0.0, 0.28);
      const inside = y >= -0.8 + (ax / 0.72) * 1.48 && y <= 0.28 + (ax / 0.72) * 0.4 && ax <= 0.72;
      const dist = Math.min(nose, wing);
      return inside ? -dist : dist;
    }
    case 3:
      return Math.min(
        Math.abs(Math.hypot(x, y) - 0.58) - 0.09,
        Math.hypot(x, y) - 0.14,
        sdBox(ax - 0.64, y, 0.2, 0.06),
        sdBox(x, ay - 0.64, 0.06, 0.2),
      );
    case 4:
      return sdRegularPolygon(x, y, 0.82, 6, 0);
    case 5: {
      const top = -0.78 - y;
      const side = ax - (y < 0.05 ? 0.68 : 0.68 * Math.max(0, 1 - (y - 0.05) / 0.8));
      const bottom = y - 0.82;
      return Math.max(top, side, bottom);
    }
    case 6:
      return Math.min(
        sdSegment(x, y, 0.14, -0.82, -0.34, 0.04) - 0.16,
        sdSegment(x, y, -0.34, 0.04, 0.28, -0.04) - 0.14,
        sdSegment(x, y, 0.28, -0.04, -0.14, 0.82) - 0.16,
      );
    case 7:
      return (ax * 1.35 + ay * 0.85 - 0.74) * 0.62;
    case 8:
      return Math.min(sdBox(x, y, 0.78, 0.24), sdBox(x, y, 0.24, 0.78));
    case 9:
      return sdRegularPolygon(x, y + 0.12, 0.82, 3, -Math.PI * 0.5);
    case 10:
      return Math.abs(Math.hypot(x, y) - 0.56) - 0.22;
    case 11:
      return sdRegularPolygon(x, y, 0.82, 8, Math.PI / 8);
    case 12: {
      const hx = ax;
      const hy = -y + 0.18;
      if (hx + hy > 0.72) return Math.hypot(hx - 0.28, hy - 0.44) - 0.36;
      const d1 = Math.hypot(hx - 0.28, hy - 0.44) - 0.36;
      const d2 = (hx - hy - 0.48) * 0.70710678;
      return Math.max(Math.min(d1, d2), -0.68 - hy);
    }
    case 13: {
      const topTri = Math.max(-0.76 - y, y - 0.02, ax - Math.max(0.08, -y * 0.92));
      const botTri = Math.max(y - 0.76, -0.02 - y, ax - Math.max(0.08, y * 0.92));
      return Math.min(topTri, botTri);
    }
    case 14:
      return sdStar(x, y, 0.84, 0.42, 8);
    default: {
      const frame = Math.max(sdBox(x, y, 0.78, 0.78), -sdBox(x, y, 0.56, 0.56));
      return Math.max(frame, -sdBox(x, y, 0.32, 0.9), -sdBox(x, y, 0.9, 0.32));
    }
  }
}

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
      const dist = evalAtlasTileSdf(row * ATLAS_GRID_COLS + col, localX, localY);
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

// --- 2D WGSL Shader ---

const WGSL_SHADER_2D = /* wgsl */ `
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

// --- 2D Texture Batching & WebGPU Helpers ---

function forEachTextureRun(instanceCount, instanceU32, hasSlot, onRun) {
  if (instanceCount <= 0) return;
  let runStart = 0;
  let runSlot = -1;

  for (let i = 0; i < instanceCount; i++) {
    const off = i * 16;
    const kind = instanceU32[off + 13];
    if (kind !== INSTANCE_KIND_SPRITE) continue;
    const atlasId = instanceU32[off + 14];
    const slot = hasSlot(atlasId) ? atlasId : TEXTURE_ID_PROCEDURAL_ATLAS;
    if (runSlot === -1) {
      runSlot = slot;
    } else if (slot !== runSlot) {
      onRun(runStart, i - runStart, runSlot);
      runStart = i;
      runSlot = slot;
    }
  }

  onRun(
    runStart,
    instanceCount - runStart,
    runSlot === -1 ? TEXTURE_ID_PROCEDURAL_ATLAS : runSlot,
  );
}

function toWebGpuFilter(filterMode) {
  return filterMode === TEX_FILTER_NEAREST ? "nearest" : "linear";
}

function toWebGpuAddressMode(wrapMode) {
  if (wrapMode === TEX_WRAP_REPEAT) return "repeat";
  if (wrapMode === TEX_WRAP_MIRRORED_REPEAT) return "mirror-repeat";
  return "clamp-to-edge";
}

function toWebGpuTextureFormat(format) {
  return format === TEX_FORMAT_RGBA8_SRGB ? "rgba8unorm-srgb" : "rgba8unorm";
}

// --- WebGPU 2D Presenter ---

export async function createWebGpu2DPresenter(canvas) {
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

  const shaderModule = device.createShaderModule({ code: WGSL_SHADER_2D });
  const pipeline = device.createRenderPipeline({
    layout: "auto",
    vertex: { module: shaderModule, entryPoint: "vs_main" },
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
  const atlasView = atlasTexture.createView();

  let instanceCapacity = 256;
  let instanceBuffer = device.createBuffer({
    size: instanceCapacity * INSTANCE_2D_BYTES,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });

  const buildBindGroup = (view, sampler) =>
    device.createBindGroup({
      layout: bindGroupLayout,
      entries: [
        { binding: 0, resource: { buffer: uniformBuffer, offset: 0, size: SCENE_UNIFORMS_BYTES } },
        { binding: 1, resource: { buffer: instanceBuffer } },
        { binding: 2, resource: view },
        { binding: 3, resource: sampler },
      ],
    });

  const textures = new Map();
  textures.set(TEXTURE_ID_PROCEDURAL_ATLAS, {
    texture: atlasTexture,
    view: atlasView,
    sampler: atlasSampler,
    bindGroup: buildBindGroup(atlasView, atlasSampler),
    revision: 0,
    generation: 0,
  });

  let destroyed = false;

  const ensureInstanceCapacity = (needed) => {
    if (needed <= instanceCapacity) return;
    instanceCapacity = nextPow2(Math.max(256, needed));
    instanceBuffer.destroy();
    instanceBuffer = device.createBuffer({
      size: instanceCapacity * INSTANCE_2D_BYTES,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    for (const entry of textures.values()) {
      entry.bindGroup = buildBindGroup(entry.view, entry.sampler);
    }
  };

  const syncTextureUploads = (uploads) => {
    if (!uploads || uploads.length === 0) return;
    for (let i = 0; i < uploads.length; i++) {
      const u = uploads[i];
      const slot = u.textureSlot;
      if (slot === TEXTURE_ID_PROCEDURAL_ATLAS) continue;

      if ((u.flags & TEX_UPLOAD_FLAG_REMOVE) !== 0) {
        const existing = textures.get(slot);
        if (existing) {
          existing.texture.destroy();
          textures.delete(slot);
        }
        continue;
      }

      const existing = textures.get(slot);
      if (existing && existing.revision === u.revision && existing.generation === u.generation) {
        continue;
      }

      if (u.width === 0 || u.height === 0 || !u.pixels || u.pixels.byteLength < u.width * u.height * 4) {
        continue;
      }

      if (existing) {
        existing.texture.destroy();
      }

      const texture = device.createTexture({
        size: { width: u.width, height: u.height, depthOrArrayLayers: 1 },
        format: toWebGpuTextureFormat(u.format),
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
      });
      device.queue.writeTexture(
        { texture },
        u.pixels,
        { bytesPerRow: u.width * 4, rowsPerImage: u.height },
        { width: u.width, height: u.height, depthOrArrayLayers: 1 },
      );

      const view = texture.createView();
      const filter = toWebGpuFilter(u.filterMode);
      const sampler = device.createSampler({
        magFilter: filter,
        minFilter: filter,
        addressModeU: toWebGpuAddressMode(u.wrapU),
        addressModeV: toWebGpuAddressMode(u.wrapV),
      });
      textures.set(slot, {
        texture,
        view,
        sampler,
        bindGroup: buildBindGroup(view, sampler),
        revision: u.revision,
        generation: u.generation,
      });
    }
  };

  const render = (scene, dpr = 1) => {
    if (destroyed || !scene) return;
    const { header, uniformBytesView, uniformF32, instanceBytesView, instanceU32, textureUploads } = scene;
    const scale = dpr > 0 ? dpr : 1;
    const targetW = Math.max(1, Math.floor(header.viewportWidth * scale));
    const targetH = Math.max(1, Math.floor(header.viewportHeight * scale));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    syncTextureUploads(textureUploads);
    device.queue.writeBuffer(uniformBuffer, 0, uniformBytesView);
    if (header.instanceCount > 0) {
      ensureInstanceCapacity(header.instanceCount);
      device.queue.writeBuffer(instanceBuffer, 0, instanceBytesView);
    }
    if (meshDescs && meshVerticesBytes && meshIndicesBytes) {
      ensureCustomMeshBuffers(meshVerticesBytes, meshIndicesBytes);
    }

    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: context.getCurrentTexture().createView(),
          clearValue: { r: uniformF32[8], g: uniformF32[9], b: uniformF32[10], a: uniformF32[11] },
          loadOp: "clear",
          storeOp: "store",
        },
      ],
    });

    if (header.instanceCount > 0) {
      pass.setPipeline(pipeline);
      const fallback = textures.get(TEXTURE_ID_PROCEDURAL_ATLAS);
      forEachTextureRun(
        header.instanceCount,
        instanceU32,
        (slot) => textures.has(slot),
        (start, count, slot) => {
          const entry = textures.get(slot) || fallback;
          pass.setBindGroup(0, entry.bindGroup);
          pass.draw(6, count, 0, start);
        },
      );
    }

    pass.end();
    device.queue.submit([encoder.finish()]);
  };

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    for (const entry of textures.values()) {
      entry.texture.destroy();
    }
    textures.clear();
    uniformBuffer.destroy();
    instanceBuffer.destroy();
    device.destroy();
  };

  return { backend: "webgpu", render, destroy };
}

// --- WebGL2 2D Presenter ---

const GLSL_2D_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec2 a_corner;
layout(location = 1) in vec4 a_pos_size;
layout(location = 2) in vec4 a_rot_params;
layout(location = 3) in vec4 a_uv_rect;
layout(location = 4) in uvec4 a_meta;

uniform vec4 u_viewport_cam;
uniform vec4 u_cam_xform;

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
  float line_expand = a_meta.y == 4u ? a_pos_size.w : 0.0;
  float lx = a_corner.x * (a_pos_size.z + line_expand);
  float ly = a_corner.y * a_pos_size.w;

  float wx = a_pos_size.x + lx * a_rot_params.x - ly * a_rot_params.y;
  float wy = a_pos_size.y + lx * a_rot_params.y + ly * a_rot_params.x;

  float dx = wx - u_viewport_cam.z;
  float dy = wy - u_viewport_cam.w;
  float rx = dx * u_cam_xform.y + dy * u_cam_xform.z;
  float ry = -dx * u_cam_xform.z + dy * u_cam_xform.y;
  float sx = rx * u_cam_xform.x + u_viewport_cam.x * 0.5;
  float sy = ry * u_cam_xform.x + u_viewport_cam.y * 0.5;

  float vw = max(u_viewport_cam.x, 1.0);
  float vh = max(u_viewport_cam.y, 1.0);
  float ndc_x = (sx / vw) * 2.0 - 1.0;
  float ndc_y = 1.0 - (sy / vh) * 2.0;

  vec2 local_uv = a_corner * 0.5 + vec2(0.5, 0.5);
  vec2 atlas_uv = vec2(
    a_uv_rect.x + local_uv.x * a_uv_rect.z,
    a_uv_rect.y + local_uv.y * a_uv_rect.w
  );

  gl_Position = vec4(ndc_x, ndc_y, 0.0, 1.0);
  v_local_pos = vec2(lx, ly);
  v_half_size = a_pos_size.zw;
  v_atlas_uv = atlas_uv;
  v_color = unpack_rgba(a_meta.x);
  v_params = a_rot_params.zw;
  v_kind = a_meta.y;
}
`;

const GLSL_2D_FS = `#version 300 es
precision highp float;

in vec2 v_local_pos;
in vec2 v_half_size;
in vec2 v_atlas_uv;
in vec4 v_color;
in vec2 v_params;
flat in uint v_kind;

uniform vec4 u_cam_xform;
uniform sampler2D u_tex;

out vec4 out_color;

void main() {
  vec4 tex_color = texture(u_tex, v_atlas_uv);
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
    col = vec4(v_color.rgb * tex_color.rgb, v_color.a * tex_color.a);
  }

  if (col.a <= 0.001) {
    discard;
  }
  out_color = col;
}
`;

export function createWebGl22DPresenter(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
  if (!gl) {
    throw new Error("WebGL2 is not available in this browser");
  }

  const vs = compileGlShader(gl, gl.VERTEX_SHADER, GLSL_2D_VS);
  const fs = compileGlShader(gl, gl.FRAGMENT_SHADER, GLSL_2D_FS);
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    throw new Error("Failed to create WebGL2 2D program");
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program) || "unknown error";
    gl.deleteProgram(program);
    throw new Error(`WebGL2 2D program link failed: ${info}`);
  }

  const uViewportCam = gl.getUniformLocation(program, "u_viewport_cam");
  const uCamXform = gl.getUniformLocation(program, "u_cam_xform");
  const uTex = gl.getUniformLocation(program, "u_tex");

  const vao = gl.createVertexArray();
  const quadVbo = gl.createBuffer();
  const instanceVbo = gl.createBuffer();

  const quadCorners = new Float32Array([
    -1, -1,
     1, -1,
     1,  1,
    -1, -1,
     1,  1,
    -1,  1,
  ]);

  let instanceCapacity = 256;

  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
  gl.bufferData(gl.ARRAY_BUFFER, quadCorners, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
  gl.vertexAttribDivisor(0, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, instanceVbo);
  gl.bufferData(gl.ARRAY_BUFFER, instanceCapacity * INSTANCE_2D_BYTES, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, INSTANCE_2D_BYTES, 0);
  gl.vertexAttribDivisor(1, 1);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, INSTANCE_2D_BYTES, 16);
  gl.vertexAttribDivisor(2, 1);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 4, gl.FLOAT, false, INSTANCE_2D_BYTES, 32);
  gl.vertexAttribDivisor(3, 1);
  gl.enableVertexAttribArray(4);
  gl.vertexAttribIPointer(4, 4, gl.UNSIGNED_INT, INSTANCE_2D_BYTES, 48);
  gl.vertexAttribDivisor(4, 1);
  gl.bindVertexArray(null);

  const toGlFilter = (filterMode) =>
    filterMode === TEX_FILTER_NEAREST ? gl.NEAREST : gl.LINEAR;
  const toGlWrap = (wrapMode) => {
    if (wrapMode === TEX_WRAP_REPEAT) return gl.REPEAT;
    if (wrapMode === TEX_WRAP_MIRRORED_REPEAT) return gl.MIRRORED_REPEAT;
    return gl.CLAMP_TO_EDGE;
  };

  const uploadGlTexture = (tex, width, height, format, filterMode, wrapU, wrapV, pixels) => {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    const internalFormat = format === TEX_FORMAT_RGBA8_SRGB ? gl.SRGB8_ALPHA8 : gl.RGBA8;
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      internalFormat,
      width,
      height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      pixels,
    );
    const filter = toGlFilter(filterMode);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, toGlWrap(wrapU));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, toGlWrap(wrapV));
  };

  const textures = new Map();
  const atlasTex = gl.createTexture();
  uploadGlTexture(
    atlasTex,
    ATLAS_SIZE,
    ATLAS_SIZE,
    TEX_FORMAT_RGBA8_UNORM,
    TEX_FILTER_LINEAR,
    TEX_WRAP_CLAMP_TO_EDGE,
    TEX_WRAP_CLAMP_TO_EDGE,
    buildProceduralAtlasPixels(ATLAS_SIZE),
  );
  textures.set(TEXTURE_ID_PROCEDURAL_ATLAS, {
    texture: atlasTex,
    revision: 0,
    generation: 0,
  });

  const syncTextureUploads = (uploads) => {
    if (!uploads || uploads.length === 0) return;
    for (let i = 0; i < uploads.length; i++) {
      const u = uploads[i];
      const slot = u.textureSlot;
      if (slot === TEXTURE_ID_PROCEDURAL_ATLAS) continue;

      if ((u.flags & TEX_UPLOAD_FLAG_REMOVE) !== 0) {
        const existing = textures.get(slot);
        if (existing) {
          gl.deleteTexture(existing.texture);
          textures.delete(slot);
        }
        continue;
      }

      const existing = textures.get(slot);
      if (existing && existing.revision === u.revision && existing.generation === u.generation) {
        continue;
      }

      if (u.width === 0 || u.height === 0 || !u.pixels || u.pixels.byteLength < u.width * u.height * 4) {
        continue;
      }

      const tex = existing ? existing.texture : gl.createTexture();
      uploadGlTexture(
        tex,
        u.width,
        u.height,
        u.format,
        u.filterMode,
        u.wrapU,
        u.wrapV,
        u.pixels,
      );
      textures.set(slot, {
        texture: tex,
        revision: u.revision,
        generation: u.generation,
      });
    }
  };

  const ensureInstanceCapacity = (needed) => {
    if (needed <= instanceCapacity) return;
    instanceCapacity = nextPow2(Math.max(256, needed));
    gl.bindBuffer(gl.ARRAY_BUFFER, instanceVbo);
    gl.bufferData(gl.ARRAY_BUFFER, instanceCapacity * INSTANCE_2D_BYTES, gl.DYNAMIC_DRAW);
  };

  let destroyed = false;

  const render = (scene, dpr = 1) => {
    if (destroyed || !scene) return;
    const { header, uniformF32, instanceBytesView, instanceU32, textureUploads } = scene;
    const scale = dpr > 0 ? dpr : 1;
    const targetW = Math.max(1, Math.floor(header.viewportWidth * scale));
    const targetH = Math.max(1, Math.floor(header.viewportHeight * scale));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    syncTextureUploads(textureUploads);

    gl.viewport(0, 0, targetW, targetH);
    gl.clearColor(uniformF32[8], uniformF32[9], uniformF32[10], uniformF32[11]);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if (header.instanceCount === 0) return;

    ensureInstanceCapacity(header.instanceCount);
    gl.bindBuffer(gl.ARRAY_BUFFER, instanceVbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, instanceBytesView);

    gl.useProgram(program);
    gl.uniform4f(uViewportCam, uniformF32[0], uniformF32[1], uniformF32[2], uniformF32[3]);
    gl.uniform4f(uCamXform, uniformF32[4], uniformF32[5], uniformF32[6], uniformF32[7]);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(uTex, 0);

    gl.bindVertexArray(vao);
    const fallback = textures.get(TEXTURE_ID_PROCEDURAL_ATLAS);

    forEachTextureRun(
      header.instanceCount,
      instanceU32,
      (slot) => textures.has(slot),
      (start, count, slot) => {
        const entry = textures.get(slot) || fallback;
        gl.bindTexture(gl.TEXTURE_2D, entry.texture);
        const byteOffset = start * INSTANCE_2D_BYTES;
        gl.bindBuffer(gl.ARRAY_BUFFER, instanceVbo);
        gl.vertexAttribPointer(1, 4, gl.FLOAT, false, INSTANCE_2D_BYTES, byteOffset);
        gl.vertexAttribPointer(2, 4, gl.FLOAT, false, INSTANCE_2D_BYTES, byteOffset + 16);
        gl.vertexAttribPointer(3, 4, gl.FLOAT, false, INSTANCE_2D_BYTES, byteOffset + 32);
        gl.vertexAttribIPointer(4, 4, gl.UNSIGNED_INT, INSTANCE_2D_BYTES, byteOffset + 48);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count);
      },
    );

    gl.bindVertexArray(null);
  };

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    for (const entry of textures.values()) {
      gl.deleteTexture(entry.texture);
    }
    textures.clear();
    gl.deleteVertexArray(vao);
    gl.deleteBuffer(quadVbo);
    gl.deleteBuffer(instanceVbo);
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

export function createCanvas2DPresenter(canvas) {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Failed to acquire a Canvas 2D context");
  }

  const atlasPixels = buildProceduralAtlasPixels(ATLAS_SIZE);
  const baseAtlas = makeOffscreenCanvas(ATLAS_SIZE, ATLAS_SIZE);
  const baseCtx = baseAtlas.getContext("2d");
  baseCtx.putImageData(
    new ImageData(new Uint8ClampedArray(atlasPixels.buffer), ATLAS_SIZE, ATLAS_SIZE),
    0,
    0,
  );

  const textures = new Map();
  textures.set(TEXTURE_ID_PROCEDURAL_ATLAS, {
    canvas: baseAtlas,
    width: ATLAS_SIZE,
    height: ATLAS_SIZE,
    filterMode: TEX_FILTER_LINEAR,
    wrapU: TEX_WRAP_CLAMP_TO_EDGE,
    wrapV: TEX_WRAP_CLAMP_TO_EDGE,
    revision: 0,
    generation: 0,
    tintedCache: new Map(),
  });

  const getTintedTexture = (entry, rgba) => {
    if (rgba === 0xffffffff) return entry.canvas;
    const cached = entry.tintedCache.get(rgba);
    if (cached !== undefined) return cached;
    if (entry.tintedCache.size >= 64) entry.tintedCache.clear();
    const tinted = makeOffscreenCanvas(entry.width, entry.height);
    const tctx = tinted.getContext("2d");
    const r = (rgba >>> 24) & 0xff;
    const g = (rgba >>> 16) & 0xff;
    const b = (rgba >>> 8) & 0xff;
    const a = (rgba & 0xff) / 255;
    tctx.drawImage(entry.canvas, 0, 0);
    tctx.globalCompositeOperation = "multiply";
    tctx.fillStyle = `rgb(${r},${g},${b})`;
    tctx.fillRect(0, 0, entry.width, entry.height);
    tctx.globalCompositeOperation = "destination-in";
    tctx.globalAlpha = a;
    tctx.drawImage(entry.canvas, 0, 0);
    entry.tintedCache.set(rgba, tinted);
    return tinted;
  };

  const syncTextureUploads = (uploads) => {
    if (!uploads || uploads.length === 0) return;
    for (let i = 0; i < uploads.length; i++) {
      const u = uploads[i];
      const slot = u.textureSlot;
      if (slot === TEXTURE_ID_PROCEDURAL_ATLAS) continue;

      if ((u.flags & TEX_UPLOAD_FLAG_REMOVE) !== 0) {
        const existing = textures.get(slot);
        if (existing) {
          existing.tintedCache.clear();
          textures.delete(slot);
        }
        continue;
      }

      const existing = textures.get(slot);
      if (existing && existing.revision === u.revision && existing.generation === u.generation) {
        continue;
      }

      if (u.width === 0 || u.height === 0 || !u.pixels || u.pixels.byteLength < u.width * u.height * 4) {
        continue;
      }

      if (existing) existing.tintedCache.clear();
      const texCanvas = makeOffscreenCanvas(u.width, u.height);
      const texCtx = texCanvas.getContext("2d");
      const copy = new Uint8ClampedArray(u.width * u.height * 4);
      copy.set(u.pixels.subarray(0, copy.length));
      texCtx.putImageData(new ImageData(copy, u.width, u.height), 0, 0);
      textures.set(slot, {
        canvas: texCanvas,
        width: u.width,
        height: u.height,
        filterMode: u.filterMode,
        wrapU: u.wrapU,
        wrapV: u.wrapV,
        revision: u.revision,
        generation: u.generation,
        tintedCache: new Map(),
      });
    }
  };

  let destroyed = false;

  const render = (scene, dpr = 1) => {
    if (destroyed || !scene) return;
    const { header, uniformF32, instanceF32, instanceU32, textureUploads } = scene;
    const scale = dpr > 0 ? dpr : 1;
    const targetW = Math.max(1, Math.floor(header.viewportWidth * scale));
    const targetH = Math.max(1, Math.floor(header.viewportHeight * scale));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    syncTextureUploads(textureUploads);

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

    const fallbackTex = textures.get(TEXTURE_ID_PROCEDURAL_ATLAS);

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
      } else if (kind === INSTANCE_KIND_SPRITE) {
        const tex = textures.get(atlasId) || fallbackTex;
        const tinted = getTintedTexture(tex, rgba);
        ctx.imageSmoothingEnabled = tex.filterMode === TEX_FILTER_LINEAR;

        const wrapsU = tex.wrapU === TEX_WRAP_REPEAT || tex.wrapU === TEX_WRAP_MIRRORED_REPEAT;
        const wrapsV = tex.wrapV === TEX_WRAP_REPEAT || tex.wrapV === TEX_WRAP_MIRRORED_REPEAT;
        const outOfUnit = uvX < 0 || uvY < 0 || uvX + uvW > 1 || uvY + uvH > 1;

        if (outOfUnit && (wrapsU || wrapsV) && uvW > 0 && uvH > 0) {
          ctx.beginPath();
          ctx.rect(-halfW, -halfH, halfW * 2, halfH * 2);
          ctx.clip();

          const tileW = (halfW * 2) / uvW;
          const tileH = (halfH * 2) / uvH;
          const minTx = wrapsU ? Math.floor(uvX) : 0;
          const maxTx = wrapsU ? Math.min(minTx + 63, Math.ceil(uvX + uvW) - 1) : 0;
          const minTy = wrapsV ? Math.floor(uvY) : 0;
          const maxTy = wrapsV ? Math.min(minTy + 63, Math.ceil(uvY + uvH) - 1) : 0;

          for (let ty = minTy; ty <= maxTy; ty++) {
            const dy = -halfH + (ty - uvY) * tileH;
            const flipY = tex.wrapV === TEX_WRAP_MIRRORED_REPEAT && (ty & 1) !== 0;
            for (let tx = minTx; tx <= maxTx; tx++) {
              const dx = -halfW + (tx - uvX) * tileW;
              const flipX = tex.wrapU === TEX_WRAP_MIRRORED_REPEAT && (tx & 1) !== 0;
              if (flipX || flipY) {
                ctx.save();
                ctx.translate(flipX ? dx + tileW : dx, flipY ? dy + tileH : dy);
                ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
                ctx.drawImage(tinted, 0, 0, tileW, tileH);
                ctx.restore();
              } else {
                ctx.drawImage(tinted, dx, dy, tileW, tileH);
              }
            }
          }
        } else {
          ctx.drawImage(
            tinted,
            uvX * tex.width,
            uvY * tex.height,
            uvW * tex.width,
            uvH * tex.height,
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
    for (const entry of textures.values()) {
      entry.tintedCache.clear();
    }
    textures.clear();
  };

  return { backend: "canvas2d", render, destroy };
}

export async function create2DPresenter(canvas, { forceBackend } = {}) {
  if (forceBackend === "webgpu") {
    return await createWebGpu2DPresenter(canvas);
  }
  if (forceBackend === "webgl2") {
    return createWebGl22DPresenter(canvas);
  }
  if (forceBackend === "canvas2d") {
    return createCanvas2DPresenter(canvas);
  }
  if (typeof navigator !== "undefined" && navigator.gpu) {
    try {
      return await createWebGpu2DPresenter(canvas);
    } catch (err) {
      console.warn("WebGPU 2D unavailable; falling back to WebGL2 2D:", err);
    }
  }
  try {
    return createWebGl22DPresenter(canvas);
  } catch (err) {
    console.warn("WebGL2 2D unavailable; falling back to Canvas 2D:", err);
  }
  return createCanvas2DPresenter(canvas);
}

// --- Canonical Plasma Web Runtime Mount ---

function readUtf8String(memory, ptr, len) {
  const start = ptr >>> 0;
  const byteLength = len >>> 0;
  if (start === 0 || byteLength === 0) return "";
  const bytes = new Uint8Array(memory.buffer, start, byteLength);
  return new TextDecoder("utf-8").decode(bytes);
}

function measureViewport(canvas) {
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, Math.floor(rect.width || window.innerWidth || 1280));
  const height = Math.max(1, Math.floor(rect.height || window.innerHeight || 720));
  return { width, height };
}

export async function mountPlasmaApp({
  canvas,
  titleEl = null,
  backendBadgeEl = null,
  fpsEl = null,
  statusEl = null,
  wasmUrl = "./app.wasm",
}) {
  if (!canvas) {
    throw new Error("mountPlasmaApp requires a <canvas> element");
  }

  const response = await fetch(wasmUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch ${wasmUrl}: ${response.status}`);
  }
  const bytes = await response.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const exports = instance.exports;
  if (typeof exports.__wasm_call_ctors === "function") {
    exports.__wasm_call_ctors();
  }

  const { width, height } = measureViewport(canvas);
  const handle = exports.plasma_init(width, height);

  const titlePtr = typeof exports.plasma_title_ptr === "function" ? exports.plasma_title_ptr(handle) : 0;
  const titleLen = typeof exports.plasma_title_len === "function" ? exports.plasma_title_len(handle) : 0;
  const title = readUtf8String(exports.memory, titlePtr, titleLen);
  if (title.length > 0) {
    document.title = title;
    if (titleEl) titleEl.textContent = title;
  }

  const floorY = typeof exports.plasma_floor_y_milli === "function"
    ? exports.plasma_floor_y_milli(handle) / 1000
    : -0.55;

  const initialPtr = exports.plasma_draw_list_ptr(handle) >>> 0;
  if (initialPtr === 0) {
    throw new Error("plasma_draw_list_ptr returned null after plasma_init");
  }
  const magic = new Uint32Array(exports.memory.buffer, initialPtr, 1)[0];

  let mode;
  let presenter;
  if (magic === DRAW_LIST_3D_MAGIC) {
    mode = "3d";
    presenter = await create3DPresenter(canvas, { floorY });
    if (backendBadgeEl) {
      backendBadgeEl.textContent = presenter.backend === "webgpu" ? "WebGPU 3D" : "WebGL2 3D";
    }
  } else if (magic === DRAW_LIST_MAGIC) {
    mode = "2d";
    presenter = await create2DPresenter(canvas);
    if (backendBadgeEl) {
      backendBadgeEl.textContent =
        presenter.backend === "webgpu"
          ? "WebGPU 2D"
          : presenter.backend === "webgl2"
            ? "WebGL2 2D"
            : "Canvas 2D";
    }
  } else {
    throw new Error(`Unsupported Plasma draw-list magic: 0x${magic.toString(16)}`);
  }

  let destroyed = false;
  let rafId = 0;
  let lastRevision = -1;

  const renderCurrent = (force = false) => {
    if (destroyed) return;
    const ptr = exports.plasma_draw_list_ptr(handle) >>> 0;
    if (ptr === 0) return;
    const scene = mode === "3d"
      ? readDrawList3DView(exports.memory, ptr)
      : readDrawList2DView(exports.memory, ptr);
    if (!scene) return;
    if (!force && scene.header.revision === lastRevision) return;
    lastRevision = scene.header.revision;
    presenter.render(scene, window.devicePixelRatio || 1);
  };

  const onKeyDown = (ev) => {
    const code = encodeDomKey(ev.key);
    if (code === 0) return;
    if (ev.key.startsWith("Arrow") || ev.key === " ") {
      ev.preventDefault();
    }
    exports.plasma_push_key(
      handle,
      code,
      ev.repeat ? KEY_PHASE_REPEAT : KEY_PHASE_PRESS,
      encodeModifiers(ev),
    );
  };

  const onKeyUp = (ev) => {
    const code = encodeDomKey(ev.key);
    if (code === 0) return;
    exports.plasma_push_key(handle, code, KEY_PHASE_RELEASE, encodeModifiers(ev));
  };

  const onBlur = () => {
    exports.plasma_push_focus(handle, 0);
  };

  const onFocus = () => {
    exports.plasma_push_focus(handle, 1);
  };

  const onResize = () => {
    const next = measureViewport(canvas);
    exports.plasma_resize(handle, next.width, next.height);
    renderCurrent(true);
  };

  const onMouseDown = () => {
    canvas.focus();
  };

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    if (rafId !== 0) cancelAnimationFrame(rafId);
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", onBlur);
    window.removeEventListener("focus", onFocus);
    window.removeEventListener("resize", onResize);
    window.removeEventListener("pagehide", destroy);
    canvas.removeEventListener("mousedown", onMouseDown);
    presenter.destroy();
    if (typeof exports.plasma_destroy === "function") {
      exports.plasma_destroy(handle);
    }
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);
  window.addEventListener("focus", onFocus);
  window.addEventListener("resize", onResize);
  window.addEventListener("pagehide", destroy);
  canvas.addEventListener("mousedown", onMouseDown);

  renderCurrent(true);
  if (statusEl) statusEl.textContent = "Running";
  canvas.focus();

  let fpsFrames = 0;
  let fpsLastMs = performance.now();

  const frameLoop = (tsMs) => {
    if (destroyed) return;
    const nowNs = BigInt(Math.floor(tsMs * 1_000_000));
    if (exports.plasma_step(handle, nowNs) !== 0) {
      renderCurrent(false);
    }

    fpsFrames++;
    const elapsed = tsMs - fpsLastMs;
    if (elapsed >= 500) {
      if (fpsEl) {
        const fps = Math.round((fpsFrames * 1000) / elapsed);
        fpsEl.textContent = `${fps} FPS`;
      }
      fpsFrames = 0;
      fpsLastMs = tsMs;
    }

    rafId = requestAnimationFrame(frameLoop);
  };
  rafId = requestAnimationFrame(frameLoop);

  const api = {
    exports,
    handle,
    mode,
    backend: presenter.backend,
    renderNow: () => renderCurrent(true),
    destroy,
  };
  window.__plasmaApp = api;
  return api;
}

// Auto-mount when running inside the canonical `index.html` shell.
if (typeof document !== "undefined") {
  const stage = document.getElementById("stage");
  if (stage) {
    mountPlasmaApp({
      canvas: stage,
      titleEl: document.getElementById("app-title"),
      backendBadgeEl: document.getElementById("backend-badge"),
      fpsEl: document.getElementById("fps"),
      statusEl: document.getElementById("status"),
    }).catch((err) => {
      const statusEl = document.getElementById("status");
      if (statusEl) statusEl.textContent = `Error: ${err.message}`;
      console.error("[Plasma Web]", err);
    });
  }
}
