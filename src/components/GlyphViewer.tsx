/**
 * VAEL - Glyph Viewer Component
 *
 * Visualizza i glifi nel linguaggio emergente delle Animae.
 * Ogni glifo e' una griglia 3x3 di celle che rappresenta un simbolo.
 */

'use client'

import { Glyph } from '@/lib/types'

interface GlyphViewerProps {
  glyph: Glyph
  size?: 'sm' | 'md' | 'lg'
  showMeaning?: boolean
  onClick?: () => void
}

const MEANING_LABELS: Record<string, string> = {
  self: 'Io',
  other: 'Tu',
  place: 'Luogo',
  energy: 'Energia',
  danger: 'Pericolo',
  friend: 'Amico',
  joy: 'Gioia',
  sadness: 'Tristezza',
  question: 'Domanda',
  greeting: 'Saluto',
  abstract: 'Astratto',
}

const MEANING_COLORS: Record<string, string> = {
  self: '#60a5fa',      // blue
  other: '#a78bfa',     // purple
  place: '#34d399',     // green
  energy: '#fbbf24',    // yellow
  danger: '#f87171',    // red
  friend: '#f472b6',    // pink
  joy: '#fcd34d',       // amber
  sadness: '#6b7280',   // gray
  question: '#38bdf8',  // sky
  greeting: '#a3e635',  // lime
  abstract: '#e879f9',  // fuchsia
}

export function GlyphViewer({ glyph, size = 'md', showMeaning = true, onClick }: GlyphViewerProps) {
  const sizeClasses = {
    sm: 'w-8 h-8',
    md: 'w-12 h-12',
    lg: 'w-20 h-20',
  }

  const cellSizeClasses = {
    sm: 'w-2 h-2',
    md: 'w-3 h-3',
    lg: 'w-5 h-5',
  }

  const color = MEANING_COLORS[glyph.meaning] || '#ffffff'

  return (
    <div
      className={`inline-flex flex-col items-center gap-1 ${onClick ? 'cursor-pointer hover:opacity-80' : ''}`}
      onClick={onClick}
    >
      {/* Glyph grid */}
      <div
        className={`grid grid-cols-3 gap-0.5 rounded-md p-1 ${sizeClasses[size]}`}
        style={{ backgroundColor: `${color}20` }}
      >
        {glyph.pattern.map((cell, i) => (
          <div
            key={i}
            className={`rounded-sm transition-colors ${cellSizeClasses[size]}`}
            style={{
              backgroundColor: cell ? color : 'transparent',
              opacity: cell ? 0.9 : 0.2,
              border: `1px solid ${color}40`,
            }}
          />
        ))}
      </div>

      {/* Meaning label */}
      {showMeaning && (
        <span
          className="text-xs"
          style={{ color }}
        >
          {MEANING_LABELS[glyph.meaning] || glyph.meaning}
        </span>
      )}
    </div>
  )
}

interface VocabularyDisplayProps {
  glyphs: Glyph[]
  title?: string
  onGlyphClick?: (glyph: Glyph) => void
}

export function VocabularyDisplay({ glyphs, title = 'Vocabolario', onGlyphClick }: VocabularyDisplayProps) {
  if (glyphs.length === 0) {
    return (
      <div className="text-center text-white/30 text-sm py-2">
        Nessun glifo conosciuto
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <h4 className="text-xs font-semibold text-white/50 uppercase tracking-wider">
        {title} ({glyphs.length})
      </h4>
      <div className="flex flex-wrap gap-2">
        {glyphs.map((glyph) => (
          <GlyphViewer
            key={glyph.id}
            glyph={glyph}
            size="sm"
            showMeaning={false}
            onClick={onGlyphClick ? () => onGlyphClick(glyph) : undefined}
          />
        ))}
      </div>
    </div>
  )
}

export default GlyphViewer
