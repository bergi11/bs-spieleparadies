# Offline-Modus

Die App auf dem Homebildschirm startet auch ohne Netz, und alle Spiele lassen
sich offline spielen. Die Rätseldaten stecken ohnehin im Bundle; dazu kommen
zwei Teile.

## Service Worker (`public/sw.js`)

Er sorgt nur dafür, dass die Seite selbst ohne Netz lädt. iOS braucht dafür
zwingend einen – ohne startet die Homebildschirm-App offline gar nicht erst.

- `index.html` (jede Navigation): **Netz zuerst**. Der Cache springt nur ein,
  wenn kein Netz da ist oder es länger als 4 Sekunden dauert. Updates kommen
  also wie bisher beim nächsten Öffnen an.
- `/assets/*`: aus dem Cache. Die Namen tragen einen Hash; was die aktuelle
  `index.html` nicht mehr nennt, wird weggeräumt.
- `/api/*`: nie gecacht, geht immer ans Netz.
- Registriert wird er in `src/main.tsx`, nur im Build – `npm run dev` läuft
  ohne.

Wer die Cache-Logik grundlegend ändert, zählt `CACHE` in `sw.js` hoch; der alte
Cache wird dann beim Aktivieren gelöscht.

### Notausschalter

Bleibt doch einmal etwas hängen, `public/sw.js` durch diesen Inhalt ersetzen
und veröffentlichen. Beim nächsten Öffnen mit Netz meldet sich der Service
Worker auf jedem Gerät ab, leert seinen Cache und lädt die Seite neu:

```js
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) await caches.delete(name);
      await self.registration.unregister();
      for (const client of await self.clients.matchAll()) client.navigate(client.url);
    })(),
  );
});
```

Die Registrierung in `main.tsx` dann ebenfalls entfernen, sonst meldet sich die
Seite gleich wieder an.

## Spielstände (`src/lib/sync.ts`)

`useGameSave` schreibt jeden Zug zuerst in den `localStorage`
(`bsp.stand.<profil>.<spiel>`) und lädt ihn danach hoch. Ohne Netz bleibt er
als „ungesendet“ liegen und wird nachgeliefert: beim Start, beim
`online`-Ereignis, beim Zurückkehren in die App und beim Öffnen des Spiels.
Das Format der Spielstände selbst ändert sich dadurch nicht.

Das Launchpad lädt alle Stände des Profils und legt sie lokal ab. Ein Spiel,
das danach offline geöffnet wird, startet also mit dem richtigen Stand. Gibt
es weder Netz noch eine lokale Kopie, schreibt das Spiel wie bisher nichts –
ein leerer Startzustand darf nie einen echten Stand überschreiben.

### Konflikte

Jeder lokale Stand merkt sich, auf welchem Serverstand (`updated_at`) er
aufbaut, und schickt das als `baseUpdatedAt` mit. Hat inzwischen ein anderes
Gerät geschrieben, antwortet der Server mit 409 und seinem Stand. Dann gilt:

- Hat das Spiel in `registry.ts` eine `merge`-Funktion, entscheidet sie.
  Bisher nur Wörtchen: Die längere Statistik bleibt, damit keine Serie
  verloren geht; ein offenes Rätsel von heute wird übernommen.
- Sonst gewinnt der zuletzt gespielte Stand (Uhr des Geräts gegen
  Serverzeit).

PUTs ohne `baseUpdatedAt` schreiben wie früher bedingungslos – so stören noch
offene Seiten mit altem Code nicht.

### Hinweis im Launchpad

Ohne Verbindung zeigt das Launchpad oben „Du spielst offline“ und wie viele
Spielstände noch auf den Abgleich warten. Als offline gilt auch, wenn das
Handy zwar Netz meldet, die letzte Anfrage aber nicht ankam (Funkloch, WLAN
ohne Internet) – `navigator.onLine` allein ist dafür zu optimistisch. Solange
der Hinweis steht, fragt das Launchpad alle 20 Sekunden nach, ob der Server
wieder erreichbar ist.

### Was offline nicht geht

Anmelden, Profile anlegen und die aktuelle Bestenliste. Die Bestenliste zeigt
offline den zuletzt geladenen Stand. Wer schon angemeldet war, kommt ohne Netz
direkt rein; ob das Cookie noch gilt, prüft die App nebenher.
