// Thin zero-dependency WebGPU 3D presenter for `examples/paddle_3d_webgpu`.

export const DRAW_LIST_3D_MAGIC = 0x504c3347;
export const DRAW_LIST_3D_VERSION = 1;
export const WEBGPU_ROW_ALIGN = 256;
export const DRAW_LIST_3D_HEADER_BYTES = 64;
export const SCENE_UNIFORMS_3D_BYTES = 128;
export const INSTANCE_3D_BYTES = 80;

export const MESH_KIND_BOX = 0;
export const MESH_KIND_SPHERE = 1;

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

  return {
    header,
    uniformBytesView,
    uniformF32,
    instanceBytesView,
    instanceU32,
  };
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
export function buildUnitSphereVertices(stacks = 20, slices = 28) {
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

// --- WGSL 3D Lit Mesh Shader ---

export const WGSL_SHADER_3D = /* wgsl */ `
struct SceneUniforms3D {
  view_proj: mat4x4<f32>,
  camera_pos: vec4<f32>,
  light_dir: vec4<f32>,
  clear_color: vec4<f32>,
  viewport_w: f32,
  viewport_h: f32,
  time_sec: f32,
  instance_count: u32,
};

struct Instance3D {
  model: mat4x4<f32>,
  rgba: u32,
  mesh_kind: u32,
  material_flags: u32,
  pad0: u32,
};

@group(0) @binding(0) var<uniform> u: SceneUniforms3D;
@group(0) @binding(1) var<storage, read> instances: array<Instance3D>;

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
  let r = f32((rgba >> 24u) & 0xffu) / 255.0;
  let g = f32((rgba >> 16u) & 0xffu) / 255.0;
  let b = f32((rgba >> 8u) & 0xffu) / 255.0;
  let a = f32(rgba & 0xffu) / 255.0;
  return vec4<f32>(r, g, b, a);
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
  let v = normalize(u.camera_pos.xyz - in.world_pos);
  let h = normalize(l + v);

  let hemi = 0.5 * n.y + 0.5;
  let ambient = mix(vec3<f32>(0.24, 0.26, 0.30), vec3<f32>(0.42, 0.45, 0.50), hemi);

  let ndl = max(dot(n, l), 0.0);
  let diffuse = vec3<f32>(0.76, 0.75, 0.73) * ndl;

  let spec = pow(max(dot(n, h), 0.0), 36.0) * 0.26;
  let rim = pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.12;

  let lit = in.color.rgb * (ambient + diffuse) + vec3<f32>(spec + rim);
  return vec4<f32>(clamp(lit, vec3<f32>(0.0), vec3<f32>(1.0)), in.color.a);
}
`;

// --- WebGPU 3D Presenter ---

function nextPow2(n) {
  let v = 1;
  while (v < n) v <<= 1;
  return v;
}

export async function createWebGpu3DPresenter(canvas) {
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

  const boxData = buildUnitBoxVertices();
  const boxVertexCount = boxData.length / 6;
  const boxBuffer = device.createBuffer({
    size: boxData.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(boxBuffer, 0, boxData);

  const sphereData = buildUnitSphereVertices(20, 28);
  const sphereVertexCount = sphereData.length / 6;
  const sphereBuffer = device.createBuffer({
    size: sphereData.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(sphereBuffer, 0, sphereData);

  const uniformBuffer = device.createBuffer({
    size: WEBGPU_ROW_ALIGN,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });

  const shaderModule = device.createShaderModule({ code: WGSL_SHADER_3D });
  const pipeline = device.createRenderPipeline({
    layout: "auto",
    vertex: {
      module: shaderModule,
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
      module: shaderModule,
      entryPoint: "fs_main",
      targets: [{ format }],
    },
    primitive: {
      topology: "triangle-list",
      cullMode: "back",
      frontFace: "ccw",
    },
    depthStencil: {
      format: "depth24plus",
      depthWriteEnabled: true,
      depthCompare: "less",
    },
  });

  const bindGroupLayout = pipeline.getBindGroupLayout(0);

  let instanceCapacity = 64;
  let instanceBuffer = device.createBuffer({
    size: instanceCapacity * INSTANCE_3D_BYTES,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });

  const buildBindGroup = () =>
    device.createBindGroup({
      layout: bindGroupLayout,
      entries: [
        { binding: 0, resource: { buffer: uniformBuffer, offset: 0, size: SCENE_UNIFORMS_3D_BYTES } },
        { binding: 1, resource: { buffer: instanceBuffer } },
      ],
    });

  let bindGroup = buildBindGroup();
  let depthTexture = null;
  let depthWidth = 0;
  let depthHeight = 0;
  let destroyed = false;

  const ensureInstanceCapacity = (needed) => {
    if (needed <= instanceCapacity) return;
    instanceCapacity = nextPow2(Math.max(64, needed));
    instanceBuffer.destroy();
    instanceBuffer = device.createBuffer({
      size: instanceCapacity * INSTANCE_3D_BYTES,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    bindGroup = buildBindGroup();
  };

  const ensureDepthTexture = (width, height) => {
    if (depthTexture && depthWidth === width && depthHeight === height) return;
    if (depthTexture) {
      depthTexture.destroy();
    }
    depthWidth = width;
    depthHeight = height;
    depthTexture = device.createTexture({
      size: { width, height, depthOrArrayLayers: 1 },
      format: "depth24plus",
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });
  };

  const render = (scene, dpr = 1) => {
    if (destroyed || !scene) return;
    const { header, uniformBytesView, uniformF32, instanceBytesView, instanceU32 } = scene;
    const scale = dpr > 0 ? dpr : 1;
    const targetW = Math.max(1, Math.floor(header.viewportWidth * scale));
    const targetH = Math.max(1, Math.floor(header.viewportHeight * scale));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    ensureDepthTexture(targetW, targetH);

    device.queue.writeBuffer(uniformBuffer, 0, uniformBytesView);
    if (header.instanceCount > 0) {
      ensureInstanceCapacity(header.instanceCount);
      device.queue.writeBuffer(instanceBuffer, 0, instanceBytesView);
    }

    const encoder = device.createCommandEncoder();
    const colorView = context.getCurrentTexture().createView();
    const depthView = depthTexture.createView();

    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: colorView,
          clearValue: {
            r: uniformF32[24],
            g: uniformF32[25],
            b: uniformF32[26],
            a: uniformF32[27],
          },
          loadOp: "clear",
          storeOp: "store",
        },
      ],
      depthStencilAttachment: {
        view: depthView,
        depthClearValue: 1.0,
        depthLoadOp: "clear",
        depthStoreOp: "store",
      },
    });

    if (header.instanceCount > 0) {
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, bindGroup);
      let activeKind = -1;
      for (let i = 0; i < header.instanceCount; i++) {
        const meshKind = instanceU32[i * 20 + 17];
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
    device.queue.submit([encoder.finish()]);
  };

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    if (depthTexture) depthTexture.destroy();
    boxBuffer.destroy();
    sphereBuffer.destroy();
    uniformBuffer.destroy();
    instanceBuffer.destroy();
    device.destroy();
  };

  return { backend: "webgpu", render, destroy };
}
