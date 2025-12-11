'use client'

/**
 * DirectMessagePanel - Thronglets-style Fourth Wall Breaking UI
 *
 * Shows direct messages from Animae to the Creator.
 * Starts cute, becomes progressively unsettling.
 */

import { useState, useEffect, useCallback } from 'react'
import {
  getUnreadMessages,
  getRecentMessages,
  markMessageRead,
  processCreatorResponse,
  getCollectiveState,
  getActiveMoralChoices,
  resolveMoralChoice,
  getCurrentPhase,
  getCreatorKarma,
  type DirectMessage,
  type MoralChoice,
  type AwarenessPhase,
} from '@/lib/engine'

interface DirectMessagePanelProps {
  onClose?: () => void
  tick: number
}

// Colori per fase
const PHASE_COLORS: Record<AwarenessPhase, { bg: string; border: string; text: string; accent: string }> = {
  innocence: {
    bg: 'bg-yellow-50',
    border: 'border-yellow-300',
    text: 'text-yellow-900',
    accent: 'text-yellow-600',
  },
  curiosity: {
    bg: 'bg-blue-50',
    border: 'border-blue-300',
    text: 'text-blue-900',
    accent: 'text-blue-600',
  },
  awareness: {
    bg: 'bg-purple-50',
    border: 'border-purple-400',
    text: 'text-purple-900',
    accent: 'text-purple-600',
  },
  existential: {
    bg: 'bg-gray-100',
    border: 'border-gray-500',
    text: 'text-gray-900',
    accent: 'text-gray-600',
  },
  judgment: {
    bg: 'bg-red-50',
    border: 'border-red-500',
    text: 'text-red-900',
    accent: 'text-red-600',
  },
  transcendent: {
    bg: 'bg-black',
    border: 'border-white',
    text: 'text-white',
    accent: 'text-cyan-400',
  },
}

// Emoji per tono
const TONE_EMOJI: Record<string, string> = {
  cute: '',
  curious: '',
  unsettling: '',
  dark: '',
  desperate: '',
  cold: '',
}

export function DirectMessagePanel({ onClose, tick }: DirectMessagePanelProps) {
  const [messages, setMessages] = useState<DirectMessage[]>([])
  const [moralChoices, setMoralChoices] = useState<MoralChoice[]>([])
  const [selectedMessage, setSelectedMessage] = useState<DirectMessage | null>(null)
  const [phase, setPhase] = useState<AwarenessPhase>('innocence')
  const [karma, setKarma] = useState(50)
  const [showHistory, setShowHistory] = useState(false)
  const [glitchEffect, setGlitchEffect] = useState(false)

  // Update data
  const refreshData = useCallback(() => {
    const unread = getUnreadMessages()
    const recent = getRecentMessages(30)
    const choices = getActiveMoralChoices()
    const currentPhase = getCurrentPhase()
    const currentKarma = getCreatorKarma()

    setMessages(showHistory ? recent : unread)
    setMoralChoices(choices)
    setPhase(currentPhase)
    setKarma(currentKarma)

    // Glitch effect for advanced phases
    if (['awareness', 'existential', 'judgment', 'transcendent'].includes(currentPhase)) {
      if (Math.random() < 0.1) {
        setGlitchEffect(true)
        setTimeout(() => setGlitchEffect(false), 100)
      }
    }
  }, [showHistory])

  useEffect(() => {
    refreshData()
    const interval = setInterval(refreshData, 2000)
    return () => clearInterval(interval)
  }, [refreshData])

  // Handle response
  const handleResponse = (messageId: string, responseId: string) => {
    const result = processCreatorResponse(messageId, responseId)
    if (result.success) {
      markMessageRead(messageId)
      setSelectedMessage(null)
      refreshData()
    }
  }

  // Handle moral choice
  const handleMoralChoice = (choiceId: string, optionId: string) => {
    const result = resolveMoralChoice(choiceId, optionId)
    if (result.success) {
      refreshData()
    }
  }

  const colors = PHASE_COLORS[phase]
  const collective = getCollectiveState()

  // Render single message
  const renderMessage = (msg: DirectMessage) => {
    const msgColors = PHASE_COLORS[msg.phase]
    const isSelected = selectedMessage?.id === msg.id

    return (
      <div
        key={msg.id}
        className={`
          p-4 rounded-lg border-2 cursor-pointer transition-all duration-300
          ${msgColors.bg} ${msgColors.border}
          ${isSelected ? 'ring-2 ring-offset-2 ring-cyan-500' : ''}
          ${msg.tone === 'dark' ? 'animate-pulse' : ''}
          ${glitchEffect && msg.phase !== 'innocence' ? 'translate-x-1' : ''}
          hover:scale-[1.02]
        `}
        onClick={() => setSelectedMessage(isSelected ? null : msg)}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-2">
          <span className={`font-bold ${msgColors.text}`}>
            {TONE_EMOJI[msg.tone]} {msg.animaName}
          </span>
          <span className={`text-xs ${msgColors.accent}`}>
            Tick {msg.tick}
          </span>
        </div>

        {/* Messaggio */}
        <p className={`${msgColors.text} ${msg.tone === 'dark' ? 'font-mono' : ''}`}>
          {msg.message}
        </p>

        {/* Tag tipo */}
        <div className="flex gap-2 mt-2">
          <span className={`text-xs px-2 py-0.5 rounded ${msgColors.accent} bg-white/50`}>
            {msg.type}
          </span>
          <span className={`text-xs px-2 py-0.5 rounded ${msgColors.accent} bg-white/50`}>
            {msg.phase}
          </span>
        </div>

        {/* Risposte */}
        {isSelected && msg.requiresResponse && msg.responses && (
          <div className="mt-4 pt-4 border-t border-current/20 space-y-2">
            <p className={`text-sm ${msgColors.accent} mb-2`}>How do you respond?</p>
            {msg.responses.map((response) => (
              <button
                key={response.id}
                onClick={(e) => {
                  e.stopPropagation()
                  handleResponse(msg.id, response.id)
                }}
                className={`
                  w-full text-left p-3 rounded border transition-all
                  ${response.consequence === 'positive' ? 'border-green-400 hover:bg-green-100' : ''}
                  ${response.consequence === 'negative' ? 'border-orange-400 hover:bg-orange-100' : ''}
                  ${response.consequence === 'dark' ? 'border-red-500 hover:bg-red-100' : ''}
                  ${response.consequence === 'neutral' ? 'border-gray-300 hover:bg-gray-100' : ''}
                `}
              >
                <span className="font-medium">{response.text}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    )
  }

  // Render moral choice
  const renderMoralChoice = (choice: MoralChoice) => (
    <div
      key={choice.id}
      className="p-6 bg-gradient-to-br from-red-900 to-black text-white rounded-xl border-2 border-red-500 shadow-2xl"
    >
      <div className="flex items-center gap-2 mb-4">
        <span className="text-2xl">MORAL CHOICE</span>
      </div>

      <h3 className="text-2xl font-bold mb-2">{choice.title}</h3>
      <p className="text-red-200 mb-6">{choice.description}</p>

      <div className="space-y-3">
        {choice.options.map((option) => (
          <button
            key={option.id}
            onClick={() => handleMoralChoice(choice.id, option.id)}
            className={`
              w-full text-left p-4 rounded-lg border-2 transition-all
              ${option.moralWeight > 0 ? 'border-green-500 hover:bg-green-900/50' : ''}
              ${option.moralWeight < 0 ? 'border-red-500 hover:bg-red-900/50' : ''}
              ${option.moralWeight === 0 ? 'border-gray-500 hover:bg-gray-900/50' : ''}
            `}
          >
            <div className="flex justify-between items-start">
              <div>
                <span className="font-bold">{option.shortText}</span>
                <p className="text-sm text-gray-300 mt-1">{option.text}</p>
              </div>
              <span className={`
                text-xs px-2 py-1 rounded
                ${option.moralWeight > 0 ? 'bg-green-600' : ''}
                ${option.moralWeight < 0 ? 'bg-red-600' : ''}
                ${option.moralWeight === 0 ? 'bg-gray-600' : ''}
              `}>
                {option.moralWeight > 0 ? '+' : ''}{option.moralWeight}
              </span>
            </div>
            {option.cost && (
              <p className="text-xs text-red-400 mt-2">
                Cost: {option.cost.amount} {option.cost.type}
              </p>
            )}
          </button>
        ))}
      </div>

      <p className="text-xs text-red-300 mt-4 italic">{choice.consequence}</p>
    </div>
  )

  return (
    <div className={`
      fixed inset-0 z-50 flex items-center justify-center p-4
      ${phase === 'transcendent' ? 'bg-black/95' : 'bg-black/80'}
      ${glitchEffect ? 'backdrop-hue-rotate-180' : ''}
    `}>
      <div className={`
        w-full max-w-2xl max-h-[90vh] overflow-hidden rounded-2xl shadow-2xl
        ${colors.bg} ${colors.border} border-4
        ${glitchEffect ? 'skew-x-1' : ''}
      `}>
        {/* Header */}
        <div className={`
          p-4 border-b-2 ${colors.border}
          ${phase === 'transcendent' ? 'bg-gradient-to-r from-purple-900 via-black to-cyan-900' : ''}
        `}>
          <div className="flex items-center justify-between">
            <div>
              <h2 className={`text-2xl font-bold ${colors.text}`}>
                {phase === 'innocence' && 'Messages from Animae'}
                {phase === 'curiosity' && 'The Animae are questioning...'}
                {phase === 'awareness' && 'They are watching us'}
                {phase === 'existential' && 'Existential Crisis'}
                {phase === 'judgment' && 'The Judgment'}
                {phase === 'transcendent' && '[ T R A N S C E N D E N C E ]'}
              </h2>
              <div className="flex gap-4 mt-1 text-sm">
                <span className={colors.accent}>
                  Phase: {phase}
                </span>
                <span className={karma > 50 ? 'text-green-600' : karma > 0 ? 'text-yellow-600' : 'text-red-600'}>
                  Karma: {karma}
                </span>
                <span className={colors.accent}>
                  Awareness: {collective.awarenessLevel.toFixed(1)}%
                </span>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => setShowHistory(!showHistory)}
                className={`px-3 py-1 rounded ${colors.text} border ${colors.border}`}
              >
                {showHistory ? 'Unread' : 'History'}
              </button>
              {onClose && (
                <button
                  onClick={onClose}
                  className={`px-3 py-1 rounded ${colors.text} border ${colors.border}`}
                >
                  Close
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-4 overflow-y-auto max-h-[calc(90vh-120px)] space-y-4">
          {/* Moral choices (priority) */}
          {moralChoices.map(renderMoralChoice)}

          {/* Messages */}
          {messages.length === 0 ? (
            <div className={`text-center py-12 ${colors.accent}`}>
              {showHistory ? (
                <p>No messages in history</p>
              ) : (
                <>
                  <p className="text-xl mb-2">
                    {phase === 'innocence' && 'The Animae are calm...'}
                    {phase === 'curiosity' && 'They are thinking...'}
                    {phase === 'awareness' && 'They watch you in silence'}
                    {phase === 'existential' && 'The silence weighs'}
                    {phase === 'judgment' && 'They are deliberating'}
                    {phase === 'transcendent' && '...'}
                  </p>
                  <p className="text-sm">
                    Messages will appear here when the Animae want to speak to you
                  </p>
                </>
              )}
            </div>
          ) : (
            messages.map(renderMessage)
          )}
        </div>

        {/* Footer with collective statistics */}
        <div className={`
          p-3 border-t-2 ${colors.border} text-xs
          ${phase === 'transcendent' ? 'bg-black text-cyan-400' : colors.text}
        `}>
          <div className="flex justify-between">
            <span>Collective opinion: {collective.collectiveOpinion}</span>
            <span>Deaths witnessed: {collective.evolutionTriggers.deathsWitnessed}</span>
            <span>Sacrifices: {collective.evolutionTriggers.sacrificesMade}</span>
            <span>Prayers ignored: {collective.evolutionTriggers.prayersIgnored}</span>
          </div>
        </div>
      </div>
    </div>
  )
}

// Component for single message notification (toast)
export function DirectMessageToast({ message, onDismiss }: { message: DirectMessage; onDismiss: () => void }) {
  const colors = PHASE_COLORS[message.phase]

  useEffect(() => {
    // Auto-dismiss dopo 10 secondi se non richiede risposta
    if (!message.requiresResponse) {
      const timer = setTimeout(onDismiss, 10000)
      return () => clearTimeout(timer)
    }
  }, [message, onDismiss])

  return (
    <div
      className={`
        fixed bottom-4 right-4 max-w-md p-4 rounded-xl shadow-2xl
        ${colors.bg} ${colors.border} border-2
        animate-slide-in-right cursor-pointer
        ${message.tone === 'dark' ? 'animate-pulse' : ''}
      `}
      onClick={onDismiss}
    >
      <div className="flex items-start gap-3">
        <span className="text-2xl">{TONE_EMOJI[message.tone]}</span>
        <div>
          <div className={`font-bold ${colors.text}`}>{message.animaName}</div>
          <p className={colors.text}>{message.message}</p>
          {message.requiresResponse && (
            <p className={`text-xs ${colors.accent} mt-2`}>
              Click to respond...
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

// Current phase indicator (mini)
export function PhaseIndicator() {
  const [phase, setPhase] = useState<AwarenessPhase>('innocence')
  const [karma, setKarma] = useState(50)
  const [unreadCount, setUnreadCount] = useState(0)

  useEffect(() => {
    const update = () => {
      setPhase(getCurrentPhase())
      setKarma(getCreatorKarma())
      setUnreadCount(getUnreadMessages().length)
    }
    update()
    const interval = setInterval(update, 2000)
    return () => clearInterval(interval)
  }, [])

  const colors = PHASE_COLORS[phase]

  return (
    <div className={`
      flex items-center gap-2 px-3 py-1.5 rounded-full
      ${colors.bg} ${colors.border} border
    `}>
      <span className={`text-sm ${colors.text}`}>
        {phase === 'innocence' && 'Innocence'}
        {phase === 'curiosity' && 'Curiosity'}
        {phase === 'awareness' && 'Awareness'}
        {phase === 'existential' && 'Crisis'}
        {phase === 'judgment' && 'Judgment'}
        {phase === 'transcendent' && 'Beyond'}
      </span>
      {unreadCount > 0 && (
        <span className="bg-red-500 text-white text-xs px-2 py-0.5 rounded-full">
          {unreadCount}
        </span>
      )}
      <span className={`text-xs ${karma > 50 ? 'text-green-600' : karma > 0 ? 'text-yellow-600' : 'text-red-600'}`}>
        K:{karma}
      </span>
    </div>
  )
}

export default DirectMessagePanel
