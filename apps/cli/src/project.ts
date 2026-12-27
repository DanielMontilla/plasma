import * as fs from "node:fs"
import * as path from "node:path"
import { Effect } from "effect"
import { CliError } from "effect/cli"
import type { GameProject } from "./model.ts"

const PACKAGE_NAME_PATTERN = /^\s*name\s*:\s*"([^"]+)"/m

export const userError = (message: string): CliError.UserError =>
  new CliError.UserError({ cause: new Error(message) })

export const findWorkspaceRoot = (startDir: string): string | undefined => {
  let current = path.resolve(startDir)
  while (true) {
    if (fs.existsSync(path.join(current, "workspace.blood"))) {
      return current
    }
    const parent = path.dirname(current)
    if (parent === current) {
      return undefined
    }
    current = parent
  }
}

export const parsePackageName = (
  packageBloodSource: string,
): string | undefined => {
  const match = PACKAGE_NAME_PATTERN.exec(packageBloodSource)
  const raw = match?.[1]?.trim()
  if (raw === undefined || raw.length === 0) {
    return undefined
  }
  return raw
}

export const discoverGameProject = (
  cwd: string,
): Effect.Effect<GameProject, CliError.UserError> =>
  Effect.gen(function* () {
    const dir = path.resolve(cwd)
    const packageFile = path.join(dir, "package.blood")
    if (!fs.existsSync(packageFile)) {
      return yield* Effect.fail(
        userError(
          `No package.blood found in ${dir}. Run \`plsm\` from inside a game directory (e.g. \`games/<name>\`) or run \`plsm new <name>\` to scaffold one.`,
        ),
      )
    }

    const packageSource = yield* Effect.try({
      try: () => fs.readFileSync(packageFile, "utf8"),
      catch: (cause) =>
        userError(
          `Failed to read ${packageFile}: ${cause instanceof Error ? cause.message : String(cause)}`,
        ),
    })

    const packageName = parsePackageName(packageSource)
    if (packageName === undefined) {
      return yield* Effect.fail(
        userError(
          `Could not parse \`name: "..."\` from ${packageFile}.`,
        ),
      )
    }

    const workspaceRoot = findWorkspaceRoot(dir)
    if (workspaceRoot === undefined) {
      return yield* Effect.fail(
        userError(
          `Could not find workspace.blood in ${dir} or any parent directory.`,
        ),
      )
    }

    const relativeDir = path
      .relative(workspaceRoot, dir)
      .split(path.sep)
      .join("/")
    if (
      relativeDir.length === 0 ||
      relativeDir === "." ||
      relativeDir.startsWith("..")
    ) {
      return yield* Effect.fail(
        userError(
          `Game directory ${dir} must be a subdirectory inside workspace root ${workspaceRoot}.`,
        ),
      )
    }

    const segments = packageName.split(".")
    const slug = segments[segments.length - 1]
    if (slug === undefined || slug.length === 0) {
      return yield* Effect.fail(
        userError(
          `Invalid package name "${packageName}" in ${packageFile}.`,
        ),
      )
    }

    return {
      dir,
      relativeDir,
      workspaceRoot,
      packageName,
      slug,
      wasmFilename: `${slug}.wasm`,
      webDir: path.join(dir, "web"),
    } satisfies GameProject
  })
