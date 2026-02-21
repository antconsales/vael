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
- [ ] Add camera backend toggle to `src/app/interactive/page.tsx` — UI control (dropdown or button group) to switch between Smart/Gemini/FunctionGemma camera modes at runtime
- [ ] Add FunctionGemma status indicator to header — show connection status (green=online, gray=fallback) and latency in the top stats bar
- [ ] Update `src/hooks/useGeminiNarrator.ts` to support FunctionGemma narration routing — detect VAEL_LLM_PROVIDER env and use FunctionGemmaLLMBridge when set

### Phase 2 - Camera UX Polish
- [ ] Add camera shot type HUD overlay to `src/components/WorldCanvas.tsx` — show current shot type, reason, and duration as a subtle overlay (bottom-right, fade in/out)
- [ ] Implement smooth camera transition easing in `src/hooks/useSmartCamera.ts` — replace linear interpolation with ease-in-out cubic for tilt/orbit transitions
- [ ] Add camera history trail to `src/components/Sidebar.tsx` — new tab showing last 10 camera decisions with shot type icons and reasons
- [ ] Wire FunctionGemma director stats into `src/app/monitor/page.tsx` — add panel showing FunctionGemma calls vs fallback ratio, average latency, error count

### Phase 3 - Interactive Controls Modernization
- [ ] Redesign `src/components/Sidebar.tsx` tab navigation — replace text tabs with icon-based tab bar (Lucide icons), smooth animated underline, better touch targets
- [ ] Add Anima quick-actions to `src/components/WorldCanvas.tsx` — right-click/long-press context menu on Anima: Focus Camera, View Details, Gift Energy, Communicate
- [ ] Improve `src/components/MapLegend.tsx` — collapsible groups, animated toggles, layer opacity sliders instead of on/off
- [ ] Add keyboard shortcuts to `src/app/interactive/page.tsx` — Space: pause camera auto-mode, 1-7: select camera shot type, F: fullscreen, M: mute, Tab: toggle sidebar

### Phase 4 - Visual Polish & Streaming UX
- [ ] Add glass-morphism effects to `src/components/Sidebar.tsx` and `src/components/MapLegend.tsx` — backdrop-blur, subtle border glow, refined opacity layers
- [ ] Improve `src/components/CosmoHUD.tsx` — animated entry/exit for HUD cards, stacking animations, auto-dismiss with progress bar
- [ ] Add cinematic letterbox mode to `src/components/WorldCanvas.tsx` — optional 21:9 aspect ratio bars for streaming, triggered during dramatic camera moments
- [ ] Refine `src/components/StreamOverlay.tsx` — add FunctionGemma camera info, shot type indicator, current protagonist name with fade transitions

### Phase 5 - Testing & Validation
- [ ] Add integration test for FunctionGemma ↔ WorldCanvas pipeline in `src/components/__tests__/WorldCanvas.test.tsx` — mock Ollama responses, verify camera state updates
- [ ] Add e2e smoke test for camera backend switching — verify all 3 backends (smart/gemini/functiongemma) produce valid CameraShot objects
- [ ] Run full test suite (`npx vitest run`) and fix any regressions from Phase 1-4 changes
- [ ] Manual QA: verify 24/7 streaming mode (`/stream`) works with FunctionGemma camera — no crashes, smooth transitions, fallback works when Ollama stops
