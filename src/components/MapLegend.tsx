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
  const [isExpanded, setIsExpanded] = useState(false) // Start collapsed for cleaner UI

  // Filtra meteo attivo (escludi clear)
  const significantWeather = activeWeather.filter(w => w.type !== 'clear')

  // Compact icon bar (default view)
  if (!isExpanded) {
    return (
      <div className="absolute bottom-4 left-4 z-10">
        <div className="flex items-center gap-1 rounded-lg bg-black/70 backdrop-blur-sm p-1.5">
          {/* Expand button */}
          <button
            onClick={() => setIsExpanded(true)}
            className="p-1.5 rounded hover:bg-white/10 transition-colors"
            title="Espandi legenda"
          >
            <LegendIcon />
          </button>

          <div className="w-px h-5 bg-white/20 mx-1" />

          {/* Quick toggles - icon only */}
          <IconToggle
            active={layerVisibility.animae}
            onClick={() => onLayerToggle('animae')}
            title="Animae"
            color="white"
          >
            <AnimaIcon />
          </IconToggle>

          <IconToggle
            active={layerVisibility.resourcesOrganic || layerVisibility.resourcesInorganic || layerVisibility.resourcesAlien}
            onClick={() => {
              // Toggle all resources together
              const anyActive = layerVisibility.resourcesOrganic || layerVisibility.resourcesInorganic || layerVisibility.resourcesAlien
              if (anyActive) {
                if (layerVisibility.resourcesOrganic) onLayerToggle('resourcesOrganic')
                if (layerVisibility.resourcesInorganic) onLayerToggle('resourcesInorganic')
                if (layerVisibility.resourcesAlien) onLayerToggle('resourcesAlien')
              } else {
                if (!layerVisibility.resourcesOrganic) onLayerToggle('resourcesOrganic')
                if (!layerVisibility.resourcesInorganic) onLayerToggle('resourcesInorganic')
                if (!layerVisibility.resourcesAlien) onLayerToggle('resourcesAlien')
              }
            }}
            title="Risorse"
            color="green"
          >
            <span className="text-sm">◆</span>
          </IconToggle>

          <IconToggle
            active={layerVisibility.weather}
            onClick={() => onLayerToggle('weather')}
            title={significantWeather.length > 0 ? `Meteo (${significantWeather.length})` : 'Meteo'}
            color="cyan"
            badge={significantWeather.length > 0 ? significantWeather.length : undefined}
          >
            <WeatherIcon />
          </IconToggle>

          <IconToggle
            active={layerVisibility.narrative}
            onClick={() => onLayerToggle('narrative')}
            title="Narrativa"
            color="emerald"
          >
            <NarrativeIcon />
          </IconToggle>
        </div>
      </div>
    )
  }

  // Expanded panel
  return (
    <div className="absolute bottom-4 left-4 z-10">
      <div className="rounded-lg border border-white/10 bg-black/90 p-3 backdrop-blur-sm max-w-[280px]">
        {/* Header with collapse button */}
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-white/70">Layer</span>
          <button
            onClick={() => setIsExpanded(false)}
            className="text-white/50 hover:text-white text-lg leading-none"
          >
            ×
          </button>
        </div>

        {/* Compact layer grid */}
        <div className="grid grid-cols-2 gap-1.5">
          <CompactToggle
            label="Animae"
            active={layerVisibility.animae}
            onClick={() => onLayerToggle('animae')}
            color="white"
          />
          <CompactToggle
            label="Organico"
            active={layerVisibility.resourcesOrganic}
            onClick={() => onLayerToggle('resourcesOrganic')}
            color="green"
          />
          <CompactToggle
            label="Minerali"
            active={layerVisibility.resourcesInorganic}
            onClick={() => onLayerToggle('resourcesInorganic')}
            color="blue"
          />
          <CompactToggle
            label="Alieno"
            active={layerVisibility.resourcesAlien}
            onClick={() => onLayerToggle('resourcesAlien')}
            color="purple"
          />
          <CompactToggle
            label={`Meteo${significantWeather.length > 0 ? ` (${significantWeather.length})` : ''}`}
            active={layerVisibility.weather}
            onClick={() => onLayerToggle('weather')}
            color="cyan"
          />
          <CompactToggle
            label="Narrativa"
            active={layerVisibility.narrative}
            onClick={() => onLayerToggle('narrative')}
            color="emerald"
          />
        </div>

        {/* Advanced toggles (collapsed by default) */}
        <details className="mt-2">
          <summary className="text-xs text-white/40 cursor-pointer hover:text-white/60">
            Avanzato
          </summary>
          <div className="grid grid-cols-2 gap-1.5 mt-1.5">
            <CompactToggle
              label="Cognizione"
              active={layerVisibility.cognition}
              onClick={() => onLayerToggle('cognition')}
              color="amber"
            />
            <CompactToggle
              label="Cultura"
              active={layerVisibility.culture}
              onClick={() => onLayerToggle('culture')}
              color="rose"
            />
          </div>
        </details>
      </div>
    </div>
  )
}

// Compact icon toggle for the collapsed bar
function IconToggle({
  active,
  onClick,
  title,
  color,
  children,
  badge,
}: {
  active: boolean
  onClick: () => void
  title: string
  color: string
  children: React.ReactNode
  badge?: number
}) {
  const colorClasses: Record<string, string> = {
    white: 'text-white',
    green: 'text-green-400',
    blue: 'text-blue-400',
    purple: 'text-purple-400',
    cyan: 'text-cyan-400',
    emerald: 'text-emerald-400',
    amber: 'text-amber-400',
    rose: 'text-rose-400',
  }

  return (
    <button
      onClick={onClick}
      title={title}
      className={`relative p-1.5 rounded transition-all ${
        active
          ? `${colorClasses[color]} bg-white/10`
          : 'text-white/30 hover:text-white/50 hover:bg-white/5'
      }`}
    >
      {children}
      {badge !== undefined && badge > 0 && (
        <span className="absolute -top-1 -right-1 bg-cyan-500 text-[10px] text-white rounded-full w-4 h-4 flex items-center justify-center">
          {badge}
        </span>
      )}
    </button>
  )
}

// Compact toggle button for expanded panel
function CompactToggle({
  label,
  active,
  onClick,
  color,
}: {
  label: string
  active: boolean
  onClick: () => void
  color: string
}) {
  const colorClasses: Record<string, { bg: string; text: string }> = {
    white: { bg: 'bg-white/20', text: 'text-white' },
    green: { bg: 'bg-green-500/20', text: 'text-green-400' },
    blue: { bg: 'bg-blue-500/20', text: 'text-blue-400' },
    purple: { bg: 'bg-purple-500/20', text: 'text-purple-400' },
    cyan: { bg: 'bg-cyan-500/20', text: 'text-cyan-400' },
    emerald: { bg: 'bg-emerald-500/20', text: 'text-emerald-400' },
    amber: { bg: 'bg-amber-500/20', text: 'text-amber-400' },
    rose: { bg: 'bg-rose-500/20', text: 'text-rose-400' },
  }

  const colors = colorClasses[color] || colorClasses.white

  return (
    <button
      onClick={onClick}
      className={`px-2 py-1 rounded text-xs transition-all ${
        active
          ? `${colors.bg} ${colors.text}`
          : 'bg-white/5 text-white/40 hover:bg-white/10 hover:text-white/60'
      }`}
    >
      {label}
    </button>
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
