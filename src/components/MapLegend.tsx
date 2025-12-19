'use client'

/**
 * VAEL - Map Legend Component
 *
 * Mostra una legenda visiva per distinguere:
 * - Animae (entità viventi)
 * - Risorse Organiche (cibo, materia vivente)
 * - Risorse Inorganiche (minerali, cristalli)
 * - Risorse Aliene (materiali esotici di VAEL)
 * - Effetti Meteo
 *
 * Include toggle per mostrare/nascondere layer.
 */

import { useState } from 'react'
import { WeatherSnapshot } from '@/hooks/useVael'

// ============================================================================
// TYPES
// ============================================================================

export interface LayerVisibility {
  // Core layers
  animae: boolean
  resourcesOrganic: boolean
  resourcesInorganic: boolean
  resourcesAlien: boolean
  weather: boolean
  // Advanced layers (PR #6)
  cognition: boolean     // Neural connections, interaction ranges
  culture: boolean       // Glyphs, rituals, traditions
  narrative: boolean     // Event highlights, story markers
}

interface MapLegendProps {
  activeWeather: WeatherSnapshot[]
  layerVisibility: LayerVisibility
  onLayerToggle: (layer: keyof LayerVisibility) => void
  compact?: boolean
}

// ============================================================================
// CONSTANTS - Categorizzazione risorse
// ============================================================================

export const RESOURCE_CATEGORIES = {
  organic: {
    types: ['organic', 'dreamEssence'],
    label: 'Organico',
    description: 'Materia vivente, nutrimento',
    color: 'hsl(90, 60%, 45%)',
    bgColor: 'bg-green-500/20',
    borderColor: 'border-green-500',
    icon: '🌿',
  },
  inorganic: {
    types: ['mineral', 'liquid'],
    label: 'Inorganico',
    description: 'Minerali, acqua',
    color: 'hsl(210, 50%, 50%)',
    bgColor: 'bg-blue-500/20',
    borderColor: 'border-blue-500',
    icon: '💎',
  },
  alien: {
    types: ['crystalEnergy', 'voidMatter', 'timeSand', 'quantumFlux'],
    label: 'Alieno',
    description: 'Materiali esotici di VAEL',
    color: 'hsl(280, 70%, 60%)',
    bgColor: 'bg-purple-500/20',
    borderColor: 'border-purple-500',
    icon: '✨',
  },
} as const

export const WEATHER_INFO: Record<string, { label: string; icon: string; color: string }> = {
  clear: { label: 'Sereno', icon: '☀️', color: 'text-yellow-400' },
  wind: { label: 'Vento', icon: '💨', color: 'text-cyan-400' },
  rain: { label: 'Pioggia', icon: '🌧️', color: 'text-blue-400' },
  gravityStorm: { label: 'Tempesta Gravitazionale', icon: '🌀', color: 'text-purple-400' },
  timeRipple: { label: 'Increspatura Temporale', icon: '⏳', color: 'text-amber-400' },
  voidBreeze: { label: 'Brezza del Vuoto', icon: '🌌', color: 'text-indigo-400' },
  crystalShower: { label: 'Pioggia di Cristalli', icon: '💎', color: 'text-cyan-300' },
  dreamFog: { label: 'Nebbia Onirica', icon: '🌫️', color: 'text-pink-400' },
  quantumFlicker: { label: 'Sfarfallio Quantistico', icon: '⚡', color: 'text-violet-400' },
}

// ============================================================================
// COMPONENT
// ============================================================================

export default function MapLegend({
  activeWeather,
  layerVisibility,
  onLayerToggle,
  compact = false,
}: MapLegendProps) {
  const [isExpanded, setIsExpanded] = useState(!compact)

  // Filtra meteo attivo (escludi clear)
  const significantWeather = activeWeather.filter(w => w.type !== 'clear')

  return (
    <div className="absolute bottom-4 left-4 z-10">
      {/* Toggle Button */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="mb-2 flex items-center gap-2 rounded-lg bg-black/80 px-3 py-2 text-sm text-white/80 backdrop-blur-sm transition-colors hover:bg-black/90 hover:text-white"
      >
        <LegendIcon />
        <span>Legenda</span>
        <span className={`transition-transform ${isExpanded ? 'rotate-180' : ''}`}>▼</span>
      </button>

      {/* Legend Panel */}
      {isExpanded && (
        <div className="rounded-lg border border-white/10 bg-black/90 p-4 backdrop-blur-sm">
          {/* Title */}
          <h3 className="mb-3 text-sm font-semibold text-white">Elementi del Mondo</h3>

          {/* Animae */}
          <LegendItem
            icon={<AnimaIcon />}
            label="Animae"
            description="Entità viventi"
            color="text-white"
            isActive={layerVisibility.animae}
            onToggle={() => onLayerToggle('animae')}
          />

          {/* Divider */}
          <div className="my-3 border-t border-white/10" />

          {/* Resources Section */}
          <div className="mb-2 text-xs font-medium text-white/50">RISORSE</div>

          {/* Organic */}
          <LegendItem
            icon={<span className="text-lg">{RESOURCE_CATEGORIES.organic.icon}</span>}
            label={RESOURCE_CATEGORIES.organic.label}
            description={RESOURCE_CATEGORIES.organic.description}
            color="text-green-400"
            colorDot="bg-green-500"
            isActive={layerVisibility.resourcesOrganic}
            onToggle={() => onLayerToggle('resourcesOrganic')}
          />

          {/* Inorganic */}
          <LegendItem
            icon={<span className="text-lg">{RESOURCE_CATEGORIES.inorganic.icon}</span>}
            label={RESOURCE_CATEGORIES.inorganic.label}
            description={RESOURCE_CATEGORIES.inorganic.description}
            color="text-blue-400"
            colorDot="bg-blue-500"
            isActive={layerVisibility.resourcesInorganic}
            onToggle={() => onLayerToggle('resourcesInorganic')}
          />

          {/* Alien */}
          <LegendItem
            icon={<span className="text-lg">{RESOURCE_CATEGORIES.alien.icon}</span>}
            label={RESOURCE_CATEGORIES.alien.label}
            description={RESOURCE_CATEGORIES.alien.description}
            color="text-purple-400"
            colorDot="bg-purple-500"
            isActive={layerVisibility.resourcesAlien}
            onToggle={() => onLayerToggle('resourcesAlien')}
          />

          {/* Divider */}
          <div className="my-3 border-t border-white/10" />

          {/* Weather Section */}
          <div className="mb-2 text-xs font-medium text-white/50">METEO</div>

          <LegendItem
            icon={<WeatherIcon />}
            label="Effetti Meteo"
            description={
              significantWeather.length > 0
                ? significantWeather.map(w => WEATHER_INFO[w.type]?.label || w.type).join(', ')
                : 'Nessun evento attivo'
            }
            color={significantWeather.length > 0 ? 'text-cyan-400' : 'text-white/50'}
            isActive={layerVisibility.weather}
            onToggle={() => onLayerToggle('weather')}
            badge={significantWeather.length > 0 ? significantWeather.length : undefined}
          />

          {/* Active Weather Details */}
          {significantWeather.length > 0 && layerVisibility.weather && (
            <div className="mt-2 space-y-1 pl-6">
              {significantWeather.slice(0, 3).map((w, i) => {
                const info = WEATHER_INFO[w.type]
                return (
                  <div key={i} className={`flex items-center gap-2 text-xs ${info?.color || 'text-white/50'}`}>
                    <span>{info?.icon || '?'}</span>
                    <span>{info?.label || w.type}</span>
                    <span className="text-white/30">({(w.intensity * 100).toFixed(0)}%)</span>
                  </div>
                )
              })}
              {significantWeather.length > 3 && (
                <div className="text-xs text-white/30">
                  +{significantWeather.length - 3} altri eventi
                </div>
              )}
            </div>
          )}

          {/* Divider */}
          <div className="my-3 border-t border-white/10" />

          {/* Advanced Layers Section (PR #6) */}
          <div className="mb-2 text-xs font-medium text-white/50">AVANZATO</div>

          {/* Cognition Layer */}
          <LegendItem
            icon={<CognitionIcon />}
            label="Cognizione"
            description="Connessioni neurali, range interazione"
            color="text-amber-400"
            colorDot="bg-amber-500"
            isActive={layerVisibility.cognition}
            onToggle={() => onLayerToggle('cognition')}
          />

          {/* Culture Layer */}
          <LegendItem
            icon={<CultureIcon />}
            label="Cultura"
            description="Glifi, rituali, tradizioni"
            color="text-rose-400"
            colorDot="bg-rose-500"
            isActive={layerVisibility.culture}
            onToggle={() => onLayerToggle('culture')}
          />

          {/* Narrative Layer */}
          <LegendItem
            icon={<NarrativeIcon />}
            label="Narrativa"
            description="Eventi significativi, marcatori storia"
            color="text-emerald-400"
            colorDot="bg-emerald-500"
            isActive={layerVisibility.narrative}
            onToggle={() => onLayerToggle('narrative')}
          />

          {/* Toggle All */}
          <div className="mt-4 flex gap-2">
            <button
              onClick={() => {
                const allVisible = Object.values(layerVisibility).every(v => v)
                const keys: (keyof LayerVisibility)[] = [
                  'animae',
                  'resourcesOrganic',
                  'resourcesInorganic',
                  'resourcesAlien',
                  'weather',
                  'cognition',
                  'culture',
                  'narrative',
                ]
                keys.forEach(k => {
                  if (allVisible ? layerVisibility[k] : !layerVisibility[k]) {
                    onLayerToggle(k)
                  }
                })
              }}
              className="flex-1 rounded bg-white/10 px-2 py-1 text-xs text-white/70 transition-colors hover:bg-white/20 hover:text-white"
            >
              {Object.values(layerVisibility).every(v => v) ? 'Nascondi Tutti' : 'Mostra Tutti'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// ============================================================================
// SUB-COMPONENTS
// ============================================================================

interface LegendItemProps {
  icon: React.ReactNode
  label: string
  description: string
  color: string
  colorDot?: string
  isActive: boolean
  onToggle: () => void
  badge?: number
}

function LegendItem({
  icon,
  label,
  description,
  color,
  colorDot,
  isActive,
  onToggle,
  badge,
}: LegendItemProps) {
  return (
    <button
      onClick={onToggle}
      className={`flex w-full items-center gap-3 rounded px-2 py-1.5 text-left transition-all ${
        isActive
          ? 'bg-white/5 hover:bg-white/10'
          : 'opacity-40 hover:opacity-60'
      }`}
    >
      {/* Icon/Dot */}
      <div className="flex h-6 w-6 items-center justify-center">
        {colorDot ? (
          <span className={`h-3 w-3 rounded-full ${colorDot} ${isActive ? '' : 'opacity-50'}`} />
        ) : (
          icon
        )}
      </div>

      {/* Text */}
      <div className="flex-1">
        <div className={`text-sm font-medium ${isActive ? color : 'text-white/50'}`}>
          {label}
          {badge !== undefined && (
            <span className="ml-2 rounded bg-cyan-500/20 px-1.5 py-0.5 text-xs text-cyan-400">
              {badge}
            </span>
          )}
        </div>
        <div className="text-xs text-white/40">{description}</div>
      </div>

      {/* Toggle indicator */}
      <div className={`h-4 w-4 rounded border ${isActive ? 'border-white/40 bg-white/20' : 'border-white/20'}`}>
        {isActive && (
          <svg className="h-4 w-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
          </svg>
        )}
      </div>
    </button>
  )
}

// ============================================================================
// ICONS
// ============================================================================

function LegendIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7"
      />
    </svg>
  )
}

function AnimaIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none">
      {/* Glow circle */}
      <circle cx="12" cy="12" r="10" fill="url(#animaGlow)" />
      {/* Core */}
      <circle cx="12" cy="12" r="5" fill="white" opacity="0.9" />
      {/* Gradient def */}
      <defs>
        <radialGradient id="animaGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="white" stopOpacity="0.8" />
          <stop offset="50%" stopColor="white" stopOpacity="0.3" />
          <stop offset="100%" stopColor="white" stopOpacity="0" />
        </radialGradient>
      </defs>
    </svg>
  )
}

function WeatherIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
        d="M3 15h4l3-9 4 12 3-6h4"
        className="text-cyan-400"
      />
    </svg>
  )
}

function CognitionIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor">
      {/* Brain/neural network icon */}
      <circle cx="12" cy="8" r="2" strokeWidth={1.5} className="text-amber-400" />
      <circle cx="6" cy="14" r="2" strokeWidth={1.5} className="text-amber-400" />
      <circle cx="18" cy="14" r="2" strokeWidth={1.5} className="text-amber-400" />
      <circle cx="12" cy="18" r="2" strokeWidth={1.5} className="text-amber-400" />
      <path strokeLinecap="round" strokeWidth={1} d="M12 10v6M8 13l3-4M16 13l-3-4M9 16l3 1M15 16l-3 1" className="text-amber-300/60" />
    </svg>
  )
}

function CultureIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor">
      {/* Glyph/ritual symbol */}
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
        d="M12 3v4M12 17v4M3 12h4M17 12h4M7 7l2 2M15 15l2 2M7 17l2-2M15 9l2-2"
        className="text-rose-400"
      />
      <circle cx="12" cy="12" r="3" strokeWidth={1.5} className="text-rose-400" />
    </svg>
  )
}

function NarrativeIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor">
      {/* Story/event marker icon */}
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
        d="M12 2l3 7h7l-5.5 4.5 2 7L12 16l-6.5 4.5 2-7L2 9h7l3-7z"
        className="text-emerald-400"
      />
    </svg>
  )
}

// ============================================================================
// UTILITY - Categorizza una risorsa
// ============================================================================

export function getResourceCategory(type: string): 'organic' | 'inorganic' | 'alien' {
  if (RESOURCE_CATEGORIES.organic.types.includes(type as any)) return 'organic'
  if (RESOURCE_CATEGORIES.inorganic.types.includes(type as any)) return 'inorganic'
  return 'alien'
}

/**
 * Restituisce colori specifici per categoria risorsa
 */
export function getResourceCategoryColors(category: 'organic' | 'inorganic' | 'alien') {
  const cat = RESOURCE_CATEGORIES[category]
  return {
    // Hue ranges per categoria
    organic: { hue: [70, 120], saturation: [50, 70], lightness: [40, 55] },
    inorganic: { hue: [190, 230], saturation: [40, 60], lightness: [45, 60] },
    alien: { hue: [260, 320], saturation: [60, 80], lightness: [50, 65] },
  }[category]
}
