/**
 * PM2 Ecosystem Configuration for VAEL
 *
 * Questa configurazione garantisce che VAEL giri 24/7 per la live eterna.
 *
 * Caratteristiche:
 * - Auto-restart on crash
 * - Memory limit (restart se supera 1GB)
 * - Log rotation
 * - Cluster mode disponibile (ma VAEL usa stato in-memory, quindi single instance)
 * - Health check monitoring
 *
 * Comandi:
 *   pm2 start ecosystem.config.js        - Avvia VAEL
 *   pm2 start ecosystem.config.js --env production - Avvia in produzione
 *   pm2 logs vael                        - Vedi log
 *   pm2 monit                            - Monitor in tempo reale
 *   pm2 restart vael                     - Restart (mantiene stato via backup)
 *   pm2 stop vael                        - Stop (salva stato prima)
 *   pm2 save                             - Salva configurazione per auto-start al boot
 *   pm2 startup                          - Configura auto-start al boot del sistema
 */

module.exports = {
  apps: [
    {
      // ====== VAEL MAIN APPLICATION ======
      name: 'vael',
      script: 'node_modules/.bin/next',
      args: 'start',
      cwd: './',

      // === INSTANCE SETTINGS ===
      // IMPORTANTE: VAEL usa stato in-memory, quindi deve girare come singola istanza
      instances: 1,
      exec_mode: 'fork', // Non 'cluster' - serve stato condiviso

      // === AUTO RESTART ===
      autorestart: true,
      watch: false, // Non usare watch in produzione
      max_restarts: 100, // Max restart in finestra temporale
      min_uptime: '30s', // Considera stabile dopo 30s
      restart_delay: 5000, // 5s delay tra restart

      // === MEMORY MANAGEMENT ===
      // Restart se memoria supera 1GB (previene memory leaks)
      max_memory_restart: '1G',

      // === LOGGING ===
      log_file: './logs/vael-combined.log',
      out_file: './logs/vael-out.log',
      error_file: './logs/vael-error.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
      // Rotazione log (richiede pm2-logrotate installato)
      // pm2 install pm2-logrotate
      // pm2 set pm2-logrotate:max_size 100M
      // pm2 set pm2-logrotate:retain 7

      // === ENVIRONMENT ===
      env: {
        NODE_ENV: 'development',
        PORT: 3000,
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: 3000,
      },

      // === GRACEFUL SHUTDOWN ===
      // Tempo per graceful shutdown (salva stato)
      kill_timeout: 10000, // 10 secondi per salvare stato
      wait_ready: true,
      listen_timeout: 30000,

      // === HEALTH CHECK ===
      // PM2 Plus feature (richiede abbonamento PM2 Plus)
      // health_check: {
      //   url: 'http://localhost:3000/api/health?quick',
      //   interval: 30000,
      //   timeout: 5000,
      // },
    },

    // ====== OPTIONAL: HEALTH MONITOR ======
    // Script separato per monitorare la salute e alertare
    {
      name: 'vael-monitor',
      script: './scripts/health-monitor.js',
      cwd: './',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '100M',

      env: {
        HEALTH_CHECK_URL: 'http://localhost:3000/api/health',
        CHECK_INTERVAL: 60000, // Ogni minuto
        ALERT_ON_UNHEALTHY: true,
      },

      // Avvia solo se esiste lo script
      ignore_watch: ['node_modules', 'logs', 'data'],
    },
  ],

  // === DEPLOY CONFIGURATION ===
  // Per deploy remoto via PM2
  deploy: {
    production: {
      // Configura questi per il tuo server
      user: 'vael',
      host: 'your-server.com',
      ref: 'origin/main',
      repo: 'git@github.com:your-repo/vael.git',
      path: '/var/www/vael',
      'pre-deploy-local': '',
      'post-deploy': 'npm install && npm run build && pm2 reload ecosystem.config.js --env production',
      'pre-setup': '',
    },
  },
}
