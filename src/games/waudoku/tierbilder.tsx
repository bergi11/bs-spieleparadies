/**
 * Die Tiere von "Waudoku" als Zeichnung: der Kopf fürs Brett und die ganze
 * Figur fürs Ergebnisblatt. Farben und Bewegungen stehen in `styles.css`.
 */
import type { CSSProperties, ReactNode } from 'react';
import type { TierId } from './tiere';

type Miene = 'normal' | 'froh' | 'traurig';

/**
 * Ein Tierkopf. `umriss` ist die Form für die Leiste oben: voll in der Farbe
 * seines Bereichs, sonst nur als Linie. Auf dem Brett hat er eigene Farben.
 */
export function TierKopf({
  tier,
  voll,
  umriss = false,
}: {
  tier: TierId;
  voll: boolean;
  umriss?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 40 40"
      className={`wau-kopf wau-tier-${tier}${umriss ? ' wau-kopf-marke' : ''}${
        voll ? ' wau-kopf-voll' : ''
      }`}
      aria-hidden="true"
    >
      <KopfTeile tier={tier} miene="normal" />
    </svg>
  );
}

function KopfTeile({ tier, miene }: { tier: TierId; miene: Miene }) {
  switch (tier) {
    case 'hund':
      return (
        <>
          <ellipse className="wau-ohr" cx="9" cy="17" rx="5.5" ry="10" transform="rotate(18 9 17)" />
          <ellipse className="wau-ohr" cx="31" cy="17" rx="5.5" ry="10" transform="rotate(-18 31 17)" />
          <circle className="wau-fell" cx="20" cy="21" r="13" />
          <ellipse className="wau-schnauze" cx="20" cy="27" rx="7.5" ry="5.5" />
          <Augen miene={miene} links={15} rechts={25} y={19} />
          <Maul y={29.4} />
          <ellipse className="wau-nase" cx="20" cy="24.6" rx="2.8" ry="2" />
        </>
      );

    case 'katze':
      return (
        <>
          <path className="wau-ohr" d="M7 20 L8 4.5 L19 11 Z" strokeLinejoin="round" />
          <path className="wau-ohr" d="M33 20 L32 4.5 L21 11 Z" strokeLinejoin="round" />
          <path className="wau-detail wau-ohr-innen" d="M9.6 14 L10 8 L14.6 10.8 Z" />
          <path className="wau-detail wau-ohr-innen" d="M30.4 14 L30 8 L25.4 10.8 Z" />
          <ellipse className="wau-fell" cx="20" cy="22" rx="14" ry="12" />
          <path
            className="wau-detail wau-streifen"
            d="M20 10.8 V15 M16 11.6 L16.8 14.6 M24 11.6 L23.2 14.6"
            strokeWidth="1.6"
          />
          <ellipse className="wau-schnauze" cx="20" cy="28" rx="6.5" ry="4.8" />
          <Augen miene={miene} links={14} rechts={26} y={21} />
          <Maul y={30} />
          <path className="wau-nase wau-nase-rosa" d="M17.8 24.6 H22.2 L20 27.4 Z" />
          <path
            className="wau-linie"
            d="M11 26.5 L3 24.8 M11 29 L3.6 30.4 M29 26.5 L37 24.8 M29 29 L36.4 30.4"
            strokeWidth="0.9"
          />
        </>
      );

    case 'kuh':
      return (
        <>
          <path className="wau-ohr wau-horn" d="M12 12 C 6 10, 6 5, 8 2.5 C 9.5 6, 12 7, 16 8 Z" />
          <path className="wau-ohr wau-horn" d="M28 12 C 34 10, 34 5, 32 2.5 C 30.5 6, 28 7, 24 8 Z" />
          <ellipse className="wau-ohr" cx="6.5" cy="17" rx="6" ry="3.4" transform="rotate(14 6.5 17)" />
          <ellipse className="wau-ohr" cx="33.5" cy="17" rx="6" ry="3.4" transform="rotate(-14 33.5 17)" />
          <ellipse className="wau-fell" cx="20" cy="20" rx="11.5" ry="13" />
          <path
            className="wau-detail wau-fleck"
            d="M22 7.2 C 28 8, 31.6 14, 31.4 21 C 29 24.5, 22.5 24, 21.5 19 C 20.8 15, 23.5 11, 22 7.2 Z"
          />
          <ellipse className="wau-schnauze" cx="20" cy="29" rx="10" ry="7" />
          <Augen miene={miene} links={15} rechts={25} y={17.5} />
          <Maul y={32} />
          <ellipse className="wau-nase" cx="16" cy="26.6" rx="1.5" ry="1.1" />
          <ellipse className="wau-nase" cx="24" cy="26.6" rx="1.5" ry="1.1" />
        </>
      );

    case 'hahn':
      return (
        <>
          <path
            className="wau-ohr wau-kamm"
            d="M11 13 C 8 7, 12 4, 15 7.5 C 15.5 1.5, 24.5 1.5, 25 7.5 C 28 4, 32 7, 29 13 Z"
          />
          <ellipse className="wau-ohr wau-kamm" cx="16.8" cy="33.6" rx="3" ry="4.6" />
          <ellipse className="wau-ohr wau-kamm" cx="23.2" cy="33.6" rx="3" ry="4.6" />
          <circle className="wau-fell" cx="20" cy="20.5" r="12" />
          <Augen miene={miene} links={14} rechts={26} y={18.5} />
          {/* Der Unterschnabel klappt mit dem Maul nach unten auf. */}
          <g className="wau-maul">
            <path className="wau-nase wau-schnabel" d="M14.8 24 H25.2 L20 34 Z" />
            <path className="wau-maul-innen" d="M16 24 H24 L20 31.8 Z" />
            <ellipse className="wau-maul-zunge" cx="20" cy="28" rx="1.3" ry="1.8" />
          </g>
          <path className="wau-nase wau-schnabel" d="M14 24.4 Q20 16.5 26 24.4 L20 28 Z" />
        </>
      );

    case 'frosch':
      return (
        <>
          {/* Frösche quaken mit geschlossenem Maul – statt seiner blähen sich
              die Schallblasen an den Backen. */}
          <circle className="wau-detail wau-blase wau-blase-links" cx="7" cy="27.5" r="6.4" />
          <circle className="wau-detail wau-blase wau-blase-rechts" cx="33" cy="27.5" r="6.4" />
          <circle className="wau-fell" cx="11" cy="12" r="6.6" />
          <circle className="wau-fell" cx="29" cy="12" r="6.6" />
          <ellipse className="wau-fell" cx="20" cy="23.5" rx="15" ry="11.5" />
          <circle className="wau-schnauze" cx="11" cy="11.6" r="4.4" />
          <circle className="wau-schnauze" cx="29" cy="11.6" r="4.4" />
          <Augen miene={miene} links={11} rechts={29} y={11.8} r={2.4} />
          <ellipse className="wau-detail wau-bauch" cx="20" cy="30.4" rx="9.5" ry="3.6" />
          <ellipse className="wau-nase" cx="18" cy="20.5" rx="0.8" ry="0.6" />
          <ellipse className="wau-nase" cx="22" cy="20.5" rx="0.8" ry="0.6" />
          <path
            className="wau-linie"
            d={miene === 'traurig' ? 'M11 28 Q20 22.5 29 28' : 'M9.5 24 Q20 31 30.5 24'}
            strokeWidth="1.4"
          />
        </>
      );
  }
}

/** Das Maul ist zu, bis sich das Tier freut und ruft. */
function Maul({ y }: { y: number }) {
  return (
    <g className="wau-maul">
      <ellipse className="wau-maul-innen" cx="20" cy={y} rx="3.4" ry="2.6" />
      <ellipse className="wau-maul-zunge" cx="20" cy={y + 1.2} rx="2" ry="1.2" />
    </g>
  );
}

function Augen({
  miene,
  links,
  rechts,
  y,
  r = 1.9,
}: {
  miene: Miene;
  links: number;
  rechts: number;
  y: number;
  r?: number;
}) {
  if (miene === 'froh') {
    const bogen = (x: number) => `M${x - 2.6} ${y + 0.8} Q${x} ${y - 2.6} ${x + 2.6} ${y + 0.8}`;
    return <path className="wau-linie" d={`${bogen(links)} ${bogen(rechts)}`} strokeWidth="1.5" />;
  }
  return (
    <>
      <circle className="wau-auge" cx={links} cy={y} r={r} />
      <circle className="wau-auge" cx={rechts} cy={y} r={r} />
      {miene === 'traurig' && (
        <path
          className="wau-linie"
          d={`M${links - 3} ${y - 3} L${links + 2} ${y - 4.6} M${rechts + 3} ${y - 3} L${rechts - 2} ${y - 4.6}`}
          strokeWidth="1.2"
        />
      )}
    </>
  );
}

/**
 * Das Tier auf dem Ergebnisblatt. Gewonnen hüpft es und freut sich;
 * verloren lässt es den Kopf hängen.
 */
export function FreudenTier({ tier, traurig }: { tier: TierId; traurig: boolean }) {
  return (
    <div
      className={`wau-freude wau-tier-${tier}${traurig ? ' wau-freude-traurig' : ''}`}
      aria-hidden="true"
    >
      {!traurig && (
        <div className="wau-herzen">
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} style={{ '--i': i } as CSSProperties}>
              ♥
            </span>
          ))}
        </div>
      )}
      <svg viewBox="0 0 200 170" className="wau-freude-hund">
        <ellipse className="wau-schatten" cx="100" cy="160" rx="60" ry="7" />
        <g className="wau-koerper-gruppe">
          {tier === 'hund' ? (
            <HundFigur traurig={traurig} />
          ) : (
            <>
              <Koerper tier={tier} />
              <g className="wau-kopf-gruppe">
                {/* Derselbe Kopf wie auf dem Brett, nur größer. */}
                <g transform={KOPF_LAGE[tier]}>
                  <KopfTeile tier={tier} miene={traurig ? 'traurig' : 'froh'} />
                </g>
              </g>
            </>
          )}
        </g>
      </svg>
    </div>
  );
}

const KOPF_LAGE: Record<Exclude<TierId, 'hund'>, string> = {
  katze: 'translate(30 6) scale(2.6)',
  kuh: 'translate(28 2) scale(2.7)',
  hahn: 'translate(34 6) scale(2.4)',
  frosch: 'translate(44 24) scale(2.8)',
};

function Koerper({ tier }: { tier: Exclude<TierId, 'hund'> }): ReactNode {
  switch (tier) {
    case 'katze':
      return (
        <>
          <path
            className="wau-schwanz wau-fell-strich"
            d="M150 108 C 178 104, 180 78, 168 66 C 160 58, 152 64, 156 72"
            fill="none"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <Vierbeiner />
          <path className="wau-streifen" d="M126 82 V94 M138 86 V98" strokeWidth="5" />
        </>
      );

    case 'kuh':
      return (
        <>
          <g className="wau-schwanz">
            <path className="wau-fell-strich" d="M150 105 C 166 102, 172 90, 170 76" fill="none" strokeWidth="5" strokeLinecap="round" />
            <ellipse className="wau-fleck" cx="170" cy="70" rx="6" ry="10" />
          </g>
          <Vierbeiner />
          <path className="wau-fleck" d="M118 82 C 134 80, 148 92, 150 104 C 140 114, 122 110, 118 100 C 115 93, 114 87, 118 82 Z" />
          <ellipse className="wau-schnauze" cx="118" cy="138" rx="11" ry="8" />
        </>
      );

    case 'hahn':
      return (
        <>
          <g className="wau-federn">
            <path className="wau-feder-1" d="M136 112 C 150 90, 160 62, 188 66 C 180 78, 178 104, 144 126 Z" />
            <path className="wau-feder-2" d="M134 108 C 138 84, 142 52, 168 46 C 166 62, 170 92, 146 118 Z" />
            <path className="wau-feder-1" d="M126 104 C 124 80, 126 54, 146 38 C 148 56, 156 84, 142 112 Z" />
          </g>
          <path
            className="wau-bein"
            d="M96 138 V157 M86 158 L96 153 L106 158 M124 138 V157 M114 158 L124 153 L134 158"
            strokeWidth="5"
          />
          <path className="wau-fell" d="M60 76 C 58 118, 74 146, 108 146 C 142 146, 156 126, 150 102 C 136 108, 116 104, 106 76 Z" />
          <path className="wau-feder-2" d="M96 108 C 112 100, 132 104, 138 116 C 130 134, 104 134, 96 108 Z" />
        </>
      );

    case 'frosch':
      return (
        <>
          <ellipse className="wau-ohr" cx="54" cy="138" rx="24" ry="17" />
          <ellipse className="wau-ohr" cx="146" cy="138" rx="24" ry="17" />
          <ellipse className="wau-ohr" cx="46" cy="154" rx="20" ry="5" />
          <ellipse className="wau-ohr" cx="154" cy="154" rx="20" ry="5" />
          <ellipse className="wau-fell" cx="100" cy="126" rx="42" ry="31" />
          <ellipse className="wau-bauch" cx="100" cy="134" rx="27" ry="21" />
          <path className="wau-fell-strich" d="M76 124 V151 M124 124 V151" strokeWidth="11" strokeLinecap="round" />
        </>
      );
  }
}

/** Rumpf und Beine, die sich Katze und Kuh teilen. */
function Vierbeiner() {
  return (
    <>
      <rect className="wau-fell" x="62" y="128" width="16" height="28" rx="8" />
      <rect className="wau-fell" x="128" y="128" width="16" height="28" rx="8" />
      <ellipse className="wau-fell" cx="110" cy="112" rx="46" ry="32" />
      <rect className="wau-fell" x="80" y="132" width="16" height="25" rx="8" />
      <rect className="wau-fell" x="112" y="132" width="16" height="25" rx="8" />
      <path className="wau-halsband" d="M60 98 Q 82 112 104 96" fill="none" strokeWidth="7" strokeLinecap="round" />
      <circle className="wau-marke-anhaenger" cx="82" cy="108" r="6" />
    </>
  );
}

/** Der Hund wedelt, schleckt und lässt die Ohren fliegen – er hat seine eigene Zeichnung. */
function HundFigur({ traurig }: { traurig: boolean }) {
  return (
    <>
      <path
        className="wau-schwanz wau-fell-strich"
        d="M150 105 C 168 98, 172 80, 166 66"
        fill="none"
        strokeWidth="11"
        strokeLinecap="round"
      />
      <rect className="wau-fell" x="62" y="128" width="16" height="28" rx="8" />
      <rect className="wau-fell" x="128" y="128" width="16" height="28" rx="8" />
      <ellipse className="wau-fell" cx="110" cy="112" rx="46" ry="32" />
      <ellipse className="wau-schnauze" cx="102" cy="120" rx="22" ry="16" />
      <rect className="wau-fell" x="80" y="132" width="16" height="25" rx="8" />
      <rect className="wau-fell" x="112" y="132" width="16" height="25" rx="8" />
      <path className="wau-halsband" d="M60 98 Q 82 112 104 96" fill="none" strokeWidth="7" strokeLinecap="round" />
      <circle className="wau-marke-anhaenger" cx="82" cy="108" r="5" />

      <g className="wau-kopf-gruppe">
        <ellipse className="wau-ohr wau-ohr-links" cx="52" cy="52" rx="13" ry="24" />
        <ellipse className="wau-ohr wau-ohr-rechts" cx="112" cy="52" rx="13" ry="24" />
        <circle className="wau-fell" cx="82" cy="62" r="34" />
        <ellipse className="wau-schnauze" cx="82" cy="78" rx="19" ry="14" />
        <ellipse className="wau-backe" cx="58" cy="74" rx="6" ry="4" />
        <ellipse className="wau-backe" cx="106" cy="74" rx="6" ry="4" />
        {traurig ? (
          <>
            <circle className="wau-auge" cx="70" cy="58" r="4" />
            <circle className="wau-auge" cx="94" cy="58" r="4" />
            <path className="wau-strich" d="M62 49 L 74 46 M90 46 L 102 49" fill="none" strokeWidth="3" strokeLinecap="round" />
            <path className="wau-strich" d="M74 90 Q 82 85 90 90" fill="none" strokeWidth="3" strokeLinecap="round" />
          </>
        ) : (
          <>
            {/* Zugekniffene Augen – so sieht ein Hund aus, der sich freut. */}
            <path className="wau-strich" d="M63 59 Q 70 51 77 59" fill="none" strokeWidth="4" strokeLinecap="round" />
            <path className="wau-strich" d="M87 59 Q 94 51 101 59" fill="none" strokeWidth="4" strokeLinecap="round" />
            <path className="wau-zunge" d="M75 86 Q 75 102 82 102 Q 89 102 89 86 Z" />
            <path className="wau-strich" d="M70 84 Q 82 92 94 84" fill="none" strokeWidth="3" strokeLinecap="round" />
          </>
        )}
        <ellipse className="wau-nase" cx="82" cy="72" rx="7" ry="5" />
      </g>
    </>
  );
}
