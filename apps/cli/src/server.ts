import * as fs from "node:fs"
import * as path from "node:path"
import type { GameProject } from "./model.ts"

const MIME_TYPES: ReadonlyMap<string, string> = new Map([
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".wasm", "application/wasm"],
  [".json", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".png", "image/png"],
  [".wgsl", "text/plain; charset=utf-8"],
])

export const mimeTypeFor = (pathname: string): string => {
  const ext = path.extname(pathname).toLowerCase()
  return MIME_TYPES.get(ext) ?? "application/octet-stream"
}

export const resolveSafeFilePath = (params: {
  readonly rootDir: string
  readonly requestPathname: string
}): string | undefined => {
  let decoded: string
  try {
    decoded = decodeURIComponent(params.requestPathname)
  } catch {
    return undefined
  }

  if (decoded.includes("\0")) {
    return undefined
  }

  const normalizedRel = decoded.endsWith("/")
    ? `${decoded}index.html`
    : decoded
  const stripped = normalizedRel.replace(/^\/+/, "")
  const resolvedRoot = path.resolve(params.rootDir)
  const candidate = path.resolve(resolvedRoot, stripped)

  if (
    candidate !== resolvedRoot &&
    !candidate.startsWith(`${resolvedRoot}${path.sep}`)
  ) {
    return undefined
  }

  return candidate
}

export type StaticServerHandle = {
  readonly server: ReturnType<typeof Bun.serve>
  readonly url: string
  readonly port: number
  readonly stop: () => void
}

export const startStaticServer = (params: {
  readonly rootDir: string
  readonly port: number
  readonly cacheControl?: string
}): StaticServerHandle => {
  const resolvedRoot = path.resolve(params.rootDir)
  const cacheControl = params.cacheControl ?? "no-store"

  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: params.port,
    fetch(request) {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response("Method Not Allowed", { status: 405 })
      }

      const url = new URL(request.url)
      const filePath = resolveSafeFilePath({
        rootDir: resolvedRoot,
        requestPathname: url.pathname,
      })

      if (filePath === undefined) {
        return new Response("Forbidden", { status: 403 })
      }

      let targetPath = filePath
      if (fs.existsSync(targetPath) && fs.statSync(targetPath).isDirectory()) {
        targetPath = path.join(targetPath, "index.html")
      }

      if (!fs.existsSync(targetPath) || !fs.statSync(targetPath).isFile()) {
        return new Response("Not Found", { status: 404 })
      }

      const file = Bun.file(targetPath)
      const headers = new Headers({
        "Content-Type": mimeTypeFor(targetPath),
        "Cache-Control": cacheControl,
      })

      if (request.method === "HEAD") {
        return new Response(null, { status: 200, headers })
      }

      return new Response(file, { status: 200, headers })
    },
  })

  const boundPort = server.port ?? params.port
  return {
    server,
    port: boundPort,
    url: `http://127.0.0.1:${boundPort}/`,
    stop: () => {
      server.stop(true)
    },
  }
}

export type WatchHandle = {
  readonly close: () => void
}

const isIgnoredPath = (relPath: string): boolean => {
  const normalized = relPath.split(path.sep).join("/")
  return (
    normalized.startsWith(".plasma/") ||
    normalized === ".plasma" ||
    normalized.startsWith("build/") ||
    normalized === "build"
  )
}

export const watchGameProject = (params: {
  readonly project: GameProject
  readonly debounceMs?: number
  readonly onChange: (changedPath: string) => void
}): WatchHandle => {
  const debounceMs = params.debounceMs ?? 150
  const watchers: Array<fs.FSWatcher> = []
  let timer: ReturnType<typeof setTimeout> | undefined
  let lastChanged = ""

  const schedule = (changedPath: string): void => {
    lastChanged = changedPath
    if (timer !== undefined) {
      clearTimeout(timer)
    }
    timer = setTimeout(() => {
      timer = undefined
      params.onChange(lastChanged)
    }, debounceMs)
  }

  const rootWatcher = fs.watch(
    params.project.dir,
    { recursive: true },
    (_eventType, filename) => {
      if (typeof filename !== "string" || filename.length === 0) {
        return
      }
      if (isIgnoredPath(filename)) {
        return
      }
      if (filename.endsWith(".blood")) {
        schedule(filename)
      }
    },
  )
  watchers.push(rootWatcher)

  if (
    fs.existsSync(params.project.webDir) &&
    fs.statSync(params.project.webDir).isDirectory()
  ) {
    const webWatcher = fs.watch(
      params.project.webDir,
      { recursive: true },
      (_eventType, filename) => {
        if (typeof filename !== "string" || filename.length === 0) {
          return
        }
        schedule(path.join("web", filename))
      },
    )
    watchers.push(webWatcher)
  }

  return {
    close: () => {
      if (timer !== undefined) {
        clearTimeout(timer)
        timer = undefined
      }
      for (const watcher of watchers) {
        watcher.close()
      }
    },
  }
}
