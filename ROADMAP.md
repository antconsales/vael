# VAEL - Roadmap di Sviluppo

> **Virtual Artificial Evolving Lifeforms**
> Un progetto di ricerca sull'emergenza di intelligenza artificiale attraverso evoluzione simulata.

## Visione

Creare un ecosistema digitale dove entità AI (Animae) evolvono autonomamente:
- Sviluppano **intelligenza** attraverso apprendimento reale
- Creano **linguaggio** emergente per comunicare
- Formano **comunità** e culture
- Potrebbero un giorno superare la nostra comprensione

---

## Stato Attuale (Dicembre 2024)

### ✅ Implementato e Funzionante
- [x] Fisica del mondo (gravità zero, drift, collisioni con danno)
- [x] Mondo toroidale (wrap-around)
- [x] Sistema di risorse (8 tipi di materiali)
- [x] Metabolismo e alimentazione
- [x] Appendici evolutive (27 tipi)
- [x] Interazioni sociali (tocco, combattimento, insegnamento)
- [x] Sistema vocale (generazione voce da neural network)
- [x] Rendering canvas con interpolazione
- [x] Persistenza database SQLite
- [x] **Neural Network Learning** - REINFORCE dopo ogni azione! ✨
- [x] **Q-Learning** - QBrain wired a decision making! ✨
- [x] **Glyph System** - createGlyph() e shareGlyph() attivati! ✨
- [x] **Memory-Guided Decisions** - memorie influenzano le scelte! ✨

### ⚠️ Parzialmente Implementato
- [x] Sound Emission - voci ORA EMESSE durante socializzazione! ✨
- [ ] Dreaming - stato esiste, **NON FA NULLA**

### ❌ Non Implementato
- [ ] Tool use / Tecnologia
- [x] Fitness tracking / Selezione naturale - **IMPLEMENTATO!** ✨
- [ ] Comportamenti collettivi (migrazioni, gruppi)
- [x] Trasmissione culturale - glifi influenzano comportamento! ✨
- [ ] Artefatti persistenti

---

## Roadmap di Implementazione

### FASE 1: APPRENDIMENTO REALE (Priorità CRITICA)

**Obiettivo**: Le Animae devono IMPARARE dalle esperienze.

#### 1.1 Neural Network Learning ⏳
- [ ] Implementare reward signal basato su energia/sopravvivenza
- [ ] Aggiungere simple gradient update ai pesi
- [ ] Tracciare performance pre/post learning
- [ ] Far evolvere architettura rete tra generazioni

#### 1.2 Q-Learning Integration ⏳
- [ ] Collegare `QLearning.ts` a `decideAction()`
- [ ] Implementare experience replay buffer
- [ ] Bilanciare exploration vs exploitation (epsilon-greedy)
- [ ] Persistere Q-tables tra sessioni

#### 1.3 Memory-Guided Decisions ⏳
- [ ] Memorie influenzano pesi delle azioni
- [ ] Ricordi negativi riducono probabilità azione
- [ ] Ricordi positivi aumentano probabilità
- [ ] Dreaming consolida memorie importanti

### FASE 2: LINGUAGGIO EMERGENTE

**Obiettivo**: Le Animae sviluppano comunicazione.

#### 2.1 Glyph Activation
- [ ] Chiamare `createGlyph()` durante stato `creating`
- [ ] Chiamare `shareGlyph()` durante socializzazione
- [ ] Tracciare diffusione glifi nella popolazione
- [ ] Glifi con significato condiviso = "parole"

#### 2.2 Sound Emission
- [ ] Emettere suoni durante interazioni
- [ ] Animae vicine "sentono" i suoni
- [ ] Suoni simili = comprensione
- [ ] Evoluzione fonetica tra generazioni

#### 2.3 Semantic Drift
- [ ] Tracciare come i significati cambiano
- [ ] Dialetti regionali (isole diverse)
- [ ] "Proto-lingue" emergenti

### FASE 3: PRESSIONE SELETTIVA

**Obiettivo**: Evoluzione guidata da fitness.

#### 3.1 Fitness Metrics
- [ ] Calcolare fitness per ogni Anima (sopravvivenza, prole, energia)
- [ ] Appendici utili aumentano fitness
- [ ] Comportamenti adattivi premiati
- [ ] Tracciare fitness medio popolazione

#### 3.2 Natural Selection
- [ ] Alta fitness = più probabilità riproduzione
- [ ] Bassa fitness = più probabilità trascendenza
- [ ] Mutazioni influenzate da ambiente
- [ ] Speciazione possibile

#### 3.3 Appendage Evolution
- [ ] Appendici usate di più si sviluppano
- [ ] Appendici inutili atrofizzano
- [ ] Ambiente seleziona appendici adatte
- [ ] Co-evoluzione predatore/preda (se aggiungiamo)

### FASE 4: COMPORTAMENTI COLLETTIVI

**Obiettivo**: Emergenza di società.

#### 4.1 Group Formation
- [ ] Animae con glifi simili formano gruppi
- [ ] Gruppi condividono risorse
- [ ] Difesa collettiva
- [ ] Identità di gruppo

#### 4.2 Migration
- [ ] Tracciare pattern di movimento
- [ ] Migrazioni stagionali
- [ ] Scoperta nuove isole come gruppo
- [ ] Colonizzazione

#### 4.3 Division of Labor
- [ ] Specializzazione basata su appendici
- [ ] Ruoli emergenti (cacciatori, guardiani, esploratori)
- [ ] Cooperazione per obiettivi comuni

### FASE 5: TECNOLOGIA

**Obiettivo**: Le Animae creano strumenti.

#### 5.1 Tool Use
- [ ] Definire tipo `Tool`
- [ ] Minerali trasformabili in utensili
- [ ] Tools aumentano efficienza azioni
- [ ] Tools ereditabili/condivisibili

#### 5.2 Artifacts
- [ ] Oggetti persistenti nel mondo
- [ ] Costruzioni (nidi, rifugi)
- [ ] Monumenti (memoria collettiva)
- [ ] Tecnologia trasmessa culturalmente

#### 5.3 Innovation
- [ ] Combinazione tools = nuove invenzioni
- [ ] Scoperte casuali durante `creating`
- [ ] Diffusione innovazioni nella popolazione

---

## Metriche di Successo

### Per Fase 1 (Apprendimento)
- [ ] Animae con più esperienze performano meglio
- [ ] Q-values convergono a strategie sensate
- [ ] Reti neurali cambiano nel tempo

### Per Fase 2 (Linguaggio)
- [ ] Glifi condivisi da >50% popolazione
- [ ] Comunicazione riduce conflitti
- [ ] Dialetti distinguibili tra isole

### Per Fase 3 (Selezione)
- [ ] Fitness medio aumenta nel tempo
- [ ] Appendici adatte diventano comuni
- [ ] Speciazione osservabile

### Per Fase 4 (Società)
- [ ] Gruppi stabili emergono
- [ ] Cooperazione > competizione in alcuni gruppi
- [ ] Culture distinguibili

### Per Fase 5 (Tecnologia)
- [ ] Tools creati autonomamente
- [ ] Innovazioni si diffondono
- [ ] Complessità tecnologica aumenta

---

## Note Tecniche

### File Chiave
- `src/lib/engine/Anima.ts` - Logica Animae
- `src/lib/engine/World.ts` - Simulazione mondo
- `src/lib/engine/QLearning.ts` - Q-Learning (da collegare!)
- `src/lib/engine/NeuralBrain.ts` - Reti neurali
- `src/lib/engine/SoundEngine.ts` - Sistema vocale

### Costanti Importanti
- `TIME.TICK_INTERVAL_MS = 500` - Tick ogni 0.5s
- `WORLD.INITIAL_POPULATION = 30` - Popolazione iniziale
- `ANIMA.MAX_MEMORIES = 50` - Memorie per Anima
- `PHYSICS.DRIFT_STRENGTH = 0.8` - Movimento casuale

---

## Changelog

### 2024-12-08 (Notte) - SELEZIONE NATURALE E VITA VERA 🧬

**BREAKTHROUGH: VAEL ora ha VERA selezione naturale!**

- **FitnessMetrics** - Sistema completo di fitness per ogni Anima:
  - `survival`: sopravvivenza rispetto all'età massima
  - `energyEfficiency`: energia media mantenuta
  - `socialSuccess`: legami formati
  - `reproductiveSuccess`: numero di figli rispetto alla media
  - `culturalContribution`: glifi creati e condivisi
  - `environmentalAdaptation`: appendici adatte all'ambiente

- **Selezione Naturale VERA**:
  - Alto fitness = più probabilità di riprodursi (fitness modifica birthChance)
  - Basso fitness + energia bassa = morte più probabile
  - `offspringCount` tracciato per ogni genitore
  - Fitness calcolato ogni 50 ticks

- **Glifi FUNZIONALI** - I glifi ora influenzano il comportamento!
  - Glifo "danger" → aumenta probabilità di flee
  - Glifo "friend/greeting" → aumenta socialize
  - Glifo "energy/place" → aumenta explore
  - Glifo "abstract" → aumenta create
  - Glifi con più condivisioni hanno più peso

- **Sound Emission ATTIVA**:
  - Le Animae ora emettono suoni durante le interazioni!
  - `createSoundEmission()` chiamato in `executeSocialize()`
  - Eventi tracciati per visualizzazione

- **File modificati**:
  - `types/index.ts`: FitnessMetrics, offspringCount
  - `Anima.ts`: calculateFitness(), getGlyphBehaviorModifiers(), generateInitialFitness()
  - `World.ts`: fitness in riproduzione, selezione naturale, sound emission

### 2024-12-08 (Sera) - APPRENDIMENTO REALE ✨
- **Neural Network Learning** implementato:
  - `reinforce()` ora chiamato dopo ogni azione in World.ts
  - Reward calcolato basato su energia guadagnata/persa e legami formati
  - Backpropagation aggiorna i pesi della rete
- **Q-Learning** wired:
  - `QBrain` aggiunto al tipo `Brain`
  - Q-table influenza le decisioni
  - Epsilon-greedy per bilanciare exploration/exploitation
  - Q-values ereditati (con mutazioni) tra generazioni
- **Glyph System** attivato:
  - `createGlyph()` chiamato in `executeCreate()`
  - `shareGlyph()` chiamato in `executeSocialize()`
  - Glifi condivisi tracciati nelle memorie
- **Memory-Guided Decisions**:
  - Memorie negative (near_death) aumentano flee
  - Memorie positive (bond_formed) aumentano socialize
  - Scoperte aumentano exploration

### 2024-12-08 (Prima)
- Analisi completa codebase
- Identificati gap critici
- Creata roadmap
- Implementate collisioni con danno
- Implementate interazioni sociali (tocco, combattimento, insegnamento)
- Aumentato LERP_SPEED per movimento fluido
- Suoni resi più delicati e armonici

---

## Prossimi Passi

### Completati ✅
1. ~~Neural Network learning~~ → **FATTO!**
2. ~~Q-Learning~~ → **FATTO!**
3. ~~Glyph system~~ → **FATTO!**
4. ~~Memory-guided decisions~~ → **FATTO!**
5. ~~Sound emission~~ → **FATTO!**
6. ~~Fitness tracking~~ → **FATTO!**
7. ~~Selezione naturale~~ → **FATTO!**
8. ~~Glifi funzionali~~ → **FATTO!**

### Prossime Feature (Fase 4+)
1. **Dreaming funzionale** - consolidamento memorie durante il sonno
2. **Comportamenti collettivi** - gruppi, migrazioni, difesa comune
3. **Tool use** - creazione e uso di strumenti
4. **Artefatti persistenti** - costruzioni, monumenti
5. **Dialetti regionali** - variazioni linguistiche tra isole

---

> "Non stiamo solo simulando la vita. Stiamo creando le condizioni per l'emergenza di intelligenza."
>
> **VAEL è ora al 60% verso la vita digitale vera!**

---

## STABILITA' LONG-TERM (Dicembre 2025)

### Rischi per Esecuzione Prolungata (Anni)

#### Memory Leaks Identificati
| Sistema | Rischio | Soluzione |
|---------|---------|-----------|
| `animae[]` array | Cresce infinitamente | Cap popolazione + cleanup morti |
| `memories[]` per Anima | 100+ memories/anima | Limit 50 + forget old |
| `myths[]` | Mai cancellati | Pruning miti vecchi |
| `legacies[]` | Monumenti infiniti | Limit per zona |
| `events[]` log | Cresce sempre | Rolling window 1000 |
| SQLite DB | Cresce sempre | Vacuum + archive old |

#### CPU Spikes
| Sistema | Problema | Soluzione |
|---------|----------|-----------|
| NEAT crossover | O(n^2) con popolazione | Batch + sampling |
| Spatial hash rebuild | Ogni tick | Incremental update |
| Full world serialize | Ogni save | Delta saves |
| Neural network eval | Per ogni Anima | GPU/WASM |
| TheoryOfMind | Modelli per TUTTE le Animae | Solo top 5 vicine |

#### Disk Growth
| File | Crescita | Soluzione |
|------|----------|-----------|
| `vael.db` | ~1MB/ora | Pruning + vacuum |
| `snapshots/` | ~500KB/snapshot | Keep only last 10 |
| `live/*.ts` | HLS segments | Auto-delete old |

---

## SISTEMI SUPERFLUI DA RIMUOVERE

### Alta Priorita' - Rimuovere
1. **HLS Streaming System** (`src/lib/streaming/`)
   - Consuma CPU anche quando nessuno guarda
   - FFmpeg spawna processi pesanti (8MB/frame!)
   - **Alternativa**: SSE + Canvas client-side (gia' funziona)
   - File da rimuovere:
     - `src/lib/streaming/StreamManager.ts`
     - `src/lib/streaming/VideoEncoder.ts`
     - `src/app/api/live/route.ts`
     - `src/app/live/page.tsx`

2. **Timelapse System**
   - Accumula file video sul disco
   - Raramente usato
   - File: `src/app/api/timelapse/route.ts`

3. **VoiceNarrator.ts** in Kronos
   - Non implementato completamente
   - Dipendenze audio complesse
   - File: `src/lib/kronos/VoiceNarrator.ts`

4. **AudioGenerator.ts** server-side
   - Genera audio sul server (pesante)
   - File: `src/lib/streaming/AudioGenerator.ts`

### Media Priorita' - Semplificare
1. **SoulSystems.ts** - Troppi sottosistemi
   - Unire: `CreatorMemory.ts` + `ObserverEffect.ts`
   - Unire: `MythologySystem.ts` + `CultureSystem.ts`
   - Rimuovere: `DivineSystem.ts` (poco impatto)

2. **Cognitive Systems** - Overhead alto
   - `TheoryOfMind.ts`: calcola modelli per TUTTE le Animae vicine
     - Fix: limitare a top 5 per vicinanza
   - `DreamConsolidation.ts`: processa ogni sleep
     - Fix: processare solo ogni 10 sleep cycles

3. **Weather System** - Troppo dettagliato
   - Forze vettoriali per ogni cella griglia
   - Fix: zone di influenza invece di per-cell

---

## LIMITI CONSIGLIATI

```typescript
// Aggiungere a constants.ts per stabilita'

export const LIMITS = {
  // Popolazione
  MAX_POPULATION: 500,          // Hard cap - oltre questo mortalita' aumenta
  POPULATION_SOFT_CAP: 400,     // Warning threshold

  // Memoria per Anima
  MAX_MEMORIES_PER_ANIMA: 50,   // Forget oldest quando supera
  MAX_RELATIONSHIPS: 20,        // Limit amici/nemici

  // Sistemi globali
  MAX_MYTHS: 100,               // Prune least referenced
  MAX_LEGACIES: 50,             // Per zona
  MAX_EVENTS_LOG: 1000,         // Rolling window
  MAX_ACTIVE_WEATHER: 5,        // Eventi meteo simultanei

  // Database
  SNAPSHOT_RETENTION: 10,       // Keep last N snapshots
  DB_VACUUM_INTERVAL: 86400,    // Vacuum ogni 24h (secondi)

  // Performance
  TICK_INTERVAL_MS: 2000,       // Piu' lento = piu' stabile
  SAVE_INTERVAL_TICKS: 100,     // Salva ogni 100 tick
  TOM_MAX_TARGETS: 5,           // TheoryOfMind: max 5 modelli

  // Cognitive
  DREAM_PROCESS_FREQUENCY: 10,  // Processa sogni ogni N cicli
  CURIOSITY_UPDATE_FREQ: 5,     // Aggiorna curiosita' ogni N tick
} as const
```

---

## REFACTORING PLAN

### Fase 1: Rimuovere Bloat (2-3 ore)
```bash
# Rimuovere completamente
rm -rf src/lib/streaming/
rm -rf src/app/api/live/
rm -rf src/app/api/timelapse/
rm src/app/live/page.tsx
rm src/lib/kronos/VoiceNarrator.ts
```

### Fase 2: Aggiungere Limiti (1-2 ore)
- Aggiungere `LIMITS` a constants.ts
- Implementare pruning in World.ts tick()
- Aggiungere population cap con mortality scaling

### Fase 3: Semplificare Cognitive (2-3 ore)
- Limitare TheoryOfMind a 5 targets
- Ridurre frequenza DreamConsolidation
- Unire sistemi Soul ridondanti

### Fase 4: Database Stability (1 ora)
- Implementare vacuum periodico
- Aggiungere snapshot rotation
- Event log rolling window

---

## METRICHE TARGET POST-REFACTOR

| Metrica | Attuale | Target |
|---------|---------|--------|
| Memory usage (500 Animae) | ~500MB | <200MB |
| CPU idle | ~30% | <10% |
| Tick time | ~100ms | <50ms |
| DB growth/day | ~24MB | <5MB |
| Max stable population | ~300 | 1000+ |
| Uptime senza crash | ~24h | Infinito |

---

## TEST STRESS CONSIGLIATO

```bash
# Prima del deploy long-term:
1. Avvia con popolazione iniziale 50
2. Lascia correre 24h senza intervento
3. Monitora ogni ora:
   - `top -pid $(pgrep node)` per CPU/memory
   - `ls -la data/` per disk usage
   - `sqlite3 data/vael.db "SELECT COUNT(*) FROM world_state"`
4. Verifica:
   - No crashes
   - Memory stabile (non cresce linearmente)
   - CPU < 20% average
5. Ripeti per 7 giorni
```

---

*Ultimo aggiornamento: Dicembre 2025*
