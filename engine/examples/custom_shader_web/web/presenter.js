// Thin zero-dependency WebGPU presenter for `examples/custom_shader_web`.
//
// The WASM host exports the native WGSL module produced by `plasma.render_shaders`
// (`ShaderRegistry.native_wgsl`) plus packed `Frame` and `Params` uniform bytes. This
// presenter compiles that WGSL directly and draws the `shader_vs`/`shader_fs` fullscreen
// triangle, matching the CPU interpreter golden frame in `custom_shader_web_tests.blood`.

const FRAME_BYTES = 32;

function readExport(buffer, ptr, length) {
  return new Uint8Array(buffer, ptr, length).slice();
}

export async function mountCustomShaderWeb({
  canvas,
  statusEl,
  wasmUrl = "./custom_shader_web.wasm",
} = {}) {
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

  const response = await fetch(wasmUrl);
  if (!response.ok) {
    device.destroy();
    throw new Error(`Failed to fetch ${wasmUrl}: ${response.status} ${response.statusText}`);
  }
  const bytes = await response.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const exports = instance.exports;
  if (typeof exports.__wasm_call_ctors === "function") {
    exports.__wasm_call_ctors();
  }

  const handle = exports.customshader_init();
  if (handle === 0) {
    device.destroy();
    throw new Error("Failed to initialize custom shader host");
  }

  try {
    const memoryBuffer = exports.memory.buffer;
    const base = exports.customshader_ptr(handle) >>> 0;
    const wgslLen = exports.customshader_wgsl_len(handle) >>> 0;
    const frameOffset = exports.customshader_frame_offset(handle) >>> 0;
    const paramsOffset = exports.customshader_params_offset(handle) >>> 0;
    const paramsLen = exports.customshader_params_len(handle) >>> 0;
    const width = exports.customshader_width(handle) >>> 0;
    const height = exports.customshader_height(handle) >>> 0;

    const wgsl = new TextDecoder().decode(readExport(memoryBuffer, base, wgslLen));
    const frameBytes = readExport(memoryBuffer, base + frameOffset, FRAME_BYTES);
    const paramsBytes = readExport(memoryBuffer, base + paramsOffset, paramsLen);

    if (wgslLen === 0 || paramsLen === 0) {
      throw new Error("Custom shader host returned empty WGSL or params");
    }

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const format = navigator.gpu.getPreferredCanvasFormat();
    context.configure({ device, format, alphaMode: "opaque" });

    const shaderModule = device.createShaderModule({ code: wgsl });
    const pipeline = device.createRenderPipeline({
      layout: "auto",
      vertex: {
        module: shaderModule,
        entryPoint: "shader_vs",
      },
      fragment: {
        module: shaderModule,
        entryPoint: "shader_fs",
        targets: [{ format }],
      },
      primitive: {
        topology: "triangle-list",
      },
    });

    const frameBuffer = device.createBuffer({
      size: FRAME_BYTES,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(frameBuffer, 0, frameBytes);

    const paramsBuffer = device.createBuffer({
      size: Math.max(16, paramsLen),
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(paramsBuffer, 0, paramsBytes);

    const bindGroup = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: frameBuffer } },
        { binding: 1, resource: { buffer: paramsBuffer } },
      ],
    });

    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: context.getCurrentTexture().createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
          loadOp: "clear",
          storeOp: "store",
        },
      ],
    });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.draw(3);
    pass.end();
    device.queue.submit([encoder.finish()]);

    if (statusEl) {
      statusEl.textContent = `WebGPU native WGSL · ${width}x${height}`;
    }

    return {
      handle,
      width,
      height,
      destroy() {
        device.destroy();
        exports.customshader_destroy(handle);
      },
    };
  } catch (err) {
    exports.customshader_destroy(handle);
    device.destroy();
    throw err;
  }
}
