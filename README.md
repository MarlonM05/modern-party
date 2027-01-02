# Modern Party

**Live:** https://party.marlongames.com

Mobile-First Party-Spiele-Sammlung als PWA – ein Handy, 3–20 Spieler, kein Login, kein Server, 100 % offline.
Reines HTML, CSS und Vanilla JS (ES-Module), kein Build-Step. Läuft direkt auf GitHub Pages und lässt sich in „Modern Games“ einbinden.

## Spiele

| Spiel | Kurz erklärt |
| --- | --- |
| **Impostor** | Alle sehen per Gedrückthalten ein geheimes Wort – 1–3 Impostors nicht (optional mit Hinweis). Diskussions-Timer, Abstimmung, letzte Rate-Chance und Punktestand. |
| **Wer hat die Bombe?** | Kategorie nennen, Handy weitergeben. Unsichtbarer Zufalls-Timer (15–45 s), schneller werdendes Ticken, BOOM + Verlierer-Wertung. |
| **Chooser** | Finger-Picker (2–10 Finger), Team-Teiler (2 oder 3 Teams) und Glücksrad mit der Spielerliste für den PC. |
| **Reaktionsduell** | Handy flach zwischen zwei Spieler. Rot = warten, Grün = tippen. Falschstart verliert die Runde. K.O.-Turnier mit der Spielerliste oder schnelles Duell, Best of 1/3/5, Rekordzeit wird gespeichert. |
| **Gleichklang** | Eigenes Teamspiel: Karte mit Aufgabe, nach 3-2-1 rufen alle im Team gleichzeitig ein Wort. Stimmt es überein, gibt es einen Punkt. Danach sichern oder weiterraten (bei Abweichung sind offene Punkte weg). 2 oder 3 Teams, Ziel 5/7/10 Punkte, 600 Karten in 7 Kategorien. |
| **Wer lügt?** | Alle tippen geheim ihre Antwort ein, eine Person hatte eine andere Frage. Danach alle Antworten, die echte Frage, reihum rechtfertigen (15/30/60 s oder ohne Limit), abstimmen und Punkte sammeln. 320 Fragenpaare in 4 Kategorien, so ähnlich, dass jede Antwort zu beiden Fragen passen könnte. |
| **Wahrheit oder Pflicht** | Faire Spielerauswahl reihum, Stufen Entspannt / Mutig / Chaos, ein Joker pro Zug. |
| **Taboom** | Zwei Teams, Begriff + 5 verbotene Wörter, 45/60/90 s, Erraten +1 / Skip 0 / Tabu −1, Ziel 10/20/30 Punkte. |
| **Stirnraten** | Handy quer an die Stirn. Tippen (links/rechts) oder Neigungssensor (unten = richtig, oben = überspringen). Reihum mit Punkten und Siegerehrung oder freies Spiel, mit Pause. |
| **Karten-Klassiker** | Wer würde eher …?, Ich hab noch nie …, Fake or Fakt (Quizrunden mit Punkten, Serien und Erklärung, 166 Karten in 6 Kategorien, jede in einer wahren und einer falschen Version), Steile These, Würdest du eher …?, 10/10 – aber …, 240 Fragen in 5 Kategorien (reden oder „Wer kennt wen?“) oder alles gemischt. Abstimmungen mit Ergebnis, Wischen vor und zurück, am Ende eine Auswertung mit Auszeichnungen. |

### 18+ Modus

Auf der Startseite (oder in den Einstellungen) lässt sich der **18+ Modus** einschalten – nach einer Bestätigung, dass alle mindestens 18 sind. Er schaltet anzügliche Inhalte rund um Flirten, Dating, Sex und Alkohol frei:

- Impostor, Bombe, Wer lügt?, Stirnraten: zusätzliche 18+ Kategorien
- Wahrheit oder Pflicht: Stufe „18+“ (jede Pflicht darf abgelehnt werden)
- Taboom: Begriffe „Normal“, „Gemischt“ oder „Nur 18+“
- Karten-Klassiker: „Ich hab noch nie …“, „Wer würde eher … 18+“, „Würdest du eher … 18+“, „Spicy Fragen“

Die Inhalte stehen in `data/content.js` unter `ADULT`.

Spielerliste, Einstellungen und gewählte Kategorien werden im `localStorage` gespeichert. Karten und Begriffe wiederholen sich auch nach dem Schließen erst, wenn ein Stapel durchgespielt ist (Shuffle-Bag in `js/deck.js`).

## Projektstruktur

```text
index.html            App-Shell + Modals (Spieler, Regeln, Einstellungen)
manifest.json         PWA-Manifest
sw.js                 Service Worker (Cache-First mit Versionsnummer)
assets/               icon.svg + PNG-Icons (iOS braucht PNG für den Home-Bildschirm)
css/style.css         Theme „Midnight Neon Glass“, Layout, Komponenten
css/animations.css    Übergänge, Bombe, Karten, Finger
js/config.js          App-Name, Modern-Games-URL, Embed-Erkennung
js/app.js             Router, State, LocalStorage, gemeinsame UI-Bausteine
js/deck.js            Shuffle-Bag ohne Wiederholungen
js/sound.js           Web-Audio-Sounds + sichere Vibration
js/players.js         Spielerliste, Zufallsauswahl, Teams
js/scores.js          Punktestand und Abstimmung für mehrere Spiele
js/games/*.js         Ein Modul pro Spiel
data/content.js       Alle Wörter, Fragen und Regeln
```

## Lokal starten

```bash
python3 -m http.server 5173
```

Dann `http://localhost:5173` öffnen. Auf `localhost` ist der Service Worker absichtlich aus, damit Änderungen sofort sichtbar sind. Zum Offline-Test `http://localhost:5173/?sw=1` aufrufen.

Zum Testen auf dem Handy im selben WLAN die IP des Rechners verwenden (z. B. `http://192.168.0.10:5173`). Neigungssensor und Installation funktionieren erst über HTTPS, also auf GitHub Pages.

## Auf Cloudflare veröffentlichen (party.marlongames.com)

Die App läuft als Cloudflare Worker mit statischen Dateien (`wrangler.jsonc`). Was nicht hochgeladen wird, steht in `.assetsignore`.

```bash
npx wrangler login   # einmalig
npx wrangler deploy
```

## Auf GitHub Pages veröffentlichen

1. Repository anlegen und den Inhalt dieses Ordners pushen.
2. **Settings → Pages → Build and deployment → Deploy from a branch**, Branch `main`, Ordner `/ (root)`.
3. Nach ca. 1 Minute läuft die App unter `https://marlonm05.github.io/modern-party/`.

Repository: https://github.com/MarlonM05/modern-party

Alle Pfade sind relativ (`./`), die App funktioniert daher in jedem Unterordner und unter eigener Domain.

## In „Modern Games“ einbinden

Als Link:

```html
<a href="https://party.marlongames.com/">Modern Party spielen</a>
```

Als `<iframe>`:

```html
<iframe
  src="https://party.marlongames.com/?embed=true"
  title="Modern Party"
  style="width:100%;height:100dvh;border:0"
  allow="screen-wake-lock; autoplay; accelerometer; gyroscope"
></iframe>
```

Mit `?embed=true` (oder automatisch im iframe) werden der „Zurück zu Modern Games“-Link und der Installations-Hinweis ausgeblendet. `accelerometer; gyroscope` braucht der Neigungssensor beim Stirnraten im iframe.

## Konfiguration

`js/config.js`:

| Schlüssel | Bedeutung |
| --- | --- |
| `APP_NAME` / `APP_TAGLINE` | Name und Untertitel in der Kopfzeile |
| `MODERN_GAMES_URL` | Ziel des Zurück-Links |
| `MIN_PLAYERS` / `MAX_PLAYERS` | Grenzen der Spielerliste |
| `VERSION` | Anzeige in den Einstellungen |

## Inhalte erweitern

Alle Texte stehen in `data/content.js`. Neue Einträge einfach an die passende Liste anhängen; neue Kategorien bei Impostor, Bombe, Wer lügt? und Stirnraten erscheinen automatisch als Auswahl-Chip.

## Updates ausrollen

Der Service Worker cacht „Cache-First“. Nach jeder Änderung in `sw.js` die Konstante `VERSION` erhöhen und neue Dateien in `ASSETS` eintragen – sonst sehen installierte Apps die alte Version. Danach `git push` (GitHub Pages) und `npx wrangler deploy` (party.marlongames.com).
