/**
 * VAEL - Alerting System
 *
 * Send alerts to Discord/Slack when system health degrades.
 * Critical for 24/7 monitoring without constant manual checking.
 */

export interface Alert {
  severity: 'info' | 'warning' | 'critical'
  component: string
  message: string
  timestamp: number
  metrics?: Record<string, number | string>
}

export interface AlertConfig {
  discordWebhook?: string
  slackWebhook?: string
  enabled: boolean
  cooldownMs: number // Min time between same alert
  muteUntil?: number // Mute alerts until this timestamp
}

interface AlertState {
  config: AlertConfig
  lastAlerts: Map<string, number> // component -> last alert time
  alertCount: number
  lastAlertTime: number | null
}

const DEFAULT_CONFIG: AlertConfig = {
  enabled: true,
  cooldownMs: 5 * 60 * 1000, // 5 minutes
}

let state: AlertState = {
  config: { ...DEFAULT_CONFIG },
  lastAlerts: new Map(),
  alertCount: 0,
  lastAlertTime: null,
}

// ============================================================================
// INITIALIZATION
// ============================================================================

export function initAlertingSystem(config: Partial<AlertConfig> = {}): void {
  state.config = { ...DEFAULT_CONFIG, ...config }

  // Load from environment if not provided
  if (!state.config.discordWebhook) {
    state.config.discordWebhook = process.env.DISCORD_WEBHOOK
  }
  if (!state.config.slackWebhook) {
    state.config.slackWebhook = process.env.SLACK_WEBHOOK
  }

  console.log('[Alerting] System initialized', {
    discord: !!state.config.discordWebhook,
    slack: !!state.config.slackWebhook,
    enabled: state.config.enabled,
  })
}

// ============================================================================
// ALERT SENDING
// ============================================================================

/**
 * Send an alert to configured channels
 */
export async function sendAlert(alert: Alert): Promise<boolean> {
  // Check if alerts are enabled
  if (!state.config.enabled) {
    return false
  }

  // Check if muted
  if (state.config.muteUntil && Date.now() < state.config.muteUntil) {
    return false
  }

  // Check cooldown for this component
  const lastAlertTime = state.lastAlerts.get(alert.component)
  if (lastAlertTime && Date.now() - lastAlertTime < state.config.cooldownMs) {
    return false // Cooldown not expired
  }

  // Update last alert time
  state.lastAlerts.set(alert.component, Date.now())
  state.alertCount++
  state.lastAlertTime = Date.now()

  // Send to all configured channels
  const results = await Promise.allSettled([
    state.config.discordWebhook ? sendDiscord(alert) : Promise.resolve(false),
    state.config.slackWebhook ? sendSlack(alert) : Promise.resolve(false),
  ])

  // Return true if at least one succeeded
  return results.some(r => r.status === 'fulfilled' && r.value === true)
}

/**
 * Send alert to Discord webhook
 */
async function sendDiscord(alert: Alert): Promise<boolean> {
  if (!state.config.discordWebhook) return false

  try {
    const embed = {
      title: `🚨 VAEL Alert: ${alert.component}`,
      description: alert.message,
      color: getColorForSeverity(alert.severity),
      timestamp: new Date(alert.timestamp).toISOString(),
      fields: alert.metrics
        ? Object.entries(alert.metrics).map(([key, value]) => ({
            name: key,
            value: String(value),
            inline: true,
          }))
        : [],
      footer: {
        text: `Severity: ${alert.severity.toUpperCase()}`,
      },
    }

    const response = await fetch(state.config.discordWebhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ embeds: [embed] }),
    })

    if (!response.ok) {
      console.error('[Alerting] Discord webhook failed:', response.statusText)
      return false
    }

    return true
  } catch (error) {
    console.error('[Alerting] Discord send error:', error)
    return false
  }
}

/**
 * Send alert to Slack webhook
 */
async function sendSlack(alert: Alert): Promise<boolean> {
  if (!state.config.slackWebhook) return false

  try {
    const icon = getIconForSeverity(alert.severity)
    const color = getSlackColorForSeverity(alert.severity)

    const payload = {
      text: `${icon} *VAEL Alert: ${alert.component}*`,
      attachments: [
        {
          color,
          text: alert.message,
          fields: alert.metrics
            ? Object.entries(alert.metrics).map(([key, value]) => ({
                title: key,
                value: String(value),
                short: true,
              }))
            : [],
          footer: `Severity: ${alert.severity.toUpperCase()}`,
          ts: Math.floor(alert.timestamp / 1000),
        },
      ],
    }

    const response = await fetch(state.config.slackWebhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    if (!response.ok) {
      console.error('[Alerting] Slack webhook failed:', response.statusText)
      return false
    }

    return true
  } catch (error) {
    console.error('[Alerting] Slack send error:', error)
    return false
  }
}

// ============================================================================
// ALERT HELPERS
// ============================================================================

/**
 * Quick alert for critical issues
 */
export async function alertCritical(component: string, message: string, metrics?: Record<string, number | string>): Promise<boolean> {
  return sendAlert({
    severity: 'critical',
    component,
    message,
    timestamp: Date.now(),
    metrics,
  })
}

/**
 * Quick alert for warnings
 */
export async function alertWarning(component: string, message: string, metrics?: Record<string, number | string>): Promise<boolean> {
  return sendAlert({
    severity: 'warning',
    component,
    message,
    timestamp: Date.now(),
    metrics,
  })
}

/**
 * Quick alert for info
 */
export async function alertInfo(component: string, message: string, metrics?: Record<string, number | string>): Promise<boolean> {
  return sendAlert({
    severity: 'info',
    component,
    message,
    timestamp: Date.now(),
    metrics,
  })
}

// ============================================================================
// ALERT CONTROL
// ============================================================================

/**
 * Mute alerts for a period of time
 */
export function muteAlerts(durationMs: number): void {
  state.config.muteUntil = Date.now() + durationMs
  console.log(`[Alerting] Alerts muted for ${durationMs}ms`)
}

/**
 * Unmute alerts
 */
export function unmuteAlerts(): void {
  state.config.muteUntil = undefined
  console.log('[Alerting] Alerts unmuted')
}

/**
 * Enable alerting
 */
export function enableAlerts(): void {
  state.config.enabled = true
  console.log('[Alerting] Alerts enabled')
}

/**
 * Disable alerting
 */
export function disableAlerts(): void {
  state.config.enabled = false
  console.log('[Alerting] Alerts disabled')
}

/**
 * Clear cooldowns for all components
 */
export function clearCooldowns(): void {
  state.lastAlerts.clear()
  console.log('[Alerting] Cooldowns cleared')
}

// ============================================================================
// STATS
// ============================================================================

export interface AlertStats {
  enabled: boolean
  totalAlerts: number
  lastAlertTime: number | null
  cooldownMs: number
  mutedUntil: number | null
  activeComponents: string[]
}

export function getAlertStats(): AlertStats {
  return {
    enabled: state.config.enabled,
    totalAlerts: state.alertCount,
    lastAlertTime: state.lastAlertTime,
    cooldownMs: state.config.cooldownMs,
    mutedUntil: state.config.muteUntil || null,
    activeComponents: Array.from(state.lastAlerts.keys()),
  }
}

// ============================================================================
// UTILITIES
// ============================================================================

function getColorForSeverity(severity: Alert['severity']): number {
  switch (severity) {
    case 'critical': return 0xFF0000 // Red
    case 'warning': return 0xFFA500  // Orange
    case 'info': return 0x00BFFF     // Blue
  }
}

function getSlackColorForSeverity(severity: Alert['severity']): string {
  switch (severity) {
    case 'critical': return 'danger'
    case 'warning': return 'warning'
    case 'info': return 'good'
  }
}

function getIconForSeverity(severity: Alert['severity']): string {
  switch (severity) {
    case 'critical': return '🔴'
    case 'warning': return '⚠️'
    case 'info': return 'ℹ️'
  }
}

// ============================================================================
// HEALTH CHECK INTEGRATION
// ============================================================================

/**
 * Check health status and send alerts if needed
 */
export async function checkHealthAndAlert(health: {
  status: 'healthy' | 'degraded' | 'unhealthy'
  components: Record<string, {
    status: 'healthy' | 'degraded' | 'unhealthy'
    message: string
    metrics?: Record<string, number | string | null>
  }>
}): Promise<void> {
  // Overall unhealthy
  if (health.status === 'unhealthy') {
    await alertCritical('system', 'VAEL system is unhealthy!')
  }

  // Check individual components
  for (const [name, component] of Object.entries(health.components)) {
    if (component.status === 'unhealthy') {
      await alertCritical(name, component.message, component.metrics as Record<string, number | string>)
    } else if (component.status === 'degraded') {
      await alertWarning(name, component.message, component.metrics as Record<string, number | string>)
    }
  }
}
