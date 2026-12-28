# PBR Showcase

A standalone Plasma example project demonstrating glTF metallic-roughness PBR materials, embedded GLB maps, four punctual lights, ambient light, and the unlit fast path.

The scene renders:

- an embedded PBR GLB sphere with 64x64 albedo, metallic-roughness, normal, occlusion, and emissive PNG maps,
- a polished metallic gold sphere and a rough teal dielectric sphere,
- an unlit cyan accent strip,
- a directional key light, orbiting warm point light, cyan spot light, and cool fill point light, plus ambient light.

## Run on WebGPU

```sh
cd engine/examples/pbr_showcase
bun ../../../apps/cli/src/bin.ts dev --target web
```

Or from the repository root:

```sh
bun run dev --target pbr
```

Then open the printed URL and choose **PBR Showcase** on the landing page.

## Verify

```sh
blood test engine/examples/pbr_showcase
```
