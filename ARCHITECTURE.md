# VAEL - Architecture Documentation

## Overview

VAEL (Virtual Artificial Evolving Lifeforms) is an emergent artificial life simulation designed for 24/7 streaming. Digital creatures (Animae) evolve, learn, communicate, and develop culture autonomously.

## System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                       CLIENT LAYER                           │
├─────────────────────────────────────────────────────────────┤
│  Interactive UI  │  Stream View  │  Monitor  │  Admin Panel │
└────────────┬─────────────────────────────────────┬──────────┘
             │                                     │
             ├─── WebSocket (SSE) ────────────────┤
             │                                     │
┌────────────┴─────────────────────────────────────┴──────────┐
│                        API LAYER                             │
├─────────────────────────────────────────────────────────────┤
│  /api/world  │  /api/stream  │  /api/health  │  /api/admin │
│  /api/action │  /api/kronos  │  /api/emergent              │
└────────────┬─────────────────────────────────────┬──────────┘
             │                                     │
┌────────────┴─────────────────────────────────────┴──────────┐
│                   SIMULATION LAYER                           │
├─────────────────────────────────────────────────────────────┤
│                 Simulation Manager (Singleton)               │
│  - Tick Loop (2.5s interval)                                │
│  - State Management                                          │
│  - Event System                                              │
└────────────┬────────────────────────────────────────────────┘
             │
     ┌───────┴───────┐
     │               │
┌────▼────┐    ┌────▼────┐
│ ENGINE  │    │ SYSTEMS │
│ CORE    │    │ LAYER   │
└─────────┘    └─────────┘
```

## Core Components

### 1. Simulation Manager (`src/lib/simulation.ts`)

**Responsibility**: Central coordinator for the entire world simulation

**Key Functions**:
- `getSimulation()` - Get or initialize simulation singleton
- `startSimulation()` - Start the tick loop
- `stopSimulation()` - Gracefully stop simulation
- `manualTick()` - Execute a single tick manually
- `getWorldSnapshot()` - Get current world state
- `handleUserAction()` - Process user interactions

**Architecture Pattern**: Singleton with global state in `globalThis`

**Tick Loop**:
```typescript
setInterval(() => {
  1. Execute world tick (engine)
  2. Update chunk manager
  3. Run memory pruning (periodic)
  4. Execute backups (periodic)
  5. Save to database (every 10 ticks)
  6. Notify subscribers
}, 2500ms)
```

### 2. World Engine (`src/lib/engine/index.ts`)

**Responsibility**: Core world simulation logic

**Main Function**: `tick(world: World) -> { world, events }`

**Tick Execution Order**:
1. Increment tick counter
2. Update time/cycles (dawn, day, dusk, night)
3. Process weather events
4. Update resources
5. **For each Anima**:
   - Update cognitive state
   - Process sensors
   - Execute brain (Neural Network, Q-Learning, NEAT)
   - Decide action
   - Execute action
   - Update relationships
   - Age and energy decay
6. Process reproduction
7. Process transcendence (death)
8. Update collective consciousness
9. Update culture/mythology
10. Collect events

### 3. Intelligence Systems

#### a) Neural Network (`src/lib/engine/NeuralBrain.ts`)

**Type**: Feed-forward with backpropagation

**Architecture**:
- Input layer: sensors (food, danger, social)
- Hidden layers: 2-3 layers with sigmoid activation
- Output layer: actions (move, eat, communicate, mate)

**Training**: Reward-based backpropagation after actions

#### b) Q-Learning (`src/lib/engine/QLearning.ts`)

**Type**: Reinforcement learning with Q-tables

**State Space**: Discretized world state (hunger, danger, social context)
**Action Space**: 8 cardinal directions + special actions
**Update**: Bellman equation with learning rate decay
**Exploration**: ε-greedy with hereditary bias

#### c) NEAT (`src/lib/engine/NEATEvolution.ts`)

**Type**: NeuroEvolution of Augmenting Topologies

**Genome**: Variable topology neural network
**Mutation**: Add node, add connection, weight mutation
**Crossover**: Align by innovation numbers
**Speciation**: Compatibility distance clustering
**Selection**: Fitness-proportional with elitism

### 4. Emergent Language (`src/lib/engine/EmergentLanguage.ts`)

**Hierarchy**:
```
Glyph (symbol)
  ↓
Phrase (glyph sequence)
  ↓
Grammar Rules (pattern templates)
  ↓
Semantic Network (meaning associations)
```

**Phonetic System NEW** (`src/lib/audio/EmergentPhonemes.ts`):
- 7 vowels with formant synthesis
- 13 consonants (fricatives, plosives, nasals, approximants)
- Syllable structure: (C)V(C)
- Parameters controlled by NEAT outputs

### 5. Backup System (`src/lib/engine/BackupSystem.ts`)

**5-Tier Architecture**:

| Level | Frequency | Location | Retention |
|-------|-----------|----------|-----------|
| Memory | Every tick | RAM | Current session |
| Quick | Every 100 ticks (~4 min) | `data/backups/quick/` | 5 files |
| Hourly | Every hour | `data/backups/hourly/` | 24 files |
| Daily | Every 24h | `data/backups/daily/` | 7 files |
| Weekly | Every 7 days | `data/backups/weekly/` | 4 files |

**Features**:
- Gzip compression
- Atomic writes (temp + rename)
- Checksum validation
- Auto-recovery cascade

**Recovery Order**:
1. Memory snapshot (fastest)
2. Quick save
3. Hourly backup
4. Daily backup
5. Weekly archive
6. Emergency backup

### 6. Memory Pruning (`src/lib/engine/MemoryPruning.ts`)

**Critical for 24/7 Stability**

**Operations**:

| Task | Interval | Action |
|------|----------|--------|
| Anima Memories | 1000 ticks | Keep most recent + emotional (max 50) |
| Dead Relationships | 1000 ticks | Remove references to transcended Animae |
| Vocabulary | 1000 ticks | Keep most-used glyphs (max 100) |
| Pending Events | 500 ticks | Keep recent 200 events |
| Old Transcended | 1000 ticks | Remove transcended > 50k ticks ago |
| Database Vacuum | 10000 ticks | VACUUM SQLite |
| Event Log | 5000 ticks | Delete events > 6 days old |

### 7. Chunk System (`src/lib/engine/ChunkManager.ts`)

**Purpose**: Dynamic world loading for performance

**Chunk Size**: 20x20 units
**Loading Strategy**: Load chunks within camera viewport + buffer
**Unloading Strategy**: LRU cache with size limit

**Benefits**:
- Reduced memory footprint
- Faster tick processing (only active chunks)
- Scalable to larger worlds

### 8. Persistence Layer (`src/lib/db/index.ts`)

**Technology**: SQLite with better-sqlite3

**Schema**:

```sql
-- Current world state (single row)
CREATE TABLE world_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  world_id TEXT NOT NULL,
  state_json TEXT NOT NULL,
  tick INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Periodic snapshots
CREATE TABLE snapshots (
  id TEXT PRIMARY KEY,
  world_id TEXT NOT NULL,
  tick INTEGER NOT NULL,
  timestamp INTEGER NOT NULL,
  reason TEXT NOT NULL,
  file_path TEXT NOT NULL
);

-- Event log for analysis
CREATE TABLE event_log (
  id TEXT PRIMARY KEY,
  world_id TEXT NOT NULL,
  tick INTEGER NOT NULL,
  event_type TEXT NOT NULL,
  event_data TEXT NOT NULL,
  timestamp INTEGER NOT NULL
);
```

**Indices** (optimized):
- `idx_snapshots_world_tick` (world_id, tick DESC)
- `idx_event_log_world_tick` (world_id, tick DESC)
- `idx_event_log_type` (event_type)

**WAL Mode**: Enabled for concurrent reads during writes

## Monitoring & Production Systems

### 9. Health API (`src/app/api/health/route.ts`)

**Endpoints**:
- `GET /api/health` - Full health check
- `GET /api/health?quick` - Fast check (for load balancers)
- `GET /api/health?metrics` - Prometheus metrics

**Checks**:
- Memory (heap, RSS)
- CPU usage
- Stream FPS
- Simulation tick age
- Population
- Backup freshness
- Database health

**Thresholds**:
| Metric | Warning | Critical |
|--------|---------|----------|
| Heap Memory | >500MB | >700MB |
| CPU | >70% | >90% |
| Tick Age | >5s | >10s |
| Population | <20 | <5 |

### 10. Alerting System (`src/lib/monitoring/AlertingSystem.ts`)

**Channels**:
- Discord webhooks
- Slack webhooks

**Severities**:
- `info` (blue): Informational
- `warning` (yellow): Degraded performance
- `critical` (red): System failure

**Features**:
- Cooldown period (5 min default)
- Mute functionality
- Per-component tracking

### 11. Rate Limiting (`src/lib/middleware/RateLimiter.ts`)

**Implementation**: Token bucket algorithm

**Presets**:
- Strict: 10 req/min
- Standard: 60 req/min
- Generous: 300 req/min
- Write: 30 req/min

**Headers**:
```
X-RateLimit-Limit: 60
X-RateLimit-Remaining: 45
X-RateLimit-Reset: 1704067200000
```

### 12. Circuit Breaker (`src/lib/utils/CircuitBreaker.ts`)

**Pattern**: Prevents cascading failures

**States**:
- CLOSED: Normal operation
- OPEN: Fast-fail (service down)
- HALF_OPEN: Testing recovery

**Breakers**:
- ElevenLabs API: 3 failures → open for 60s
- Gemini API: 3 failures → open for 30s
- Database: 5 failures → open for 5s

## Data Flow

### User Action Flow

```
User clicks canvas
  ↓
Frontend captures position
  ↓
POST /api/action { type, position }
  ↓
Rate limiter check
  ↓
handleUserAction(action)
  ↓
Create WorldEvent
  ↓
Add to pendingEvents
  ↓
Save to DB
  ↓
Return event to client
  ↓
UI updates
```

### Tick Cycle Flow

```
Tick timer fires (2.5s)
  ↓
worldTick(world)
  ├─ Update time/weather
  ├─ For each Anima:
  │   ├─ Sense environment
  │   ├─ Think (Neural/Q/NEAT)
  │   ├─ Act
  │   └─ Learn
  ├─ Process reproduction
  ├─ Process transcendence
  └─ Update culture
  ↓
Update chunk manager
  ↓
Memory pruning (periodic)
  ↓
Backup (periodic)
  ↓
Save to DB (every 10 ticks)
  ↓
Notify subscribers (SSE)
  ↓
Render frame (if streaming)
```

## Performance Considerations

### Bottlenecks

1. **Tick Processing Time**
   - Scales O(n) with population
   - Neural network forward pass: ~0.5ms per Anima
   - Solution: Chunk system, spatial hashing

2. **Database Writes**
   - Full world state: ~5-50MB JSON
   - Solution: Write every 10 ticks, use WAL mode

3. **Memory Growth**
   - Memories accumulate indefinitely
   - Solution: Memory pruning system

4. **Event Log**
   - Grows unbounded
   - Solution: Delete events > 6 days old

### Optimizations

- **Spatial Hashing**: O(1) neighbor lookup
- **Chunk Loading**: Only process visible chunks
- **LRU Caching**: Cache frequently accessed data
- **Connection Pooling**: Reuse DB connections
- **Lazy Evaluation**: Defer expensive calculations

## Deployment

### Production Checklist

- [ ] Set environment variables (API keys, webhooks)
- [ ] Configure PM2 ecosystem
- [ ] Enable auto-start on boot (`pm2 startup`)
- [ ] Set up log rotation (`pm2 install pm2-logrotate`)
- [ ] Configure firewall (allow port 3000)
- [ ] Set up reverse proxy (nginx/Caddy)
- [ ] Enable SSL/TLS
- [ ] Configure monitoring alerts
- [ ] Test backup recovery
- [ ] Load test with siege/k6

### PM2 Configuration

```javascript
// ecosystem.config.js
{
  apps: [{
    name: 'vael',
    script: 'node_modules/.bin/next',
    args: 'start',
    instances: 1,
    exec_mode: 'fork',
    autorestart: true,
    max_memory_restart: '1G',
    env_production: {
      NODE_ENV: 'production',
      PORT: 3000
    }
  }]
}
```

### Monitoring Stack

**Recommended**:
- **Metrics**: Prometheus + Grafana
- **Logs**: Loki or ELK stack
- **Alerts**: Alertmanager
- **Uptime**: UptimeRobot or Pingdom
- **APM**: New Relic or Datadog (optional)

## Testing Strategy

### Unit Tests

Location: `src/lib/**/__tests__/*.test.ts`

**Coverage**:
- BackupSystem
- MemoryPruning
- Simulation manager
- DreamConsolidation
- Utils

Run: `npm test`

### Integration Tests

- Full tick cycle execution
- Database persistence
- Backup & recovery
- API endpoints

### Load Tests

- Sustained 24h run
- Memory leak detection
- Database growth monitoring
- Performance profiling

## Troubleshooting

### Common Issues

**1. Simulation stops running**
```bash
# Check PM2 status
pm2 status

# View logs
pm2 logs vael --lines 100

# Restart
pm2 restart vael
```

**2. Memory leak**
```bash
# Check memory stats
curl http://localhost:3000/api/health

# Force cleanup
curl -X POST http://localhost:3000/api/admin/action \
  -d '{"action":"prune-memory"}'

# Restart if needed
pm2 restart vael
```

**3. Database corruption**
```bash
# Stop simulation
pm2 stop vael

# System auto-recovers from backup on restart
pm2 start vael
```

**4. Population crash**
- Check health API for population stats
- Auto-recovery spawns new Animae if population < 10
- If persistent, restore from backup

## Security

### API Protection

- Rate limiting on all endpoints
- Input validation
- No SQL injection (parameterized queries)
- CORS configured for production domain
- Admin panel requires password

### Data Privacy

- No personal user data stored
- Only anonymous world events logged
- API keys in environment variables (not committed)

## Future Architecture Improvements

### Scalability

1. **Distributed Simulation**
   - Shard world by regions
   - Message passing between shards
   - Redis for shared state

2. **Microservices**
   - Separate simulation from API
   - Dedicated streaming service
   - Queue-based communication

3. **Database Migration**
   - PostgreSQL for better concurrency
   - TimescaleDB for time-series events
   - Read replicas

### Features

1. **Multi-World Support**
   - Parallel simulations
   - World forking/branching
   - Cross-world migration

2. **Advanced Analytics**
   - Real-time dashboards
   - Historical playback
   - ML-based predictions

3. **User Interaction**
   - Anima adoption system
   - Custom world parameters
   - Genetic engineering tools

---

**Version**: 2.0.0
**Last Updated**: 2026-01-12
**Maintainer**: VAEL Team
