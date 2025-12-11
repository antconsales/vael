/**
 * VAEL - WebGL Module Exports
 */

export { WebGLRenderer, STATE_CODES } from './WebGLRenderer'
export type { AnimaRenderData, RenderConfig } from './WebGLRenderer'

// Standard 2D shaders
export * from './shaders'

// Pseudo-3D enhanced shaders
export {
  ANIMA_3D_VERTEX_SHADER,
  ANIMA_3D_FRAGMENT_SHADER,
  SHADOW_VERTEX_SHADER,
  SHADOW_FRAGMENT_SHADER,
  ATMOSPHERE_VERTEX_SHADER,
  ATMOSPHERE_FRAGMENT_SHADER,
  DEPTH_BACKGROUND_VERTEX_SHADER,
  DEPTH_BACKGROUND_FRAGMENT_SHADER,
  DEPTH_GRID_VERTEX_SHADER,
  DEPTH_GRID_FRAGMENT_SHADER,
} from './shaders3d'
