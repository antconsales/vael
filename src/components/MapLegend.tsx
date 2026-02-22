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

export type LayerOpacity = Partial<Record<keyof LayerVisibility, number>>

interface MapLegendProps {
  activeWeather: WeatherSnapshot[]
  layerVisibility: LayerVisibility
  onLayerToggle: (layer: keyof LayerVisibility) => void
  layerOpacity?: LayerOpacity
  onLayerOpacityChange?: (layer: keyof LayerVisibility, opacity: number) => void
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
  layerOpacity,
  onLayerOpacityChange,
  compact = false,
}: MapLegendProps) {
  const [isExpanded, setIsExpanded] = useState(false) // Start collapsed for cleaner UI
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    entities: true,
    resources: true,
    effects: false,
    advanced: false,
  })

  const toggleGroup = (group: string) => {
    setExpandedGroups(prev => ({ ...prev, [group]: !prev[group] }))
  }

  // Filtra meteo attivo (escludi clear)
  const significantWeather = activeWeather.filter(w => w.type !== 'clear')

  // Compact icon bar (default view)
  if (!isExpanded) {
    return (
      <div className="absolute bottom-4 left-4 z-10">
        <div className="flex items-center gap-1 rounded-lg bg-black/40 backdrop-blur-xl border border-white/[0.08] shadow-[0_8px_32px_rgba(0,0,0,0.4)] p-1.5">
          {/* Expand button */}
          <button
            onClick={() => setIsExpanded(true)}
            className="p-1.5 rounded hover:bg-white/10 transition-colors"
            aria-label="Espandi legenda layer"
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

  // Expanded panel with collapsible groups
  return (
    <div className="absolute bottom-4 left-4 z-10">
      <div className="rounded-lg border border-white/[0.08] bg-black/50 p-3 backdrop-blur-xl shadow-[0_8px_32px_rgba(0,0,0,0.4)] max-w-[280px]">
        {/* Header with collapse button */}
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-white/70">Layer</span>
          <button
            onClick={() => setIsExpanded(false)}
            aria-label="Chiudi legenda"
            className="text-white/50 hover:text-white text-lg leading-none"
          >
            ×
          </button>
        </div>

        <div className="space-y-1">
          {/* Entities Group */}
          <CollapsibleGroup
            label="Entità"
            expanded={expandedGroups.entities}
            onToggle={() => toggleGroup('entities')}
          >
            <LayerRow
              label="Animae"
              active={layerVisibility.animae}
              onToggle={() => onLayerToggle('animae')}
              color="white"
              opacity={layerOpacity?.animae}
              onOpacityChange={onLayerOpacityChange ? (v) => onLayerOpacityChange('animae', v) : undefined}
            />
          </CollapsibleGroup>

          {/* Resources Group */}
          <CollapsibleGroup
            label="Risorse"
            expanded={expandedGroups.resources}
            onToggle={() => toggleGroup('resources')}
          >
            <LayerRow
              label="Organico"
              active={layerVisibility.resourcesOrganic}
              onToggle={() => onLayerToggle('resourcesOrganic')}
              color="green"
              opacity={layerOpacity?.resourcesOrganic}
              onOpacityChange={onLayerOpacityChange ? (v) => onLayerOpacityChange('resourcesOrganic', v) : undefined}
            />
            <LayerRow
              label="Minerali"
              active={layerVisibility.resourcesInorganic}
              onToggle={() => onLayerToggle('resourcesInorganic')}
              color="blue"
              opacity={layerOpacity?.resourcesInorganic}
              onOpacityChange={onLayerOpacityChange ? (v) => onLayerOpacityChange('resourcesInorganic', v) : undefined}
            />
            <LayerRow
              label="Alieno"
              active={layerVisibility.resourcesAlien}
              onToggle={() => onLayerToggle('resourcesAlien')}
              color="purple"
              opacity={layerOpacity?.resourcesAlien}
              onOpacityChange={onLayerOpacityChange ? (v) => onLayerOpacityChange('resourcesAlien', v) : undefined}
            />
          </CollapsibleGroup>

          {/* Effects Group */}
          <CollapsibleGroup
            label={`Effetti${significantWeather.length > 0 ? ` (${significantWeather.length})` : ''}`}
            expanded={expandedGroups.effects}
            onToggle={() => toggleGroup('effects')}
          >
            <LayerRow
              label="Meteo"
              active={layerVisibility.weather}
              onToggle={() => onLayerToggle('weather')}
              color="cyan"
              opacity={layerOpacity?.weather}
              onOpacityChange={onLayerOpacityChange ? (v) => onLayerOpacityChange('weather', v) : undefined}
            />
            <LayerRow
              label="Narrativa"
              active={layerVisibility.narrative}
              onToggle={() => onLayerToggle('narrative')}
              color="emerald"
              opacity={layerOpacity?.narrative}
              onOpacityChange={onLayerOpacityChange ? (v) => onLayerOpacityChange('narrative', v) : undefined}
            />
          </CollapsibleGroup>

          {/* Advanced Group */}
          <CollapsibleGroup
            label="Avanzato"
            expanded={expandedGroups.advanced}
            onToggle={() => toggleGroup('advanced')}
          >
            <LayerRow
              label="Cognizione"
              active={layerVisibility.cognition}
              onToggle={() => onLayerToggle('cognition')}
              color="amber"
              opacity={layerOpacity?.cognition}
              onOpacityChange={onLayerOpacityChange ? (v) => onLayerOpacityChange('cognition', v) : undefined}
            />
            <LayerRow
              label="Cultura"
              active={layerVisibility.culture}
              onToggle={() => onLayerToggle('culture')}
              color="rose"
              opacity={layerOpacity?.culture}
              onOpacityChange={onLayerOpacityChange ? (v) => onLayerOpacityChange('culture', v) : undefined}
            />
          </CollapsibleGroup>
        </div>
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
      role="switch"
      aria-checked={active}
      aria-label={title}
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
// COLLAPSIBLE GROUP & LAYER ROW
// ============================================================================

function CollapsibleGroup({
  label,
  expanded,
  onToggle,
  children,
}: {
  label: string
  expanded: boolean
  onToggle: () => void
  children: React.ReactNode
}) {
  return (
    <div>
      <button
        onClick={onToggle}
        aria-expanded={expanded}
        className="w-full flex items-center justify-between px-1 py-1 text-[11px] font-medium text-white/50 hover:text-white/70 transition-colors"
      >
        <span className="uppercase tracking-wider">{label}</span>
        <span className={`text-[10px] transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}>▾</span>
      </button>
      <div
        className={`overflow-hidden transition-all duration-200 ${
          expanded ? 'max-h-[200px] opacity-100' : 'max-h-0 opacity-0'
        }`}
      >
        <div className="space-y-0.5 pb-1">
          {children}
        </div>
      </div>
    </div>
  )
}

function AnimatedToggle({ active, onClick, color }: { active: boolean; onClick: () => void; color: string }) {
  const colorMap: Record<string, string> = {
    white: 'bg-white',
    green: 'bg-green-400',
    blue: 'bg-blue-400',
    purple: 'bg-purple-400',
    cyan: 'bg-cyan-400',
    emerald: 'bg-emerald-400',
    amber: 'bg-amber-400',
    rose: 'bg-rose-400',
  }

  return (
    <button
      onClick={onClick}
      role="switch"
      aria-checked={active}
      className={`relative w-7 h-4 rounded-full transition-colors duration-200 flex-shrink-0 ${
        active ? `${colorMap[color] || 'bg-white'} bg-opacity-40` : 'bg-white/10'
      }`}
    >
      <span
        className={`absolute top-0.5 h-3 w-3 rounded-full transition-all duration-200 ${
          active
            ? `left-3.5 ${colorMap[color] || 'bg-white'}`
            : 'left-0.5 bg-white/40'
        }`}
      />
    </button>
  )
}

function LayerRow({
  label,
  active,
  onToggle,
  color,
  opacity,
  onOpacityChange,
}: {
  label: string
  active: boolean
  onToggle: () => void
  color: string
  opacity?: number
  onOpacityChange?: (value: number) => void
}) {
  const colorTextMap: Record<string, string> = {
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
    <div className="flex items-center gap-2 px-1 py-0.5">
      <AnimatedToggle active={active} onClick={onToggle} color={color} />
      <span className={`text-xs flex-1 ${active ? colorTextMap[color] || 'text-white' : 'text-white/30'}`}>
        {label}
      </span>
      {onOpacityChange && active && (
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round((opacity ?? 1) * 100)}
          onChange={(e) => onOpacityChange(Number(e.target.value) / 100)}
          aria-label={`Opacità layer ${label}`}
          className="w-14 h-1 accent-white/60 cursor-pointer"
        />
      )}
    </div>
  )
}

// ============================================================================
// SUB-COMPONENTS (legacy)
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
