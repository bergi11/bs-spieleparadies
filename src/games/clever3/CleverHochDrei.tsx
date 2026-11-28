import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '../registry';
import { useGameSave } from '../../lib/useGameSave';
import { alleWuerfel, nachWahl, neuWerfen, verzichten } from '../clever-shared/wuerfel';
import {
  AufgebenFrage,
  EndKarte,
  FuchsLeiste,
  JokerPopup,
  Kopf as KopfAllgemein,
  StartKarte,
  Tisch,
  WurfBuehne,
  useWischen,
  useWurfBuehne,
} from '../clever-shared/ui';
import { ANSICHTEN } from './bereiche';
import { Regeln } from './regeln';
import {
  aktionBenutzen,
  aktionFrei,
  beliebigAnzahl,
  beliebigBenutzen,
  beliebigWerte,
  blauWerte,
  boniBereinigen,
  eintragen,
  fuchsQuellen,
  leeresBlatt,
  verbuchen,
  werten,
  type Blatt,
  type Wertung,
} from './logic';
import { BEREICHE, BEREICH_NAME, RUNDEN, RUNDEN_BONI, type Bereich, type Bonus } from './sheet';
import {
  BONUS_KONTEXT,
  moeglicheZiele,
  naechsteRunde,
  neueRunde,
  passivWaehlbar,
  startePassiv,
  zieleImStand,
  type Wuerfel,
  type WuerfelFarbe,
  type Ziel,
  type Zugstand,
} from './wuerfel';

export interface Laufend {
  blatt: Blatt;
  stand: Zugstand;
  /** Noch einzulösende Boni: ?-Boni und weitere türkise Kreuze. */
  boni: Bonus[];
  /** Jeder Würfel darf pro Runde nur einmal als Extrawürfel genommen werden. */
  extraGenutzt: WuerfelFarbe[];
}

export interface CleverDreiSave {
  version: 1;
  laufend: Laufend | null;
  letzte: Wertung | null;
  beste: number;
  partien: number;
}

const LEER: CleverDreiSave = { version: 1, laufend: null, letzte: null, beste: 0, partien: 0 };

const SPIEL = 'Clever hoch drei';

const WUERFEL_NAME: Record<WuerfelFarbe, string> = {
  gelb: 'Gelber',
  tuerkis: 'Türkiser',
  blau: 'Blauer',
  braun: 'Brauner',
  pink: 'Pinker',
  weiss: 'Weißer',
};

const wuerfel = () => Math.random();

export function CleverHochDrei({ user, onExit }: GameProps) {
  const { state: save, save: persist, status } = useGameSave<CleverDreiSave>(user.id, 'clever3', LEER);

  const [bereich, setBereich] = useState<Bereich>('gelb');
  const [gewaehlt, setGewaehlt] = useState<number | null>(null);
  /** Mit „Beliebige Zahl“ gewählter Wert für den gewählten Würfel. */
  const [ersatz, setErsatz] = useState<number | null>(null);
  /** Die Zahlenauswahl für „Beliebige Zahl“ ist offen. */
  const [zahlWahl, setZahlWahl] = useState(false);
  const [bonusWert, setBonusWert] = useState<number | null>(null);
  const [bonusFarbe, setBonusFarbe] = useState<Bereich | null>(null);
  const [meldung, setMeldung] = useState<string | null>(null);
  /**
   * Ein Schritt zurück. Der Wurf danach wird mitgespeichert: wählt man
   * denselben Würfel erneut, kommen dieselben Würfel wieder – sonst könnte man
   * sich durch Zurücknehmen einen besseren Wurf erschleichen.
   */
  const [zurueck, setZurueck] = useState<{ vorher: Laufend; index: number; nachher: Zugstand } | null>(null);
  const [extraModus, setExtraModus] = useState(false);
  const [joker, setJoker] = useState<string[] | null>(null);
  const [fragtAufgeben, setFragtAufgeben] = useState(false);
  /** Zuletzt angesprungene Ziele – daran hängt, ob die Ansicht springen muss. */
  const letzteZiele = useRef<Ziel[]>([]);

  const laufend = save.laufend;

  const zeige = useCallback((text: string) => {
    setMeldung(text);
    setTimeout(() => setMeldung((m) => (m === text ? null : m)), 2200);
  }, []);

  /** Ein neuer Würfel, ein neuer Modus: eine eingestellte Zahl gilt nicht mehr. */
  const auswahlLoesen = () => {
    setGewaehlt(null);
    setErsatz(null);
    setZahlWahl(false);
  };

  // ------------------------------------------------------------- Würfel

  /**
   * Die angezeigten Würfel. In der passiven Phase **alle sechs** – erst das
   * Tablett, dann die drei beim gedachten aktiven Spieler; im Extramodus alle
   * sechs der Runde.
   */
  const liste: Wuerfel[] = !laufend
    ? []
    : extraModus
      ? alleWuerfel(laufend.stand)
      : laufend.stand.phase === 'passiv'
        ? [...laufend.stand.tablett, ...laufend.stand.passivFelder]
        : laufend.stand.offen;

  const buehnenWuerfel: Wuerfel[] = !laufend
    ? []
    : laufend.stand.phase === 'passiv'
      ? [...laufend.stand.tablett, ...laufend.stand.passivFelder]
      : laufend.stand.offen;

  const { wurfNr, wurfPhase, gewuerfelt, wuerfeln, spaeter } = useWurfBuehne(buehnenWuerfel.length);

  const wischen = useWischen((richtung) => {
    const i = BEREICHE.indexOf(bereich);
    setBereich(BEREICHE[(i + richtung + BEREICHE.length) % BEREICHE.length]);
  });

  const gewaehlterWuerfel = gewaehlt !== null ? liste[gewaehlt] : undefined;

  /** Ziele für den gerade gewählten Würfel oder den offenen Bonus. */
  const ziele: Ziel[] = useMemo(() => {
    if (!laufend) return [];
    const bonus = laufend.boni[0];
    if (bonus) {
      if (bonus.art === 'kreuz') {
        return moeglicheZiele(laufend.blatt, { farbe: 'tuerkis', wert: bonus.wert }, BONUS_KONTEXT);
      }
      if (bonus.art !== 'frage' || bonusWert === null) return [];
      const farbe = bonus.farbe === 'schwarz' ? bonusFarbe : bonus.farbe;
      if (!farbe) return [];
      return moeglicheZiele(laufend.blatt, { farbe, wert: bonusWert }, BONUS_KONTEXT);
    }
    if (!gewaehlterWuerfel) return [];
    return zieleImStand(laufend.blatt, laufend.stand, gewaehlterWuerfel, ersatz ?? gewaehlterWuerfel.wert, extraModus);
  }, [laufend, gewaehlterWuerfel, ersatz, bonusWert, bonusFarbe, extraModus]);

  /**
   * Es wird immer nur ein Bereich gezeigt. Liegen die möglichen Ziele in einem
   * anderen, springt die Ansicht dorthin – aber nur bei einer neuen Auswahl,
   * sonst zöge es einen zurück, wenn man mit gewähltem Würfel woanders hinsieht.
   */
  useEffect(() => {
    if (ziele.length === 0) return;
    if (ziele === letzteZiele.current) return;
    letzteZiele.current = ziele;
    if (ziele.some((z) => z.bereich === bereich)) return;
    setBereich(ziele[0].bereich);
  }, [ziele, bereich]);

  // ------------------------------------------------------------- Partie

  const starten = () => {
    const leer: Laufend = { blatt: leeresBlatt(), stand: neueRunde(1, wuerfel), boni: [], extraGenutzt: [] };
    persist((v) => ({ ...v, laufend: mitRundenBonus(leer, 1) }));
    auswahlLoesen();
    setZurueck(null);
    setExtraModus(false);
    gewuerfelt();
  };

  /** Partie aufgeben: verworfen, nicht gewertet. */
  const aufgeben = () => {
    persist((v) => ({ ...v, laufend: null }));
    setFragtAufgeben(false);
    auswahlLoesen();
    setZurueck(null);
    setExtraModus(false);
    setBonusWert(null);
    setBonusFarbe(null);
  };

  const beenden = (blatt: Blatt) => {
    const wertung = werten(blatt);
    persist((v) => ({
      version: 1,
      laufend: null,
      letzte: wertung,
      beste: Math.max(v.beste ?? 0, wertung.gesamt),
      partien: (v.partien ?? 0) + 1,
    }));
  };

  // -------------------------------------------------------- Eintragen

  /** Ein freigeschalteter Joker darf nicht untergehen. */
  const meldeNeueBoni = (vorher: Laufend, nachher: Laufend) => {
    const neue: string[] = [];
    const a = vorher.blatt.aktionen;
    const b = nachher.blatt.aktionen;
    if (b.neuwurf.frei > a.neuwurf.frei) neue.push('Neuwurf');
    if (b.extra.frei > a.extra.frei) neue.push('Extrawürfel');
    if (b.beliebig.frei > a.beliebig.frei) neue.push('Beliebige Zahl');
    if (nachher.blatt.fuechse > vorher.blatt.fuechse) neue.push('Fuchs');
    for (const bonus of nachher.boni.slice(vorher.boni.length)) {
      if (bonus.art === 'frage') neue.push(bonusName(bonus));
    }
    if (!neue.length) return;
    setJoker(neue);
    spaeter(() => setJoker(null), 2400);
  };

  /** Ein Ziel im Blatt antippen – für den offenen Bonus oder den gewählten Würfel. */
  const zielGewaehlt = (ziel: Ziel) => {
    if (!laufend) return;

    if (laufend.boni[0]) {
      const nach = anwenden(laufend, ziel, laufend.boni.slice(1));
      meldeNeueBoni({ ...laufend, boni: laufend.boni.slice(1) }, nach);
      persist((v) => ({ ...v, laufend: nach }));
      setBonusWert(null);
      setBonusFarbe(null);
      return;
    }
    if (gewaehlt === null || !gewaehlterWuerfel) return;

    const vorher = laufend;
    // „Beliebige Zahl“ wird erst beim Eintragen verbraucht – wer abbricht, behält sie.
    const basis = ersatz !== null ? { ...laufend, blatt: beliebigBenutzen(laufend.blatt, ersatz) } : laufend;
    const zwischen = anwenden(basis, ziel, laufend.boni);
    meldeNeueBoni(laufend, zwischen);

    if (extraModus) {
      persist((v) => ({
        ...v,
        laufend: {
          ...zwischen,
          blatt: aktionBenutzen(zwischen.blatt, 'extra'),
          extraGenutzt: [...zwischen.extraGenutzt, gewaehlterWuerfel.farbe],
        },
      }));
      setExtraModus(false);
      auswahlLoesen();
      return;
    }

    if (laufend.stand.phase === 'aktiv') {
      const wiederholt = zurueck && zurueck.index === gewaehlt && zurueck.vorher.stand === vorher.stand;
      const stand = wiederholt ? zurueck.nachher : nachWahl(laufend.stand, gewaehlt, wuerfel);
      persist((v) => ({ ...v, laufend: { ...zwischen, stand } }));
      setZurueck({ vorher, index: gewaehlt, nachher: stand });
      gewuerfelt();
    } else {
      // Die passive Phase endet erst auf Tipp: danach darf noch ein Extrawürfel kommen.
      persist((v) => ({ ...v, laufend: { ...zwischen, stand: { ...laufend.stand, passivFertig: true } } }));
      setZurueck(null);
    }
    auswahlLoesen();
  };

  // ---------------------------------------------------------- Würfelwahl

  /**
   * In der passiven Phase liegen alle sechs Würfel offen, genommen werden darf
   * aber nur vom Tablett – und nur wenn dort nichts passt, von den Würfeln des
   * aktiven Spielers. Im Extramodus jeder, der noch nicht Extrawürfel war.
   */
  const darfWaehlen = (w: Wuerfel): boolean => {
    if (!laufend) return false;
    if (extraModus) return !laufend.extraGenutzt.includes(w.farbe);
    if (laufend.stand.phase !== 'passiv') return true;
    if (laufend.stand.passivFertig) return false;
    return passivWaehlbar(laufend.stand, laufend.blatt).includes(w);
  };

  const wuerfelAntippen = (index: number) => {
    if (!laufend) return;
    const w = liste[index];
    const moeglich = zieleImStand(laufend.blatt, laufend.stand, w, w.wert, extraModus);
    const kannAendern = beliebigAnzahl(laufend.blatt) > 0;

    if (!darfWaehlen(w)) {
      zeige(
        extraModus
          ? 'Dieser Würfel war in dieser Runde schon Extrawürfel.'
          : laufend.stand.passivFertig
            ? 'Würfel schon genommen – noch möglich ist ein Extrawürfel.'
            : 'Erst vom Silbertablett nehmen.',
      );
      return;
    }
    if (moeglich.length === 0 && !kannAendern) {
      zeige('Dieser Würfel passt nirgendwo.');
      return;
    }

    // Auch bei nur einem Ziel wird nicht sofort eingetragen: der Zug wird
    // immer im Blatt bestätigt, sonst ist nicht nachvollziehbar, was passiert.
    setGewaehlt(index);
    setErsatz(null);
    setZahlWahl(false);
    if (moeglich.length > 0) setBereich(moeglich[0].bereich);
    else zeige('So passt er nirgends – mit „Beliebige Zahl“ eine andere Zahl wählen.');
  };

  // ------------------------------------------------------------ Ablauf

  const rundeBeenden = () => {
    if (!laufend) return;
    const stand = naechsteRunde(laufend.stand, wuerfel);
    const nach: Laufend = { ...laufend, stand, extraGenutzt: [] };
    persist((v) => ({ ...v, laufend: stand.phase === 'spielende' ? nach : mitRundenBonus(nach, stand.runde) }));
    setZurueck(null);
    auswahlLoesen();
    setExtraModus(false);
    gewuerfelt();
  };

  const zurueckNehmen = () => {
    if (!zurueck) return;
    persist((v) => ({ ...v, laufend: zurueck.vorher }));
    auswahlLoesen();
    zeige('Zug zurückgenommen.');
  };

  const neuwurfEinsetzen = () => {
    if (!laufend) return;
    persist((v) => ({
      ...v,
      laufend: {
        ...laufend,
        stand: neuWerfen(laufend.stand, wuerfel),
        blatt: aktionBenutzen(laufend.blatt, 'neuwurf'),
      },
    }));
    auswahlLoesen();
    setZurueck(null);
    gewuerfelt();
  };

  // ------------------------------------------------------------- Anzeige

  if (status === 'laden') return <div className="splash">…</div>;

  if (!laufend) {
    return (
      <div className="game clever3">
        <Kopf runde={null} onExit={onExit} />
        <StartKarte
          titel={SPIEL}
          text="Sechs Runden würfeln, fünf Bereiche füllen. Blau zählt immer mit dem weißen Würfel zusammen, gleiche Würfel bringen in Türkis weitere Kreuze."
          letzte={save.letzte}
          beste={save.beste}
          partien={save.partien}
          onStart={starten}
        />
      </div>
    );
  }

  const { blatt, stand, boni } = laufend;

  if (stand.phase === 'spielende') {
    const w = werten(blatt);
    return (
      <div className="game clever3">
        <Kopf runde={null} onExit={onExit} />
        <EndKarte
          wertung={w}
          bereiche={BEREICHE.map((b) => ({ name: BEREICH_NAME[b], punkte: w[b] }))}
          onFertig={() => beenden(blatt)}
        />
      </div>
    );
  }

  const bonus = boni[0];
  const phaseFertig = stand.phase === 'aktiv' && stand.offen.length === 0;
  const Ansicht = ANSICHTEN[bereich];
  const extraFrei = aktionFrei(blatt, 'extra');
  // Extrawürfel gibt es am Ende des Zuges: als aktiver Spieler nach dem
  // letzten Wurf, als passiver in der Tablettphase.
  const extraGeht = extraFrei > 0 && (phaseFertig || stand.phase === 'passiv');
  const neuwurfGeht = aktionFrei(blatt, 'neuwurf') > 0 && stand.phase === 'aktiv' && stand.offen.length > 0;
  const beliebigGeht = beliebigAnzahl(blatt) > 0 && gewaehlterWuerfel !== undefined;

  const wuerfelKnopf = (w: Wuerfel, i: number) => {
    const nutzbar =
      darfWaehlen(w) &&
      (zieleImStand(blatt, stand, w, w.wert, extraModus).length > 0 || beliebigAnzahl(blatt) > 0);
    return (
      <button
        key={`${wurfNr}-${w.farbe}-${i}`}
        className={[
          'wuerfel',
          'wuerfel-neu',
          `wuerfel-${w.farbe}`,
          gewaehlt === i ? 'wuerfel-gewaehlt' : '',
          nutzbar ? '' : 'wuerfel-blass',
        ]
          .filter(Boolean)
          .join(' ')}
        onClick={() => wuerfelAntippen(i)}
      >
        {gewaehlt === i && ersatz !== null ? ersatz : w.wert}
      </button>
    );
  };

  return (
    <div className="game clever3">
      <Kopf
        runde={stand.runde}
        phase={stand.phase}
        wurf={stand.wurf}
        onExit={onExit}
        onAufgeben={() => setFragtAufgeben(true)}
      />

      <FuchsLeiste
        plaetze={fuchsQuellen(blatt).map((q) => ({
          klasse: `bereich-${q.bereich}`,
          titel: q.bereich === 'neuwurf' ? 'Neuwurf-Leiste' : BEREICH_NAME[q.bereich],
          erreicht: q.erreicht,
        }))}
      />

      {meldung && <div className="toast">{meldung}</div>}

      <div className="clever-buehne">
        <div className="clever-blatt" {...wischen}>
          <Ansicht blatt={blatt} ziele={ziele} onZiel={zielGewaehlt} />
        </div>

        {/* Offene Boni kommen vor dem nächsten Wurf. */}
        {wurfPhase !== 'fertig' && !bonus && (
          <WurfBuehne wuerfel={buehnenWuerfel} phase={wurfPhase} onWuerfeln={wuerfeln} />
        )}
      </div>

      <Tisch stand={stand} verdeckt={wurfPhase !== 'fertig'} />

      <BereichsLeiste aktiv={bereich} ziele={ziele} blatt={blatt} onWahl={setBereich} />

      {bonus ? (
        <BonusWahl
          bonus={bonus}
          blatt={blatt}
          wert={bonusWert}
          farbe={bonusFarbe}
          onFarbe={setBonusFarbe}
          onFarbeLoesen={() => {
            setBonusFarbe(null);
            setBonusWert(null);
          }}
          onWert={setBonusWert}
          onVerfallen={(text) => {
            persist((v) => ({ ...v, laufend: { ...laufend, boni: boni.slice(1) } }));
            setBonusWert(null);
            setBonusFarbe(null);
            zeige(text);
          }}
        />
      ) : (
        <div className="clever-zug">
          {wurfPhase === 'fertig' && !zahlWahl && (
            <div className="aktions-leiste">
              {neuwurfGeht && !extraModus && (
                <button className="aktion" onClick={neuwurfEinsetzen}>
                  ↻ Neuwurf <span className="aktion-zahl">{aktionFrei(blatt, 'neuwurf')}</span>
                </button>
              )}
              {extraGeht && !extraModus && (
                <button
                  className="aktion"
                  onClick={() => {
                    // Abgebucht wird erst beim Eintragen: wer abbricht, behält den Joker.
                    setExtraModus(true);
                    auswahlLoesen();
                    zeige('Extrawürfel: einen der sechs Würfel dieser Runde wählen.');
                  }}
                >
                  +1 Extrawürfel <span className="aktion-zahl">{extraFrei}</span>
                </button>
              )}
              {beliebigGeht && (
                <button className="aktion" onClick={() => setZahlWahl(true)}>
                  🎲 Beliebige Zahl <span className="aktion-zahl">{beliebigWerte(blatt).join('·')}</span>
                </button>
              )}
            </div>
          )}

          {extraModus && (
            <div className="bonus-hinweis">
              Extrawürfel: einen der sechs Würfel dieser Runde wählen. Vom Tablett darf Gelb nur auf graue Felder.
            </div>
          )}
          {ersatz !== null && gewaehlterWuerfel && !zahlWahl && (
            <div className="bonus-hinweis">
              Würfel zählt als {ersatz} – „Beliebige Zahl“ wird beim Eintragen verbraucht.{' '}
              <button className="linkknopf" onClick={() => setErsatz(null)}>
                zurücksetzen
              </button>
            </div>
          )}

          {wurfPhase !== 'fertig' ? (
            <div className="wuerfel-reihe">
              {buehnenWuerfel.map((_, i) => (
                <span key={i} className="wuerfel wuerfel-verdeckt" />
              ))}
            </div>
          ) : zahlWahl && gewaehlterWuerfel ? (
            <div className="wuerfel-gruppen">
              <span className="tisch-name">
                {WUERFEL_NAME[gewaehlterWuerfel.farbe]} Würfel zählt als …
              </span>
              <div className="wuerfel-reihe">
                {beliebigWerte(blatt).map((zahl) => {
                  const geht = zieleImStand(blatt, stand, gewaehlterWuerfel, zahl, extraModus).length > 0;
                  return (
                    <button
                      key={zahl}
                      className={`wuerfel wuerfel-${gewaehlterWuerfel.farbe}${geht ? '' : ' wuerfel-blass'}`}
                      onClick={() => {
                        if (!geht) return zeige(`Mit ${zahl} passt er nirgends.`);
                        setErsatz(zahl);
                        setZahlWahl(false);
                      }}
                    >
                      {zahl}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : stand.phase === 'passiv' && !extraModus ? (
            <div className="wuerfel-gruppen">
              <div className="wuerfel-gruppe">
                <span className="tisch-name">Silbertablett</span>
                <div className="wuerfel-reihe">{liste.slice(0, stand.tablett.length).map((w, i) => wuerfelKnopf(w, i))}</div>
              </div>
              <div className="wuerfel-gruppe">
                <span className="tisch-name">Aktiver Spieler</span>
                <div className="wuerfel-reihe">
                  {liste.slice(stand.tablett.length).map((w, i) => wuerfelKnopf(w, stand.tablett.length + i))}
                </div>
              </div>
            </div>
          ) : (
            <div className="wuerfel-reihe">
              {liste.map((w, i) => wuerfelKnopf(w, i))}
              {liste.length === 0 && <span className="muted">Keine Würfel übrig.</span>}
            </div>
          )}

          <div className="clever-knoepfe">
            {zahlWahl && (
              <button className="button button-ghost" onClick={() => setZahlWahl(false)}>
                Abbrechen
              </button>
            )}
            {extraModus && !zahlWahl && (
              <button
                className="button button-ghost"
                onClick={() => {
                  setExtraModus(false);
                  auswahlLoesen();
                }}
              >
                Doch keinen
              </button>
            )}
            {!extraModus && !zahlWahl && zurueck && (
              <button className="button button-ghost" onClick={zurueckNehmen}>
                Zurücknehmen
              </button>
            )}
            {stand.phase === 'passiv' && !extraModus && !zahlWahl && (
              <button className={stand.passivFertig ? 'button' : 'button button-ghost'} onClick={rundeBeenden}>
                {stand.passivFertig ? 'Runde beenden' : 'Verzichten'}
              </button>
            )}
            {stand.phase === 'aktiv' && !phaseFertig && !zahlWahl && (
              <button
                className="button button-ghost"
                onClick={() => {
                  persist((v) => ({ ...v, laufend: { ...laufend, stand: verzichten(stand, wuerfel) } }));
                  auswahlLoesen();
                  setZurueck(null);
                  gewuerfelt();
                }}
              >
                Verzichten
              </button>
            )}
            {phaseFertig && !extraModus && !zahlWahl && (
              <button
                className="button"
                onClick={() => {
                  persist((v) => ({ ...v, laufend: { ...laufend, stand: startePassiv(stand, wuerfel) } }));
                  auswahlLoesen();
                  setZurueck(null);
                  gewuerfelt();
                }}
              >
                Weiter: Tablett
              </button>
            )}
          </div>
        </div>
      )}

      {joker && <JokerPopup namen={joker} onSchliessen={() => setJoker(null)} />}
      {fragtAufgeben && <AufgebenFrage onJa={aufgeben} onNein={() => setFragtAufgeben(false)} />}
      {status === 'fehler' && <div className="save-warning">Spielstand konnte nicht gespeichert werden.</div>}
    </div>
  );
}

// ------------------------------------------------------------- Hilfen

/** Trägt ein Ziel ein, verbucht die ausgelösten Boni und räumt die Warteschlange auf. */
function anwenden(l: Laufend, ziel: Ziel, restBoni: Bonus[]): Laufend {
  const e = eintragen(l.blatt, ziel);
  const v = verbuchen(e.blatt, e.boni);
  return { ...l, blatt: v.blatt, boni: boniBereinigen(v.blatt, [...restBoni, ...v.offen]) };
}

/** Zu Beginn der Runden 1 bis 4 gibt es einen Bonus obendrauf. */
function mitRundenBonus(l: Laufend, runde: number): Laufend {
  const bonus = RUNDEN_BONI[runde - 1];
  if (!bonus) return l;
  const v = verbuchen(l.blatt, [bonus]);
  return { ...l, blatt: v.blatt, boni: [...l.boni, ...v.offen] };
}

function bonusName(bonus: Bonus): string {
  switch (bonus.art) {
    case 'frage':
      return bonus.farbe === 'schwarz' ? 'schwarzes ?' : `${BEREICH_NAME[bonus.farbe]}-?`;
    case 'neuwurf':
      return 'Neuwurf';
    case 'beliebig':
      return 'Beliebige Zahl';
    case 'extra':
      return 'Extrawürfel';
    case 'fuchs':
      return 'Fuchs';
    case 'kreuz':
      return 'Türkis-Kreuz';
  }
}

// ------------------------------------------------------------- Bausteine

function Kopf(props: { runde: number | null; phase?: string; wurf?: number; onExit: () => void; onAufgeben?: () => void }) {
  return <KopfAllgemein titel={SPIEL} runden={RUNDEN} regeln={<Regeln />} {...props} />;
}

function BereichsLeiste({
  aktiv,
  ziele,
  blatt,
  onWahl,
}: {
  aktiv: Bereich;
  ziele: Ziel[];
  blatt: Blatt;
  onWahl: (b: Bereich) => void;
}) {
  const punkte = werten(blatt);
  return (
    <div className="bereichs-leiste">
      {BEREICHE.map((b) => (
        <button
          key={b}
          className={[
            'bereichs-knopf',
            `bereich-${b}`,
            b === aktiv ? 'bereichs-knopf-aktiv' : '',
            ziele.some((z) => z.bereich === b) ? 'bereichs-knopf-moeglich' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          onClick={() => onWahl(b)}
        >
          <span className="bereichs-name">{BEREICH_NAME[b]}</span>
          <span className="bereichs-punkte">{punkte[b]}</span>
        </button>
      ))}
    </div>
  );
}

/** Zahlen, die ein ?-Bonus in dieser Farbe anbieten kann. */
function bonusZahlen(blatt: Blatt, farbe: Bereich): number[] {
  // Blau braucht eine Summe, und davon passen ohnehin nur wenige.
  if (farbe === 'blau') return blauWerte(blatt);
  return [1, 2, 3, 4, 5, 6].filter(
    (wert) => moeglicheZiele(blatt, { farbe, wert }, BONUS_KONTEXT).length > 0,
  );
}

function BonusWahl({
  bonus,
  blatt,
  wert,
  farbe,
  onWert,
  onFarbe,
  onFarbeLoesen,
  onVerfallen,
}: {
  bonus: Bonus;
  blatt: Blatt;
  wert: number | null;
  farbe: Bereich | null;
  onWert: (w: number | null) => void;
  onFarbe: (f: Bereich) => void;
  onFarbeLoesen: () => void;
  onVerfallen: (text: string) => void;
}) {
  if (bonus.art === 'kreuz') {
    return (
      <div className="clever-zug bonus-zug">
        <div className="bonus-kopf">Gleicher Würfel: noch ein Kreuz in Türkis, Spalte {bonus.wert}</div>
        <div className="bonus-hinweis">Feld im Blatt antippen.</div>
        <div className="clever-knoepfe">
          <button className="button button-ghost" onClick={() => onVerfallen('Kreuz ausgelassen.')}>
            Auslassen
          </button>
        </div>
      </div>
    );
  }
  if (bonus.art !== 'frage') return null;

  const schwarz = bonus.farbe === 'schwarz';
  const zielFarbe: Bereich | null = schwarz ? farbe : (bonus.farbe as Bereich);
  const zahlen = zielFarbe ? bonusZahlen(blatt, zielFarbe) : [];
  // Beim schwarzen Bonus nur Farben anbieten, in denen etwas geht – sonst
  // führt ein Fehlgriff in eine Sackgasse.
  const farbeGeht = (b: Bereich) => bonusZahlen(blatt, b).length > 0;
  const nichtsMoeglich = schwarz && !farbe ? BEREICHE.every((b) => !farbeGeht(b)) : zahlen.length === 0;

  return (
    <div className="clever-zug bonus-zug">
      <div className="bonus-kopf">
        {schwarz && !farbe
          ? 'Schwarzer Bonus: Farbe frei wählen'
          : `Bonus ${zielFarbe ? BEREICH_NAME[zielFarbe] : ''}: ${zielFarbe === 'blau' ? 'Summe' : 'Zahl'} wählen`}
      </div>

      {schwarz && !farbe && !nichtsMoeglich ? (
        <div className="wuerfel-reihe">
          {BEREICHE.map((b) => (
            <button
              key={b}
              className={`wuerfel farb-wahl wuerfel-${b}${farbeGeht(b) ? '' : ' wuerfel-blass'}`}
              onClick={() => farbeGeht(b) && onFarbe(b)}
            >
              {BEREICH_NAME[b]}
            </button>
          ))}
        </div>
      ) : nichtsMoeglich ? (
        <div className="clever-knoepfe">
          <button className="button" onClick={() => onVerfallen('Bonus verfällt – kein Platz dafür.')}>
            Kein Platz – Bonus verfällt
          </button>
        </div>
      ) : (
        <div className="wuerfel-reihe">
          {zahlen.map((zahl) => (
            <button
              key={zahl}
              className={`wuerfel wuerfel-bonus${wert === zahl ? ' wuerfel-gewaehlt' : ''}`}
              onClick={() => onWert(zahl)}
            >
              {zahl}
            </button>
          ))}
        </div>
      )}

      {schwarz && farbe && !nichtsMoeglich && (
        <button className="linkknopf" onClick={onFarbeLoesen}>
          ← andere Farbe
        </button>
      )}
    </div>
  );
}
