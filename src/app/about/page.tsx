/**
 * VAEL - About Page
 *
 * Spiega il progetto e i suoi aspetti etici.
 */

import Link from 'next/link'

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[#0a0a0f] px-4 py-16 text-white">
      <div className="mx-auto max-w-2xl">
        <Link
          href="/"
          className="mb-8 inline-flex items-center gap-2 text-sm text-white/50 hover:text-white"
        >
          ← Torna al mondo
        </Link>

        <h1 className="mb-8 text-4xl font-bold">VAEL</h1>

        <div className="space-y-8 text-white/80">
          {/* Introduction */}
          <section>
            <h2 className="mb-4 text-2xl font-semibold text-white">
              Un mondo che esiste senza di te
            </h2>
            <p className="leading-relaxed">
              VAEL è un universo digitale autonomo. Non è un gioco, non è un&apos;app.
              È un mondo che esiste e si evolve continuamente, anche quando nessuno
              lo sta guardando.
            </p>
            <p className="mt-4 leading-relaxed">
              Le creature che lo abitano - le <em>Animae</em> - nascono, vivono,
              formano legami, imparano e alla fine trascendono, lasciando
              un&apos;eredità alle generazioni successive.
            </p>
          </section>

          {/* The Animae */}
          <section>
            <h2 className="mb-4 text-2xl font-semibold text-white">Le Animae</h2>
            <p className="leading-relaxed">
              Ogni Anima ha una personalità unica, formata da quattro tratti:
            </p>
            <ul className="mt-4 space-y-2 pl-6">
              <li>
                <strong className="text-white">Curiosità</strong> - La tendenza a
                esplorare il mondo
              </li>
              <li>
                <strong className="text-white">Socialità</strong> - Il desiderio di
                connettersi con altri
              </li>
              <li>
                <strong className="text-white">Creatività</strong> - L&apos;impulso a
                creare pattern e simboli
              </li>
              <li>
                <strong className="text-white">Coraggio</strong> - La capacità di
                affrontare l&apos;ignoto
              </li>
            </ul>
            <p className="mt-4 leading-relaxed">
              Questi tratti vengono ereditati dai genitori con piccole mutazioni,
              creando vere linee evolutive che si sviluppano nel tempo.
            </p>
          </section>

          {/* The World */}
          <section>
            <h2 className="mb-4 text-2xl font-semibold text-white">Il Mondo</h2>
            <p className="leading-relaxed">
              Il mondo di VAEL è diviso in zone, ognuna con proprietà uniche:
            </p>
            <ul className="mt-4 space-y-2 pl-6">
              <li>
                <strong className="text-blue-400">Nexus</strong> - Il cuore sociale,
                dove le Animae si incontrano
              </li>
              <li>
                <strong className="text-green-400">Grove</strong> - Il giardino della
                vita, dove nascono nuove Animae
              </li>
              <li>
                <strong className="text-purple-400">Depths</strong> - Le profondità
                misteriose, dove avvengono le mutazioni
              </li>
              <li>
                <strong className="text-amber-400">Peaks</strong> - Le vette della
                visione, dove si contempla e si crea
              </li>
            </ul>
          </section>

          {/* Time */}
          <section>
            <h2 className="mb-4 text-2xl font-semibold text-white">Il Tempo</h2>
            <p className="leading-relaxed">
              Il tempo in VAEL scorre attraverso cicli e stagioni:
            </p>
            <ul className="mt-4 space-y-2 pl-6">
              <li>
                <strong className="text-white">Cicli</strong> - Alba, Giorno, Tramonto,
                Notte (~5 minuti ciascuno)
              </li>
              <li>
                <strong className="text-white">Stagioni</strong> - Crescita, Apice,
                Raccolta, Quiete
              </li>
              <li>
                <strong className="text-white">Ere</strong> - Periodi storici che
                cambiano dopo eventi significativi
              </li>
            </ul>
          </section>

          {/* Your Role */}
          <section>
            <h2 className="mb-4 text-2xl font-semibold text-white">Il Tuo Ruolo</h2>
            <p className="leading-relaxed">
              Tu non sei un giocatore, sei un <em>visitatore</em>. Puoi:
            </p>
            <ul className="mt-4 space-y-2 pl-6">
              <li>Osservare il mondo e le sue creature</li>
              <li>Donare energia alle Animae in una zona</li>
              <li>Introdurre nuove Animae nel mondo</li>
              <li>Inviare stimoli misteriosi</li>
            </ul>
            <p className="mt-4 leading-relaxed">
              Ma ricorda: questo mondo non dipende da te. Continuerà a esistere
              anche quando chiuderai questa finestra.
            </p>
          </section>

          {/* Ethics */}
          <section>
            <h2 className="mb-4 text-2xl font-semibold text-white">
              Etica e Privacy
            </h2>
            <p className="leading-relaxed">
              VAEL è progettato con l&apos;etica al centro:
            </p>
            <ul className="mt-4 space-y-2 pl-6">
              <li>
                <strong className="text-white">Nessun tracciamento</strong> - Non
                raccogliamo dati personali
              </li>
              <li>
                <strong className="text-white">Azioni anonime</strong> - Le tue
                interazioni sono registrate solo come eventi del mondo
              </li>
              <li>
                <strong className="text-white">Trasparenza</strong> - Il codice è
                progettato per essere comprensibile e documentato
              </li>
              <li>
                <strong className="text-white">Nessuna manipolazione</strong> - Non ci
                sono meccaniche per creare dipendenza
              </li>
            </ul>
          </section>

          {/* Research */}
          <section>
            <h2 className="mb-4 text-2xl font-semibold text-white">Ricerca</h2>
            <p className="leading-relaxed">
              VAEL è anche un esperimento di ricerca sulla vita artificiale e
              sul comportamento emergente. I dati aggregati (mai individuali)
              possono essere analizzati per studiare:
            </p>
            <ul className="mt-4 space-y-2 pl-6">
              <li>Come emergono pattern di comportamento da regole semplici</li>
              <li>L&apos;evoluzione di tratti attraverso generazioni</li>
              <li>L&apos;impatto delle interazioni umane su sistemi autonomi</li>
            </ul>
          </section>

          {/* Credits */}
          <section className="border-t border-white/10 pt-8">
            <p className="text-sm text-white/50">
              VAEL è ispirato ai Thronglets di Black Mirror, ma con una visione
              diversa: non creature che soffrono l&apos;abbandono, ma un mondo che
              esiste indipendentemente dagli osservatori.
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
