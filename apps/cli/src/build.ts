import * as fs from "node:fs"
import * as path from "node:path"
import { Effect } from "effect"
import type { CliError } from "effect/cli"
import type { BuildResult, BuildSpec } from "./model.ts"
import { userError } from "./project.ts"

const copyDirectoryRecursive = (params: {
  readonly srcDir: string
  readonly destDir: string
  readonly baseSrcDir?: string
}): ReadonlyArray<string> => {
  const baseSrcDir = params.baseSrcDir ?? params.srcDir
  if (!fs.existsSync(params.srcDir)) {
    return []
  }

  fs.mkdirSync(params.destDir, { recursive: true })
  const entries = fs.readdirSync(params.srcDir, { withFileTypes: true })
  const copied: Array<string> = []

  for (const entry of entries) {
    const srcPath = path.join(params.srcDir, entry.name)
    const destPath = path.join(params.destDir, entry.name)
    if (entry.isDirectory()) {
      copied.push(
        ...copyDirectoryRecursive({
          srcDir: srcPath,
          destDir: destPath,
          baseSrcDir,
        }),
      )
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath)
      copied.push(
        path.relative(baseSrcDir, srcPath).split(path.sep).join("/"),
      )
    }
  }

  copied.sort()
  return copied
}

export const buildGame = (
  spec: BuildSpec,
): Effect.Effect<BuildResult, CliError.UserError> =>
  Effect.gen(function* () {
    switch (spec.target) {
      case "web": {
        const startedAt = performance.now()
        const resolvedOutDir = path.resolve(spec.outDir)

        const copiedAssets = yield* Effect.try({
          try: () => {
            fs.mkdirSync(resolvedOutDir, { recursive: true })
            return copyDirectoryRecursive({
              srcDir: spec.project.webDir,
              destDir: resolvedOutDir,
            })
          },
          catch: (cause) =>
            userError(
              `Failed to prepare output directory ${resolvedOutDir}: ${cause instanceof Error ? cause.message : String(cause)}`,
            ),
        })

        const wasmPath = path.join(resolvedOutDir, spec.project.wasmFilename)
        const args: Array<string> = [
          "build",
          spec.project.relativeDir,
          "--target",
          "wasm32-unknown-unknown",
          "--emit",
          "cdylib",
        ]
        if (spec.mode === "release") {
          args.push("--release")
        }
        args.push("-o", wasmPath)

        const exitCode = yield* Effect.tryPromise({
          try: async () => {
            const proc = Bun.spawn(["blood", ...args], {
              cwd: spec.project.workspaceRoot,
              stdin: "inherit",
              stdout: "inherit",
              stderr: "inherit",
              env: { ...process.env, NIX_HARDENING_ENABLE: "" },
            })
            return await proc.exited
          },
          catch: (cause) =>
            userError(
              `Failed to spawn blood build: ${cause instanceof Error ? cause.message : String(cause)}`,
            ),
        })

        if (exitCode !== 0) {
          return yield* Effect.fail(
            userError(
              `\`blood ${args.join(" ")}\` exited with code ${exitCode}.`,
            ),
          )
        }

        const durationMs = Math.max(0, Math.round(performance.now() - startedAt))
        return {
          outDir: resolvedOutDir,
          wasmPath,
          copiedAssets,
          durationMs,
        } satisfies BuildResult
      }
      default: {
        const _exhaustive: never = spec.target
        return _exhaustive
      }
    }
  })
