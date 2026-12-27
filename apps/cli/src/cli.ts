import * as path from "node:path"
import {
  Cause,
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
import { Argument, CliError, Command, Flag } from "effect/cli"
import { ChildProcessSpawner } from "effect/process"
import { buildGame } from "./build.ts"
import {
  emitCliEvent,
  isValidGameName,
  TARGET_KINDS,
  type BuildMode,
  type TargetKind,
} from "./model.ts"
import { discoverGameProject, userError } from "./project.ts"
import { startStaticServer, watchGameProject } from "./server.ts"
import { scaffoldGame } from "./templates.ts"

const validatePort = (port: number): Effect.Effect<number, CliError.UserError> => {
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return Effect.fail(
      userError(`Port must be an integer between 1 and 65535 (got ${port}).`),
    )
  }
  return Effect.succeed(port)
}

const waitForShutdownSignal = (): Effect.Effect<void> =>
  Effect.callback<void>((resume) => {
    const onSignal = () => {
      process.off("SIGINT", onSignal)
      process.off("SIGTERM", onSignal)
      resume(Effect.void)
    }
    process.on("SIGINT", onSignal)
    process.on("SIGTERM", onSignal)
    return Effect.sync(() => {
      process.off("SIGINT", onSignal)
      process.off("SIGTERM", onSignal)
    })
  })

const DEFAULT_TARGET: TargetKind = "web"

const targetFlag = Flag.Literals("target", TARGET_KINDS).pipe(
  Flag.withAlias("t"),
  Flag.withDefault(DEFAULT_TARGET),
  Flag.withDescription("Build target (default: web)"),
)

const portFlag = Flag.Int("port").pipe(
  Flag.withAlias("p"),
  Flag.withDefault(8080),
  Flag.withDescription("Local HTTP server port (default: 8080)"),
)

const newCommand = Command.make(
  "new",
  {
    name: Argument.String("name").pipe(
      Argument.withDescription(
        "Game name (lowercase letters, digits, underscores; must start with a letter)",
      ),
    ),
  },
  ({ name }) =>
    Effect.gen(function* () {
      if (!isValidGameName(name)) {
        return yield* Effect.fail(
          userError(
            `Invalid game name "${name}". Use lowercase letters, digits, and underscores starting with a letter (/^[a-z][a-z0-9_]*$/).`,
          ),
        )
      }
      const targetDir = path.resolve(process.cwd(), name)
      const files = yield* scaffoldGame({ targetDir, name })
      emitCliEvent({
        kind: "scaffold_created",
        gameName: name,
        dir: targetDir,
        files,
      })
      emitCliEvent({
        kind: "info",
        message: `Next steps: cd ${name} && plsm dev`,
      })
    }),
).pipe(
  Command.withDescription("Scaffold a new standalone Plasma game"),
  Command.withExamples([
    { command: "plsm new my_game", description: "Create a new game in ./my_game" },
  ]),
)

const buildCommand = Command.make(
  "build",
  {
    target: targetFlag,
    release: Flag.Boolean("release").pipe(
      Flag.withAlias("r"),
      Flag.withDefault(false),
      Flag.withDescription("Build with release optimizations"),
    ),
    out: Flag.String("out").pipe(
      Flag.withAlias("o"),
      Flag.withDefault("build"),
      Flag.withDescription("Output directory relative to the game directory (default: build)"),
    ),
  },
  ({ target, release, out }) =>
    Effect.gen(function* () {
      const project = yield* discoverGameProject(process.cwd())
      const mode: BuildMode = release ? "release" : "dev"
      const outDir = path.resolve(project.dir, out)

      emitCliEvent({
        kind: "build_start",
        packageName: project.packageName,
        target,
        mode,
      })
      const result = yield* buildGame({ project, target, mode, outDir })
      emitCliEvent({
        kind: "build_success",
        outDir: result.outDir,
        wasmPath: result.wasmPath,
        copiedAssets: result.copiedAssets,
        durationMs: result.durationMs,
      })
    }),
).pipe(
  Command.withDescription("Build the current game into a self-contained artifact"),
  Command.withExamples([
    { command: "plsm build", description: "Build web target into ./build" },
    {
      command: "plsm build --target web --release -o dist",
      description: "Build release web artifact into ./dist",
    },
  ]),
)

const devCommand = Command.make(
  "dev",
  {
    target: targetFlag,
    port: portFlag,
  },
  ({ target, port }) =>
    Effect.gen(function* () {
      const validPort = yield* validatePort(port)
      const project = yield* discoverGameProject(process.cwd())
      const outDir = path.join(project.dir, ".plasma", "build", target)

      emitCliEvent({
        kind: "build_start",
        packageName: project.packageName,
        target,
        mode: "dev",
      })
      const initial = yield* buildGame({
        project,
        target,
        mode: "dev",
        outDir,
      })
      emitCliEvent({
        kind: "build_success",
        outDir: initial.outDir,
        wasmPath: initial.wasmPath,
        copiedAssets: initial.copiedAssets,
        durationMs: initial.durationMs,
      })

      const serverHandle = startStaticServer({
        rootDir: outDir,
        port: validPort,
        cacheControl: "no-store",
      })
      emitCliEvent({
        kind: "server_ready",
        url: serverHandle.url,
        mode: "dev",
      })

      let building = false
      let pendingChange: string | undefined

      const triggerRebuild = (changedPath: string): void => {
        if (building) {
          pendingChange = changedPath
          return
        }
        building = true
        emitCliEvent({ kind: "watch_change", changedPath })
        void Effect.runPromiseExit(
          buildGame({ project, target, mode: "dev", outDir }),
        ).then((exit) => {
          if (Exit.isSuccess(exit)) {
            emitCliEvent({
              kind: "build_success",
              outDir: exit.value.outDir,
              wasmPath: exit.value.wasmPath,
              copiedAssets: exit.value.copiedAssets,
              durationMs: exit.value.durationMs,
            })
          } else {
            const failure = Cause.findErrorOption(exit.cause)
            const message = Option.isSome(failure)
              ? failure.value.message
              : Cause.pretty(exit.cause)
            emitCliEvent({ kind: "build_error", message })
          }
          building = false
          if (pendingChange !== undefined) {
            const next = pendingChange
            pendingChange = undefined
            triggerRebuild(next)
          }
        })
      }

      const watcher = watchGameProject({
        project,
        onChange: triggerRebuild,
      })

      yield* waitForShutdownSignal().pipe(
        Effect.ensuring(
          Effect.sync(() => {
            watcher.close()
            serverHandle.stop()
          }),
        ),
      )
    }),
).pipe(
  Command.withDescription("Build, watch, and serve the current game in dev mode"),
  Command.withExamples([
    { command: "plsm dev", description: "Watch and serve on http://127.0.0.1:8080/" },
    { command: "plsm dev --port 3000", description: "Watch and serve on port 3000" },
  ]),
)

const playCommand = Command.make(
  "play",
  {
    target: targetFlag,
    port: portFlag,
  },
  ({ target, port }) =>
    Effect.gen(function* () {
      const validPort = yield* validatePort(port)
      const project = yield* discoverGameProject(process.cwd())
      const outDir = path.join(project.dir, ".plasma", "build", target)

      emitCliEvent({
        kind: "build_start",
        packageName: project.packageName,
        target,
        mode: "release",
      })
      const result = yield* buildGame({
        project,
        target,
        mode: "release",
        outDir,
      })
      emitCliEvent({
        kind: "build_success",
        outDir: result.outDir,
        wasmPath: result.wasmPath,
        copiedAssets: result.copiedAssets,
        durationMs: result.durationMs,
      })

      const serverHandle = startStaticServer({
        rootDir: outDir,
        port: validPort,
        cacheControl: "no-cache",
      })
      emitCliEvent({
        kind: "server_ready",
        url: serverHandle.url,
        mode: "play",
      })

      yield* waitForShutdownSignal().pipe(
        Effect.ensuring(
          Effect.sync(() => {
            serverHandle.stop()
          }),
        ),
      )
    }),
).pipe(
  Command.withDescription("Build once in release mode and serve cleanly without watchers"),
  Command.withExamples([
    { command: "plsm play", description: "Build and play on http://127.0.0.1:8080/" },
    { command: "plsm play --port 3000", description: "Build and play on port 3000" },
  ]),
)

export const plsmCli = Command.make("plsm").pipe(
  Command.withDescription("Plasma game developer CLI"),
  Command.withSubcommands([newCommand, buildCommand, devCommand, playCommand]),
)

const makeBunCliLayer = (argv: ReadonlyArray<string>) =>
  Layer.mergeAll(
    FileSystem.layerNoop({}),
    Path.layer,
    Layer.succeed(
      Stdio.Stdio,
      Stdio.make({
        args: Effect.sync(() => [...argv]),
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

export const runPlsmCli = async (
  argv: ReadonlyArray<string> = Bun.argv.slice(2),
): Promise<number> => {
  const program = Command.run(plsmCli, { version: "0.1.0" })
  const exit = await Effect.runPromiseExit(
    program.pipe(Effect.provide(makeBunCliLayer(argv))),
  )
  if (Exit.isFailure(exit)) {
    const failure = Cause.findErrorOption(exit.cause)
    if (Option.isNone(failure) || !CliError.isCliError(failure.value)) {
      process.stderr.write(`${Cause.pretty(exit.cause)}\n`)
    }
    return 1
  }
  return 0
}
