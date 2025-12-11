/**
 * VAEL - WebGL Shaders
 *
 * Vertex e Fragment shaders per rendering GPU-accelerato delle Animae.
 * Usa instanced rendering per disegnare migliaia di entità con un singolo draw call.
 */

// ============================================================================
// ANIMA VERTEX SHADER
// ============================================================================
// Gestisce posizione, scala, rotazione per ogni istanza

export const ANIMA_VERTEX_SHADER = `#version 300 es
precision highp float;

// Geometry (quad vertices)
in vec2 a_position;      // -1 to 1 quad
in vec2 a_texCoord;      // 0 to 1 UV

// Per-instance attributes
in vec2 a_offset;        // World position (x, y)
in float a_size;         // Base radius
in float a_hue;          // Color hue 0-360
in float a_energy;       // 0-1 energy level
in float a_pulse;        // Pulse phase
in float a_state;        // State encoded as float

// Uniforms
uniform mat4 u_projection;
uniform float u_time;
uniform vec2 u_resolution;
uniform float u_brightness;

// Outputs to fragment shader
out vec2 v_texCoord;
out float v_hue;
out float v_energy;
out float v_pulse;
out float v_state;
out float v_brightness;

void main() {
  // Calculate pulse animation
  float pulseAnim = 1.0 + sin(u_time * 2.0 + a_pulse) * 0.15;
  float size = a_size * pulseAnim;

  // Transform position
  vec2 worldPos = a_offset + a_position * size;

  // Apply projection (world to clip space)
  gl_Position = u_projection * vec4(worldPos, 0.0, 1.0);

  // Pass to fragment shader
  v_texCoord = a_texCoord;
  v_hue = a_hue;
  v_energy = a_energy;
  v_pulse = pulseAnim;
  v_state = a_state;
  v_brightness = u_brightness;
}
`

// ============================================================================
// ANIMA FRAGMENT SHADER
// ============================================================================
// Renderizza ogni Anima con glow, colore basato su hue, effetti di stato

export const ANIMA_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_texCoord;
in float v_hue;
in float v_energy;
in float v_pulse;
in float v_state;
in float v_brightness;

out vec4 fragColor;

// HSL to RGB conversion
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
  // Distance from center (0 at center, 1 at edge)
  vec2 center = v_texCoord - 0.5;
  float dist = length(center) * 2.0;

  // Discard pixels outside circle
  if (dist > 1.0) {
    discard;
  }

  // Color based on hue and energy
  float saturation = 0.65 + v_energy * 0.25;
  float lightness = 0.45 + v_energy * 0.25;
  vec3 baseColor = hsl2rgb(v_hue, saturation, lightness);

  // Core brightness (brighter in center)
  float coreBrightness = 1.0 - dist * 0.6;

  // Outer glow falloff
  float glow = 1.0 - smoothstep(0.0, 1.0, dist);
  glow = glow * glow; // Quadratic falloff for softer glow

  // Inner highlight
  float highlight = 1.0 - smoothstep(0.0, 0.3, dist);

  // Combine
  vec3 color = baseColor * coreBrightness;
  color += vec3(1.0) * highlight * 0.3; // White highlight

  // Alpha: solid core, soft edge
  float alpha = smoothstep(1.0, 0.7, dist);
  alpha = max(alpha, glow * 0.5); // Add glow

  // Apply brightness (day/night cycle)
  color *= v_brightness;
  alpha *= v_brightness;

  fragColor = vec4(color, alpha);
}
`

// ============================================================================
// GLOW VERTEX SHADER (for outer glow layer)
// ============================================================================

export const GLOW_VERTEX_SHADER = `#version 300 es
precision highp float;

in vec2 a_position;
in vec2 a_texCoord;

in vec2 a_offset;
in float a_size;
in float a_hue;
in float a_energy;
in float a_pulse;

uniform mat4 u_projection;
uniform float u_time;

out vec2 v_texCoord;
out float v_hue;
out float v_energy;

void main() {
  // Glow is larger than core
  float glowSize = a_size * 4.0 * (1.0 + sin(u_time * 2.0 + a_pulse) * 0.1);

  vec2 worldPos = a_offset + a_position * glowSize;
  gl_Position = u_projection * vec4(worldPos, 0.0, 1.0);

  v_texCoord = a_texCoord;
  v_hue = a_hue;
  v_energy = a_energy;
}
`

export const GLOW_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_texCoord;
in float v_hue;
in float v_energy;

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

void main() {
  vec2 center = v_texCoord - 0.5;
  float dist = length(center) * 2.0;

  if (dist > 1.0) {
    discard;
  }

  // Soft glow falloff
  float glow = 1.0 - dist;
  glow = glow * glow * glow; // Cubic falloff

  // Color
  vec3 color = hsl2rgb(v_hue, 0.5, 0.5);

  // Very transparent glow
  float alpha = glow * 0.25 * v_energy;

  fragColor = vec4(color, alpha);
}
`

// ============================================================================
// BACKGROUND SHADER (zones, gradient)
// ============================================================================

export const BACKGROUND_VERTEX_SHADER = `#version 300 es
precision highp float;

in vec2 a_position;

uniform mat4 u_projection;

out vec2 v_position;

void main() {
  gl_Position = u_projection * vec4(a_position, 0.0, 1.0);
  v_position = a_position;
}
`

export const BACKGROUND_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_position;

uniform float u_time;
uniform vec2 u_worldSize;
uniform float u_brightness;

out vec4 fragColor;

// Zone definitions
struct Zone {
  vec2 center;
  float radius;
  float hue;
};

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
  // Normalize position
  vec2 uv = v_position / u_worldSize;

  // Base background gradient
  float vignette = 1.0 - length(uv - 0.5) * 0.5;
  vec3 bgColor = mix(
    vec3(0.03, 0.03, 0.05),
    vec3(0.06, 0.05, 0.08),
    vignette
  );

  // Energy zones
  Zone zones[4];
  zones[0] = Zone(vec2(0.22, 0.5) * u_worldSize, u_worldSize.x * 0.12, 260.0);  // Nexus
  zones[1] = Zone(vec2(0.7, 0.42) * u_worldSize, u_worldSize.x * 0.15, 140.0);  // Grove
  zones[2] = Zone(vec2(0.5, 0.77) * u_worldSize, u_worldSize.x * 0.2, 220.0);   // Depths
  zones[3] = Zone(vec2(0.5, 0.17) * u_worldSize, u_worldSize.x * 0.18, 40.0);   // Peaks

  vec3 zoneGlow = vec3(0.0);

  for (int i = 0; i < 4; i++) {
    float dist = distance(v_position, zones[i].center);
    float pulse = 1.0 + sin(u_time * 0.5 + zones[i].hue * 0.01) * 0.15;
    float radius = zones[i].radius * pulse;

    if (dist < radius) {
      float intensity = 1.0 - (dist / radius);
      intensity = intensity * intensity; // Quadratic falloff
      vec3 zoneColor = hsl2rgb(zones[i].hue, 0.5, 0.3);
      zoneGlow += zoneColor * intensity * 0.15;
    }
  }

  // Frontier zones (corners)
  vec2 corners[4];
  corners[0] = vec2(0.075, 0.1) * u_worldSize;
  corners[1] = vec2(0.925, 0.1) * u_worldSize;
  corners[2] = vec2(0.075, 0.9) * u_worldSize;
  corners[3] = vec2(0.925, 0.9) * u_worldSize;

  float frontierPulse = 0.8 + sin(u_time * 0.8) * 0.2;

  for (int i = 0; i < 4; i++) {
    float dist = distance(v_position, corners[i]);
    float radius = u_worldSize.x * 0.1;

    if (dist < radius) {
      float intensity = 1.0 - (dist / radius);
      intensity = intensity * intensity;
      vec3 frontierColor = hsl2rgb(160.0, 0.6, 0.4);
      zoneGlow += frontierColor * intensity * 0.1 * frontierPulse;
    }
  }

  // Combine
  vec3 finalColor = bgColor + zoneGlow;
  finalColor *= u_brightness;

  fragColor = vec4(finalColor, 1.0);
}
`

// ============================================================================
// GRID SHADER (subtle grid overlay)
// ============================================================================

export const GRID_VERTEX_SHADER = `#version 300 es
precision highp float;

in vec2 a_position;

uniform mat4 u_projection;

out vec2 v_position;

void main() {
  gl_Position = u_projection * vec4(a_position, 0.0, 1.0);
  v_position = a_position;
}
`

export const GRID_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_position;

uniform vec2 u_worldSize;
uniform float u_brightness;

out vec4 fragColor;

void main() {
  // Grid spacing
  float spacing = 10.0;

  // Calculate grid lines
  float gridX = step(0.95, fract(v_position.x / spacing));
  float gridY = step(0.95, fract(v_position.y / spacing));
  float grid = max(gridX, gridY);

  // Very subtle grid
  float alpha = grid * 0.03 * u_brightness;

  fragColor = vec4(1.0, 1.0, 1.0, alpha);
}
`
