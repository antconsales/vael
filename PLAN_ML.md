# Piano: Implementazione Q-Learning per Animae

## Obiettivo
Sostituire il sistema di apprendimento tabellare semplice con **Q-Learning**, permettendo alle Animae di imparare associazioni stato-azione più sofisticate.

## Perché Q-Learning (e non Neural Network)
- Gira in browser senza dipendenze pesanti (TensorFlow.js pesa ~1MB)
- Interpretabile: possiamo visualizzare la Q-table
- Compatibile con il sistema esistente
- Eredità naturale: i figli possono ereditare la Q-table dei genitori
- Performance: lookup O(1) vs forward pass

## Architettura

### 1. Definizione dello Stato (discretizzato)
Lo stato dell'Anima sarà una combinazione di:

```typescript
interface QState {
  energyLevel: 'critical' | 'low' | 'medium' | 'high' | 'full'  // 5 livelli
  zone: 'nexus' | 'grove' | 'depths' | 'peaks' | 'void'         // 5 zone
  nearbyCount: 'none' | 'few' | 'many'                          // 3 livelli
  cycle: 'dawn' | 'day' | 'dusk' | 'night'                      // 4 fasi
  hasBonds: boolean                                              // 2 stati
}
// Totale: 5 × 5 × 3 × 4 × 2 = 600 stati possibili
```

### 2. Nuovo QBrain
```typescript
interface QBrain extends Brain {
  // Q-table: stateKey -> { action: qValue }
  qTable: Record<string, Record<ActionType, number>>

  // Parametri Q-learning
  gamma: number        // discount factor (0.9)
  epsilon: number      // exploration rate (0.1 → 0.01 con età)
  alpha: number        // learning rate (usa brain.learningRate)

  // Statistiche
  totalUpdates: number
  lastState: string | null
  lastAction: ActionType | null
}
```

### 3. File da creare/modificare

#### NUOVO: `src/lib/engine/QLearning.ts`
- `encodeState(anima, nearby, zone, cycle)` → string key
- `initQTable()` → QTable vuota o con valori iniziali
- `getQValues(qTable, state)` → Record<action, value>
- `selectAction(qBrain, state)` → action (epsilon-greedy)
- `updateQ(qBrain, state, action, reward, nextState)` → QBrain aggiornato
- `decayEpsilon(qBrain, age)` → epsilon ridotto con età

#### MODIFICA: `src/lib/types/index.ts`
- Aggiungere `QBrain` interface
- Modificare `Brain` per includere qTable opzionale

#### MODIFICA: `src/lib/engine/Anima.ts`
- `generateBrain()` → inizializza anche qTable
- `decideAction()` → usa Q-learning se qTable presente
- `inheritBrain()` → eredita qTable con mutazioni
- Aggiungere `calculateReward()` per reward shaping

#### MODIFICA: `src/lib/engine/World.ts`
- Nel tick, dopo ogni azione: calcola reward e chiama updateQ

### 4. Reward Shaping
```typescript
function calculateReward(
  animaBefore: Anima,
  animaAfter: Anima,
  action: ActionType,
  bondFormed: boolean
): number {
  let reward = 0

  // Energia
  const energyDelta = animaAfter.energy - animaBefore.energy
  reward += energyDelta * 0.1  // +/- per guadagno/perdita energia

  // Sopravvivenza
  if (animaAfter.energy < 20) reward -= 0.5  // Penalty per energia critica
  if (animaAfter.energy > 80) reward += 0.1  // Bonus per energia alta

  // Sociale
  if (bondFormed) reward += 1.0  // Grande bonus per nuovi legami

  // Creazione
  if (action === 'create') reward += 0.2  // Piccolo bonus per creatività

  // Esplorazione
  if (action === 'explore') reward += 0.1 * animaBefore.personality.curiosity

  return reward
}
```

### 5. Ereditarietà Q-Table
```typescript
function inheritQTable(
  parentQTable: QTable,
  otherParentQTable?: QTable
): QTable {
  const childTable: QTable = {}

  for (const [state, actions] of Object.entries(parentQTable)) {
    // 70% chance di ereditare ogni stato
    if (Math.random() < 0.7) {
      childTable[state] = { ...actions }

      // Se c'è altro genitore, media dei valori
      if (otherParentQTable?.[state]) {
        for (const action of Object.keys(actions)) {
          childTable[state][action] =
            (actions[action] + otherParentQTable[state][action]) / 2
        }
      }

      // Mutazione: aggiungi rumore
      for (const action of Object.keys(childTable[state])) {
        childTable[state][action] += (Math.random() - 0.5) * 0.1
      }
    }
  }

  return childTable
}
```

## Step di Implementazione

1. **Creare `QLearning.ts`** con le funzioni core
2. **Aggiornare types** con QBrain interface
3. **Modificare utils.ts** per generare QBrain
4. **Modificare Anima.ts** per usare Q-learning in decideAction
5. **Modificare World.ts** per calcolare reward e aggiornare Q dopo ogni azione
6. **Test**: verificare che le Animae imparino nel tempo

## Visualizzazione (Bonus)
Aggiungere un pannello nel frontend per mostrare:
- Q-values dell'Anima selezionata
- Stati più visitati
- Azioni preferite per stato

## Compatibilità Backward
Il sistema sarà **opt-in**: se `qTable` non è presente, usa il sistema vecchio.
Questo permette migrazione graduale e A/B testing.

---

Pronto per implementare?
