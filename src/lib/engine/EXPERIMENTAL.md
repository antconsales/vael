# VAEL Experimental Features

This document lists features that are implemented but not fully integrated into the main simulation loop.

## How Feature Flags Work

All experimental features are controlled by `FEATURES` in [constants.ts](./constants.ts).

```typescript
import { FEATURES } from './constants'

if (FEATURES.TOOL_SYSTEM) {
  // Tool system code
}
```

---

## Feature Status

### ACTIVE (Working)

| Feature | File | Description |
|---------|------|-------------|
| Theory of Mind | TheoryOfMind.ts | Animae model mental states of others |
| Streaming Integration | streaming/*.ts | Twitch/YouTube chat commands |
| Culture System | CultureSystem.ts | Rituals, traditions, collective memories |
| NEAT Evolution | NEATEvolution.ts | Topology-evolving neural networks |
| Q-Learning | QLearning.ts | Reinforcement learning with hereditary Q-tables |

### IMPLEMENTED BUT NOT INTEGRATED

| Feature | Flag | Files | Notes |
|---------|------|-------|-------|
| Tool System | `TOOL_SYSTEM: false` | ToolSystem.ts | ~800 lines, never called |
| Infinite World | `INFINITE_WORLD: false` | InfiniteWorld.ts | Chunk system, not integrated |
| Dreams Impact | `DREAMS_IMPACT_BEHAVIOR: false` | DreamConsolidation.ts | Dreams processed but don't affect behavior |

### PARTIAL / INCOMPLETE

| Feature | Flag | Files | Notes |
|---------|------|-------|-------|
| HLS Streaming | `HLS_STREAMING: false` | streaming/*, public/live/ | FFmpeg integration incomplete |
| Migration Detection | N/A | kronos/EventDetector.ts:453 | Returns `[]` (stub) |
| Azure/Local TTS | N/A | streaming/LLMNarrator.ts | Only ElevenLabs works |

---

## How to Activate a Feature

1. Set the flag to `true` in constants.ts
2. Integrate the feature calls into World.ts tick loop
3. Test thoroughly
4. Document any breaking changes

## File Sizes (for reference)

```
ToolSystem.ts      ~800 lines  (not active)
InfiniteWorld.ts   ~400 lines  (not active)
streaming/         ~4680 lines (partially active)
```
