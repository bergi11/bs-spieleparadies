import { RUNDEN } from './sheet';

/**
 * Regelblatt für Clever hoch drei. Es beschreibt, was das Spiel tatsächlich
 * prüft – Herkunft und Annahmen der Regeln stehen in `docs/clever-hoch-drei.md`.
 */
export function Regeln() {
  return (
    <>
      <p>
        Das dritte Spiel der Reihe, für dich allein: {RUNDEN} Runden würfeln, fünf farbige
        Bereiche füllen und am Ende möglichst viele Punkte haben.
      </p>

      <h3>Eine Runde</h3>
      <ul>
        <li>
          <strong>Aktiv:</strong> bis zu drei Würfe. Nimm nach jedem Wurf einen Würfel und trag ihn
          im Bereich seiner Farbe ein. Er kommt auf das nächste Würfelfeld I, II oder III.
        </li>
        <li>
          Alle Würfel mit <em>kleinerer</em> Zahl als der genommene wandern aufs Silbertablett. Mit
          dem Rest würfelst du weiter.
        </li>
        <li>Passt nichts, kannst du verzichten – der Wurf ist dann verloren.</li>
        <li>
          <strong>Passiv:</strong> alle sechs Würfel werden neu geworfen, die drei niedrigsten
          liegen auf dem Tablett. Davon nimmst du einen. Nur wenn dort keiner passt, darfst du
          einen der anderen drei nehmen.
        </li>
        <li>
          Der <strong>weiße Würfel</strong> ist Joker für jede Farbe. In Blau zählt er zusammen mit
          dem blauen.
        </li>
        <li>
          Zu Beginn der Runden 1 bis 4 gibt es einen Bonus: Neuwurf, Extrawürfel, Beliebige Zahl
          und ein schwarzes ?.
        </li>
      </ul>

      <h3>Gelb</h3>
      <ul>
        <li>Drei Reihen mit den Zahlen 1 bis 6. Du kreuzt die gewürfelte Zahl an.</li>
        <li>
          Als aktiver Spieler nur in der Reihe deines Würfelfelds: erster genommener Würfel Reihe
          I, zweiter Reihe II, dritter Reihe III.
        </li>
        <li>Vom Tablett und als passiver Spieler nur auf graue Felder.</li>
        <li>
          Die Boni liegen zwischen zwei Reihen. Du bekommst sie, sobald die Zahl darüber und
          darunter angekreuzt ist.
        </li>
        <li>Jede Reihe zählt nach Anzahl der Kreuze: 2, 6, 12, 20, 30, 42.</li>
      </ul>

      <h3>Türkis</h3>
      <ul>
        <li>Fünf Reihen mit den Zahlen 1 bis 6. Kreuze die gewürfelte Zahl in einer freien Reihe an.</li>
        <li>
          Gleiche Würfel bringen weitere Kreuze in derselben Spalte: als aktiver Spieler jeder
          Würfel mit derselben Zahl auf deinen Würfelfeldern, als passiver jeder auf dem Tablett.
          Du darfst sie auch auslassen.
        </li>
        <li>
          Sind alle türkis hinterlegten Felder einer Reihe oder Spalte gekreuzt, gibt es deren
          Bonus.
        </li>
        <li>Jede Reihe zählt nach Anzahl der Kreuze: 1, 3, 6, 10, 15, 21.</li>
      </ul>

      <h3>Blau</h3>
      <ul>
        <li>
          Eingetragen wird immer die Summe aus blauem und weißem Würfel, egal wo der andere gerade
          liegt.
        </li>
        <li>
          Von der 7 in der Mitte geht es nach beiden Seiten: links muss jede Zahl um genau 1 kleiner
          sein als die davor, rechts um genau 1 größer. Eine 7 geht immer und fängt neu an.
        </li>
        <li>
          Jede Seite zählt die Punkte über ihrem äußersten Feld. Dazu kommen 4 Punkte für jede
          Zahl bis 4 und ab 10.
        </li>
      </ul>

      <h3>Braun</h3>
      <ul>
        <li>
          Zwölf Zahlenfelder. Du kreuzt die gewürfelte Zahl an, aber nur rechts vom letzten Kreuz.
          Überspringen ist erlaubt, Übersprungenes ist verloren.
        </li>
        <li>Boni liegen zwischen zwei Feldern und kommen, wenn beide gekreuzt sind.</li>
        <li>Gewertet wird nach Anzahl der Kreuze, bis zu 90 Punkte.</li>
      </ul>

      <h3>Pink</h3>
      <ul>
        <li>Zwölf Felder, von links ohne Lücke. Ins erste kommt immer die halbe Zahl, aufgerundet.</li>
        <li>
          Danach wählst du je Feld: die halbe Zahl und den Bonus darunter – oder die Zahl mal dem
          Faktor des Feldes, ohne Bonus.
        </li>
        <li>Gewertet wird die Summe aller Einträge.</li>
      </ul>

      <h3>Boni und Aktionen</h3>
      <ul>
        <li>
          <strong>Farbiges ?:</strong> sofort eine Zahl wählen und im Bereich dieser Farbe
          eintragen. Beim schwarzen ? ist auch die Farbe frei.
        </li>
        <li>
          <strong>↻ Neuwurf:</strong> die eben geworfenen Würfel noch einmal werfen – nur als
          aktiver Spieler.
        </li>
        <li>
          <strong>+1 Extrawürfel:</strong> am Ende deines Zuges einen beliebigen Würfel dieser
          Runde noch einmal nehmen, jeden höchstens einmal pro Runde. Wo er liegt, zählt weiter:
          Ein gelber vom Tablett geht nur auf graue Felder.
        </li>
        <li>
          <strong>🎲 Beliebige Zahl:</strong> der gewählte Würfel zählt als andere Zahl. Ein
          Zahlenfeld der Leiste gilt nur für diese Zahl, ein ? für jede.
        </li>
        <li>Am Ende jeder Aktionsleiste wartet ein weiterer Bonus, bei Neuwurf ein Fuchs.</li>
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
