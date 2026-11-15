/**
 * Interruttori degli esperimenti E1–E5 (vedi docs/FASE8_CULTURA.md, 8-0).
 * Servono SOLO al laboratorio fuori linea (scripts/lab.ts): in produzione restano ai valori di default,
 * che riproducono esattamente il mondo di sempre (stesse estrazioni casuali, stesso salvataggio).
 * Il laboratorio gira un mondo per processo, quindi un oggetto di modulo basta.
 */
export const EXP = {
  /** E1 gemmazione: 'on' (di sempre), 'off' (tolta), 'costly' (solo a energia quasi piena, più cara, piccolo più debole) */
  budding: 'on' as 'on' | 'off' | 'costly' | 'fallback',
  /** E2 fondatori in isole: 0 = 40 genomi mescolati; k > 0 = k gruppi separati, ognuno da un solo antenato */
  islands: 0,
  /** E3 resa del cibo: 'convex' (base + gain*spec^2, di sempre) o 'linear' (base + gain*spec: la valle si attraversa) */
  yield: 'convex' as 'convex' | 'linear',
  /** E4 acqua non più rifugio gratuito: costo di energia per tick in acqua (0 = di sempre) */
  waterCost: 0,
  /** E5 risorse dipendenti dalla frequenza: 0 = no; s > 0 = il tipo di cibo più mangiato rinasce più lento (forza s) */
  freqDep: 0,
  /** P1 accoppiamento: 'classic' (voglia di un solo tick, contatto stretto) o 'estrus' (periodo fertile + corteggiamento) */
  mating: 'classic' as 'classic' | 'estrus',
  /** durata del periodo fertile in tick */
  estrusTicks: 90,
  /** distanza di corteggiamento oltre il contatto dei corpi */
  courtReach: 22,
  /** forza dell'istinto di corteggiamento (0 = nessuno, 1 = sostituisce il cervello) */
  courtDrive: 0.5,
  /** 'fallback': tick da fertile senza partner prima di potersi clonare */
  lonelyTicks: 450,
  /** isolamento riproduttivo: differenza di dieta massima fra partner (0 = CONFIG.DIET_MATE, 0.3) */
  dietMate: 0,
  /** quota di energia che ogni genitore cede al piccolo (0 = 0.28 di sempre) */
  mateCost: 0,
  /** P4+P5: vegetazione viva, tre cibi (erba, bacche, alghe), pascolo, sentieri, semi, incendi */
  ecology: false,
  /** P4: tetto della popolazione (0 = 140 di sempre); cibo e affollamento in proporzione */
  popMax: 0,
  /**
   * F2: energia al posto del tetto. 0 = spento (tetto popMax di sempre). >0 = nessun tetto alla popolazione e nessuna
   * nascita rifiutata: il cibo che nasce è proporzionale alle piante vive (1 = il flusso di oggi con 1650 piante),
   * quindi quanta vita c'è lo decidono la luce, le piante e la fame. Richiede plants.
   */
  sun: 0,
  /**
   * F2: stress da affollamento, locale. Con sun > 0: chi ha troppi vicini entro crowdR non si riproduce
   * (probabilità di rinuncia che sale da 1 vicino a crowdK vicini). 0 = spento. Nessun numero globale:
   * la capienza del mondo nasce dallo spazio.
   */
  crowdK: 0,
  crowdR: 90,
  /** P4: resa minima del cibo "sbagliato" con i tre cibi (-1 = DIET_BASE di sempre, 0.3) */
  dietBase: -1,
  /** P4: bacche anche in primavera e inverno, meno abbondanti */
  berryMild: false,
  /** P4: gusto, si punta il cibo adatto al proprio corpo e si ignora quello che rende meno di tasteMin del migliore */
  taste: false,
  /** P1: con 'fallback', l'attesa prima di clonarsi scala con la densità (in pochi ci si clona subito) */
  densityBud: false,
  /** P4: accoppiamento selettivo anche sulla golosità (oltre che sulla dieta terra/acqua) */
  assortEco: false,
  /** 8.5: fondatori da file JSON (letto dal laboratorio o dal server, non dalla simulazione) */
  foundersFile: '',
  /** solo per far evolvere i fondatori: un solo cibo (-1 = tutti, 0 erba, 1 alghe, 2 bacche) */
  foodOnly: -1,
  /** minuti di crescita della vegetazione prima della genesi (0 = parte spoglia come prima) */
  vegWarm: 0,
  /** quota delle nascite di cibo sulla terra riservata alle bacche dei cespugli (0 = come prima) */
  berryShare: 0,
  /** la soglia del gusto cala con la fame (specialisti con cibo di ripiego) */
  hungerTaste: false,
  /** bacche d'inverno rispetto all'estate (-1 = tabella di berryMild) */
  berryWinter: -1,
  /** durata delle bacche rispetto all'erba */
  berryLife: 1,
  /** bacche concentrate nei cespugli fitti */
  berryGrove: false,
  /** costo delle bacche per chi non è goloso (0 = nessuno) */
  berryToxic: 0,
  /** cibo durante la siccità (-1 = 0.45 di sempre) */
  droughtFood: -1,
  /** giorni di riposo del clima dopo un evento (0 = nessuno) */
  eventGapDays: 0,
  /** P6: parti del corpo modulari (corazza, sacca, mimetismo) */
  body: false,
  /** P6b: predatori che evolvono (genoma, energia, nascite, branchi, tane) e prede che li feriscono */
  predEvo: false,
  /** tetto delle Ombre con predEvo (i Vagabondi: metà) */
  predCap: 8,
  /** P6b: i cespugli fitti nascondono chi ci sta dentro ai predatori (rifugio a terra, come l'acqua) */
  shrubRefuge: false,
  /** densità minima del cespuglio perché faccia da rifugio (0.5 = solo i fitti; 0.25 = ogni macchia) */
  refugeMin: 0.5,
  /**
   * Ricolonizzazione: se una nicchia (erba, bacche, acqua) scende sotto il 5% per mezz'ora, dal bordo
   * arrivano alcuni fondatori di quella nicchia (il mondo è aperto ai confini, come una metapopolazione).
   * 0 = spento; altrimenti quanti arrivano.
   */
  nicheRescue: 0,
  /**
   * 8.4: cervello v7 alla genesi: 32 neuroni (14 sempre attivi + 18 attivabili da un gene, ognuno con un costo),
   * sensi nuovi (seguire, fertilità del suolo, memoriali, luoghi) e l'uscita "costruire". Solo mondi nuovi.
   */
  brainV7: false,
  /** 8.6a: i sassi posati vicini formano muri che i predatori non attraversano (le prede sì) */
  walls: false,
  /** 8.6a: usura degli oggetti posati fuori da nidi e muri (probabilità al minuto di sparire; 0 = mai) */
  itemWear: 0,
  /** 8.6b: memoria dei morti (fiori percepibili) e luoghi con nome dove si sosta e si canta senza cibo */
  memory: false,
  /** P5b: piante vive con genoma (erba, alghe e cespugli come individui che nascono, competono, evolvono) */
  plants: false,
  /** P6c: corpo generativo (programma di sviluppo a moduli al posto delle manopole) */
  bodyGen: false,
  /** ampiezza dell'oscillazione stagionale del cibo (1 = di sempre: primavera 1.25, inverno 0.65; 0.5 = metà) */
  seasonAmp: 1,
  /** P6c, per isolare le cause: moltiplicatore delle mutazioni strutturali (0 = solo numeri) e dei costi dei moduli */
  morphStruct: 1,
  morphCost: 1,
  tasteMin: 0.45,
  /**
   * F3: catena alimentare che nasce da sola. Gene 'meat' (0 erbivoro .. 1 carnivoro): la carne rende in proporzione
   * al gene, le piante rendono 1 - meat^meatShape. Chi muore lascia una carcassa (pezzi di carne, cibo di tipo 3);
   * il morso fa danno secondo taglia e gene, può uccidere, e dopo un pasto di carne si digerisce prima di mordere ancora.
   */
  meat: false,
  /** esponente del compromesso: 2 = piccoli passi verso la carne costano poco (favorisce gli onnivori), 1 = lineare */
  meatShape: 2,
  /** efficienza trofica: quota del valore del corpo che resta nella carcassa */
  meatEff: 0.2,
  /** durata di una carcassa in tick (poi marcisce) */
  carcassLife: 15 * 60 * 2,
  /** tick di digestione per unità di energia presa dalla carne (il sazio non caccia) */
  digest: 6,
  /**
   * F4: cervello aperto. Sopra il nucleo v7 cresce un'estensione senza numero massimo di neuroni (brain-ext.ts):
   * connessioni sparse, memoria, apprendimento in vita. Ogni neurone e ogni connessione costano energia a ogni tick.
   * Richiede brainV7.
   */
  brainExt: false,
  /**
   * F6: clima per regioni (climate.ts), solo nei mondi generati. Nuvole, umidità del suolo e temperatura cambiano
   * da zona a zona: l'erba cresce secondo l'acqua nel suolo e il caldo, e il fuoco nasce dai fulmini invece che a caso.
   */
  climate: false,
  /** F6: i laghi salgono con l'acqua nel suolo e calano con la siccità (solo con `climate`, mondi generati) */
  lakes: false,
  /** F6: gelo: sotto la neve l'erba quasi non cresce e camminare a terra costa un quarto in più (solo con `climate`) */
  frost: false,
  /** F5 (laboratorio): mondo generato dal seme al posto del dipinto, "colonne x righe" in schermi (es. "6x4"); vuoto = dipinto */
  genMap: '',
  extCostN: 0.0015,
  extCostC: 0.0002,
  /** F3: Ombre e Vagabondi come popolazione vera: nessun arrivo dal bordo e nessun tetto, li limita solo il cibo */
  predOpen: false,
  /** energia di una bacca rispetto all'erba */
  berryEnergy: 2,
  /** quanto una pianta da frutto produce in più per taglia rispetto all'erba (prima era fisso a 2.5) */
  fruitYield: 2.5,
  /** probabilità di incendio a metà di ogni giorno di siccità */
  fireChance: 0.35,
}
export type Experiments = typeof EXP

export function setExperiments(e: Partial<Experiments>): void {
  Object.assign(EXP, e)
}
