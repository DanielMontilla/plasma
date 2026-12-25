<!-- montflow setup -->
## Montflow

Use `mf` for all Montflow artifact operations. Discover with `mf <domain> list` and read with `mf <domain> show <name>`.
<!-- /montflow setup -->

## Blood Rules (`anomalyco/blood`)

- **Ground truth only:** Never rely on pretraining memory for Blood syntax, stdlib, or compiler behavior. This is `anomalyco/blood` (blood-lang.org), NOT `jkindrix/blood` — never write `perform`/`resume`, Rust `::` paths, `'a` lifetimes, or `unsafe`.
- **No type-erasure:** Use statically typed concrete columns (`Vec<T>` / `SparseSet<T>`) and explicit struct fields — no untyped byte buffers (`*mut u8`, `Vec<u8>` casting).
- **Explicit & flat:** Prefer verbose, flat signatures (`mut`/`move`, `needs { ... }`, `fails { ... }`, explicit column args) over hidden state or clever abstractions.
- **Verify with the compiler:** Run `blood test` in the inner loop and `blood check` + `blood lint` before finishing. Never assume a stdlib API exists without checking the index below or `blood map --sig`.

## Task-to-Artifact Index

| Task | Where to look |
|---|---|
| Write/edit `.blood` code, stdlib sigs, CLI | `.agents/skills/blood/SKILL.md` |
| Language syntax, closures, types, traits | `.agents/skills/blood/references/language.md` |
| Error handling (`fails`, `catch`, diagnostics) | `.agents/skills/blood/references/errors.md` |
| Common pitfalls & compiler traps | `.agents/skills/blood/references/traps.md` |
| Topic deep-dives (ownership, effects, concurrency, packages, testing, perf) | `blood guide <topic>` or `.agents/@montflow/references/blood/source/docs/guide/` |
| Full Blood reference (`std.Tape`, `pkg/verify`) | `.agents/@montflow/references/blood/REFERENCE.md` |
| Sparse-set storage, generational `EntityId`, explicit column views | `.agents/@montflow/references/shipyard/REFERENCE.md` |
| Pipeline phases, deterministic command queues, ID/pair encoding | `.agents/@montflow/references/flecs/REFERENCE.md` |
| Owning-group sparse-set sorting | `.agents/@montflow/references/entt/REFERENCE.md` |

## Workspace Architecture

The root [workspace.blood](workspace.blood) declares five segregated library packages under `packages/*`, each with `caps: []` (pure Blood, no ambient host capabilities), plus runnable example binaries under `examples/*`.

| Path | Namespace | Responsibility | Allowed Internal Dependencies |
|---|---|---|---|
| `packages/entity` | `ecs.entity` | Generational `EntityId`, `EntityError`, and free-list `EntityAllocator` | None |
| `packages/storage` | `ecs.storage` | Typed sparse-set component columns | `ecs.entity` |
| `packages/command` | `ecs.command` | Deterministic deferred command queues | `ecs.entity` |
| `packages/schedule` | `ecs.schedule` | Explicit pipeline phases and deterministic system scheduling | `ecs.entity`, `ecs.command` |
| `packages/sim` | `ecs.sim` | Top-level simulation harness composing all ECS layers | `ecs.entity`, `ecs.storage`, `ecs.command`, `ecs.schedule` |
| `examples/*` | `examples.*` | Runnable example binaries exercising the ECS with explicit host capabilities (e.g., `caps: [.Stdio]`) | `ecs.entity`, `ecs.storage`, `ecs.command`, `ecs.schedule` (and `ecs.sim` if needed) |

### Allowed Dependency DAG

```text
ecs.entity
├── ecs.storage ──────────────────────┐
├── ecs.command ──┬── ecs.schedule ───┼──▶ ecs.sim / examples/*
└─────────────────┴───────────────────┘
```

- Edges are strictly acyclic and enforced in each package's `package.blood` `deps` list.
- Core library packages under `packages/*` remain pure (`caps: []`). Runnable binaries under `examples/*` declare only the explicit host capabilities they require (such as `caps: [.Stdio]`), while keeping simulation systems pure (`needs {}`).
- Test-only verification dependencies (such as `verify` from `.Blood`) belong strictly in `test_deps`, never in `deps`.
