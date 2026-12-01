# E-Rechnung Viewer

[![CI](https://github.com/siba-dev/erechnung/actions/workflows/ci.yml/badge.svg)](https://github.com/siba-dev/erechnung/actions/workflows/ci.yml)

**Deutsch** · [English](README.en.md)

Zeigt elektronische Rechnungen im Format XRechnung übersichtlich an – wie eine normale Rechnung, mit
Positionen, Beträgen und Zahlungsdaten. Die Rechnung verlässt dabei nie deinen Computer: Sie wird
direkt im Browser gelesen und nirgendwohin hochgeladen. Die Seite lädt nichts von fremden Servern
und setzt keine Cookies; nur die gewählte Sprache und das Design werden im Browser gespeichert.

## Nutzen

**Online:** <https://siba-dev.github.io/erechnung/> öffnen und die Rechnung (`.xml`) ins Fenster ziehen
oder über das Ordner-Symbol auswählen.

**Offline:** Unter [Releases](https://github.com/siba-dev/erechnung/releases/latest) die Datei
`erechnung.html` herunterladen und per Doppelklick im Browser öffnen. Es ist keine Installation
nötig; die Datei funktioniert auch ohne Internet.

### Was der Viewer kann

- liest XRechnung in beiden Syntaxen (UBL und UN/CEFACT CII), Versionen 1.2 bis 3.0, Vorschau für 4.0
- zeigt Rechnungssteller, Empfänger, Positionen, Steuern, Summen und Zahlungsinformationen
- IBAN und Verwendungszweck mit einem Klick kopieren
- eingebettete Anlagen (z. B. PDF) öffnen oder speichern
- Drucken bzw. als PDF speichern über den Drucken-Knopf
- „Alle Angaben“ listet jedes Feld der Rechnung mit seiner Nummer (BT/BG) aus der Norm
- Oberfläche auf Deutsch oder Englisch, helles oder dunkles Design (oben rechts umschaltbar)

### Was er nicht kann

Der Viewer prüft nicht, ob eine Rechnung formal gültig ist (keine Schematron-Validierung). ZUGFeRD-PDFs
mit eingebetteter XML werden nicht direkt geöffnet; die XML-Datei muss vorher aus dem PDF gelöst werden.

## Entwicklung

Voraussetzung: Node.js 24 (z. B. über [mise](https://mise.jdx.dev/), siehe `mise.toml`).

```sh
npm install
npm run dev        # Entwicklung: http://localhost:5173/erechnung.html, lädt bei Änderungen neu
npm run build      # ergibt dist/erechnung.html (eine Datei, ~140 KB, per Doppelklick öffnen)
npm run check      # Typprüfung mit tsc (src/ und test/; Vite selbst prüft keine Typen)
npm test           # eigene Parser gegen die KoSIT-Stylesheets, über alle Testrechnungen in spec/
npm run test:fuzz  # dasselbe mit zufällig veränderten Testrechnungen (Anzahl als Argument, Standard 3000)
```

### Aufbau

| Teil | Inhalt |
|---|---|
| `src/xr/ubl.ts`, `src/xr/cii.ts` | eigene Parser: UBL bzw. CII → einheitliches XRechnung-Datenmodell (Felder BT-1 … BT-165, Gruppen BG-1 … BG-32, Extension BG-DEX) |
| `src/xr/dom.ts` | Pfad-Suche, Datumsumwandlung, Aufbau des Modells |
| `src/erechnung.html` | Seitengerüst und Gestaltung (CSS) |
| `src/viewer.ts` | Dateiauswahl und Darstellung des Modells |
| `spec/` | Originalpakete der KoSIT: XSD, Prüfregeln, Darstellung, Testsuiten, Vorversion 4.0 |
| `test/` | Vergleich mit den KoSIT-Stylesheets (laufen dort mit `@tradik/xslt3`, nur im Test) |

Die Parser bilden die Zuordnung der offiziellen KoSIT-Stylesheets (`spec/…-visualization-…/xsl/`,
XRechnung 3.0.2) nach. Der Test prüft, dass das Modell für jede Testrechnung Feld für Feld und in
derselben Reihenfolge übereinstimmt. Abweichungen von der KoSIT gibt es bewusst nur hier:

- ungültige Kalendertage (z. B. 30.02.): KoSIT bricht ab, der Viewer zeigt einen Hinweistext;
- Unterpositionen in UBL-Gutschriften: werden wie in Rechnungen gelesen (das KoSIT-Stylesheet
  vermischt dort die Werte aller Positionen).

Aus der KoSIT kommen zur Laufzeit nur die Feldnamen (`l10n/de.xml`, `l10n/en.xml`) für "Alle Angaben".

### Große Rechnungen

Die ersten 200 Positionen erscheinen sofort, der Rest wird portionsweise nachgeladen; "Alle Angaben"
wird erst beim Aufklappen gebaut. Richtwerte (Chromium): 1.000 Positionen 0,6 s, 5.000 Positionen
2,7 s bis zur ersten Ansicht, 20.000 Positionen (30 MB) 5,2 s.

### Neue KoSIT-Version

Neue Pakete nach `spec/` legen und `npm test` laufen lassen. Abweichungen zeigen, wo die Parser
angepasst werden müssen; `SUPPORTED_VERSION` in `src/xr/index.ts` danach erhöhen.

Code und Kommentare sind englisch. Die Oberfläche gibt es auf Deutsch und Englisch (Texte in `src/viewer.ts`, `de`/`en`;
`npm run check` meldet fehlende englische Texte). Sprache und helles/dunkles Design (anfangs wie im System) lassen sich oben rechts
umschalten und werden im Browser gespeichert.

### Release

Ein Tag `v*` (z. B. `git tag v1.0.0 && git push origin v1.0.0`) startet `.github/workflows/release.yml`:
Typprüfung, Tests und Build, danach ein GitHub-Release mit `erechnung.html` und die
Veröffentlichung auf GitHub Pages. Einmalig nötig: unter *Settings → Pages* als Quelle „GitHub Actions“ wählen.

## Lizenz

[MIT](LICENSE)
