import type { IUniform, Vector3 as V } from 'three'

export interface AirSharedUniforms {
  grain: IUniform
  terrainDepth: IUniform
  clip: IUniform
  frame: IUniform
  plane: IUniform
  zenith: IUniform
  sun: IUniform
  anchor: IUniform
  height: IUniform
  radiusKm: IUniform
  fade: IUniform
  weather: IUniform
}

export interface AirContext {
  world: number
  bodyId: string
  local: V
  heightKm: number
  radiusKm: number
  lightDir: V
  worldEye: V
  elevation: number
  time: number
  weatherDrift: V
  pixels: Uint8Array
  noise: {
    noise: (x: number, y: number, z: number) => number
    fbm: (x: number, y: number, z: number, octaves?: number) => number
  }
  shared: AirSharedUniforms
}

export interface AirResult {
  active: boolean
  cloudShade: number
  fade?: number
  sunInfluence?: number
  elevation?: number
}

export interface AirProfile {
  id: string
  fragmentShader: string
  extraUniforms: Record<string, IUniform>
  update: (ctx: AirContext) => AirResult
}
