# VAEL - Virtual Artificial Evolving Lifeforms

Simulazione di vita artificiale emergente con creature autonome (Animae) che evolvono, formano legami e sviluppano cultura. Stack: TypeScript, Next.js 16, React 19, Canvas 2D/WebGL, SQLite.

## Working With Claude

- **Branch**: `feat/functiongemma-ux`
- **Commit prefix**: `[ux]`
- **Language**: TypeScript (strict)
- **Test runner**: `npx vitest run`
- **Type check**: `npx tsc --noEmit`

## Conventions

- Naming: camelCase variabili, PascalCase tipi/componenti
- Imports: absolute `@/lib/`, `@/components/`, `@/hooks/`
- Shared types: `src/lib/types/index.ts`
- Styling: Tailwind CSS 4, dark theme `bg-[#0a0a0f]`
- Components: functional React 19, explicit return types
- Hooks: prefisso `use`, in `src/hooks/`
- Kronos (AI Director): `src/lib/kronos/` - mai modifica world state
- Camera: SmartCameraAI (rule-based) + CameraDirectorAI (LLM) + FunctionGemmaCameraDirector (offline)
- Canvas: WorldCanvas.tsx è il renderer principale, FluidCanvas per streaming

## Roadmap

### Phase 1 - FunctionGemma Frontend Integration
- [x] Wire FunctionGemmaCameraDirector into `src/components/WorldCanvas.tsx` — replace CameraDirectorAI instantiation with FunctionGemmaCameraDirector, add env-based fallback to Gemini if Ollama unavailable
- [x] Add camera backend toggle to `src/app/interactive/page.tsx` — UI control (dropdown or button group) to switch between Smart/Gemini/FunctionGemma camera modes at runtime
- [x] Add FunctionGemma status indicator to header — show connection status (green=online, gray=fallback) and latency in the top stats bar
- [x] Update `src/hooks/useGeminiNarrator.ts` to support FunctionGemma narration routing — detect VAEL_LLM_PROVIDER env and use FunctionGemmaLLMBridge when set

### Phase 2 - Camera UX Polish
- [x] Add camera shot type HUD overlay to `src/components/WorldCanvas.tsx` — show current shot type, reason, and duration as a subtle overlay (bottom-right, fade in/out)
- [x] Implement smooth camera transition easing in `src/components/WorldCanvas.tsx` — replace linear interpolation with ease-in-out cubic for tilt/orbit transitions
- [x] Add camera history trail to `src/components/Sidebar.tsx` — new tab showing last 10 camera decisions with shot type icons and reasons
- [x] Wire FunctionGemma director stats into `src/app/monitor/page.tsx` — add panel showing Ollama connection status, model info, latency sparkline

### Phase 3 - Interactive Controls Modernization
- [x] Redesign `src/components/Sidebar.tsx` tab navigation — replace text tabs with icon-based tab bar (Lucide icons), smooth animated underline, better touch targets
- [x] Add Anima quick-actions to `src/components/WorldCanvas.tsx` — right-click/long-press context menu on Anima: Focus Camera, View Details, Gift Energy, Communicate
- [x] Improve `src/components/MapLegend.tsx` — collapsible groups, animated toggles, layer opacity sliders instead of on/off
- [x] Add keyboard shortcuts to `src/app/interactive/page.tsx` — Space: pause camera auto-mode, 1-3: select camera backend, F: fullscreen, M: mute, Tab: toggle sidebar

### Phase 4 - Visual Polish & Streaming UX
- [x] Add glass-morphism effects to `src/components/Sidebar.tsx` and `src/components/MapLegend.tsx` — backdrop-blur, subtle border glow, refined opacity layers
- [x] Improve `src/components/CosmoHUD.tsx` — animated entry/exit for HUD cards, stacking animations, auto-dismiss with progress bar
- [x] Add cinematic letterbox mode to `src/components/WorldCanvas.tsx` — optional 21:9 aspect ratio bars for streaming, triggered during dramatic camera moments
- [x] Refine `src/components/StreamOverlay.tsx` — add FunctionGemma camera info, shot type indicator, current protagonist name with fade transitions

### Phase 5 - Testing & Validation
- [x] Add integration test for FunctionGemma ↔ WorldCanvas pipeline in `src/components/__tests__/WorldCanvas.test.ts` — mock Ollama responses, verify camera state updates
- [x] Add e2e smoke test for camera backend switching — verify all 3 backends (smart/gemini/functiongemma) produce valid CameraShot objects
- [x] Run full test suite (`npx vitest run`) and fix any regressions from Phase 1-4 changes — 105 tests pass, 0 failures
- [ ] Manual QA: verify 24/7 streaming mode (`/stream`) works with FunctionGemma camera — no crashes, smooth transitions, fallback works when Ollama stops

### Phase 6 - Simulation Completeness
- [x] Implement migration detection in `src/lib/kronos/EventDetector.ts` — track Anima movement patterns over time, detect group migrations between zones/biomes, emit `migration` events for Kronos
- [x] Wire ToolSystem into Anima decision loop in `src/lib/engine/Anima.ts` — integrate `src/lib/engine/ToolSystem.ts` crafting/artifact logic into Anima actions, tools affect survival fitness
- [x] Add Q-table persistence across sessions in `src/lib/db/Database.ts` — save/restore QBrain Q-tables to SQLite on world save, so learned behaviors survive restarts
- [x] Fix `src/lib/export/ContentExport.ts` type mismatches — remove `@ts-nocheck`, align types with current Anima/World interfaces, add proper type guards

### Phase 7 - Deep Zoom & Timeline UX
- [x] Bring DeepZoom UI to `/interactive` page — add zoom wheel trigger to enter 6-level deep zoom (physical → cellular → neural → memory → dream → quantum) on selected Anima
- [x] Add Timeline visualization to `src/components/Sidebar.tsx` — new tab with scrollable visual timeline of world history (eras, key events, population graph), clickable entries
- [x] Add Museum of Eras panel to `src/app/interactive/page.tsx` — modal/drawer showing historical eras, legendary Animae, era-defining moments from `src/lib/kronos/MuseumOfEras.ts`
- [x] Add Lineage Tree viewer to `src/components/Sidebar.tsx` — interactive tree visualization of Anima ancestry from `src/lib/engine/LineageTracker.ts`, highlight genetic traits and cultural inheritance

### Phase 8 - Streaming Production
- [x] Complete HLS streaming pipeline in `src/lib/streaming/VideoEncoder.ts` — finish FFmpeg integration, enable `HLS_STREAMING` flag, add adaptive bitrate with 720p/480p/360p variants
- [x] Polish Twitch EventSub integration in `src/lib/streaming/TwitchEventSub.ts` — robust reconnection, event dedup, subscription lifecycle management, error telemetry
- [x] Add stream health dashboard to `src/app/monitor/page.tsx` — FPS, bitrate, dropped frames, viewer count, encoder load, auto-quality adjustment status
- [x] Implement Azure/local TTS fallbacks in `src/lib/streaming/LLMNarrator.ts` — replace stubs with working implementations, auto-fallback chain: ElevenLabs → Azure → browser SpeechSynthesis

### Phase 9 - Performance & Scalability
- [x] Optimize WorldCanvas rendering with WebGL path in `src/components/WebGLCanvas.tsx` — make WebGL the default renderer for >200 Animae, auto-fallback to Canvas 2D
- [x] Connect weather data to emergent audio in `src/hooks/useEmergentAudio.ts` — wire real `WeatherEvent` intensity to `weatherIntensity` param instead of hardcoded 0.3
- [x] Add chunk-based rendering culling to `src/components/WorldCanvas.tsx` — only render visible chunks using `ChunkManager`, reduce draw calls for large worlds
- [x] Profile and optimize 24/7 memory stability — add memory watermark tracking to `src/app/monitor/page.tsx`, tune `MemoryPruning.ts` thresholds, add leak detection alerts

### Phase 10 - Hardening & Polish

#### 10a - Test Coverage (critical untested paths)
- [x] Add streaming pipeline unit tests in `src/lib/streaming/__tests__/StreamManager.test.ts` — mock FFmpeg/canvas, test start/stop/reconnect lifecycle, frame encoding, HLS segment generation
- [x] Add API route tests in `src/app/api/__tests__/health.test.ts` — test `/api/health` full/quick/metrics responses, verify all component health checks return valid shapes
- [x] Add audio system tests in `src/lib/audio/__tests__/EmergentAudio.test.ts` — mock AudioContext, test soundscape calculations, verify `calculateSoundscape` weather integration
- [x] Add hook tests in `src/hooks/__tests__/useTimeline.test.ts` and `useLineage.test.ts` — test data transformations, edge cases (empty data, missing fields), cleanup on unmount

#### 10b - Resilience & Error Recovery
- [x] Add exponential backoff retry to `src/lib/kronos/LLMBridge.ts` — replace immediate `StubLLMBridge` fallback with 3-retry backoff (1s, 4s, 16s) before stubbing, add circuit breaker for rate limits
- [x] Implement proper Azure TTS in `src/lib/streaming/LLMNarrator.ts` — replace stub with working Azure Cognitive Services Speech SDK, read credentials from `AZURE_SPEECH_KEY`/`AZURE_SPEECH_REGION` env vars
- [x] Add error boundary wrapper component in `src/components/ErrorBoundary.tsx` — catch render errors in Sidebar/DeepZoom/Timeline, show graceful fallback UI instead of blank screen
- [x] Add health-check based auto-recovery to `src/lib/streaming/StreamManager.ts` — if FPS drops below 50% of target for 30s, auto-restart encoder; if 3 restarts fail, degrade to lower quality

#### 10c - Accessibility (WCAG 2.1 Level A)
- [x] Add ARIA labels to `src/components/Sidebar.tsx` — `aria-selected`/`aria-controls` on tab buttons, `role="tablist"`/`role="tabpanel"`, keyboard arrow navigation between tabs
- [x] Add ARIA labels to `src/components/MapLegend.tsx` — `aria-label` on all toggle buttons, `aria-expanded` on collapsible groups, `role="switch"` on layer toggles
- [x] Add ARIA labels to `src/components/CosmoHUD.tsx` — `aria-live="polite"` on notification area, `role="alert"` on dismissable cards, `aria-label` on action buttons
- [x] Add canvas accessibility to `src/components/WorldCanvas.tsx` — `role="img"` with `aria-label` describing current scene, hidden live region announcing camera shot changes and cosmic events

#### 10d - Configuration & Cleanup
- [x] Centralize color constants in `src/lib/config/theme.ts` — extract all hardcoded `#hex`/`rgba()` from DeepZoomOverlay, WorldCanvas, Sidebar into a single theme object, reference via `THEME.colors.*`
- [x] Consolidate world dimension constants — remove duplicated `WORLD_WIDTH=80`/`WORLD_HEIGHT=60` from WorldCanvas.tsx and WebGLCanvas.tsx, import from `src/lib/engine/constants.ts` `WORLD` instead
- [x] Move all service timeouts/URLs to `src/lib/config/services.ts` — Ollama URL, Gemini timeout, ElevenLabs model ID, Azure region; validate at startup with clear error messages for missing env vars
- [x] Clean up feature flags in `src/lib/engine/constants.ts` — remove `HLS_STREAMING: false` (now enabled), audit `TOOL_SYSTEM` and `INFINITE_WORLD` integration status, add JSDoc with actual integration state
