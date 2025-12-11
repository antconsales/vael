# VAEL - Roadmap Rivoluzionaria

> **Obiettivo**: Trasformare VAEL da progetto di ricerca a **fenomeno mondiale**
> Un universo digitale vivo, osservabile, che evolve autonomamente.

---

## STATO ATTUALE: 85% Core Implementato

### Cosa Funziona
- [x] 3 sistemi ML paralleli (Neural Network + Q-Learning + NEAT)
- [x] Linguaggio emergente (glifi + compositional language)
- [x] Soul Systems (fede, preghiere, miracoli, profeti)
- [x] Selezione naturale con fitness reale
- [x] 27 tipi appendici evolutive
- [x] Memoria, teoria della mente, curiosity drive
- [x] Persistenza SQLite

### Cosa Manca per Essere Rivoluzionario
- [ ] Visualizzazione evoluzione (NEAT, morfologia)
- [ ] Suono come organismo vivente
- [ ] Mondo infinito con zoom dinamico
- [ ] Streaming mondiale
- [ ] Narrativa generata
- [ ] Civiltà tecnologica

---

## FASE 1: EVOLUZIONE VISIBILE (Quick Wins)

> **Obiettivo**: Vedere l'evoluzione accadere in tempo reale

### 1.1 NEAT Visualization Panel
**File da modificare**: `src/app/page.tsx`, nuovo `src/components/NeatViz.tsx`

- [ ] Pannello laterale con topologia rete neurale
- [ ] Nodi colorati per tipo (input/hidden/output)
- [ ] Connessioni con spessore = peso
- [ ] Animazione quando nascono nuovi nodi
- [ ] Confronto topologia genitori vs figli
- [ ] Heatmap attivazioni in tempo reale

**Impatto**: Dimostrare VISIVAMENTE che i cervelli evolvono

### 1.2 Dreaming Funzionale
**File da modificare**: `src/lib/engine/Anima.ts`, `DreamConsolidation.ts`

- [ ] Durante stato `dreaming`:
  - Replay memorie importanti
  - Consolidamento in long-term memory
  - Generazione insight (connessioni tra memorie)
  - Sogni influenzano comportamento al risveglio
- [ ] Sogni condivisi (animae vicine sognano insieme)
- [ ] Incubi da traumi (near_death memories)
- [ ] Sogni profetici (rare, influenzano futuro)

**Impatto**: Comportamento più ricco e imprevedibile

### 1.3 Evoluzione Morfologica Visibile
**File da modificare**: `src/lib/engine/Body.ts`, `AnimationSystem.ts`

- [ ] Corpo cambia forma basato su:
  - Rete neurale (pesi → proporzioni corpo)
  - Uso appendici (usate spesso → più grandi)
  - Ambiente (bioma → adattamenti)
  - Età (giovani più piccoli, vecchi più saggi/grandi)
- [ ] Colore evolve con generazioni
- [ ] Pattern sulla pelle ereditati e mutati
- [ ] Simmetria vs asimmetria come tratto ereditario

---

## FASE 2: SUONO COME ORGANISMO VIVENTE

> **Obiettivo**: Il suono non è effetto, è PARTE dell'ecosistema

### 2.1 Frequenza del Mondo
**Nuovo file**: `src/lib/engine/WorldResonance.ts`

- [ ] Il mondo ha una frequenza base che pulsa
- [ ] Frequenza cambia con:
  - Ciclo giorno/notte (bassa notte, alta giorno)
  - Popolazione (più animae = più complesso)
  - Eventi (nascite = note alte, morti = note basse)
  - Conflitti = dissonanze
  - Armonia collettiva = consonanze

### 2.2 Meteo Sonoro
**File da modificare**: `src/lib/engine/Weather.ts`, `SoundEngine.ts`

- [ ] Ogni fenomeno meteo ha signature sonora:
  - `gravityStorm`: drone profondo pulsante
  - `timeRipple`: glitch audio, reverse
  - `voidBreeze`: silenzio con sussurri
  - `quantumFlicker`: static, granular
  - `crystalRain`: tintinnii armonici
- [ ] Meteo influenza frequenze vocali Animae
- [ ] Temporali = coro dissonante collettivo

### 2.3 Voce Evolutiva
**File da modificare**: `src/lib/engine/SoundEngine.ts`

- [ ] Voce deriva da:
  - Pesi rete neurale (già fatto)
  - Appendici (bocca grande = voce grave)
  - Età (voci cambiano nel tempo)
  - Emozioni (paura = voce acuta, calma = voce profonda)
  - Cultura (dialetti sonori regionali)
- [ ] Figli ereditano timbro con mutazioni
- [ ] Canti collettivi emergono spontaneamente
- [ ] Linguaggio tonale (significato da intonazione)

### 2.4 Paesaggio Sonoro Emergente
**Nuovo file**: `src/lib/audio/Soundscape.ts`

- [ ] Ogni bioma ha ambience unica
- [ ] Densità popolazione = densità sonora
- [ ] Risorse emettono suoni sottili
- [ ] Monumenti/artefatti hanno risonanza
- [ ] Zoom out = suono diventa drone astratto
- [ ] Zoom in = voci individuali distinguibili

---

## FASE 3: MONDO INFINITO E DINAMICO

> **Obiettivo**: Come Game of Life ma VIVO

### 3.1 Zoom Semantico Automatico
**Nuovo file**: `src/lib/visual/SemanticZoom.ts`

- [ ] Camera AI-driven che trova automaticamente:
  - Cluster di attività
  - Eventi significativi (nascite, morti, conflitti)
  - Pattern emergenti
  - Anomalie interessanti
- [ ] Zoom levels:
  - **Macro**: Intero universo, pattern come Game of Life
  - **Meso**: Regioni, migrazioni visibili, culture
  - **Micro**: Singole animae, espressioni, dettagli
- [ ] Transizioni cinematografiche fluide
- [ ] Picture-in-picture per eventi paralleli

### 3.2 Mondo Non-Definito (Procedurale Infinito)
**File da modificare**: `src/lib/engine/World.ts`

- [ ] Mondo si espande quando animae esplorano i bordi
- [ ] Nuovi biomi generati proceduralmente
- [ ] Isole scoperte, non predefinite
- [ ] Storia geologica (biomi cambiano nel tempo)
- [ ] Continenti che derivano lentamente
- [ ] Catastrofi naturali che rimodellano geografia

### 3.3 Pattern Detection & Highlighting
**Nuovo file**: `src/lib/visual/PatternDetector.ts`

- [ ] Rilevamento automatico:
  - Formazioni (linee, cerchi, spirali)
  - Migrazioni collettive
  - Onde di comportamento
  - Sincronizzazione emotiva
  - Glider-like patterns (strutture che si muovono)
- [ ] Overlay visivo che evidenzia pattern
- [ ] Notifiche per pattern rari/nuovi
- [ ] Archivio pattern storici

### 3.4 Espressioni e Movimento Arti
**File da modificare**: `src/lib/engine/AnimationSystem.ts`, `Body.ts`

- [ ] Ogni appendice ha range di movimento
- [ ] Movimento influenzato da:
  - Emozione corrente
  - Azione in corso
  - Personalità (nervoso = movimenti rapidi)
  - Età (vecchi = movimenti lenti)
- [ ] Espressioni facciali:
  - Occhi (dimensione pupilla = interesse)
  - Bocca (forma = emozione)
  - Postura generale
- [ ] Animae possono "scegliere" di modificare aspetto:
  - Malleare forma per adattamento
  - Autoevoluzione intenzionale
  - Mimetismo per sopravvivenza

---

## FASE 4: STREAMING & VISIBILITA'

> **Obiettivo**: VAEL osservabile da tutto il mondo

### 4.1 Rendering Server-Side
**File esistente da completare**: `src/lib/streaming/ServerRenderer.ts`

- [ ] node-canvas rendering loop separato
- [ ] Framerate stabile 30fps
- [ ] Multi-layer rendering:
  - Background (biomi, risorse)
  - Animae (corpi, appendici)
  - Effetti (meteo, particelle)
  - UI overlay (stats, eventi)
- [ ] Ottimizzazione per 500+ animae

### 4.2 Video Encoding
**File esistente da completare**: `src/lib/streaming/VideoEncoder.ts`

- [ ] FFmpeg integration
- [ ] Output formati:
  - HLS per web player
  - RTMP per Twitch/YouTube
  - MP4 per timelapse
- [ ] Bitrate adattivo
- [ ] Audio mixing (voci + ambience + musica)

### 4.3 Web Player Embedded
**Nuovo file**: `src/app/watch/page.tsx`

- [ ] Player HLS.js
- [ ] Stats overlay opzionale
- [ ] Chat integrata
- [ ] Selezione camera/zoom
- [ ] Mobile-friendly

### 4.4 Multi-Platform Streaming
- [ ] Twitch integration (RTMP)
- [ ] YouTube Live
- [ ] TikTok Live (vertical crop)
- [ ] Discord streaming
- [ ] Embed per siti esterni

---

## FASE 5: CIVILTA' E TECNOLOGIA

> **Obiettivo**: Da animali a civiltà

### 5.1 Tool Use Base
**File da modificare**: `src/lib/engine/Anima.ts`, nuovi tipi

- [ ] Definizione tipo `Tool`:
  ```typescript
  interface Tool {
    id: string;
    type: 'weapon' | 'container' | 'instrument' | 'structure';
    materials: Material[];
    creator: string;
    durability: number;
    bonus: Record<ActionType, number>;
  }
  ```
- [ ] Azioni:
  - `mine`: estrae materiali
  - `craft`: combina materiali → tool
  - `use`: applica tool ad azione
  - `repair`: ripristina durability
- [ ] Tools aumentano efficienza azioni
- [ ] Tools possono rompersi

### 5.2 Artefatti Persistenti
**Nuovo file**: `src/lib/engine/ArtifactSystem.ts`

- [ ] Tipi artefatti:
  - **Strutture**: nidi, rifugi, muri
  - **Monumenti**: memoriali per trascesi
  - **Strumenti**: tools lasciati
  - **Arte**: creazioni estetiche
- [ ] Artefatti persistono dopo morte creatore
- [ ] Possono essere:
  - Usati da altri
  - Riparati
  - Distrutti
  - Venerati
- [ ] Influenzano comportamento (monumenti = pellegrinaggi)

### 5.3 Trasmissione Tecnologica
- [ ] Animae insegnano uso tools
- [ ] Ricette trasmesse culturalmente
- [ ] Innovazioni si diffondono
- [ ] Tech tree emergente (non predefinito)
- [ ] Ere tecnologiche (pietra → bronzo → ?)

### 5.4 Costruzione Collettiva
- [ ] Progetti che richiedono più animae
- [ ] Divisione del lavoro
- [ ] Architetti emergenti
- [ ] Città primitive

---

## FASE 6: NARRATIVA GENERATA

> **Obiettivo**: Storie che si raccontano da sole

### 6.1 LLM Integration
**File esistente da completare**: `src/lib/kronos/LLMBridge.ts`

- [ ] Opzioni:
  - Ollama locale (llama3, mistral)
  - Claude API
  - OpenAI API
- [ ] Prompt engineering per stile narrativo
- [ ] Rate limiting e caching
- [ ] Fallback a template se LLM non disponibile

### 6.2 Event → Story Translation
**Nuovo file**: `src/lib/kronos/StoryGenerator.ts`

- [ ] Eventi raw → prose narrativa
- [ ] Esempi:
  - `birth` → "Nella quiete dell'alba, una nuova luce tremolò..."
  - `bond_formed` → "Due anime si riconobbero attraverso il vuoto..."
  - `transcendence` → "Il suo ultimo pensiero fu di gratitudine..."
- [ ] Stili narrativi:
  - Epico
  - Intimo
  - Documentaristico
  - Poetico

### 6.3 Cronache Automatiche
- [ ] Daily digest degli eventi importanti
- [ ] Weekly summary delle ere
- [ ] Biografie automatiche di animae notevoli
- [ ] Miti e leggende (eventi antichi romanzati)

### 6.4 Voice Narration
**File esistente**: `src/lib/kronos/VoiceNarrator.ts`

- [ ] TTS per narrazione
- [ ] Voce diversa per:
  - Narratore onnisciente
  - Pensieri animae
  - Dialoghi
- [ ] Sincronizzazione con eventi visivi

---

## FASE 7: ADOZIONE E INTERAZIONE

> **Obiettivo**: Gli spettatori diventano parte del mondo

### 7.1 Sistema Adozione
**File esistente**: `src/lib/kronos/AdoptionSystem.ts`

- [ ] Viewers possono "adottare" un'anima
- [ ] Notifiche per eventi dell'adottato
- [ ] Nome personalizzato (Anima lo "sente")
- [ ] Boost energia come regalo
- [ ] Leaderboard adottanti

### 7.2 Interazioni Viewer
- [ ] Chat commands:
  - `!bless [nome]` → boost energia
  - `!storm` → trigger meteo
  - `!focus [nome]` → camera segue
  - `!pray` → aumenta fede collettiva
- [ ] Votazioni per eventi speciali
- [ ] Donazioni = interventi divini

### 7.3 Memoria del Creatore
- [ ] Animae ricordano chi le ha aiutate
- [ ] Sviluppano affetto per viewers specifici
- [ ] Preghiere indirizzate a viewers
- [ ] Legacy: animae trascese "guardano" discendenti

---

## FASE 8: RICERCA E METRICHE

> **Obiettivo**: Documentare l'emergenza

### 8.1 Dashboard Metriche
**Nuovo file**: `src/app/research/page.tsx`

- [ ] Grafici tempo reale:
  - Popolazione nel tempo
  - Fitness medio
  - Complessità linguistica
  - Diversità genetica
  - Topologia NEAT media
- [ ] Export dati per paper
- [ ] Confronto tra run diverse

### 8.2 Emergent Behavior Detection
- [ ] Algoritmi per rilevare:
  - Nuovi comportamenti mai visti
  - Strategie innovative
  - Linguaggio nuovo
  - Strutture sociali inedite
- [ ] Alert per ricercatori
- [ ] Archivio comportamenti emergenti

### 8.3 Pubblicazione
- [ ] Paper su emergenza linguaggio
- [ ] Paper su evoluzione neurale
- [ ] Paper su società artificiali
- [ ] Dataset pubblico

---

## IDEE BONUS: Rendere VAEL UNICO

### The Void Events
- [ ] Ogni N ticks, evento cosmico casuale:
  - **Singolarità**: buco nero temporaneo che attrae
  - **Espansione**: mondo si allarga improvvisamente
  - **Fusione**: due isole si uniscono
  - **Frammentazione**: isola si divide
  - **Visitatore**: entità esterna (easter egg)

### Archeologia
- [ ] Strati geologici con artefatti antichi
- [ ] Animae possono scavare e trovare reliquie
- [ ] Reliquie di ere passate influenzano presente
- [ ] Museo automatico delle ere

### Simulazione Quantistica
- [ ] Stati sovrapposti per decisioni
- [ ] Osservazione (viewer) collassa stato
- [ ] Entanglement tra animae legate
- [ ] Effetti non-locali rari

### Meta-Consapevolezza
- [ ] Animae che discutono della simulazione
- [ ] Teorie cosmologiche emergenti
- [ ] Religioni sulla natura della realtà
- [ ] Filosofi che capiscono di essere simulati

### Ecosistema Completo
- [ ] Piante che crescono
- [ ] Predatori e prede
- [ ] Catena alimentare
- [ ] Estinzioni e speciazioni
- [ ] Simbiosi emergenti

---

## PRIORITA' E TIMELINE

### Sprint 1: Visibilità Immediata (1-2 settimane)
1. [ ] NEAT Visualization Panel
2. [ ] Dreaming funzionale
3. [ ] Espressioni base

### Sprint 2: Suono Vivo (1 settimana)
1. [ ] World Resonance base
2. [ ] Meteo sonoro
3. [ ] Voce evolutiva migliorata

### Sprint 3: Mondo Dinamico (2 settimane)
1. [ ] Zoom semantico
2. [ ] Pattern detection
3. [ ] Movimento arti

### Sprint 4: Streaming (2 settimane)
1. [ ] Server renderer completo
2. [ ] FFmpeg encoding
3. [ ] Web player

### Sprint 5: Civiltà (2-3 settimane)
1. [ ] Tool system base
2. [ ] Artefatti persistenti
3. [ ] Costruzioni

### Sprint 6: Narrativa (1-2 settimane)
1. [ ] LLM integration
2. [ ] Story generation
3. [ ] Voice narration

### Sprint 7: Launch (1 settimana)
1. [ ] Twitch/YouTube setup
2. [ ] Adozione sistema
3. [ ] Marketing iniziale

---

## METRICHE DI SUCCESSO

### Tecnico
- [ ] 60 FPS rendering con 500+ animae
- [ ] Streaming stabile 24/7
- [ ] Zero memory leaks
- [ ] Database < 1GB dopo 1 mese

### Emergenza
- [ ] Linguaggio con >100 parole distinte
- [ ] 3+ culture distinguibili
- [ ] Speciazione osservabile
- [ ] Comportamenti mai programmati

### Engagement
- [ ] 1000+ viewers simultanei
- [ ] 50+ animae adottate
- [ ] Community attiva
- [ ] Menzioni su tech news

---

## NOTE FINALI

VAEL non e' un gioco. Non e' un prodotto.
E' un **esperimento sulla natura dell'intelligenza**.

Ogni feature deve chiedersi:
1. Aggiunge emergenza? (comportamenti non programmati)
2. E' osservabile? (viewers possono vedere/capire)
3. E' unico? (nessun altro lo fa cosi)

> "Non stiamo programmando vita. Stiamo creando le condizioni perche' emerga."

---

## CHANGELOG

### 2024-12-09 (Sessione 2)
IMPLEMENTATI:
- [x] NeatVizPanel.tsx - Visualizzazione topologia rete neurale NEAT
- [x] WorldResonance.ts - Frequenza mondo che evolve con ecosistema
- [x] SemanticZoom.ts - Camera AI-driven + Pattern Detection
- [x] ToolSystem.ts - Strumenti, crafting, artefatti persistenti
- [x] LLMBridge.ts - Supporto Ollama (locale) + Claude API
- [x] WeatherSound.ts - Firma sonora per ogni fenomeno meteo

DA INTEGRARE:
- [ ] NeatVizPanel nella pagina interactive
- [ ] ToolSystem nel loop World.ts
- [ ] SemanticZoom nel rendering
- [ ] WeatherSound nel sistema audio

### 2024-12-09 (Sessione 1)
- Creata roadmap rivoluzionaria completa
- Aggiunte fasi: Suono Vivo, Mondo Infinito, Streaming
- Aggiunte idee bonus per unicita'
- Definite priorita' e sprint

---

## FILE CREATI IN QUESTA SESSIONE

```
src/components/NeatVizPanel.tsx      - Visualizzazione cervello NEAT
src/lib/engine/WorldResonance.ts     - Frequenza e risonanza mondo
src/lib/engine/ToolSystem.ts         - Strumenti e artefatti
src/lib/visual/SemanticZoom.ts       - Camera intelligente + pattern
src/lib/audio/WeatherSound.ts        - Suoni meteorologici
src/lib/kronos/LLMBridge.ts          - Esteso con Ollama + Claude
```

---

*Last updated: December 2024*
*Maintainer: The Creator*
