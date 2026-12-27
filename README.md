# Plasma

Game engine for Blood.

## Acknowledgements

Plasma builds on ideas and tooling from several projects.

- [Blood](https://github.com/anomalyco/blood) provides the programming language, compiler, typed effect system, and standard library.
- [Effect](https://github.com/Effect-TS/effect) inspired Plasma's explicit capability boundaries and powers the CLI tooling.
- [Ritmo](https://github.com/typeonce-dev/ritmo), formerly `bevy-ts`, inspired Plasma's strongly typed, agent-friendly ECS design.
- [Bevy](https://github.com/bevyengine/bevy) is a reference for ECS scheduling and browser WebGPU target integration.
- [Fletch](https://github.com/jonathanperis/fletch) is a reference for multi-target 2D and 3D renderers in Blood, pure software rasterization, and zero-FFI core boundaries.
- [Shipyard](https://github.com/leudz/shipyard) is a reference for sparse-set storage, generational entity IDs, and explicit column views.
- [Flecs](https://github.com/SanderMertens/flecs) is a reference for explicit pipeline phases, deterministic command queues, and ID encoding.
- [EnTT](https://github.com/skypjack/entt) is a reference for owning-group sparse-set sorting.

## License

Plasma is licensed under the PolyForm Noncommercial License 1.0.0 (`PolyForm-Noncommercial-1.0.0`). See [LICENSE](LICENSE) for the full terms.

Commercial use requires a separate written license. See [COMMERCIAL.md](COMMERCIAL.md) for details.

Third-party notices for code ported from Fletch appear in [NOTICE](NOTICE).
