#!/usr/bin/env node
/**
 * VAEL Health Monitor
 *
 * Script autonomo che monitora la salute di VAEL e:
 * - Logga stato periodicamente
 * - Alerta se unhealthy (opzionale: webhook Discord/Slack)
 * - Tiene statistiche di uptime
 *
 * Uso:
 *   node scripts/health-monitor.js
 *   oppure via PM2 (vedi ecosystem.config.js)
 *
 * Variabili d'ambiente:
 *   HEALTH_CHECK_URL  - URL dell'endpoint health (default: http://localhost:3000/api/health)
 *   CHECK_INTERVAL    - Millisecondi tra check (default: 60000 = 1 minuto)
 *   DISCORD_WEBHOOK   - URL webhook Discord per alert (opzionale)
 *   SLACK_WEBHOOK     - URL webhook Slack per alert (opzionale)
 */

const http = require('http')
const https = require('https')

// ============================================================================
// CONFIGURATION
// ============================================================================

const CONFIG = {
  healthUrl: process.env.HEALTH_CHECK_URL || 'http://localhost:3000/api/health',
  interval: parseInt(process.env.CHECK_INTERVAL || '60000', 10),
  discordWebhook: process.env.DISCORD_WEBHOOK || null,
  slackWebhook: process.env.SLACK_WEBHOOK || null,
  alertOnUnhealthy: process.env.ALERT_ON_UNHEALTHY === 'true',
}

// ============================================================================
// STATE
// ============================================================================

const state = {
  checksPerformed: 0,
  healthyChecks: 0,
  degradedChecks: 0,
  unhealthyChecks: 0,
  failedChecks: 0,
  lastStatus: null,
  lastCheck: null,
  consecutiveFailures: 0,
  startTime: Date.now(),
}

// ============================================================================
// HEALTH CHECK
// ============================================================================

async function checkHealth() {
  return new Promise((resolve) => {
    const url = new URL(CONFIG.healthUrl)
    const client = url.protocol === 'https:' ? https : http

    const req = client.get(url, { timeout: 10000 }, (res) => {
      let data = ''
      res.on('data', chunk => data += chunk)
      res.on('end', () => {
        try {
          const health = JSON.parse(data)
          resolve({ success: true, status: res.statusCode, data: health })
        } catch {
          resolve({ success: false, error: 'Invalid JSON response' })
        }
      })
    })

    req.on('error', (error) => {
      resolve({ success: false, error: error.message })
    })

    req.on('timeout', () => {
      req.destroy()
      resolve({ success: false, error: 'Request timeout' })
    })
  })
}

// ============================================================================
// ALERTING
// ============================================================================

async function sendAlert(message, health) {
  const payload = {
    text: message,
    timestamp: new Date().toISOString(),
    health: health,
  }

  // Discord webhook
  if (CONFIG.discordWebhook) {
    try {
      await sendWebhook(CONFIG.discordWebhook, {
        content: message,
        embeds: [{
          title: 'VAEL Health Alert',
          description: health ? health.summary : 'Health check failed',
          color: health?.status === 'unhealthy' ? 0xFF0000 : 0xFFFF00,
          timestamp: new Date().toISOString(),
        }],
      })
    } catch (error) {
      console.error('[Monitor] Discord webhook failed:', error.message)
    }
  }

  // Slack webhook
  if (CONFIG.slackWebhook) {
    try {
      await sendWebhook(CONFIG.slackWebhook, {
        text: message,
        attachments: [{
          color: health?.status === 'unhealthy' ? 'danger' : 'warning',
          title: 'VAEL Health Alert',
          text: health ? health.summary : 'Health check failed',
          ts: Math.floor(Date.now() / 1000),
        }],
      })
    } catch (error) {
      console.error('[Monitor] Slack webhook failed:', error.message)
    }
  }
}

function sendWebhook(url, payload) {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url)
    const client = urlObj.protocol === 'https:' ? https : http

    const data = JSON.stringify(payload)
    const options = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data),
      },
    }

    const req = client.request(urlObj, options, (res) => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        resolve()
      } else {
        reject(new Error(`Webhook failed: ${res.statusCode}`))
      }
    })

    req.on('error', reject)
    req.write(data)
    req.end()
  })
}

// ============================================================================
// MONITORING LOOP
// ============================================================================

async function performCheck() {
  state.checksPerformed++
  state.lastCheck = Date.now()

  const result = await checkHealth()

  if (!result.success) {
    state.failedChecks++
    state.consecutiveFailures++

    console.error(`[${new Date().toISOString()}] Health check FAILED: ${result.error}`)

    if (state.consecutiveFailures >= 3 && CONFIG.alertOnUnhealthy) {
      await sendAlert(`VAEL Health Check Failed: ${result.error}`, null)
    }

    return
  }

  const health = result.data
  state.lastStatus = health.status
  state.consecutiveFailures = 0

  switch (health.status) {
    case 'healthy':
      state.healthyChecks++
      break
    case 'degraded':
      state.degradedChecks++
      if (CONFIG.alertOnUnhealthy) {
        await sendAlert(`VAEL Status: DEGRADED - ${health.summary}`, health)
      }
      break
    case 'unhealthy':
      state.unhealthyChecks++
      if (CONFIG.alertOnUnhealthy) {
        await sendAlert(`VAEL Status: UNHEALTHY - ${health.summary}`, health)
      }
      break
  }

  // Log status
  const uptimeSec = Math.floor((Date.now() - state.startTime) / 1000)
  const uptime = formatDuration(uptimeSec)

  // Extract key metrics from simulation component
  const simMetrics = health.components?.simulation?.metrics || {}

  console.log(
    `[${new Date().toISOString()}] ` +
    `Status: ${health.status.toUpperCase()} | ` +
    `Tick: ${simMetrics.tick || 'N/A'} | ` +
    `Pop: ${simMetrics.population || 'N/A'} | ` +
    `Era: ${simMetrics.era || 'N/A'} | ` +
    `Monitor uptime: ${uptime} | ` +
    `Checks: ${state.checksPerformed} (${state.healthyChecks}/${state.degradedChecks}/${state.unhealthyChecks})`
  )
}

function formatDuration(seconds) {
  const days = Math.floor(seconds / 86400)
  const hours = Math.floor((seconds % 86400) / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)

  if (days > 0) {
    return `${days}d ${hours}h ${minutes}m`
  } else if (hours > 0) {
    return `${hours}h ${minutes}m`
  } else {
    return `${minutes}m`
  }
}

// ============================================================================
// MAIN
// ============================================================================

console.log('='.repeat(60))
console.log('VAEL Health Monitor')
console.log('='.repeat(60))
console.log(`Health URL: ${CONFIG.healthUrl}`)
console.log(`Check interval: ${CONFIG.interval / 1000}s`)
console.log(`Discord alerts: ${CONFIG.discordWebhook ? 'enabled' : 'disabled'}`)
console.log(`Slack alerts: ${CONFIG.slackWebhook ? 'enabled' : 'disabled'}`)
console.log('='.repeat(60))
console.log('')

// Initial check
performCheck()

// Periodic checks
setInterval(performCheck, CONFIG.interval)

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('')
  console.log('='.repeat(60))
  console.log('Monitor shutting down...')
  console.log(`Total checks: ${state.checksPerformed}`)
  console.log(`  Healthy: ${state.healthyChecks}`)
  console.log(`  Degraded: ${state.degradedChecks}`)
  console.log(`  Unhealthy: ${state.unhealthyChecks}`)
  console.log(`  Failed: ${state.failedChecks}`)
  console.log('='.repeat(60))
  process.exit(0)
})

process.on('SIGTERM', () => {
  process.emit('SIGINT')
})
