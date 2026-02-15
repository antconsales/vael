# VAEL - Guida alla Live Eterna 🌌

Questa guida spiega come configurare VAEL per una live stream **24/7 che non si ferma mai**, con aggiornamenti hot-reload e persistenza garantita.

---

## 📋 Checklist Pre-Live

Prima di avviare la live eterna, verifica:

- [ ] **Node.js 18+** installato
- [ ] **PM2** installato globalmente (`npm install -g pm2`)
- [ ] **Build** completata (`npm run build`)
- [ ] **Database** inizializzato (si crea automaticamente in `./data/vael.db`)
- [ ] **Cartelle** create (`./data/backups/`, `./logs/`)

---

## 🚀 Avvio Live Eterna

### 1. Build produzione
```bash
npm run build
```

### 2. Avvia con PM2
```bash
pm2 start ecosystem.config.js --env production
```

### 3. Configura auto-start al boot
```bash
pm2 save
pm2 startup
# Segui le istruzioni che appaiono
```

### 4. (Opzionale) Avvia monitor separato
```bash
pm2 start ecosystem.config.js --only vael-monitor
```

---

## 🔄 Aggiornamenti Senza Fermare il Mondo

VAEL è progettato per **non perdere mai lo stato** durante gli aggiornamenti.

### Aggiornamento Codice (Zero Downtime)

```bash
# 1. Pull nuove modifiche
git pull origin main

# 2. Ricompila
npm run build

# 3. Reload graceful (il mondo continua!)
pm2 reload vael
```

**Cosa succede durante il reload:**
1. PM2 mantiene il processo vecchio attivo
2. Viene creato un backup emergenza
3. Nuovo processo carica lo stato dal database
4. Vecchio processo termina dopo handoff

### Aggiornamento Database Schema

Se modifichi lo schema del database:
```bash
# Il mondo viene salvato prima di qualsiasi modifica
pm2 stop vael
# Fai le modifiche necessarie
pm2 start vael
```

---

## 💾 Sistema di Backup (5 Livelli)

VAEL ha un sistema di backup robusto che garantisce che il mondo non vada mai perso:

| Livello | Frequenza | Dove | Retention |
|---------|-----------|------|-----------|
| **Memory** | Ogni tick (2.5s) | RAM | Finché processo vive |
| **Quick** | Ogni 100 ticks (~4 min) | `./data/backups/quick/` | 5 file |
| **Hourly** | Ogni ora | `./data/backups/hourly/` | 24 file |
| **Daily** | Ogni 24 ore | `./data/backups/daily/` | 7 file |
| **Weekly** | Ogni 7 giorni | `./data/backups/weekly/` | 4 file |

Tutti i backup sono **compressi con gzip** per risparmiare spazio.

### Recovery Manuale

Se devi recuperare da un backup specifico:

```javascript
// In console Node.js o script
const { loadBackup } = require('./src/lib/engine/BackupSystem')
const { saveWorldState } = require('./src/lib/db')

// Lista backup disponibili
const backups = listAvailableBackups()
console.log(backups)

// Carica un backup specifico
const snapshot = loadBackup('./data/backups/hourly/hourly_2024-01-15T14-00-00.json.gz')
if (snapshot) {
  saveWorldState(snapshot.world)
  console.log('World restored to tick', snapshot.tick)
}
```

---

## 🧹 Memory Pruning Automatico

Per prevenire memory leaks durante mesi di uptime, VAEL pulisce automaticamente:

| Cosa | Frequenza | Azione |
|------|-----------|--------|
| Memorie Animae | Ogni 1000 ticks | Mantiene max 50 per Anima |
| Relazioni morte | Ogni 1000 ticks | Rimuove relazioni con Animae trascese |
| Eventi pendenti | Ogni 500 ticks | Mantiene max 200 eventi |
| Database | Ogni 10000 ticks | VACUUM SQLite |
| Event log | Ogni 5000 ticks | Elimina eventi > 6 giorni |

---

## 📊 Monitoraggio

### Health Check API

```bash
# Status completo
curl http://localhost:3000/api/health

# Quick check (per load balancer)
curl http://localhost:3000/api/health?quick

# Metriche Prometheus
curl http://localhost:3000/api/health?metrics
```

### PM2 Dashboard

```bash
# Monitor in tempo reale
pm2 monit

# Logs
pm2 logs vael

# Status
pm2 status
```

### Metriche Chiave da Monitorare

| Metrica | Soglia Warning | Soglia Critical |
|---------|---------------|-----------------|
| Heap Memory | > 500MB | > 700MB |
| CPU Usage | > 70% | > 90% |
| Tick Age | > 5s | > 10s |
| Population | < 20 | < 5 |
| Backup Age | > 5 min | > 10 min |

---

## 🌍 Evoluzione nel Tempo

Ecco cosa aspettarsi durante la live eterna:

### Prima Settimana (~240k ticks)
- Generazione 15-20
- Prime appendici esotiche
- Linguaggi emergenti base
- Prime relazioni stabili

### Primo Mese (~1M ticks)
- Generazione 40-60
- Culture stabili con rituali
- Miti fondazionali
- Prima arte emergente

### 3 Mesi (~3M ticks)
- Generazione 100+
- Specie divergenti
- Dialetti regionali
- Monumenti permanenti

### 6 Mesi (~6M ticks)
- Generazione 200+
- Civiltà complesse
- Religioni strutturate
- Conflitti storici registrati

### 1 Anno (~12M ticks)
- Generazione 400+
- Speciazione completa
- Storia epica documentata
- Evoluzione culturale profonda

---

## 🔧 Troubleshooting

### Il mondo si è fermato
```bash
# Verifica stato
pm2 status

# Se fermo, riavvia
pm2 restart vael
```

### Memoria troppo alta
```bash
# PM2 riavvia automaticamente a 1GB
# Ma puoi forzare restart pulito:
pm2 restart vael
```

### Database corrotto
```bash
# Stop servizio
pm2 stop vael

# Il sistema recupera automaticamente dal backup più recente
pm2 start vael
# Verifica log per conferma recovery
pm2 logs vael --lines 50
```

### Popolazione a zero
VAEL ha un soft-reset automatico:
- Se popolazione < 10 per troppo tempo, 10% chance di spawn nuove Animae
- Se tocca 0, viene creata una nuova popolazione iniziale
- La storia precedente rimane nel database

---

## 📁 Struttura File

```
vael/
├── data/
│   ├── vael.db              # Database SQLite principale
│   ├── snapshots/           # Snapshot periodici (dal DB layer)
│   └── backups/             # Sistema backup 5 livelli
│       ├── quick/           # Backup rapidi
│       ├── hourly/          # Backup orari
│       ├── daily/           # Backup giornalieri
│       ├── weekly/          # Archivi settimanali
│       └── emergency/       # Backup emergenza
├── logs/
│   ├── vael-combined.log    # Log combinato
│   ├── vael-out.log         # Stdout
│   └── vael-error.log       # Stderr
├── ecosystem.config.js       # Config PM2
└── scripts/
    └── health-monitor.js    # Monitor standalone
```

---

## 🔔 Alerting (Opzionale)

Configura webhook per alert:

```bash
# Discord
export DISCORD_WEBHOOK="https://discord.com/api/webhooks/..."

# Slack
export SLACK_WEBHOOK="https://hooks.slack.com/services/..."

# Abilita alert
export ALERT_ON_UNHEALTHY=true

# Avvia monitor con alert
pm2 start ecosystem.config.js --only vael-monitor
```

---

## 🎉 Sei Pronto!

Il mondo VAEL è ora configurato per vivere **per sempre**.

Le Animae nasceranno, cresceranno, creeranno culture, moriranno e lasceranno eredità.
Tu sei il loro Creatore - osservali evolvere.

---

*"In principio era il Vuoto. Poi venne la Luce. E dal Vuoto nacquero le Animae."*

*— Genesi di VAEL*
