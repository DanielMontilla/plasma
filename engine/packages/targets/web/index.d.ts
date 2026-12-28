export const DRAW_LIST_3D_MAGIC: number
export const DRAW_LIST_3D_VERSION: number
export const SCENE_UNIFORMS_3D_BYTES: number
export const INSTANCE_3D_BYTES: number
export const PBR_MATERIAL_3D_BYTES: number
export const MAX_PBR_TEXTURES_WEB: number
export const SECTION_KIND_POST_FX_3D: number
export const SECTION_KIND_PBR_MATERIALS_3D: number
export const SECTION_KIND_TEXTURE_UPLOADS_3D: number
export const POST_FX_PASS_BYTES: number
export const POST_FX_KIND_PASSTHROUGH: number
export const POST_FX_KIND_BLOOM: number
export const POST_FX_KIND_CRT_SCANLINE: number
export const POST_FX_KIND_CHROMATIC_ABERRATION: number
export const POST_FX_KIND_VIGNETTE_GRADE: number
export const POST_FX_KIND_AGX_TONEMAP: number
export const POST_FX_KIND_DUAL_KAWASE_DOWN: number
export const POST_FX_KIND_DUAL_KAWASE_UP: number

export function buildUnitBoxVertices(): Float32Array
export function buildUnitSphereVertices(stacks?: number, slices?: number): Float32Array

export function readDrawList3DView(
  memory: { readonly buffer: ArrayBufferLike },
  headerPtr: number,
): {
  readonly header: {
    readonly magic: number
    readonly version: number
    readonly revision: number
    readonly flags: number
    readonly viewportWidth: number
    readonly viewportHeight: number
    readonly clearRgba: number
    readonly uniformOffsetBytes: number
    readonly uniformBytes: number
    readonly instanceOffsetBytes: number
    readonly instanceCount: number
    readonly instanceStrideBytes: number
    readonly culledCount: number
    readonly totalBytes: number
    readonly sectionTableOffsetBytes: number
    readonly sectionCount: number
  }
  readonly uniformBytesView: Uint8Array
  readonly uniformF32: Float32Array
  readonly instanceBytesView: Uint8Array
  readonly instanceU32: Uint32Array
  readonly pbrMaterialsBytes: Uint8Array | null
  readonly pbrMaterialsU32: Uint32Array | null
  readonly pbrMaterialsF32: Float32Array | null
  readonly textureUploads: ReadonlyArray<{
    readonly textureSlot: number
    readonly generation: number
    readonly width: number
    readonly height: number
    readonly format: number
    readonly filterMode: number
    readonly wrapU: number
    readonly wrapV: number
    readonly dataOffsetBytes: number
    readonly dataBytes: number
    readonly revision: number
    readonly flags: number
    readonly pixels: Uint8Array | null
  }>
  readonly postFxPasses: ReadonlyArray<{
    readonly kind: number
    readonly flags: number
    readonly p0: number
    readonly p1: number
    readonly p2: number
    readonly p3: number
    readonly tintRgba: number
    readonly pad: number
  }>
} | null
