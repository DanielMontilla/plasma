import * as path from "node:path"
import {
  Cause,
  Console,
  Effect,
  Exit,
  FileSystem,
  Layer,
  Option,
  Path,
  Sink,
  Stdio,
  Stream,
  Terminal,
} from "effect"
import { CliError, Command, Flag } from "effect/cli"
import { ChildProcessSpawner } from "effect/process"

const WEB_TARGET_NAMES = [
  "paddle3d",
  "dino",
  "render2d",
  "lines",
  "custom-shader",
  "pong",
  "tetris-web",
  "pbr",
] as const

const NATIVE_TARGET_NAMES = ["tetris-tui"] as const

type WebTargetName = (typeof WEB_TARGET_NAMES)[number]
type NativeTargetName = (typeof NATIVE_TARGET_NAMES)[number]
type TargetName = WebTargetName | NativeTargetName

type WebTarget =
  | {
      readonly kind: "web"
      readonly name: WebTargetName
      readonly packageDir: string
      readonly wasmOutput: string
    }
  | {
      readonly kind: "canonical"
      readonly name: WebTargetName
      readonly packageDir: string
      readonly outDir: string
    }

type NativeTarget = {
  readonly kind: "native"
  readonly name: NativeTargetName
  readonly packageDir: string
}

type TargetSpec = WebTarget | NativeTarget

const TARGETS = {
  paddle3d: {
    kind: "web",
    name: "paddle3d",
    packageDir: "engine/examples/paddle_3d_webgpu",
    wasmOutput: "engine/examples/paddle_3d_webgpu/web/paddle_3d_webgpu.wasm",
  },
  dino: {
    kind: "web",
    name: "dino",
    packageDir: "engine/examples/dino_run_webgpu",
    wasmOutput: "engine/examples/dino_run_webgpu/web/dino_run_webgpu.wasm",
  },
  render2d: {
    kind: "web",
    name: "render2d",
    packageDir: "engine/examples/render_2d_web",
    wasmOutput: "engine/examples/render_2d_web/web/render_2d_web.wasm",
  },
  lines: {
    kind: "web",
    name: "lines",
    packageDir: "engine/examples/lines_showcase",
    wasmOutput: "engine/examples/lines_showcase/web/lines_showcase.wasm",
  },
  "custom-shader": {
    kind: "web",
    name: "custom-shader",
    packageDir: "engine/examples/custom_shader_web",
    wasmOutput: "engine/examples/custom_shader_web/web/custom_shader_web.wasm",
  },
  pong: {
    kind: "web",
    name: "pong",
    packageDir: "engine/examples/pong_web",
    wasmOutput: "engine/examples/pong_web/web/pong_web.wasm",
  },
  "tetris-web": {
    kind: "web",
    name: "tetris-web",
    packageDir: "engine/examples/tetris_web",
    wasmOutput: "engine/examples/tetris_web/web/tetris_web.wasm",
  },
  "tetris-tui": {
    kind: "native",
    name: "tetris-tui",
    packageDir: "engine/examples/tetris_tui",
  },
  pbr: {
    kind: "canonical",
    name: "pbr",
    packageDir: "engine/examples/pbr_showcase",
    outDir: "engine/examples/pbr_showcase/web",
  },
} satisfies Record<TargetName, TargetSpec>

const ALL_TARGET_NAMES = [...WEB_TARGET_NAMES, ...NATIVE_TARGET_NAMES] as const
const BUILD_TARGET_CHOICES = ["web", "all", ...ALL_TARGET_NAMES] as const
const DEV_TARGET_CHOICES = ["web", ...ALL_TARGET_NAMES] as const

type BuildTargetChoice = (typeof BUILD_TARGET_CHOICES)[number]
type DevTargetChoice = (typeof DEV_TARGET_CHOICES)[number]

type DevPlan =
  | { readonly kind: "web"; readonly targets: ReadonlyArray<WebTarget> }
  | { readonly kind: "native"; readonly target: NativeTarget }

const userError = (message: string) =>
  new CliError.UserError({ cause: new Error(message) })

const dedupeTargets = (
  names: ReadonlyArray<TargetName>,
): ReadonlyArray<TargetSpec> => {
  const seen = new Set<TargetName>()
  const result: Array<TargetSpec> = []
  for (const name of names) {
    if (!seen.has(name)) {
      seen.add(name)
      result.push(TARGETS[name])
    }
  }
  return result
}

const resolveBuildTargets = (
  requested: ReadonlyArray<BuildTargetChoice>,
): ReadonlyArray<TargetSpec> => {
  const choices: ReadonlyArray<BuildTargetChoice> =
    requested.length === 0 ? ["web"] : requested
  const expanded: Array<TargetName> = []
  for (const choice of choices) {
    if (choice === "web") {
      expanded.push(...WEB_TARGET_NAMES)
    } else if (choice === "all") {
      expanded.push(...ALL_TARGET_NAMES)
    } else {
      expanded.push(choice)
    }
  }
  return dedupeTargets(expanded)
}

const resolveDevPlan = (
  requested: ReadonlyArray<DevTargetChoice>,
): Effect.Effect<DevPlan, CliError.UserError> => {
  const choices: ReadonlyArray<DevTargetChoice> =
    requested.length === 0 ? ["web"] : requested
  const expanded: Array<TargetName> = []
  for (const choice of choices) {
    if (choice === "web") {
      expanded.push(...WEB_TARGET_NAMES)
    } else {
      expanded.push(choice)
    }
  }
  const specs = dedupeTargets(expanded)
  const webTargets: Array<WebTarget> = []
  const nativeTargets: Array<NativeTarget> = []
  for (const spec of specs) {
    switch (spec.kind) {
      case "web":
      case "canonical":
        webTargets.push(spec)
        break
      case "native":
        nativeTargets.push(spec)
        break
      default: {
        const _exhaustive: never = spec
        return _exhaustive
      }
    }
  }

  if (nativeTargets.length > 0 && webTargets.length > 0) {
    return Effect.fail(
      userError("Cannot mix native TUI targets with web targets in `dev`."),
    )
  }

  const firstNative = nativeTargets[0]
  if (firstNative !== undefined) {
    return Effect.succeed({ kind: "native", target: firstNative })
  }

  return Effect.succeed({ kind: "web", targets: webTargets })
}

const REPO_ROOT = path.resolve(import.meta.dir, "..")

const runExternal = (params: {
  readonly command: string
  readonly args: ReadonlyArray<string>
  readonly cwd?: string
  readonly env?: Record<string, string | undefined>
}) =>
  Effect.gen(function* () {
    const code = yield* Effect.tryPromise({
      try: async () => {
        const proc = Bun.spawn([params.command, ...params.args], {
          cwd: params.cwd ?? process.cwd(),
          stdin: "inherit",
          stdout: "inherit",
          stderr: "inherit",
          env:
            params.env !== undefined
              ? { ...process.env, ...params.env }
              : process.env,
        })
        return await proc.exited
      },
      catch: (cause) =>
        new CliError.UserError({
          cause:
            cause instanceof Error
              ? cause
              : new Error(`Failed to spawn ${params.command}: ${String(cause)}`),
        }),
    })
    if (code !== 0) {
      return yield* Effect.fail(
        userError(
          `Command failed with exit code ${code}: ${params.command} ${params.args.join(" ")}`,
        ),
      )
    }
  })

const buildTarget = (target: TargetSpec) =>
  Effect.gen(function* () {
    yield* Console.log(`Building ${target.name} (${target.packageDir})...`)
    switch (target.kind) {
      case "web":
        yield* runExternal({
          command: "blood",
          args: [
            "build",
            target.packageDir,
            "--target",
            "wasm32-unknown-unknown",
            "--emit",
            "cdylib",
            "--release",
            "-o",
            target.wasmOutput,
          ],
          env: { NIX_HARDENING_ENABLE: "" },
        })
        return
      case "canonical":
        yield* runExternal({
          command: "bun",
          args: [
            path.join(REPO_ROOT, "apps/cli/src/bin.ts"),
            "build",
            "--target",
            "web",
            "--release",
            "-o",
            path.join(REPO_ROOT, target.outDir),
          ],
          cwd: path.join(REPO_ROOT, target.packageDir),
          env: { ...process.env, NIX_HARDENING_ENABLE: "" },
        })
        return
      case "native":
        yield* runExternal({
          command: "blood",
          args: ["build", target.packageDir],
        })
        return
      default: {
        const _exhaustive: never = target
        return _exhaustive
      }
    }
  })

const serveWeb = (port: Option.Option<number>) =>
  Effect.gen(function* () {
    const args = ["run", "engine/examples/web_server", "--"]
    if (Option.isSome(port)) {
      if (port.value < 1 || port.value > 65535) {
        return yield* Effect.fail(
          userError(`Port must be between 1 and 65535 (got ${port.value}).`),
        )
      }
      args.push(String(port.value))
    }
    yield* runExternal({ command: "blood", args })
  })

const portFlag = Flag.Int("port").pipe(
  Flag.withAlias("p"),
  Flag.optional,
  Flag.withDescription("Port for the local web dev server (default: 8080)"),
)

const buildCommand = Command.make(
  "build",
  {
    target: Flag.Literals("target", BUILD_TARGET_CHOICES).pipe(
      Flag.withAlias("t"),
      Flag.withDescription(
        "Target to build (repeatable; defaults to `web` for all WASM web examples)",
      ),
      Flag.atLeast(0),
    ),
  },
  ({ target }) =>
    Effect.gen(function* () {
      const specs = resolveBuildTargets(target)
      for (const spec of specs) {
        yield* buildTarget(spec)
      }
    }),
).pipe(
  Command.withDescription("Build one or more Plasma example targets"),
  Command.withExamples([
    { command: "bun run build", description: "Build all web (WASM) examples" },
    {
      command: "bun run build --target dino",
      description: "Build only the dino_run_webgpu example",
    },
    {
      command: "bun run build -t dino -t pong",
      description: "Build multiple specific examples",
    },
    {
      command: "bun run build --target all",
      description: "Build all web and native examples",
    },
  ]),
)

const devCommand = Command.make(
  "dev",
  {
    target: Flag.Literals("target", DEV_TARGET_CHOICES).pipe(
      Flag.withAlias("t"),
      Flag.withDescription(
        "Target to run in dev mode (repeatable for web targets; defaults to `web`)",
      ),
      Flag.atLeast(0),
    ),
    port: portFlag,
  },
  ({ target, port }) =>
    Effect.gen(function* () {
      const plan = yield* resolveDevPlan(target)
      switch (plan.kind) {
        case "native":
          if (Option.isSome(port)) {
            return yield* Effect.fail(
              userError(
                `--port cannot be used with native target \`${plan.target.name}\`.`,
              ),
            )
          }
          yield* runExternal({
            command: "blood",
            args: ["run", plan.target.packageDir],
          })
          return
        case "web":
          for (const spec of plan.targets) {
            yield* buildTarget(spec)
          }
          yield* serveWeb(port)
          return
        default: {
          const _exhaustive: never = plan
          return _exhaustive
        }
      }
    }),
).pipe(
  Command.withDescription("Build and run Plasma examples in dev mode"),
  Command.withExamples([
    {
      command: "bun run dev",
      description: "Build all web examples and start the local dev server",
    },
    {
      command: "bun run dev --target paddle3d",
      description: "Build paddle3d and start the local dev server",
    },
    {
      command: "bun run dev --target dino --port 3000",
      description: "Build dino and serve on port 3000",
    },
    {
      command: "bun run dev --target tetris-tui",
      description: "Run the terminal Tetris example",
    },
  ]),
)

const serveCommand = Command.make(
  "serve",
  { port: portFlag },
  ({ port }) => serveWeb(port),
).pipe(
  Command.withDescription(
    "Start the local web example server without rebuilding",
  ),
  Command.withExamples([
    { command: "bun run serve", description: "Serve on default port 8080" },
    { command: "bun run serve --port 3000", description: "Serve on port 3000" },
  ]),
)

const cli = Command.make("plasma").pipe(
  Command.withDescription("Plasma workspace build and dev CLI"),
  Command.withSubcommands([buildCommand, devCommand, serveCommand]),
)

const BunCliLayer = Layer.mergeAll(
  FileSystem.layerNoop({}),
  Path.layer,
  Layer.succeed(
    Stdio.Stdio,
    Stdio.make({
      args: Effect.sync(() => Bun.argv.slice(2)),
      stdinIsTerminal: Effect.sync(() => process.stdin.isTTY === true),
      stdoutIsTerminal: Effect.sync(() => process.stdout.isTTY === true),
      stdin: Stream.empty,
      stdout: () =>
        Sink.forEach((chunk: string | Uint8Array) =>
          Effect.sync(() => {
            process.stdout.write(chunk)
          }),
        ),
      stderr: () =>
        Sink.forEach((chunk: string | Uint8Array) =>
          Effect.sync(() => {
            process.stderr.write(chunk)
          }),
        ),
    }),
  ),
  Layer.succeed(
    Terminal.Terminal,
    Terminal.make({
      columns: Effect.sync(() => process.stdout.columns ?? 80),
      rows: Effect.sync(() => process.stdout.rows ?? 24),
      readInput: Effect.die("Interactive terminal input is not used"),
      readLine: Effect.die("Interactive terminal input is not used"),
      display: (text) =>
        Effect.sync(() => {
          process.stdout.write(text)
        }),
    }),
  ),
  Layer.succeed(
    ChildProcessSpawner.ChildProcessSpawner,
    ChildProcessSpawner.make(() =>
      Effect.die("ChildProcessSpawner is not used"),
    ),
  ),
)

const program = Command.run(cli, { version: "0.1.0" })

const exit = await Effect.runPromiseExit(program.pipe(Effect.provide(BunCliLayer)))
if (Exit.isFailure(exit)) {
  const failure = Cause.findErrorOption(exit.cause)
  if (Option.isNone(failure) || !CliError.isCliError(failure.value)) {
    process.stderr.write(`${Cause.pretty(exit.cause)}\n`)
  }
  process.exit(1)
}
