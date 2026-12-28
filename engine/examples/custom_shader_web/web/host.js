// Thin zero-dependency WebGPU host for `examples/custom_shader_web`.

import { mountCustomShaderWeb } from "./presenter.js";

if (typeof document !== "undefined") {
  const canvas = document.getElementById("stage");
  const statusEl = document.getElementById("status");
  if (canvas) {
    mountCustomShaderWeb({ canvas, statusEl }).catch((err) => {
      console.error(err);
      if (statusEl) statusEl.textContent = `Error: ${err.message}`;
    });
  }
}
