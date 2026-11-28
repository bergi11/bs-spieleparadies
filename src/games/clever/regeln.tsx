import { GELB_SPALTENWERTE, RUNDEN } from './sheet';

/**
 * Regelblatt für Clever 4Ever. Es beschreibt, was das Spiel tatsächlich
 * prüft – Herkunft und Annahmen der Regeln stehen in `docs/clever-4ever.md`.
 */
export function Regeln() {
  return (
    <>
      <p>
        Ein Würfelspiel für dich allein: {RUNDEN} Runden würfeln, fünf farbige Bereiche füllen und
        am Ende möglichst viele Punkte haben.
      </p>

      <h3>Eine Runde</h3>
      <ul>
        <li>
          <strong>Aktiv:</strong> bis zu drei Würfe. Nimm nach jedem Wurf einen Würfel und trag ihn
          im Bereich seiner Farbe ein.
        </li>
        <li>
          Alle Würfel mit <em>kleinerer</em> Zahl als der genommene wandern aufs Silbertablett. Mit
          dem Rest würfelst du weiter. Wer früh eine hohe Zahl nimmt, hat danach kaum noch Würfel.
        </li>
        <li>Passt nichts, kannst du verzichten – der Wurf ist dann verloren.</li>
        <li>
          <strong>Passiv:</strong> alle sechs Würfel werden neu geworfen, die drei niedrigsten
          liegen auf dem Tablett. Davon nimmst du einen. Nur wenn dort keiner passt, darfst du
          einen der anderen drei nehmen.
        </li>
        <li>
          Der <strong>weiße Würfel</strong> ist Joker für Gelb, Grau, Grün und Pink – aber nicht
          für Blau.
        </li>
        <li>
          Zu Beginn der Runden 1 bis 4 gibt es einen Bonus: Neuwurf, Extrawürfel, Silber polieren
          und ein schwarzes ?.
        </li>
      </ul>

      <h3>Gelb</h3>
      <ul>
        <li>Drei Reihen mit je fünf Feldern. Die Zahl kommt ins nächste freie Feld einer Reihe.</li>
        <li>Oben muss jede Zahl größer sein als die links davon. Nach einer 6 ist die Reihe zu.</li>
        <li>Die Summe der mittleren Reihe zählt am Ende minus, die der unteren plus.</li>
        <li>Volle Spalten bringen {GELB_SPALTENWERTE.join(', ')} Punkte.</li>
      </ul>

      <h3>Blau</h3>
      <ul>
        <li>
          Ein Gitter mit 6×6 Feldern. Der blaue Würfel gibt die Zeile an, der weiße die Spalte –
          egal, wo der weiße gerade liegt.
        </li>
        <li>Das zweite Kreuz in einer Zeile bringt deren Bonus, in Zeile 6 einen Fuchs.</li>
        <li>Eine Spalte mit mindestens zwei Kreuzen zählt 7 bis 12 Punkte, von links nach rechts.</li>
        <li>
          Zwei Kreuze auf der Diagonale von oben links nach unten rechts geben einen Neuwurf, auf
          der anderen Diagonale 6 Punkte.
        </li>
      </ul>

      <h3>Grau</h3>
      <ul>
        <li>
          Felder gleicher Färbung, die aneinanderstoßen, bilden eine Fläche. Ist die Zahl mindestens
          so groß wie die Fläche Felder hat, kreuzt du die ganze Fläche auf einmal ab.
        </li>
        <li>
          Der erste Zug geht in eine der beiden Startflächen ganz links. Danach muss jede neue
          Fläche an ein schon abgekreuztes Feld grenzen.
        </li>
        <li>Jede volle Spalte zählt – je weiter rechts, desto mehr (1 bis 11 Punkte).</li>
        <li>Ist eine Färbung ganz abgekreuzt, gibt es einen Fuchs. Drei sind möglich.</li>
      </ul>

      <h3>Grün</h3>
      <ul>
        <li>
          Jedes Feld hat ein unteres und ein oberes Dreieck. Erst kommt die Zahl unten hinein – das
          bringt den Bonus –, danach eine oben. Beides läuft von links nach rechts ohne Lücke.
        </li>
        <li>
          Ein volles Feld zählt die Summe seiner beiden Zahlen, ab dem vierten Feld doppelt. Halb
          volle Felder zählen nichts.
        </li>
      </ul>

      <h3>Pink</h3>
      <ul>
        <li>Zwölf Felder, von links ohne Lücke. Was du einträgst, wirkt sofort:</li>
        <li>1 nichts · 2 am Ende +2 · 3 eine weitere 3 im nächsten Feld · 4 am Ende +4</li>
        <li>5 der Bonus unter dem Feld · 6 der Bonus und am Ende +3</li>
        <li>Gewertet wird die Zahl über dem letzten Feld (2 bis 42) und alles, was dazukommt.</li>
      </ul>

      <h3>Boni und Aktionen</h3>
      <ul>
        <li>
          <strong>Farbiges ?:</strong> sofort eine Zahl wählen und im Bereich dieser Farbe
          eintragen. In Blau ein beliebiges freies Feld. Beim schwarzen ? ist auch die Farbe frei.
        </li>
        <li>
          <strong>↻ Neuwurf:</strong> die offenen Würfel noch einmal werfen – nur als aktiver
          Spieler.
        </li>
        <li>
          <strong>+1 Extrawürfel:</strong> einen beliebigen Würfel dieser Runde zusätzlich
          eintragen, auch einen vom Tablett oder einen schon benutzten.
        </li>
        <li>
          <strong>±1 Polieren:</strong> einen wählbaren Würfel um 1 verändern, aber nie von 1 auf 6
          oder umgekehrt.
        </li>
        <li>
          <strong>Füchse</strong> zählen am Ende je so viel wie dein schwächster Bereich. Es lohnt
          sich also, keinen Bereich ganz liegen zu lassen.
        </li>
      </ul>

      <h3>Bedienung</h3>
      <ul>
        <li>
          Würfel antippen: Unten leuchten die Bereiche auf, in denen er passt. Dann das Feld
          antippen.
        </li>
        <li>Zwischen den Bereichen wischst du nach links und rechts.</li>
        <li>
          Zurücknehmen geht einen Schritt weit. Wählst du danach denselben Würfel, kommt derselbe
          Wurf wieder.
        </li>
        <li>„Aufgeben“ verwirft die laufende Partie, ohne sie zu werten.</li>
      </ul>
    </>
  );
}
