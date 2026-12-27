# Plasma

Plasma is a modular Entity Component System and game engine written in Blood, using the `anomalyco/blood` toolchain. It separates pure, deterministic simulation and rendering packages (`caps: []` and zero FFI) from thin native and browser target hosts.

## Quick start

Enter the Nix development shell to install Bun, `mf`, Clang, `wasm-ld`, and the repo-scoped Blood toolchain.

```bash
nix develop
bun install
```

Run the Blood test suite, type checker, and linter across the workspace.

```bash
blood test
blood check
blood lint
```

Run a standalone game with `plsm` from its directory.

```bash
cd games/runner_3d
plsm dev --target web
```

Create a new pure Blood game with `plsm`.

```bash
cd games
plsm new my_game
cd my_game
plsm dev --target web
plsm play --target web
```

Build or run the engine examples from the workspace root.

```bash
bun run build
bun run dev --target paddle3d
bun run dev --target tetris-tui
bun run serve
```

## Workspace layout

The repository is organized into `engine/`, `games/`, `apps/`, and `docs/`.

- `engine/packages/` contains library crates for math (`plasma.math`), ECS core (`plasma.entity`, `plasma.storage`, `plasma.command`, `plasma.event`, `plasma.schedule`, `plasma.simulation`), platform input (`plasma.input`, `plasma.platform.web`), RHI data layouts (`plasma.rhi`, `plasma.rhi.webgpu`, `plasma.rhi.canvas2d`), 2D and 3D renderers (`plasma.render_2d`, `plasma.render_3d`), and the terminal target (`plasma.render.tui`).
- `engine/examples/` contains shared pure game cores (`engine/examples/tetris_core`), runnable WebGPU, Canvas 2D, and TUI examples, and the local HTTP dev server (`engine/examples/web_server`).
- `games/` contains standalone games built on Plasma, starting with `games/runner_3d`.
- `apps/` contains the `plsm` CLI (`apps/cli`), the static Astro documentation site (`apps/website`), and the MCP server placeholder (`apps/mcp`).
- `docs/cookbook/` contains test-verified Blood usage guides for core Plasma primitives.

See [AGENTS.md](AGENTS.md) for the dependency DAG and package capability boundaries.

## Acknowledgements

Plasma builds on ideas and tooling from several projects.

- [Blood](https://github.com/anomalyco/blood) provides the programming language, compiler, typed effect system, and standard library.
- [Effect](https://github.com/Effect-TS/effect) powers the TypeScript workspace CLI in `scripts/cli.ts` and informs Plasma's explicit capability boundaries.
- [Ritmo](https://github.com/typeonce-dev/ritmo), formerly `bevy-ts`, inspired Plasma's strongly typed, agent-friendly ECS design.
- [Bevy](https://github.com/bevyengine/bevy) is a reference for ECS scheduling and browser WebGPU target integration.
- [Fletch](https://github.com/jonathanperis/fletch) is a reference for multi-target 2D and 3D renderers in Blood, pure software rasterization, and zero-FFI core boundaries.
- [Shipyard](https://github.com/leudz/shipyard) is a reference for sparse-set storage, generational entity IDs, and explicit column views.
- [Flecs](https://github.com/SanderMertens/flecs) is a reference for explicit pipeline phases, deterministic command queues, and ID encoding.
- [EnTT](https://github.com/skypjack/entt) is a reference for owning-group sparse-set sorting.
