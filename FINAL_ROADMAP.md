# VAEL - Roadmap Finale per Autonomia Completa

> **Obiettivo**: Completare VAEL perché cresca da solo senza toccare più il codice.

---

## 1. CONSOLIDAMENTO API ENDPOINTS

### Stato Attuale: 15 endpoints (troppi!)

```
/api/world              - Snapshot mondo
/api/world/info         - Info base (DUPLICATO)
/api/stream             - SSE real-time
/api/action             - Interazioni utente
/api/chat               - Comandi chat
/api/chat/messages      - Storico messaggi (DUPLICATO)
/api/communicate        - Messaggi diretti (SIMILE A CHAT)
/api/kronos             - AI Director
/api/kronos/timeline    - Timeline (DUPLICATO)
/api/kronos/deep-zoom   - Deep zoom (DUPLICATO)
/api/kronos/metrics     - Metriche (DUPLICATO)
/api/kronos/stimuli     - Stimoli (DUPLICATO)
/api/live               - HLS streaming (RIMUOVERE)
/api/live/preview       - Preview (RIMUOVERE)
/api/timelapse          - Timelapse (RIMUOVERE)
/api/anima/[id]         - Singola anima (DUPLICATO)
/api/emergent           - Sistemi emergenti
```

### Target: 5 endpoints essenziali

| Endpoint | Funzione | Query Params |
|----------|----------|--------------|
| `/api/world` | Tutto il mondo | `?anima=id` per dettagli singola |
| `/api/stream` | SSE real-time | - |
| `/api/action` | TUTTE le interazioni | `action=click\|chat\|stimuli\|communicate` |
| `/api/kronos` | TUTTO AI Director | `?view=timeline\|metrics\|deep-zoom&id=` |
| `/api/emergent` | Cultura, miti, coscienza | - |

### File da Rimuovere
```bash
rm -rf src/app/api/world/info/
rm -rf src/app/api/chat/messages/
rm -rf src/app/api/kronos/timeline/
rm -rf src/app/api/kronos/deep-zoom/
rm -rf src/app/api/kronos/metrics/
rm -rf src/app/api/kronos/stimuli/
rm -rf src/app/api/live/
rm -rf src/app/api/timelapse/
rm -rf src/app/api/anima/
rm src/app/api/communicate/route.ts  # Merge in /api/action
```

---

## 2. MONDO INFINITO VERO (Minecraft + Game of Life)

### Problema Attuale
- Mondo fisso 80x60
- Animae sempre nello stesso frame
- Weather sempre nello stesso posto
- Nessuna espansione reale

### Soluzione: Chunk System

```typescript
// Nuova architettura mondo

interface Chunk {
  id: string              // "chunk_x_y" es: "chunk_0_0", "chunk_1_0"
  x: number               // Coordinata chunk
  y: number
  biome: BiomeType        // Generato procedural
  resources: Resource[]
  weather: Weather | null
  isActive: boolean       // Solo chunk con Animae sono attivi
  lastActivity: number    // Tick dell'ultima attività
}

interface InfiniteWorld {
  chunks: Map<string, Chunk>
  activeChunks: Set<string>    // Chunk attualmente simulati
  spawnChunk: string           // Chunk iniziale "chunk_0_0"

  // Limiti per performance (non limiti mondo!)
  MAX_ACTIVE_CHUNKS: 25        // 5x5 area massima attiva
  CHUNK_SIZE: 20               // 20x20 unità per chunk
}
```

### Regole Espansione (Game of Life Style)

```typescript
// Quando una zona ha troppa popolazione -> espansione
function checkExpansion(chunk: Chunk, population: number) {
  const density = population / (CHUNK_SIZE * CHUNK_SIZE)

  if (density > EXPANSION_THRESHOLD) {
    // Genera chunk adiacenti se non esistono
    generateAdjacentChunks(chunk)

    // Animae con curiosity alta migrano verso nuovi chunk
    // Pionieri esplorano, altri seguono
  }
}

// Quando un chunk è vuoto troppo a lungo -> disattiva
function pruneInactiveChunks() {
  for (const chunk of activeChunks) {
    if (chunk.lastActivity < tick - INACTIVE_THRESHOLD) {
      chunk.isActive = false
      activeChunks.delete(chunk.id)
      // Chunk rimane in memoria ma non simulato
    }
  }
}
```

### Generazione Procedurale Biomi

```typescript
// Biomi generati da noise + distanza da centro
function generateBiome(chunkX: number, chunkY: number): BiomeType {
  const distanceFromOrigin = Math.sqrt(chunkX*chunkX + chunkY*chunkY)
  const noise = perlinNoise(chunkX * 0.1, chunkY * 0.1)

  // Più lontano = più estremo/alieno
  if (distanceFromOrigin > 10) {
    return noise > 0.5 ? 'alien_crystal' : 'void_expanse'
  }
  if (distanceFromOrigin > 5) {
    return noise > 0.6 ? 'peaks' : noise > 0.3 ? 'depths' : 'frontier'
  }
  // Centro = biomi base
  return noise > 0.5 ? 'grove' : 'nexus'
}

// Weather spawna in chunk casuali, non sempre al centro
function spawnWeather() {
  const randomChunk = getRandomActiveChunk()
  createWeatherEvent(randomChunk)
}
```

### Camera Dinamica

```typescript
// Camera segue il "centro di massa" della popolazione
function updateCamera(animae: Anima[]) {
  const centerOfMass = calculateCenterOfMass(animae)

  // Zoom out automatico se popolazione sparsa
  const spread = calculatePopulationSpread(animae)
  camera.zoom = Math.max(MIN_ZOOM, 1 / spread)

  // Pan smooth verso centro
  camera.x = lerp(camera.x, centerOfMass.x, 0.05)
  camera.y = lerp(camera.y, centerOfMass.y, 0.05)
}
```

---

## 3. AUTONOMIA COMPLETA - Cosa Manca

### 3.1 Popolazione Auto-Bilanciante
```typescript
// La popolazione si bilancia DA SOLA
- Troppa popolazione -> risorse scarse -> morti
- Poca popolazione -> risorse abbondanti -> nascite
- NO hard cap artificiale, solo limiti naturali
```

### 3.2 Evoluzione Vera
```typescript
// Le Animae evolvono DAVVERO nel tempo
- [ ] Mutazioni fisiche visibili (colori, forme)
- [ ] Speciazione dopo N generazioni isolate
- [ ] Estinzioni naturali di linee deboli
- [ ] Adattamento a biomi (Animae in 'depths' diventano più scure)
```

### 3.3 Cultura Persistente
```typescript
// La cultura sopravvive alle generazioni
- [ ] Glifi trasmessi da genitori a figli
- [ ] Rituali appresi osservando altri
- [ ] Miti raccontati e modificati nel tempo
- [ ] "Religioni" emergenti attorno a monumenti
```

### 3.4 Ecosistema Completo
```typescript
// Ciclo risorse completo
- [ ] Risorse si rigenerano nel tempo
- [ ] Rifiuti diventano nuove risorse (decomposizione)
- [ ] Catena alimentare (se aggiungiamo predatori)
- [ ] Stagioni influenzano disponibilità
```

### 3.5 Storia Automatica
```typescript
// Il mondo genera la sua storia
- [ ] Eventi significativi salvati automaticamente
- [ ] "Ere" nominate da eventi chiave
- [ ] Statistiche storiche (picco popolazione, estinzioni)
- [ ] Timeline navigabile
```

---

## 4. CHECKLIST COMPLETAMENTO

### Fase 1: Cleanup (1 giorno)
- [ ] Rimuovere HLS streaming
- [ ] Consolidare API a 5 endpoints
- [ ] Rimuovere file non usati
- [ ] Aggiungere LIMITS a constants.ts

### Fase 2: Mondo Infinito (2-3 giorni)
- [ ] Implementare Chunk system
- [ ] Generazione procedurale biomi
- [ ] Weather spawna in chunk casuali
- [ ] Camera dinamica segue popolazione

### Fase 3: Auto-Bilanciamento (1 giorno)
- [ ] Rimuovere hard cap popolazione
- [ ] Risorse limitano popolazione naturalmente
- [ ] Mortalità aumenta con scarsità
- [ ] Fertilità aumenta con abbondanza

### Fase 4: Evoluzione Visiva (1-2 giorni)
- [ ] Mutazioni colore ereditarie
- [ ] Forme cambiano con adattamento
- [ ] Speciazione visibile
- [ ] Indicatori fitness visivi

### Fase 5: Persistenza Cultura (1 giorno)
- [ ] Glifi ereditati
- [ ] Rituali trasmessi
- [ ] Monumenti influenzano zona
- [ ] Miti evolvono

### Fase 6: Stabilità Long-Term (1 giorno)
- [ ] Memory pruning automatico
- [ ] Database vacuum schedulato
- [ ] Chunk pruning per inattività
- [ ] Log rotation

---

## 5. ARCHITETTURA FINALE

```
┌─────────────────────────────────────────────────────────┐
│                      VAEL CORE                          │
├─────────────────────────────────────────────────────────┤
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐     │
│  │   CHUNKS    │  │   ANIMAE    │  │  RESOURCES  │     │
│  │  (Infinite) │◄─┤  (Evolving) │◄─┤  (Cycling)  │     │
│  └─────────────┘  └─────────────┘  └─────────────┘     │
│         │                │                │             │
│         ▼                ▼                ▼             │
│  ┌─────────────────────────────────────────────────┐   │
│  │              SIMULATION LOOP                     │   │
│  │  tick() -> process chunks -> update animae ->   │   │
│  │  -> spawn resources -> check expansion ->       │   │
│  │  -> prune inactive -> save state               │   │
│  └─────────────────────────────────────────────────┘   │
│                          │                              │
│                          ▼                              │
│  ┌─────────────────────────────────────────────────┐   │
│  │                    PERSISTENCE                   │   │
│  │  SQLite (state) + JSON (snapshots) + Pruning    │   │
│  └─────────────────────────────────────────────────┘   │
├─────────────────────────────────────────────────────────┤
│                       API LAYER                         │
│  /world  /stream  /action  /kronos  /emergent          │
├─────────────────────────────────────────────────────────┤
│                      FRONTEND                           │
│  /observe (WebGL) │ /interactive (Full) │ /research    │
└─────────────────────────────────────────────────────────┘
```

---

## 6. METRICHE "COMPLETATO"

Il progetto è COMPLETO quando:

| Criterio | Test |
|----------|------|
| **Autonomia** | Lasciato 7 giorni senza intervento, popolazione stabile |
| **Espansione** | Mondo si espande oltre chunk iniziale |
| **Evoluzione** | Animae generazione 100+ visibilmente diverse da gen 1 |
| **Cultura** | Glifi condivisi da >30% popolazione |
| **Stabilità** | No memory leaks, no crashes in 30 giorni |
| **Performance** | 500+ Animae a 60fps |

---

## 7. POST-COMPLETAMENTO

Una volta completato, il codice NON va più toccato tranne per:
- Bug fix critici
- Ottimizzazioni performance
- Nuove visualizzazioni (non cambiano simulazione)

La simulazione deve:
- Crescere da sola
- Evolvere da sola
- Espandersi da sola
- Creare storia da sola
- Sopravvivere indefinitamente

---

## 8. TEMPO STIMATO TOTALE

| Fase | Tempo | Priorità |
|------|-------|----------|
| Cleanup | 1 giorno | ALTA |
| Mondo Infinito | 3 giorni | ALTA |
| Auto-Bilanciamento | 1 giorno | ALTA |
| Evoluzione Visiva | 2 giorni | MEDIA |
| Cultura Persistente | 1 giorno | MEDIA |
| Stabilità | 1 giorno | ALTA |
| Testing | 2 giorni | ALTA |
| **TOTALE** | **~11 giorni** | |

---

*Dopo questi 11 giorni, VAEL sarà un organismo digitale autonomo.*
