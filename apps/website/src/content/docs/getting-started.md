---
title: Getting Started
description: Set up the Blood and Bun toolchain, scaffold a pure Blood game with plsm, and run it in the browser.
order: 1
section: Start
---

## Toolchain setup

Plasma uses a Nix development shell to provide Bun, `mf`, Clang, `wasm-ld`, and the repo-scoped `anomalyco/blood` toolchain.

```bash
nix develop
bun install
```

Verify the full Blood workspace before making changes:

```bash
blood test
blood check
blood lint
```

## Create a new game with `plsm`

Standalone games live under `games/` and are managed from inside their game directory using `plsm`.

```bash
cd games
plsm new my_game
cd my_game
```

Run the live development loop for the WebGPU / Canvas 2D browser target:

```bash
plsm dev --target web
```

Build a production web bundle or launch the built game locally:

```bash
plsm build --target web
plsm play --target web
```

## Run the included 3D runner

Plasma ships with a standalone game at `games/runner_3d`. Run it directly from its folder:

```bash
cd games/runner_3d
plsm dev --target web
```

## Run engine examples

From the repository root, you can build and run the engine's WebGPU, Canvas 2D, and TUI examples:

```bash
bun run build
bun run dev --target paddle3d
bun run dev --target tetris-tui
bun run serve
```

## Run the cookbook tests

The test-verified usage guides under `docs/cookbook/` compile and run as a pure Blood package:

```bash
blood test docs/cookbook
```
