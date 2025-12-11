/**
 * VAEL - Pseudo-3D WebGL Shaders
 *
 * Shader ottimizzati per rendering pseudo-3D.
 * Aggiungono: fog atmosferica, ombre, depth-based effects, parallax.
 */

// ============================================================================
// ANIMA 3D VERTEX SHADER
// ============================================================================
// Supporta depth, scale prospettica, shadow offset

export const ANIMA_3D_VERTEX_SHADER = `#version 300 es
precision highp float;

// Geometry
in vec2 a_position;
in vec2 a_texCoord;

// Per-instance attributes (esteso per 3D)
in vec2 a_offset;        // World position
in float a_depth;        // Depth layer (-1 to 1)
in float a_size;
in float a_hue;
in float a_energy;
in float a_pulse;
in float a_state;
in float a_scale3D;      // Perspective scale
in float a_opacity;      // Fog/visibility

// Uniforms
uniform mat4 u_projection;
uniform float u_time;
uniform vec2 u_resolution;
uniform float u_brightness;
uniform vec2 u_cameraPos;
uniform float u_cameraHeight;
uniform float u_parallaxIntensity;

// Outputs
out vec2 v_texCoord;
out float v_hue;
out float v_energy;
out float v_pulse;
out float v_state;
out float v_brightness;
out float v_depth;
out float v_opacity;

void main() {
  // Parallax calculation
  float parallaxFactor = a_depth * 0.5 + 0.5; // 0 to 1
  parallaxFactor = mix(1.0, parallaxFactor, u_parallaxIntensity);

  // Position with parallax
  vec2 parallaxOffset = (a_offset - u_cameraPos) * (1.0 - parallaxFactor) * 0.3;

  // Perspective scale + pulse animation
  float pulseAnim = 1.0 + sin(u_time * 2.0 + a_pulse) * 0.15;
  float size = a_size * pulseAnim * a_scale3D;

  // Y offset for perspective (higher depth = higher on screen)
  float perspectiveY = a_depth * 5.0 * u_cameraHeight;

  // Final position
  vec2 worldPos = a_offset + parallaxOffset + a_position * size;
  worldPos.y -= perspectiveY;

  gl_Position = u_projection * vec4(worldPos, 0.0, 1.0);

  // Pass to fragment
  v_texCoord = a_texCoord;
  v_hue = a_hue;
  v_energy = a_energy;
  v_pulse = pulseAnim;
  v_state = a_state;
  v_brightness = u_brightness;
  v_depth = a_depth;
  v_opacity = a_opacity;
}
`

// ============================================================================
// ANIMA 3D FRAGMENT SHADER
// ============================================================================
// Con fog atmosferica, bloom per oggetti vicini

export const ANIMA_3D_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_texCoord;
in float v_hue;
in float v_energy;
in float v_pulse;
in float v_state;
in float v_brightness;
in float v_depth;
in float v_opacity;

out vec4 fragColor;

uniform vec3 u_fogColor;
uniform float u_fogDensity;
uniform float u_bloomIntensity;

vec3 hsl2rgb(float h, float s, float l) {
  float c = (1.0 - abs(2.0 * l - 1.0)) * s;
  float x = c * (1.0 - abs(mod(h / 60.0, 2.0) - 1.0));
  float m = l - c / 2.0;

  vec3 rgb;
  if (h < 60.0) rgb = vec3(c, x, 0.0);
  else if (h < 120.0) rgb = vec3(x, c, 0.0);
  else if (h < 180.0) rgb = vec3(0.0, c, x);
  else if (h < 240.0) rgb = vec3(0.0, x, c);
  else if (h < 300.0) rgb = vec3(x, 0.0, c);
  else rgb = vec3(c, 0.0, x);

  return rgb + m;
}

void main() {
  vec2 center = v_texCoord - 0.5;
  float dist = length(center) * 2.0;

  if (dist > 1.0) {
    discard;
  }

  // Base color
  float saturation = 0.65 + v_energy * 0.25;
  float lightness = 0.45 + v_energy * 0.25;
  vec3 baseColor = hsl2rgb(v_hue, saturation, lightness);

  // Core brightness
  float coreBrightness = 1.0 - dist * 0.6;

  // Glow
  float glow = 1.0 - smoothstep(0.0, 1.0, dist);
  glow = glow * glow;

  // Inner highlight
  float highlight = 1.0 - smoothstep(0.0, 0.3, dist);

  // Combine base
  vec3 color = baseColor * coreBrightness;
  color += vec3(1.0) * highlight * 0.3;

  // === 3D EFFECTS ===

  // Depth-based lighting (closer = brighter)
  float depthLight = 0.8 + v_depth * 0.2;
  color *= depthLight;

  // Bloom for close objects
  if (v_depth > 0.3) {
    float bloomFactor = (v_depth - 0.3) / 0.7 * u_bloomIntensity;
    color += vec3(1.0) * bloomFactor * glow;
  }

  // Fog mixing
  float fogFactor = (1.0 - v_opacity) * u_fogDensity;
  color = mix(color, u_fogColor, fogFactor);

  // Alpha
  float alpha = smoothstep(1.0, 0.7, dist);
  alpha = max(alpha, glow * 0.5);
  alpha *= v_brightness * v_opacity;

  fragColor = vec4(color, alpha);
}
`

// ============================================================================
// SHADOW VERTEX SHADER
// ============================================================================

export const SHADOW_VERTEX_SHADER = `#version 300 es
precision highp float;

in vec2 a_position;
in vec2 a_texCoord;

// Per-instance
in vec2 a_offset;
in float a_scale;
in float a_opacity;

uniform mat4 u_projection;
uniform vec2 u_shadowOffset;
uniform float u_shadowBlur;

out vec2 v_texCoord;
out float v_opacity;

void main() {
  // Shadow position (offset from entity)
  vec2 shadowPos = a_offset + u_shadowOffset + a_position * a_scale * 1.2;

  gl_Position = u_projection * vec4(shadowPos, 0.0, 1.0);

  v_texCoord = a_texCoord;
  v_opacity = a_opacity;
}
`

export const SHADOW_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_texCoord;
in float v_opacity;

out vec4 fragColor;

uniform float u_shadowSoftness;

void main() {
  vec2 center = v_texCoord - 0.5;
  float dist = length(center) * 2.0;

  if (dist > 1.0) {
    discard;
  }

  // Soft shadow falloff
  float shadow = 1.0 - smoothstep(0.0, u_shadowSoftness, dist);
  shadow = shadow * shadow; // Softer edges

  // Dark shadow color
  vec3 shadowColor = vec3(0.0, 0.0, 0.02);

  float alpha = shadow * v_opacity * 0.6;

  fragColor = vec4(shadowColor, alpha);
}
`

// ============================================================================
// ATMOSPHERE SHADER (Full-screen fog/lighting)
// ============================================================================

export const ATMOSPHERE_VERTEX_SHADER = `#version 300 es
precision highp float;

in vec2 a_position;

uniform mat4 u_projection;

out vec2 v_position;

void main() {
  gl_Position = u_projection * vec4(a_position, 0.0, 1.0);
  v_position = a_position;
}
`

export const ATMOSPHERE_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_position;

uniform vec2 u_worldSize;
uniform float u_time;
uniform vec3 u_fogColorNear;
uniform vec3 u_fogColorFar;
uniform float u_fogDensity;
uniform vec2 u_lightPosition;
uniform float u_lightIntensity;

out vec4 fragColor;

void main() {
  vec2 uv = v_position / u_worldSize;

  // Radial fog (denser at edges)
  float edgeDist = length(uv - 0.5);
  float radialFog = smoothstep(0.3, 0.7, edgeDist);

  // Gradient fog (top to bottom, simulating depth)
  float verticalFog = uv.y * 0.3;

  // Combine
  float totalFog = (radialFog + verticalFog) * u_fogDensity;

  // Fog color gradient
  vec3 fogColor = mix(u_fogColorNear, u_fogColorFar, edgeDist);

  // Light influence
  float lightDist = distance(v_position, u_lightPosition);
  float lightInfluence = 1.0 / (1.0 + lightDist * 0.01);
  lightInfluence *= u_lightIntensity;

  // Subtle animated noise
  float noise = sin(uv.x * 50.0 + u_time) * sin(uv.y * 50.0 + u_time * 0.7) * 0.02;

  // Final color
  vec3 color = fogColor + vec3(1.0, 0.9, 0.8) * lightInfluence * 0.1;
  color += noise;

  float alpha = totalFog * 0.15;

  fragColor = vec4(color, alpha);
}
`

// ============================================================================
// DEPTH BACKGROUND SHADER
// ============================================================================
// Background con effetti di profondità e parallax

export const DEPTH_BACKGROUND_VERTEX_SHADER = `#version 300 es
precision highp float;

in vec2 a_position;

uniform mat4 u_projection;

out vec2 v_position;
out vec2 v_uv;

void main() {
  gl_Position = u_projection * vec4(a_position, 0.0, 1.0);
  v_position = a_position;
  v_uv = a_position;
}
`

export const DEPTH_BACKGROUND_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_position;
in vec2 v_uv;

uniform vec2 u_worldSize;
uniform float u_time;
uniform float u_brightness;
uniform vec2 u_cameraPos;
uniform float u_parallaxIntensity;

out vec4 fragColor;

vec3 hsl2rgb(float h, float s, float l) {
  float c = (1.0 - abs(2.0 * l - 1.0)) * s;
  float x = c * (1.0 - abs(mod(h / 60.0, 2.0) - 1.0));
  float m = l - c / 2.0;

  vec3 rgb;
  if (h < 60.0) rgb = vec3(c, x, 0.0);
  else if (h < 120.0) rgb = vec3(x, c, 0.0);
  else if (h < 180.0) rgb = vec3(0.0, c, x);
  else if (h < 240.0) rgb = vec3(0.0, x, c);
  else if (h < 300.0) rgb = vec3(x, 0.0, c);
  else rgb = vec3(c, 0.0, x);

  return rgb + m;
}

// Simplex noise approximation
float noise(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float smoothNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);

  float a = noise(i);
  float b = noise(i + vec2(1.0, 0.0));
  float c = noise(i + vec2(0.0, 1.0));
  float d = noise(i + vec2(1.0, 1.0));

  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
  vec2 uv = v_position / u_worldSize;

  // === PARALLAX LAYERS ===

  // Layer 0: Far background (nebula) - slowest parallax
  vec2 layer0UV = uv + u_cameraPos / u_worldSize * 0.1 * u_parallaxIntensity;
  float nebula = smoothNoise(layer0UV * 3.0 + u_time * 0.02);
  nebula += smoothNoise(layer0UV * 6.0 + u_time * 0.03) * 0.5;
  vec3 nebulaColor = hsl2rgb(220.0 + nebula * 40.0, 0.4, 0.1 + nebula * 0.1);

  // Layer 1: Stars (medium parallax)
  vec2 layer1UV = uv + u_cameraPos / u_worldSize * 0.3 * u_parallaxIntensity;
  float stars = step(0.97, noise(layer1UV * 100.0));
  stars += step(0.99, noise(layer1UV * 200.0 + 1000.0)) * 2.0;
  float twinkle = sin(u_time * 3.0 + noise(layer1UV * 50.0) * 10.0) * 0.5 + 0.5;
  vec3 starColor = vec3(1.0, 0.95, 0.9) * stars * twinkle;

  // Layer 2: Dust clouds (faster parallax)
  vec2 layer2UV = uv + u_cameraPos / u_worldSize * 0.5 * u_parallaxIntensity;
  float dust = smoothNoise(layer2UV * 2.0 + u_time * 0.05);
  dust = dust * dust * 0.3;
  vec3 dustColor = hsl2rgb(40.0, 0.3, 0.15) * dust;

  // Vignette
  float vignette = 1.0 - length(uv - 0.5) * 0.8;
  vignette = vignette * vignette;

  // Zone glows (stationary, no parallax)
  vec3 zoneGlow = vec3(0.0);

  // Nexus
  float nexusDist = distance(uv, vec2(0.22, 0.5));
  if (nexusDist < 0.15) {
    float intensity = (1.0 - nexusDist / 0.15);
    intensity = intensity * intensity;
    zoneGlow += hsl2rgb(260.0, 0.5, 0.3) * intensity * 0.2;
  }

  // Grove
  float groveDist = distance(uv, vec2(0.7, 0.42));
  if (groveDist < 0.18) {
    float intensity = (1.0 - groveDist / 0.18);
    intensity = intensity * intensity;
    zoneGlow += hsl2rgb(140.0, 0.5, 0.3) * intensity * 0.2;
  }

  // Depths
  float depthsDist = distance(uv, vec2(0.5, 0.77));
  if (depthsDist < 0.22) {
    float intensity = (1.0 - depthsDist / 0.22);
    intensity = intensity * intensity;
    zoneGlow += hsl2rgb(220.0, 0.5, 0.25) * intensity * 0.2;
  }

  // Combine all layers
  vec3 finalColor = nebulaColor;
  finalColor += starColor;
  finalColor += dustColor;
  finalColor += zoneGlow;
  finalColor *= vignette;
  finalColor *= u_brightness;

  fragColor = vec4(finalColor, 1.0);
}
`

// ============================================================================
// DEPTH GRID SHADER
// ============================================================================

export const DEPTH_GRID_VERTEX_SHADER = `#version 300 es
precision highp float;

in vec2 a_position;

uniform mat4 u_projection;
uniform vec2 u_cameraPos;
uniform float u_parallaxIntensity;

out vec2 v_position;

void main() {
  // Grid has slight parallax
  vec2 parallaxOffset = u_cameraPos * 0.1 * u_parallaxIntensity;
  vec2 worldPos = a_position - parallaxOffset;

  gl_Position = u_projection * vec4(worldPos, 0.0, 1.0);
  v_position = worldPos;
}
`

export const DEPTH_GRID_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_position;

uniform vec2 u_worldSize;
uniform float u_brightness;
uniform float u_cameraHeight;

out vec4 fragColor;

void main() {
  // Grid spacing varies with camera height (perspective)
  float baseSpacing = 10.0;
  float spacing = baseSpacing * (1.0 + u_cameraHeight * 0.5);

  // Calculate grid lines
  float gridX = step(0.95, fract(v_position.x / spacing));
  float gridY = step(0.95, fract(v_position.y / spacing));
  float grid = max(gridX, gridY);

  // Grid fades with camera height
  float gridFade = 1.0 - u_cameraHeight * 0.5;

  float alpha = grid * 0.04 * u_brightness * gridFade;

  fragColor = vec4(0.5, 0.5, 0.6, alpha);
}
`
