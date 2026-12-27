export const TARGET_KINDS = ["web"] as const

export type TargetKind = (typeof TARGET_KINDS)[number]

export type BuildMode = "dev" | "release"

export type GameName = string & { readonly __brand: "GameName" }

const GAME_NAME_PATTERN = /^[a-z][a-z0-9_]*$/

export const isValidGameName = (input: string): input is GameName =>
  GAME_NAME_PATTERN.test(input)

export type GameProject = {
  readonly dir: string
  readonly relativeDir: string
  readonly workspaceRoot: string
  readonly packageName: string
  readonly slug: string
  readonly wasmFilename: string
  readonly webDir: string
}

export type BuildSpec = {
  readonly project: GameProject
  readonly target: TargetKind
  readonly mode: BuildMode
  readonly outDir: string
}

export type BuildResult = {
  readonly outDir: string
  readonly wasmPath: string
  readonly copiedAssets: ReadonlyArray<string>
  readonly durationMs: number
}

export type CliEvent =
  | {
      readonly kind: "info"
      readonly message: string
    }
  | {
      readonly kind: "build_start"
      readonly packageName: string
      readonly target: TargetKind
      readonly mode: BuildMode
    }
  | {
      readonly kind: "build_success"
      readonly outDir: string
      readonly wasmPath: string
      readonly copiedAssets: ReadonlyArray<string>
      readonly durationMs: number
    }
  | {
      readonly kind: "build_error"
      readonly message: string
    }
  | {
      readonly kind: "server_ready"
      readonly url: string
      readonly mode: "dev" | "play"
    }
  | {
      readonly kind: "watch_change"
      readonly changedPath: string
    }
  | {
      readonly kind: "scaffold_created"
      readonly gameName: GameName
      readonly dir: string
      readonly files: ReadonlyArray<string>
    }

export const formatCliEvent = (event: CliEvent): string => {
  switch (event.kind) {
    case "info":
      return `[plsm] ${event.message}`
    case "build_start":
      return `[plsm] Building ${event.packageName} (target=${event.target}, mode=${event.mode})...`
    case "build_success":
      return `[plsm] Built ${event.wasmPath} (+${event.copiedAssets.length} asset(s)) in ${event.durationMs}ms`
    case "build_error":
      return `[plsm] Build failed: ${event.message}`
    case "server_ready":
      return `[plsm] ${event.mode === "dev" ? "Dev server" : "Play server"} listening at ${event.url}`
    case "watch_change":
      return `[plsm] Change detected (${event.changedPath}); rebuilding...`
    case "scaffold_created":
      return `[plsm] Created game "${event.gameName}" in ${event.dir} (${event.files.length} files)`
    default: {
      const _exhaustive: never = event
      return _exhaustive
    }
  }
}

export const emitCliEvent = (event: CliEvent): void => {
  const line = `${formatCliEvent(event)}\n`
  if (event.kind === "build_error") {
    process.stderr.write(line)
  } else {
    process.stdout.write(line)
  }
}
