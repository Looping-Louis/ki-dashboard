# KI-Morgendashboard

Ein lokales Dashboard für den Start in den Tag: Wetter, Welt-Nachrichten,
Börsenstimmung, Krypto und ein Tages-Impuls – auf einen Blick, live abgerufen
über kostenlose APIs.

Läuft komplett auf deinem eigenen Rechner. Deine API-Keys bleiben lokal in der
`.env`-Datei und werden niemals an den Browser geschickt (der Node-Server holt
die Daten serverseitig und gibt nur das fertige Ergebnis weiter).

---

## Schnellstart (Windows)

### 1. Node.js installieren (einmalig)
Falls noch nicht vorhanden: Node.js von https://nodejs.org herunterladen
(LTS-Version) und installieren. Danach den Rechner einmal neu starten oder
ein neues Terminal öffnen.

Prüfen, ob es klappt – in der Eingabeaufforderung (cmd):
```
node --version
```
Es sollte eine Versionsnummer erscheinen (z. B. `v20.x.x`).

### 2. Dashboard starten
Einfach **`Dashboard starten.bat`** doppelklicken.

Beim ersten Mal installiert es automatisch die nötigen Pakete und legt die
`.env`-Datei an. Danach öffnet sich der Browser auf http://localhost:3000.

Das war's. Zum Beenden das schwarze Konsolenfenster schließen.

---

## Alternative: manueller Start

```
npm install
copy .env.example .env
npm start
```
Dann im Browser http://localhost:3000 öffnen.

---

## Welche Daten kommen woher?

| Karte         | Quelle           | Key nötig? |
|---------------|------------------|------------|
| Wetter        | Open-Meteo       | Nein       |
| Welt-News     | Tagesschau-RSS   | Nein       |
| Märkte        | Yahoo Finance    | Nein       |
| Krypto        | CoinGecko        | Nein       |
| Impuls        | lokal (rotierend)| Nein       |

**Das Dashboard läuft also komplett ohne einen einzigen API-Key.**

---

## Optional: bessere News mit GNews

Die Tagesschau-RSS reicht für deutsche Top-Themen. Wenn du gezielt
Welt-Nachrichten auf Deutsch mit mehr Quellen willst:

1. Kostenlosen Account bei https://gnews.io anlegen (keine Kreditkarte,
   100 Anfragen/Tag gratis).
2. Den API-Key kopieren.
3. In der Datei `.env` eintragen:
   ```
   GNEWS_API_KEY=dein_key_hier
   ```
4. Dashboard neu starten.

---

## Standort fürs Wetter ändern

Zwei Wege:
- **Schnell:** Im Dashboard oben die Stadt eintippen und „Setzen" klicken.
- **Dauerhaft:** In der `.env` die Zeile `CITY=` anpassen (z. B. `CITY=München`).

---

## Anpassen / Erweitern

- **Karten hinzufügen/entfernen:** Im `public/index.html` das Array `CARDS`
  bearbeiten und im `server.js` einen passenden `/api/...`-Endpunkt ergänzen.
- **Refresh-Intervall der Daten:** Im `server.js` die `cached(...)`-Aufrufe –
  der mittlere Wert ist die Cache-Dauer in Millisekunden.
- **Eigene Aktien/Indizes:** Im `server.js` das Array `INDICES` erweitern
  (Yahoo-Finance-Symbole, z. B. `SAP.DE`, `RHM.DE`).

---

## Hinweis

Alle Angaben ohne Gewähr. Finanz- und Krypto-Daten dienen nur der
Orientierung, nicht als Grundlage für Anlageentscheidungen.
