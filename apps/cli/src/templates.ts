import * as fs from "node:fs"
import * as path from "node:path"
import { Effect } from "effect"
import type { CliError } from "effect/cli"
import type { GameName } from "./model.ts"
import { userError } from "./project.ts"

export type GeneratedFile = {
  readonly relativePath: string
  readonly content: string
}

const renderPackageBlood = (name: GameName): string =>
  `/// \`games.${name}\`: standalone target-agnostic Plasma 2D game.
Package {
    name: "games.${name}"
    caps: []
    deps: [
        Dep { name: "plasma.app" }
        Dep { name: "plasma.entity" }
        Dep { name: "plasma.math" }
        Dep { name: "plasma.input" }
        Dep { name: "plasma.rhi" }
        Dep { name: "plasma.render_2d" }
    ]
}
`

const renderMainBlood = (name: GameName): string =>
  `namespace games.${name}

pub const ARENA_HALF_W: f32 = 360.0f32
pub const ARENA_HALF_H: f32 = 220.0f32
pub const PLAYER_SIZE: f32 = 48.0f32
pub const PLAYER_SPEED: f32 = 300.0f32

pub struct GameState {
    pub player: plasma.entity.EntityId
    pub player_x: f32
    pub player_y: f32
}

pub fn init() -> (plasma.app.App, GameState) needs {} {
    let config: plasma.app.AppConfig = plasma.app.AppConfig.default()
        .with_title("${name}")
        .with_viewport(800u32, 500u32)
        .with_clear_rgba(plasma.rhi.pack_rgba(14u8, 18u8, 28u8, 255u8))
    let app: plasma.app.App = plasma.app.App.new(move config)

    let _ = app.spawn_camera(
        plasma.app.Camera.orthographic_2d(0.0f32, 0.0f32, 1.0f32)
            .with_clear_rgba(plasma.rhi.pack_rgba(14u8, 18u8, 28u8, 255u8)),
    )

    if app.spawn_entity() is .Some(arena_ent) {
        app.transforms_2d.insert(arena_ent, plasma.math.Transform2D.new(0.0f32, 0.0f32))
        app.quads.insert(
            arena_ent,
            plasma.render_2d.Quad.rounded_rect(
                ARENA_HALF_W * 2.0f32,
                ARENA_HALF_H * 2.0f32,
                16.0f32,
                plasma.rhi.pack_rgba(24u8, 32u8, 48u8, 255u8),
            ).with_layer(-1),
        )
    }

    let player: plasma.entity.EntityId = match app.spawn_entity() {
        .Some(id) => id,
        .None => plasma.entity.EntityId.new(0u32, 0u32),
    }
    app.transforms_2d.insert(player, plasma.math.Transform2D.new(0.0f32, 0.0f32))
    app.quads.insert(
        player,
        plasma.render_2d.Quad.rounded_rect(
            PLAYER_SIZE,
            PLAYER_SIZE,
            8.0f32,
            plasma.rhi.pack_rgba(82u8, 228u8, 248u8, 255u8),
        ).with_layer(0),
    )

    let state: GameState = GameState {
        player,
        player_x: 0.0f32,
        player_y: 0.0f32,
    }
    (move app, move state)
}

pub fn update(mut app: plasma.app.App, mut state: GameState, dt: f32) needs {} {
    let dx: f32 = 0.0f32
    let dy: f32 = 0.0f32
    if app.keyboard.is_held(.ArrowLeft) || app.keyboard.is_held(.Char(std.text.Char('a'))) {
        dx -= 1.0f32
    }
    if app.keyboard.is_held(.ArrowRight) || app.keyboard.is_held(.Char(std.text.Char('d'))) {
        dx += 1.0f32
    }
    if app.keyboard.is_held(.ArrowUp) || app.keyboard.is_held(.Char(std.text.Char('w'))) {
        dy -= 1.0f32
    }
    if app.keyboard.is_held(.ArrowDown) || app.keyboard.is_held(.Char(std.text.Char('s'))) {
        dy += 1.0f32
    }

    let limit_x: f32 = ARENA_HALF_W - PLAYER_SIZE * 0.5f32
    let limit_y: f32 = ARENA_HALF_H - PLAYER_SIZE * 0.5f32
    state.player_x = plasma.math.clamp_f32(state.player_x + dx * PLAYER_SPEED * dt, -limit_x, limit_x)
    state.player_y = plasma.math.clamp_f32(state.player_y + dy * PLAYER_SPEED * dt, -limit_y, limit_y)
    app.transforms_2d.insert(state.player, plasma.math.Transform2D.new(state.player_x, state.player_y))
}

test "GameState moves player with keyboard input and renders 2D draw list" {
    let (app, state): (plasma.app.App, GameState) = init()
    let mode: plasma.app.CameraMode = (try app.render_frame(.Web, .WebGpu)).ok() ?? .Mode3D
    assert mode == .Mode2D
    assert app.draw_list_2d.header().instance_count == 2u32

    let start_x: f32 = state.player_x
    app.ingest_key(
        plasma.input.KeyboardEvent {
            key: .ArrowRight,
            phase: .Press,
            mods: plasma.input.Modifiers.none(),
        },
    )
    let dt: f32 = app.fixed_dt()
    for _ in 0..3u64 {
        update(mut app, mut state, dt)
        app.end_tick()
    }
    assert state.player_x > start_x
    let mode2: plasma.app.CameraMode = (try app.render_frame(.Web, .WebGpu)).ok() ?? .Mode3D
    assert mode2 == .Mode2D
}
`

export const generateGameTemplate = (
  name: GameName,
): ReadonlyArray<GeneratedFile> => [
  { relativePath: "package.blood", content: renderPackageBlood(name) },
  { relativePath: "main.blood", content: renderMainBlood(name) },
]

export const scaffoldGame = (params: {
  readonly targetDir: string
  readonly name: GameName
}): Effect.Effect<ReadonlyArray<string>, CliError.UserError> =>
  Effect.gen(function* () {
    const resolvedDir = path.resolve(params.targetDir)
    if (fs.existsSync(resolvedDir)) {
      const existingEntries = yield* Effect.try({
        try: () => fs.readdirSync(resolvedDir),
        catch: (cause) =>
          userError(
            `Cannot inspect existing directory ${resolvedDir}: ${cause instanceof Error ? cause.message : String(cause)}`,
          ),
      })
      if (existingEntries.length > 0) {
        return yield* Effect.fail(
          userError(
            `Refusing to overwrite non-empty directory ${resolvedDir}.`,
          ),
        )
      }
    }

    const files = generateGameTemplate(params.name)
    yield* Effect.try({
      try: () => {
        for (const file of files) {
          const destPath = path.join(resolvedDir, file.relativePath)
          fs.mkdirSync(path.dirname(destPath), { recursive: true })
          fs.writeFileSync(destPath, file.content, "utf8")
        }
      },
      catch: (cause) =>
        userError(
          `Failed to write scaffold files in ${resolvedDir}: ${cause instanceof Error ? cause.message : String(cause)}`,
        ),
    })

    return files.map((file) => file.relativePath)
  })
