'use client'

/**
 * VAEL - Admin Control Panel
 *
 * Runtime configuration and control without redeployment.
 * Allows tweaking simulation parameters, managing backups, and system control.
 */

import { useState, useEffect } from 'react'

interface SimStats {
  tick: number
  population: number
  era: number
  maxGeneration: number
  isRunning: boolean
  averageEnergy: number
}

interface BackupStats {
  totalBackups: number
  lastBackupType: string | null
  lastBackupAgeMs: number | null
  errorCount: number
  memorySnapshots: number
  quickSaves: number
  hourlyBackups: number
}

export default function AdminPage() {
  const [stats, setStats] = useState<SimStats | null>(null)
  const [backupStats, setBackupStats] = useState<BackupStats | null>(null)
  const [rateLimitStats, setRateLimitStats] = useState<any>(null)
  const [alertStats, setAlertStats] = useState<any>(null)

  const [password, setPassword] = useState('')
  const [isAuthenticated, setIsAuthenticated] = useState(false)

  const getAuthHeaders = (): HeadersInit => {
    const token = sessionStorage.getItem('vael_admin_token')
    return token ? { 'Authorization': `Bearer ${token}` } : {}
  }

  const fetchStats = async () => {
    try {
      const [statsRes, healthRes] = await Promise.all([
        fetch('/api/admin/stats', { headers: getAuthHeaders() }),
        fetch('/api/health'),
      ])

      if (statsRes.ok) {
        const data = await statsRes.json()
        setStats(data.simulation)
        setBackupStats(data.backup)
        setRateLimitStats(data.rateLimit)
        setAlertStats(data.alerts)
      } else if (statsRes.status === 401 || statsRes.status === 403) {
        sessionStorage.removeItem('vael_admin_token')
        setIsAuthenticated(false)
      }
    } catch (err) {
      console.error('Failed to fetch stats:', err)
    }
  }

  useEffect(() => {
    if (isAuthenticated) {
      fetchStats()
      const interval = setInterval(fetchStats, 5000)
      return () => clearInterval(interval)
    }
  }, [isAuthenticated])

  const handleAuth = async () => {
    try {
      const res = await fetch('/api/admin/stats', {
        headers: { 'Authorization': `Bearer ${password}` }
      })
      if (res.ok) {
        sessionStorage.setItem('vael_admin_token', password)
        setIsAuthenticated(true)
      } else {
        alert('Invalid admin token')
      }
    } catch {
      alert('Connection failed')
    }
  }

  const executeAction = async (action: string, params: Record<string, unknown> = {}) => {
    try {
      const res = await fetch('/api/admin/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ action, ...params }),
      })

      if (res.ok) {
        alert(`Action "${action}" executed successfully`)
        fetchStats()
      } else {
        const error = await res.json()
        alert(`Error: ${error.message}`)
      }
    } catch (err) {
      alert(`Failed: ${(err as Error).message}`)
    }
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center">
        <div className="bg-gray-900 rounded-xl p-8 border border-gray-800 max-w-md w-full">
          <h1 className="text-2xl font-bold mb-6">VAEL Admin Access</h1>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAuth()}
            placeholder="Enter admin password"
            className="w-full px-4 py-3 bg-gray-800 rounded-lg mb-4"
          />
          <button
            onClick={handleAuth}
            className="w-full px-4 py-3 bg-green-500 hover:bg-green-600 rounded-lg font-semibold transition"
          >
            Authenticate
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-black text-white p-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-4xl font-bold">VAEL Admin Panel</h1>
          <button
            onClick={() => setIsAuthenticated(false)}
            className="px-4 py-2 bg-red-500/20 hover:bg-red-500/30 rounded-lg transition"
          >
            Logout
          </button>
        </div>

        {/* Quick Stats */}
        {stats && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
            <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
              <h3 className="text-sm text-gray-400 mb-1">Simulation</h3>
              <p className="text-2xl font-mono">
                {stats.isRunning ? '🟢 Running' : '🔴 Stopped'}
              </p>
            </div>
            <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
              <h3 className="text-sm text-gray-400 mb-1">Tick</h3>
              <p className="text-2xl font-mono">#{stats.tick}</p>
            </div>
            <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
              <h3 className="text-sm text-gray-400 mb-1">Population</h3>
              <p className="text-2xl font-mono">{stats.population}</p>
            </div>
            <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
              <h3 className="text-sm text-gray-400 mb-1">Generation</h3>
              <p className="text-2xl font-mono">{stats.maxGeneration}</p>
            </div>
          </div>
        )}

        {/* Control Panels */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Simulation Control */}
          <div className="bg-gray-900 rounded-xl p-6 border border-gray-800">
            <h2 className="text-xl font-bold mb-4">Simulation Control</h2>
            <div className="space-y-3">
              <button
                onClick={() => executeAction('start')}
                className="w-full px-4 py-3 bg-green-500/20 hover:bg-green-500/30 rounded-lg transition"
              >
                ▶️ Start Simulation
              </button>
              <button
                onClick={() => executeAction('stop')}
                className="w-full px-4 py-3 bg-red-500/20 hover:bg-red-500/30 rounded-lg transition"
              >
                ⏸️ Stop Simulation
              </button>
              <button
                onClick={() => executeAction('manual-tick')}
                className="w-full px-4 py-3 bg-blue-500/20 hover:bg-blue-500/30 rounded-lg transition"
              >
                ⏭️ Manual Tick
              </button>
              <button
                onClick={() => executeAction('save-state')}
                className="w-full px-4 py-3 bg-purple-500/20 hover:bg-purple-500/30 rounded-lg transition"
              >
                💾 Force Save State
              </button>
            </div>
          </div>

          {/* Backup Management */}
          <div className="bg-gray-900 rounded-xl p-6 border border-gray-800">
            <h2 className="text-xl font-bold mb-4">Backup Management</h2>
            {backupStats && (
              <div className="mb-4 text-sm space-y-1">
                <p>Total Backups: <span className="font-mono">{backupStats.totalBackups}</span></p>
                <p>Memory: <span className="font-mono">{backupStats.memorySnapshots}</span></p>
                <p>Quick: <span className="font-mono">{backupStats.quickSaves}</span></p>
                <p>Hourly: <span className="font-mono">{backupStats.hourlyBackups}</span></p>
                <p>Errors: <span className="font-mono text-red-500">{backupStats.errorCount}</span></p>
              </div>
            )}
            <div className="space-y-3">
              <button
                onClick={() => executeAction('backup-quick')}
                className="w-full px-4 py-3 bg-blue-500/20 hover:bg-blue-500/30 rounded-lg transition"
              >
                💾 Quick Backup Now
              </button>
              <button
                onClick={() => executeAction('backup-emergency')}
                className="w-full px-4 py-3 bg-yellow-500/20 hover:bg-yellow-500/30 rounded-lg transition"
              >
                🚨 Emergency Backup
              </button>
              <button
                onClick={() => executeAction('list-backups')}
                className="w-full px-4 py-3 bg-gray-700/50 hover:bg-gray-700 rounded-lg transition"
              >
                📋 List All Backups
              </button>
            </div>
          </div>

          {/* Rate Limiting */}
          <div className="bg-gray-900 rounded-xl p-6 border border-gray-800">
            <h2 className="text-xl font-bold mb-4">Rate Limiting</h2>
            {rateLimitStats && (
              <div className="mb-4 text-sm space-y-1">
                <p>Active Keys: <span className="font-mono">{rateLimitStats.totalKeys}</span></p>
              </div>
            )}
            <div className="space-y-3">
              <button
                onClick={() => executeAction('clear-rate-limits')}
                className="w-full px-4 py-3 bg-yellow-500/20 hover:bg-yellow-500/30 rounded-lg transition"
              >
                🧹 Clear All Rate Limits
              </button>
              <button
                onClick={() => executeAction('rate-limit-stats')}
                className="w-full px-4 py-3 bg-gray-700/50 hover:bg-gray-700 rounded-lg transition"
              >
                📊 View Detailed Stats
              </button>
            </div>
          </div>

          {/* Alerting System */}
          <div className="bg-gray-900 rounded-xl p-6 border border-gray-800">
            <h2 className="text-xl font-bold mb-4">Alert System</h2>
            {alertStats && (
              <div className="mb-4 text-sm space-y-1">
                <p>Total Alerts: <span className="font-mono">{alertStats.totalAlerts}</span></p>
                <p>Status: <span className="font-mono">{alertStats.enabled ? '🟢 Enabled' : '🔴 Disabled'}</span></p>
              </div>
            )}
            <div className="space-y-3">
              <button
                onClick={() => executeAction('test-alert')}
                className="w-full px-4 py-3 bg-blue-500/20 hover:bg-blue-500/30 rounded-lg transition"
              >
                🔔 Send Test Alert
              </button>
              <button
                onClick={() => executeAction('mute-alerts', { duration: 3600000 })}
                className="w-full px-4 py-3 bg-yellow-500/20 hover:bg-yellow-500/30 rounded-lg transition"
              >
                🔇 Mute for 1 Hour
              </button>
              <button
                onClick={() => executeAction('unmute-alerts')}
                className="w-full px-4 py-3 bg-green-500/20 hover:bg-green-500/30 rounded-lg transition"
              >
                🔊 Unmute Alerts
              </button>
            </div>
          </div>

          {/* Memory Management */}
          <div className="bg-gray-900 rounded-xl p-6 border border-gray-800">
            <h2 className="text-xl font-bold mb-4">Memory Management</h2>
            <div className="space-y-3">
              <button
                onClick={() => executeAction('prune-memory')}
                className="w-full px-4 py-3 bg-purple-500/20 hover:bg-purple-500/30 rounded-lg transition"
              >
                🧹 Force Memory Cleanup
              </button>
              <button
                onClick={() => executeAction('vacuum-db')}
                className="w-full px-4 py-3 bg-purple-500/20 hover:bg-purple-500/30 rounded-lg transition"
              >
                🗜️ Vacuum Database
              </button>
              <button
                onClick={() => executeAction('gc')}
                className="w-full px-4 py-3 bg-gray-700/50 hover:bg-gray-700 rounded-lg transition"
              >
                ♻️ Force Garbage Collection
              </button>
            </div>
          </div>

          {/* Dangerous Zone */}
          <div className="bg-red-900/20 rounded-xl p-6 border border-red-500/30">
            <h2 className="text-xl font-bold mb-4 text-red-500">⚠️ Danger Zone</h2>
            <div className="space-y-3">
              <button
                onClick={() => {
                  if (confirm('This will RESTART the simulation. Continue?')) {
                    executeAction('restart')
                  }
                }}
                className="w-full px-4 py-3 bg-red-500/20 hover:bg-red-500/30 rounded-lg transition"
              >
                🔄 Restart Simulation
              </button>
              <button
                onClick={() => {
                  if (confirm('This will DELETE all backups. Are you SURE?')) {
                    executeAction('clear-backups')
                  }
                }}
                className="w-full px-4 py-3 bg-red-500/20 hover:bg-red-500/30 rounded-lg transition"
              >
                🗑️ Clear All Backups
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
