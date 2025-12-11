/**
 * VAEL - WebGL Renderer
 *
 * Classe che gestisce il rendering WebGL con instanced rendering.
 * Ottimizzato per renderizzare migliaia di Animae con un singolo draw call.
 */

import {
  ANIMA_VERTEX_SHADER,
  ANIMA_FRAGMENT_SHADER,
  GLOW_VERTEX_SHADER,
  GLOW_FRAGMENT_SHADER,
  BACKGROUND_VERTEX_SHADER,
  BACKGROUND_FRAGMENT_SHADER,
  GRID_VERTEX_SHADER,
  GRID_FRAGMENT_SHADER,
} from './shaders'

// ============================================================================
// TYPES
// ============================================================================

export interface AnimaRenderData {
  x: number
  y: number
  size: number
  hue: number
  energy: number
  pulse: number
  state: number // 0=idle, 1=moving, 2=dreaming, etc.
}

export interface RenderConfig {
  worldWidth: number
  worldHeight: number
  brightness: number
}

// State encoding
export const STATE_CODES: Record<string, number> = {
  idle: 0,
  moving: 1,
  eating: 2,
  socializing: 3,
  bonding: 4,
  creating: 5,
  dreaming: 6,
  exploring: 7,
  meditating: 8,
  fleeing: 9,
}

// ============================================================================
// WEBGL RENDERER CLASS
// ============================================================================

export class WebGLRenderer {
  private gl: WebGL2RenderingContext
  private canvas: HTMLCanvasElement

  // Programs
  private animaProgram: WebGLProgram | null = null
  private glowProgram: WebGLProgram | null = null
  private backgroundProgram: WebGLProgram | null = null
  private gridProgram: WebGLProgram | null = null

  // Buffers
  private quadBuffer: WebGLBuffer | null = null
  private quadTexCoordBuffer: WebGLBuffer | null = null
  private instanceBuffer: WebGLBuffer | null = null

  // VAOs
  private animaVAO: WebGLVertexArrayObject | null = null
  private glowVAO: WebGLVertexArrayObject | null = null
  private backgroundVAO: WebGLVertexArrayObject | null = null
  private gridVAO: WebGLVertexArrayObject | null = null

  // Instance data buffer
  private instanceData: Float32Array
  private maxInstances: number = 2000

  // Uniform locations
  private animaUniforms: Record<string, WebGLUniformLocation | null> = {}
  private glowUniforms: Record<string, WebGLUniformLocation | null> = {}
  private backgroundUniforms: Record<string, WebGLUniformLocation | null> = {}
  private gridUniforms: Record<string, WebGLUniformLocation | null> = {}

  // Config
  private worldWidth: number = 80
  private worldHeight: number = 60

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
    })

    if (!gl) {
      throw new Error('WebGL2 not supported')
    }

    this.gl = gl

    // Instance data: x, y, size, hue, energy, pulse, state = 7 floats per instance
    this.instanceData = new Float32Array(this.maxInstances * 7)

    this.init()
  }

  private init() {
    const gl = this.gl

    // Enable blending for transparency
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)

    // Create programs
    this.animaProgram = this.createProgram(ANIMA_VERTEX_SHADER, ANIMA_FRAGMENT_SHADER)
    this.glowProgram = this.createProgram(GLOW_VERTEX_SHADER, GLOW_FRAGMENT_SHADER)
    this.backgroundProgram = this.createProgram(BACKGROUND_VERTEX_SHADER, BACKGROUND_FRAGMENT_SHADER)
    this.gridProgram = this.createProgram(GRID_VERTEX_SHADER, GRID_FRAGMENT_SHADER)

    if (!this.animaProgram || !this.glowProgram || !this.backgroundProgram || !this.gridProgram) {
      console.error('Failed to create WebGL programs')
      return
    }

    // Cache uniform locations
    this.cacheUniforms()

    // Create geometry buffers
    this.createQuadBuffers()
    this.createInstanceBuffer()

    // Create VAOs
    this.createVAOs()
  }

  private createProgram(vertexSource: string, fragmentSource: string): WebGLProgram | null {
    const gl = this.gl

    const vertexShader = this.compileShader(gl.VERTEX_SHADER, vertexSource)
    const fragmentShader = this.compileShader(gl.FRAGMENT_SHADER, fragmentSource)

    if (!vertexShader || !fragmentShader) return null

    const program = gl.createProgram()
    if (!program) return null

    gl.attachShader(program, vertexShader)
    gl.attachShader(program, fragmentShader)
    gl.linkProgram(program)

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('Program link error:', gl.getProgramInfoLog(program))
      gl.deleteProgram(program)
      return null
    }

    // Clean up shaders
    gl.deleteShader(vertexShader)
    gl.deleteShader(fragmentShader)

    return program
  }

  private compileShader(type: number, source: string): WebGLShader | null {
    const gl = this.gl
    const shader = gl.createShader(type)

    if (!shader) return null

    gl.shaderSource(shader, source)
    gl.compileShader(shader)

    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error('Shader compile error:', gl.getShaderInfoLog(shader))
      gl.deleteShader(shader)
      return null
    }

    return shader
  }

  private cacheUniforms() {
    const gl = this.gl

    if (this.animaProgram) {
      this.animaUniforms = {
        u_projection: gl.getUniformLocation(this.animaProgram, 'u_projection'),
        u_time: gl.getUniformLocation(this.animaProgram, 'u_time'),
        u_resolution: gl.getUniformLocation(this.animaProgram, 'u_resolution'),
        u_brightness: gl.getUniformLocation(this.animaProgram, 'u_brightness'),
      }
    }

    if (this.glowProgram) {
      this.glowUniforms = {
        u_projection: gl.getUniformLocation(this.glowProgram, 'u_projection'),
        u_time: gl.getUniformLocation(this.glowProgram, 'u_time'),
      }
    }

    if (this.backgroundProgram) {
      this.backgroundUniforms = {
        u_projection: gl.getUniformLocation(this.backgroundProgram, 'u_projection'),
        u_time: gl.getUniformLocation(this.backgroundProgram, 'u_time'),
        u_worldSize: gl.getUniformLocation(this.backgroundProgram, 'u_worldSize'),
        u_brightness: gl.getUniformLocation(this.backgroundProgram, 'u_brightness'),
      }
    }

    if (this.gridProgram) {
      this.gridUniforms = {
        u_projection: gl.getUniformLocation(this.gridProgram, 'u_projection'),
        u_worldSize: gl.getUniformLocation(this.gridProgram, 'u_worldSize'),
        u_brightness: gl.getUniformLocation(this.gridProgram, 'u_brightness'),
      }
    }
  }

  private createQuadBuffers() {
    const gl = this.gl

    // Quad vertices (centered at origin, size 1x1)
    const quadVertices = new Float32Array([
      -1, -1,
       1, -1,
      -1,  1,
       1,  1,
    ])

    this.quadBuffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer)
    gl.bufferData(gl.ARRAY_BUFFER, quadVertices, gl.STATIC_DRAW)

    // Texture coordinates
    const texCoords = new Float32Array([
      0, 0,
      1, 0,
      0, 1,
      1, 1,
    ])

    this.quadTexCoordBuffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadTexCoordBuffer)
    gl.bufferData(gl.ARRAY_BUFFER, texCoords, gl.STATIC_DRAW)
  }

  private createInstanceBuffer() {
    const gl = this.gl

    this.instanceBuffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceBuffer)
    gl.bufferData(gl.ARRAY_BUFFER, this.instanceData, gl.DYNAMIC_DRAW)
  }

  private createVAOs() {
    this.createAnimaVAO()
    this.createGlowVAO()
    this.createBackgroundVAO()
    this.createGridVAO()
  }

  private createAnimaVAO() {
    const gl = this.gl
    if (!this.animaProgram) return

    this.animaVAO = gl.createVertexArray()
    gl.bindVertexArray(this.animaVAO)

    // Position attribute
    const posLoc = gl.getAttribLocation(this.animaProgram, 'a_position')
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer)
    gl.enableVertexAttribArray(posLoc)
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0)

    // TexCoord attribute
    const texLoc = gl.getAttribLocation(this.animaProgram, 'a_texCoord')
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadTexCoordBuffer)
    gl.enableVertexAttribArray(texLoc)
    gl.vertexAttribPointer(texLoc, 2, gl.FLOAT, false, 0, 0)

    // Instance attributes (7 floats per instance)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceBuffer)

    const stride = 7 * 4 // 7 floats, 4 bytes each

    // a_offset (x, y)
    const offsetLoc = gl.getAttribLocation(this.animaProgram, 'a_offset')
    gl.enableVertexAttribArray(offsetLoc)
    gl.vertexAttribPointer(offsetLoc, 2, gl.FLOAT, false, stride, 0)
    gl.vertexAttribDivisor(offsetLoc, 1)

    // a_size
    const sizeLoc = gl.getAttribLocation(this.animaProgram, 'a_size')
    gl.enableVertexAttribArray(sizeLoc)
    gl.vertexAttribPointer(sizeLoc, 1, gl.FLOAT, false, stride, 8)
    gl.vertexAttribDivisor(sizeLoc, 1)

    // a_hue
    const hueLoc = gl.getAttribLocation(this.animaProgram, 'a_hue')
    gl.enableVertexAttribArray(hueLoc)
    gl.vertexAttribPointer(hueLoc, 1, gl.FLOAT, false, stride, 12)
    gl.vertexAttribDivisor(hueLoc, 1)

    // a_energy
    const energyLoc = gl.getAttribLocation(this.animaProgram, 'a_energy')
    gl.enableVertexAttribArray(energyLoc)
    gl.vertexAttribPointer(energyLoc, 1, gl.FLOAT, false, stride, 16)
    gl.vertexAttribDivisor(energyLoc, 1)

    // a_pulse
    const pulseLoc = gl.getAttribLocation(this.animaProgram, 'a_pulse')
    gl.enableVertexAttribArray(pulseLoc)
    gl.vertexAttribPointer(pulseLoc, 1, gl.FLOAT, false, stride, 20)
    gl.vertexAttribDivisor(pulseLoc, 1)

    // a_state
    const stateLoc = gl.getAttribLocation(this.animaProgram, 'a_state')
    gl.enableVertexAttribArray(stateLoc)
    gl.vertexAttribPointer(stateLoc, 1, gl.FLOAT, false, stride, 24)
    gl.vertexAttribDivisor(stateLoc, 1)

    gl.bindVertexArray(null)
  }

  private createGlowVAO() {
    const gl = this.gl
    if (!this.glowProgram) return

    this.glowVAO = gl.createVertexArray()
    gl.bindVertexArray(this.glowVAO)

    // Position
    const posLoc = gl.getAttribLocation(this.glowProgram, 'a_position')
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer)
    gl.enableVertexAttribArray(posLoc)
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0)

    // TexCoord
    const texLoc = gl.getAttribLocation(this.glowProgram, 'a_texCoord')
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadTexCoordBuffer)
    gl.enableVertexAttribArray(texLoc)
    gl.vertexAttribPointer(texLoc, 2, gl.FLOAT, false, 0, 0)

    // Instance attributes
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceBuffer)

    const stride = 7 * 4

    const offsetLoc = gl.getAttribLocation(this.glowProgram, 'a_offset')
    gl.enableVertexAttribArray(offsetLoc)
    gl.vertexAttribPointer(offsetLoc, 2, gl.FLOAT, false, stride, 0)
    gl.vertexAttribDivisor(offsetLoc, 1)

    const sizeLoc = gl.getAttribLocation(this.glowProgram, 'a_size')
    gl.enableVertexAttribArray(sizeLoc)
    gl.vertexAttribPointer(sizeLoc, 1, gl.FLOAT, false, stride, 8)
    gl.vertexAttribDivisor(sizeLoc, 1)

    const hueLoc = gl.getAttribLocation(this.glowProgram, 'a_hue')
    gl.enableVertexAttribArray(hueLoc)
    gl.vertexAttribPointer(hueLoc, 1, gl.FLOAT, false, stride, 12)
    gl.vertexAttribDivisor(hueLoc, 1)

    const energyLoc = gl.getAttribLocation(this.glowProgram, 'a_energy')
    gl.enableVertexAttribArray(energyLoc)
    gl.vertexAttribPointer(energyLoc, 1, gl.FLOAT, false, stride, 16)
    gl.vertexAttribDivisor(energyLoc, 1)

    const pulseLoc = gl.getAttribLocation(this.glowProgram, 'a_pulse')
    gl.enableVertexAttribArray(pulseLoc)
    gl.vertexAttribPointer(pulseLoc, 1, gl.FLOAT, false, stride, 20)
    gl.vertexAttribDivisor(pulseLoc, 1)

    gl.bindVertexArray(null)
  }

  private createBackgroundVAO() {
    const gl = this.gl
    if (!this.backgroundProgram) return

    this.backgroundVAO = gl.createVertexArray()
    gl.bindVertexArray(this.backgroundVAO)

    // Full-screen quad in world coordinates
    const bgVertices = new Float32Array([
      0, 0,
      80, 0,
      0, 60,
      80, 60,
    ])

    const bgBuffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, bgBuffer)
    gl.bufferData(gl.ARRAY_BUFFER, bgVertices, gl.STATIC_DRAW)

    const posLoc = gl.getAttribLocation(this.backgroundProgram, 'a_position')
    gl.enableVertexAttribArray(posLoc)
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0)

    gl.bindVertexArray(null)
  }

  private createGridVAO() {
    const gl = this.gl
    if (!this.gridProgram) return

    this.gridVAO = gl.createVertexArray()
    gl.bindVertexArray(this.gridVAO)

    const gridVertices = new Float32Array([
      0, 0,
      80, 0,
      0, 60,
      80, 60,
    ])

    const gridBuffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, gridBuffer)
    gl.bufferData(gl.ARRAY_BUFFER, gridVertices, gl.STATIC_DRAW)

    const posLoc = gl.getAttribLocation(this.gridProgram, 'a_position')
    gl.enableVertexAttribArray(posLoc)
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0)

    gl.bindVertexArray(null)
  }

  // ============================================================================
  // PUBLIC METHODS
  // ============================================================================

  resize(width: number, height: number) {
    this.canvas.width = width
    this.canvas.height = height
    this.gl.viewport(0, 0, width, height)
  }

  setWorldSize(width: number, height: number) {
    this.worldWidth = width
    this.worldHeight = height

    // Update background VAO with new size
    this.updateBackgroundVAO()
  }

  private updateBackgroundVAO() {
    const gl = this.gl
    if (!this.backgroundProgram || !this.backgroundVAO) return

    gl.bindVertexArray(this.backgroundVAO)

    const bgVertices = new Float32Array([
      0, 0,
      this.worldWidth, 0,
      0, this.worldHeight,
      this.worldWidth, this.worldHeight,
    ])

    gl.bufferData(gl.ARRAY_BUFFER, bgVertices, gl.STATIC_DRAW)
    gl.bindVertexArray(null)
  }

  /**
   * Main render method.
   * Call this each frame with updated Animae data.
   */
  render(
    animae: AnimaRenderData[],
    config: RenderConfig,
    time: number
  ) {
    const gl = this.gl

    // Clear
    gl.clearColor(0.03, 0.03, 0.05, 1.0)
    gl.clear(gl.COLOR_BUFFER_BIT)

    // Create orthographic projection matrix
    const projectionMatrix = this.createProjectionMatrix(
      0, config.worldWidth,
      config.worldHeight, 0  // Flip Y for canvas coordinates
    )

    // 1. Draw background
    this.drawBackground(projectionMatrix, time, config)

    // 2. Draw grid
    this.drawGrid(projectionMatrix, config)

    // 3. Update instance data
    this.updateInstanceData(animae)

    // 4. Draw glow layer (behind animae)
    this.drawGlowLayer(projectionMatrix, time, animae.length)

    // 5. Draw animae cores
    this.drawAnimae(projectionMatrix, time, config, animae.length)
  }

  private createProjectionMatrix(
    left: number,
    right: number,
    bottom: number,
    top: number
  ): Float32Array {
    const matrix = new Float32Array(16)

    matrix[0] = 2 / (right - left)
    matrix[5] = 2 / (top - bottom)
    matrix[10] = -1
    matrix[12] = -(right + left) / (right - left)
    matrix[13] = -(top + bottom) / (top - bottom)
    matrix[15] = 1

    return matrix
  }

  private updateInstanceData(animae: AnimaRenderData[]) {
    const gl = this.gl
    const count = Math.min(animae.length, this.maxInstances)

    for (let i = 0; i < count; i++) {
      const a = animae[i]
      const offset = i * 7

      this.instanceData[offset + 0] = a.x
      this.instanceData[offset + 1] = a.y
      this.instanceData[offset + 2] = a.size
      this.instanceData[offset + 3] = a.hue
      this.instanceData[offset + 4] = a.energy
      this.instanceData[offset + 5] = a.pulse
      this.instanceData[offset + 6] = a.state
    }

    // Upload to GPU
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceBuffer)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.instanceData.subarray(0, count * 7))
  }

  private drawBackground(projectionMatrix: Float32Array, time: number, config: RenderConfig) {
    const gl = this.gl
    if (!this.backgroundProgram || !this.backgroundVAO) return

    gl.useProgram(this.backgroundProgram)
    gl.bindVertexArray(this.backgroundVAO)

    gl.uniformMatrix4fv(this.backgroundUniforms.u_projection, false, projectionMatrix)
    gl.uniform1f(this.backgroundUniforms.u_time, time)
    gl.uniform2f(this.backgroundUniforms.u_worldSize, config.worldWidth, config.worldHeight)
    gl.uniform1f(this.backgroundUniforms.u_brightness, config.brightness)

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    gl.bindVertexArray(null)
  }

  private drawGrid(projectionMatrix: Float32Array, config: RenderConfig) {
    const gl = this.gl
    if (!this.gridProgram || !this.gridVAO) return

    gl.useProgram(this.gridProgram)
    gl.bindVertexArray(this.gridVAO)

    gl.uniformMatrix4fv(this.gridUniforms.u_projection, false, projectionMatrix)
    gl.uniform2f(this.gridUniforms.u_worldSize, config.worldWidth, config.worldHeight)
    gl.uniform1f(this.gridUniforms.u_brightness, config.brightness)

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    gl.bindVertexArray(null)
  }

  private drawGlowLayer(projectionMatrix: Float32Array, time: number, count: number) {
    const gl = this.gl
    if (!this.glowProgram || !this.glowVAO || count === 0) return

    gl.useProgram(this.glowProgram)
    gl.bindVertexArray(this.glowVAO)

    gl.uniformMatrix4fv(this.glowUniforms.u_projection, false, projectionMatrix)
    gl.uniform1f(this.glowUniforms.u_time, time)

    // Additive blending for glow
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE)

    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.min(count, this.maxInstances))

    // Reset blending
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)

    gl.bindVertexArray(null)
  }

  private drawAnimae(
    projectionMatrix: Float32Array,
    time: number,
    config: RenderConfig,
    count: number
  ) {
    const gl = this.gl
    if (!this.animaProgram || !this.animaVAO || count === 0) return

    gl.useProgram(this.animaProgram)
    gl.bindVertexArray(this.animaVAO)

    gl.uniformMatrix4fv(this.animaUniforms.u_projection, false, projectionMatrix)
    gl.uniform1f(this.animaUniforms.u_time, time)
    gl.uniform2f(this.animaUniforms.u_resolution, this.canvas.width, this.canvas.height)
    gl.uniform1f(this.animaUniforms.u_brightness, config.brightness)

    // Instanced draw call - renders ALL animae in one call!
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.min(count, this.maxInstances))

    gl.bindVertexArray(null)
  }

  /**
   * Clean up WebGL resources.
   */
  dispose() {
    const gl = this.gl

    // Delete VAOs
    if (this.animaVAO) gl.deleteVertexArray(this.animaVAO)
    if (this.glowVAO) gl.deleteVertexArray(this.glowVAO)
    if (this.backgroundVAO) gl.deleteVertexArray(this.backgroundVAO)
    if (this.gridVAO) gl.deleteVertexArray(this.gridVAO)

    // Delete buffers
    if (this.quadBuffer) gl.deleteBuffer(this.quadBuffer)
    if (this.quadTexCoordBuffer) gl.deleteBuffer(this.quadTexCoordBuffer)
    if (this.instanceBuffer) gl.deleteBuffer(this.instanceBuffer)

    // Delete programs
    if (this.animaProgram) gl.deleteProgram(this.animaProgram)
    if (this.glowProgram) gl.deleteProgram(this.glowProgram)
    if (this.backgroundProgram) gl.deleteProgram(this.backgroundProgram)
    if (this.gridProgram) gl.deleteProgram(this.gridProgram)
  }
}
