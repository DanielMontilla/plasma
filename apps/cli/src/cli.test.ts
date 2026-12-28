import { describe, expect, test } from "bun:test"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { Effect, Exit } from "effect"
import { buildGame, generateWebShimPackage } from "./build.ts"
import { runPlsmCli } from "./cli.ts"
import { formatCliEvent, isValidGameName } from "./model.ts"
import {
  discoverGameProject,
  findWorkspaceRoot,
  parsePackageName,
} from "./project.ts"
import {
  mimeTypeFor,
  resolveSafeFilePath,
  startStaticServer,
} from "./server.ts"
import { generateGameTemplate, scaffoldGame } from "./templates.ts"
import * as webRuntime from "../../../engine/packages/targets/web/index.js"

const REPO_ROOT = path.resolve(import.meta.dir, "../../..")
const RUNNER_3D_DIR = path.join(REPO_ROOT, "games", "runner_3d")

const runCommand = async (params: {
  readonly cmd: ReadonlyArray<string>
  readonly cwd: string
}): Promise<{
  readonly exitCode: number
  readonly stdout: string
  readonly stderr: string
}> => {
  const proc = Bun.spawn([...params.cmd], {
    cwd: params.cwd,
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, NIX_HARDENING_ENABLE: "" },
  })
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  return { exitCode, stdout, stderr }
}

describe("model", () => {
  test("isValidGameName accepts lowercase snake_case identifiers", () => {
    expect(isValidGameName("runner_3d")).toBe(true)
    expect(isValidGameName("a")).toBe(true)
    expect(isValidGameName("space_invaders_2")).toBe(true)
  })

  test("isValidGameName rejects invalid identifiers", () => {
    expect(isValidGameName("")).toBe(false)
    expect(isValidGameName("3d_runner")).toBe(false)
    expect(isValidGameName("_leading")).toBe(false)
    expect(isValidGameName("MyGame")).toBe(false)
    expect(isValidGameName("my-game")).toBe(false)
    expect(isValidGameName("my game")).toBe(false)
    expect(isValidGameName("../escape")).toBe(false)
  })

  test("formatCliEvent formats all event kinds", () => {
    expect(formatCliEvent({ kind: "info", message: "hello" })).toBe(
      "[plsm] hello",
    )
    expect(
      formatCliEvent({
        kind: "build_start",
        packageName: "games.runner_3d",
        target: "web",
        mode: "release",
      }),
    ).toContain("games.runner_3d")
    expect(
      formatCliEvent({
        kind: "server_ready",
        url: "http://127.0.0.1:8080/",
        mode: "dev",
      }),
    ).toContain("Dev server")
    expect(
      formatCliEvent({
        kind: "server_ready",
        url: "http://127.0.0.1:8080/",
        mode: "play",
      }),
    ).toContain("Play server")
  })
})

describe("project discovery", () => {
  test("parsePackageName extracts package name from package.blood", () => {
    const src = `/// doc comment
Package {
    name: "games.runner_3d"
    caps: []
}`
    expect(parsePackageName(src)).toBe("games.runner_3d")
    expect(parsePackageName("Package { caps: [] }")).toBeUndefined()
  })

  test("findWorkspaceRoot walks up to workspace.blood", () => {
    expect(findWorkspaceRoot(RUNNER_3D_DIR)).toBe(REPO_ROOT)
    expect(findWorkspaceRoot(path.join(REPO_ROOT, "apps", "cli"))).toBe(REPO_ROOT)
  })

  test("discoverGameProject resolves games/runner_3d", async () => {
    const project = await Effect.runPromise(discoverGameProject(RUNNER_3D_DIR))
    expect(project.dir).toBe(RUNNER_3D_DIR)
    expect(project.relativeDir).toBe("games/runner_3d")
    expect(project.workspaceRoot).toBe(REPO_ROOT)
    expect(project.packageName).toBe("games.runner_3d")
    expect(project.slug).toBe("runner_3d")
    expect(project.wasmFilename).toBe("app.wasm")
  })

  test("discoverGameProject fails with actionable error outside a game directory", async () => {
    const exit = await Effect.runPromiseExit(discoverGameProject(REPO_ROOT))
    expect(Exit.isFailure(exit)).toBe(true)
  })
})

describe("server helpers", () => {
  test("mimeTypeFor maps known extensions and falls back to octet-stream", () => {
    expect(mimeTypeFor("/index.html")).toBe("text/html; charset=utf-8")
    expect(mimeTypeFor("/index.js")).toBe("text/javascript; charset=utf-8")
    expect(mimeTypeFor("/mod.mjs")).toBe("text/javascript; charset=utf-8")
    expect(mimeTypeFor("/style.css")).toBe("text/css; charset=utf-8")
    expect(mimeTypeFor("/app.wasm")).toBe("application/wasm")
    expect(mimeTypeFor("/data.json")).toBe("application/json; charset=utf-8")
    expect(mimeTypeFor("/icon.svg")).toBe("image/svg+xml")
    expect(mimeTypeFor("/sprite.png")).toBe("image/png")
    expect(mimeTypeFor("/shader.wgsl")).toBe("text/plain; charset=utf-8")
    expect(mimeTypeFor("/blob.bin")).toBe("application/octet-stream")
  })

  test("resolveSafeFilePath prevents directory traversal", () => {
    const root = "/tmp/plsm-root"
    expect(
      resolveSafeFilePath({ rootDir: root, requestPathname: "/" }),
    ).toBe(path.resolve(root, "index.html"))
    expect(
      resolveSafeFilePath({ rootDir: root, requestPathname: "/index.js" }),
    ).toBe(path.resolve(root, "index.js"))
    expect(
      resolveSafeFilePath({
        rootDir: root,
        requestPathname: "/../../etc/passwd",
      }),
    ).toBeUndefined()
    expect(
      resolveSafeFilePath({
        rootDir: root,
        requestPathname: "/%2e%2e/secret",
      }),
    ).toBeUndefined()
  })
})

describe("templates", () => {
  test("generateGameTemplate produces only pure target-agnostic Blood files", () => {
    const raw = "demo_game"
    if (!isValidGameName(raw)) {
      throw new Error("Expected valid game name")
    }
    const files = generateGameTemplate(raw)
    const paths = files.map((f) => f.relativePath)
    expect(paths).toEqual(["package.blood", "main.blood"])
    expect(files[0]?.content).toContain('name: "games.demo_game"')
    expect(files[0]?.content).not.toContain("ffi:")
    expect(files[1]?.content).toContain("namespace games.demo_game")
    expect(files[1]?.content).toContain("pub fn init() -> (plasma.app.App, GameState)")
    expect(files[1]?.content).toContain("pub fn update(mut app: plasma.app.App, mut state: GameState, dt: f32)")
  })

  test("generateWebShimPackage emits plasma_* C-ABI shim for any game package", () => {
    const { packageBlood, mainBlood } = generateWebShimPackage({
      shimPackageName: "plasma.shim.demo_game_web_1",
      gamePackageName: "games.demo_game",
    })
    expect(packageBlood).toContain('name: "plasma.shim.demo_game_web_1"')
    expect(packageBlood).toContain('Dep { name: "games.demo_game" }')
    expect(packageBlood).toContain('symbols: ["plasma_*", "blood_alloc", "blood_free"]')
    expect(mainBlood).toContain("games.demo_game.init()")
    expect(mainBlood).toContain("games.demo_game.update(")
    expect(mainBlood).toContain('@export("plasma_init")')
    expect(mainBlood).toContain('@export("plasma_step")')
    expect(mainBlood).toContain('@export("plasma_draw_list_ptr")')
    expect(mainBlood).toContain("SECTION_KIND_POST_FX_3D")
    expect(mainBlood).toContain("post_fx_view()")
    expect(mainBlood).toContain('@export("plasma_set_post_fx_preset")')
  })

  test("scaffoldGame refuses to overwrite a non-empty directory", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "plsm-nonempty-"))
    try {
      fs.writeFileSync(path.join(tmpDir, "existing.txt"), "keep", "utf8")
      const raw = "existing_game"
      if (!isValidGameName(raw)) {
        throw new Error("Expected valid game name")
      }
      const exit = await Effect.runPromiseExit(
        scaffoldGame({ targetDir: tmpDir, name: raw }),
      )
      expect(Exit.isFailure(exit)).toBe(true)
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })
})

describe("end-to-end build & scaffold integration", () => {
  test(
    "builds games/runner_3d into a temp directory with valid WASM magic and canonical web runtime",
    async () => {
      const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "plsm-runner3d-"))
      try {
        const project = await Effect.runPromise(
          discoverGameProject(RUNNER_3D_DIR),
        )
        const result = await Effect.runPromise(
          buildGame({
            project,
            target: "web",
            mode: "dev",
            outDir,
          }),
        )

        expect(result.wasmPath).toBe(path.join(outDir, "app.wasm"))
        expect(fs.existsSync(result.wasmPath)).toBe(true)

        const bytes = fs.readFileSync(result.wasmPath)
        expect(bytes.length).toBeGreaterThan(8)
        expect(bytes[0]).toBe(0x00)
        expect(bytes[1]).toBe(0x61) // 'a'
        expect(bytes[2]).toBe(0x73) // 's'
        expect(bytes[3]).toBe(0x6d) // 'm'

        expect(result.copiedAssets).toEqual(["index.html", "index.js"])
        expect(fs.existsSync(path.join(outDir, "index.html"))).toBe(true)
        expect(fs.existsSync(path.join(outDir, "index.js"))).toBe(true)
      } finally {
        fs.rmSync(outDir, { recursive: true, force: true })
      }
    },
    120_000,
  )

  test(
    "scaffolds a new game via plsm new, passes blood test/check/lint, builds via plsm build, and serves via HTTP",
    async () => {
      const gameName = `tmp_plsm_test_${process.pid}`
      const gamesDir = path.join(REPO_ROOT, "games")
      const gameDir = path.join(gamesDir, gameName)
      const prevCwd = process.cwd()

      try {
        process.chdir(gamesDir)
        const newCode = await runPlsmCli(["new", gameName])
        expect(newCode).toBe(0)
        expect(fs.existsSync(path.join(gameDir, "package.blood"))).toBe(true)
        expect(fs.existsSync(path.join(gameDir, "main.blood"))).toBe(true)
        expect(fs.existsSync(path.join(gameDir, "web"))).toBe(false)

        const relPkg = `games/${gameName}`

        const testRes = await runCommand({
          cmd: ["blood", "test", relPkg],
          cwd: REPO_ROOT,
        })
        expect(testRes.exitCode).toBe(0)

        const checkRes = await runCommand({
          cmd: ["blood", "check", relPkg],
          cwd: REPO_ROOT,
        })
        expect(checkRes.exitCode).toBe(0)

        const lintRes = await runCommand({
          cmd: ["blood", "lint", relPkg],
          cwd: REPO_ROOT,
        })
        expect(lintRes.exitCode).toBe(0)

        process.chdir(gameDir)
        const buildCode = await runPlsmCli(["build", "--target", "web"])
        expect(buildCode).toBe(0)

        const buildDir = path.join(gameDir, "build")
        const wasmPath = path.join(buildDir, "app.wasm")
        expect(fs.existsSync(wasmPath)).toBe(true)
        const wasmBytes = fs.readFileSync(wasmPath)
        expect(wasmBytes[0]).toBe(0x00)
        expect(wasmBytes[1]).toBe(0x61)
        expect(wasmBytes[2]).toBe(0x73)
        expect(wasmBytes[3]).toBe(0x6d)

        const serverHandle = startStaticServer({
          rootDir: buildDir,
          port: 0,
        })
        try {
          const indexRes = await fetch(serverHandle.url)
          expect(indexRes.status).toBe(200)
          expect(indexRes.headers.get("content-type")).toBe(
            "text/html; charset=utf-8",
          )
          const indexHtml = await indexRes.text()
          expect(indexHtml).toContain("./index.js")

          const jsRes = await fetch(`${serverHandle.url}index.js`)
          expect(jsRes.status).toBe(200)
          expect(jsRes.headers.get("content-type")).toBe(
            "text/javascript; charset=utf-8",
          )

          const wasmRes = await fetch(`${serverHandle.url}app.wasm`)
          expect(wasmRes.status).toBe(200)
          expect(wasmRes.headers.get("content-type")).toBe("application/wasm")
          const servedWasm = new Uint8Array(await wasmRes.arrayBuffer())
          expect(servedWasm[0]).toBe(0x00)
          expect(servedWasm[1]).toBe(0x61)
          expect(servedWasm[2]).toBe(0x73)
          expect(servedWasm[3]).toBe(0x6d)
        } finally {
          serverHandle.stop()
        }
      } finally {
        process.chdir(prevCwd)
        fs.rmSync(gameDir, { recursive: true, force: true })
      }
    },
    120_000,
  )
})

describe("canonical web runtime 3D v2 ABI", () => {
  test("exported 3D ABI constants and vertex layouts match draw-list v2", () => {
    expect(webRuntime.DRAW_LIST_3D_VERSION).toBe(2)
    expect(webRuntime.SCENE_UNIFORMS_3D_BYTES).toBe(416)
    expect(webRuntime.INSTANCE_3D_BYTES).toBe(96)
    expect(webRuntime.PBR_MATERIAL_3D_BYTES).toBe(80)
    expect(webRuntime.SECTION_KIND_POST_FX_3D).toBe(5)
    expect(webRuntime.SECTION_KIND_PBR_MATERIALS_3D).toBe(6)
    expect(webRuntime.SECTION_KIND_TEXTURE_UPLOADS_3D).toBe(7)
    expect(webRuntime.MAX_PBR_TEXTURES_WEB).toBe(8)
    expect(webRuntime.buildUnitBoxVertices().length).toBe(36 * 12)
    expect(webRuntime.buildUnitSphereVertices(2, 3).length).toBe(2 * 3 * 6 * 12)
  })

  test("readDrawList3DView parses v2 uniforms, materials, and staged texture uploads", () => {
    const ptr = 256
    const buf = new ArrayBuffer(4096)
    const u32 = new Uint32Array(buf)
    const f32 = new Float32Array(buf)
    const h = ptr / 4
    u32[h] = 0x504c3347
    u32[h + 1] = 2
    u32[h + 2] = 9
    u32[h + 3] = 31
    u32[h + 4] = 640
    u32[h + 5] = 360
    u32[h + 6] = 0
    u32[h + 7] = 256
    u32[h + 8] = 416
    u32[h + 9] = 1024
    u32[h + 10] = 1
    u32[h + 11] = 96
    u32[h + 12] = 0
    u32[h + 13] = 2048
    u32[h + 14] = 1280
    u32[h + 15] = 2

    f32[(ptr + 256) / 4 + 32] = 0.25
    const instBase = (ptr + 1024) / 4
    f32[instBase] = 1
    f32[instBase + 5] = 1
    f32[instBase + 10] = 1
    f32[instBase + 15] = 1
    u32[instBase + 16] = 0x112233ff
    u32[instBase + 17] = 2
    u32[instBase + 18] = 6
    u32[instBase + 19] = 0
    u32[instBase + 20] = 0

    const secBase = (ptr + 1280) / 4
    u32[secBase] = 6
    u32[secBase + 1] = 1536
    u32[secBase + 2] = 1
    u32[secBase + 3] = 80
    u32[secBase + 4] = 7
    u32[secBase + 5] = 1792
    u32[secBase + 6] = 1
    u32[secBase + 7] = 48

    const matBase = (ptr + 1536) / 4
    f32[matBase] = 0.8
    f32[matBase + 1] = 0.6
    f32[matBase + 2] = 0.4
    f32[matBase + 3] = 1.0
    u32[matBase + 17] = 6

    const upBase = (ptr + 1792) / 4
    u32[upBase] = 1
    u32[upBase + 1] = 1
    u32[upBase + 2] = 1
    u32[upBase + 3] = 1
    u32[upBase + 4] = 1
    u32[upBase + 5] = 1
    u32[upBase + 6] = 1
    u32[upBase + 7] = 1
    u32[upBase + 8] = 1840
    u32[upBase + 9] = 4
    u32[upBase + 10] = 1
    u32[upBase + 11] = 0
    new Uint8Array(buf, ptr + 1840, 4).set([10, 20, 30, 255])

    const view = webRuntime.readDrawList3DView({ buffer: buf }, ptr)
    expect(view).not.toBeNull()
    if (view === null) return
    expect(view.header.version).toBe(2)
    expect(view.header.revision).toBe(9)
    expect(view.uniformBytesView.byteLength).toBe(416)
    expect(view.uniformF32[32]).toBeCloseTo(0.25, 5)
    expect(view.instanceU32.length).toBe(24)
    expect(view.instanceU32[17]).toBe(2)
    expect(view.instanceU32[18]).toBe(6)
    expect(view.instanceU32[20]).toBe(0)
    expect(view.pbrMaterialsBytes?.byteLength).toBe(80)
    expect(view.pbrMaterialsF32?.[0]).toBeCloseTo(0.8, 5)
    expect(view.pbrMaterialsU32?.[17]).toBe(6)
    expect(view.textureUploads.length).toBe(1)
    const upload = view.textureUploads[0]
    expect(upload?.textureSlot).toBe(1)
    expect(upload?.format).toBe(1)
    expect(upload?.pixels ? Array.from(upload.pixels) : null).toEqual([10, 20, 30, 255])
  })
})
