# CLAUDE.md – Münzsammlung

## Kurzbeschreibung
- Private Schweizer Münzsammlungs-App, nur für den Eigengebrauch des Besitzers.
- Zielgerät: iPhone, installiert als PWA auf dem Homescreen (Safari → "Zum Home-Bildschirm").
- Hosting: GitHub Pages, https://motdf2.github.io/Muenzsammlung/ (Repo `Muenzsammlung`, Branch `main`). Das Repo ist öffentlich (Free-Plan).
- Daten: nur lokal auf dem Gerät (IndexedDB), komplett offline nutzbar.
- Kein Login, kein Server, kein Tracking, keine externen Dienste.

## Sprache und Stil
- Sprache: Deutsch (de-CH). Schweizer Schreibweise: ss statt ß.
- Währung CHF, metrische Einheiten. Zahlenformat über `toLocaleString('de-CH')`.
- Antworten: sachlich, direkt, in Stichpunkten. Keine Floskeln.
- Bei Unsicherheit nachfragen, nicht raten.
- Logikfehler oder Widersprüche in Vorgaben zuerst melden, mit Optionen. Erst danach weiterarbeiten.
- Nach jeder Änderung eine kurze Zusammenfassung:
  - Was wurde geändert?
  - Wie wurde getestet?
  - Was muss der Nutzer noch tun (z. B. Dateien auf GitHub hochladen)?
- Bei Updates nur die geänderten Dateien nennen bzw. liefern (kein ZIP, keine unveränderten Dateien).

## Dateien
| Datei | Zweck |
|---|---|
| `index.html` | Gesamte App (HTML, CSS, JS inline) |
| `sw.js` | Service Worker: Offline-Cache, Update-Logik |
| `manifest.json` | PWA-Manifest (Name, Icons, Farben, standalone, portrait) |
| `icon-192.png`, `icon-512.png` | App-Icons |
| `CLAUDE.md` | Diese Datei |

## Pflicht bei jeder Änderung
1. `CACHE_NAME` in `sw.js` erhöhen (aktuell `muenzsammlung-v29` → v30 usw.). Das ist die einzige Versionsnummer. Das UI zeigt sie unter "Mehr → App-Version" an (liest den Cache-Namen per `caches.keys()`, keine zweite Stelle pflegen).
2. Syntaxprüfung des JS (z. B. `node --check` auf den extrahierten Script-Block).
3. Wenn möglich Browsertest in iPhone-Grösse (Playwright, ca. 390×844).
4. Offen sagen, was nicht getestet werden konnte. iOS-Verhalten (Safe-Area, Homescreen-App, Tastatur) ist in der Entwicklungsumgebung nicht testbar.
5. Nur die nötigen Dateien ändern.
6. Wird eine Funktion entfernt, alle Reste aufräumen (HTML, CSS, JS, Events, Storage-Keys, Texte).

## Datenmodell
Speicher: IndexedDB, DB `muenzkabinettDB`, Object Store `kv`. Zugriff nur über `Storage.get(key)` / `Storage.set(key, value)` / `Storage.setMany({key: value})` (eine Transaktion, alles oder nichts).
- Fehler werden als `StorageError` geworfen (nach einmaligem Neuverbinden), nie als «keine Daten» behandelt. Sonst würde eine nicht lesbare Sammlung als leer gelten und überschrieben. `Storage.get` liefert `null` nur, wenn der Key wirklich fehlt.
- Unbehandelte `StorageError` fängt der globale `unhandledrejection`-Handler ab: Meldung plus Fehlerbox mit «Erneut versuchen».
- `navigator.storage.persist()` wird beim Start angefragt (keine Garantie).

| Key | Inhalt |
|---|---|
| `coins:collection` | Array von Münzen |
| `settings:missingRange` | `{from, to}` (Sollbereich, Jahre). `to: null` = immer aktuelles Jahr. Ältere Werte mit fester Zahl bleiben gültig. |
| `settings:theme` | `'light'` oder `'dark'` |
| `settings:backupReminderDays` | Ganzzahl 0–365, Tage bis zur Backup-Erinnerung, 0 = aus. Fehlt der Key: 14. |
| `settings:lastBackup` | `'YYYY-MM-DD'` (lokal) des letzten erstellten Backups. Gerätebezogen, nicht im Backup. |
| `stats:valueHistory` | Array `{date:'YYYY-MM-DD', value:<CHF>}`, max. 365, ein Punkt pro Tag |

Münze (`createEmptyCoin`):
- `id` (UUID), `land` ('Schweiz'), `nominalwert` (Label, z. B. "5 Rappen"), `jahrgang` (Zahl), `muenztyp` ('Umlaufmünze'), `erstelltAm` (ISO-String).
- Ältere Datensätze können Altfelder enthalten (material, kaufpreisChf, marktwertChf, fotos, anzahl …). Sie werden nicht verwendet und bleiben unangetastet (keine automatische Bereinigung).

Backup-JSON: `{version:1, exportedAt, data:{coins, valueHistory, theme, missingRange, backupReminderDays}}`.
- Erstellen über das Teilen-Menü (`navigator.share({ files })`, ohne `title`/`text`). Fallback: Datei-Download. Die Daten werden nach jeder Änderung vorab bereitgehalten (`backupSource`), damit `share` synchron im Tipp-Handler läuft.
- `backupReminderDays` ist optional (seit v26); fehlt es oder ist ungültig, bleibt die aktuelle Einstellung.
- Erstellen setzt `settings:lastBackup` (auch beim Download-Fallback, nicht bei Abbruch im Teilen-Menü).
- `missingRange` ist optional beim Wiederherstellen (ältere Backups ohne dieses Feld bleiben gültig, der aktuelle Sollbereich bleibt dann unverändert). `to` darf `null` sein (= aktuelles Jahr).
- Prüfung beim Wiederherstellen: fehlende `version` = 1, höhere als `BACKUP_VERSION` wird abgelehnt. Münzen nur mit bekanntem Nominal und ganzzahligem Jahrgang innerhalb der Jahrgangsgrenzen; Dubletten werden verworfen (erster Eintrag bleibt), fehlende `id` wird ergänzt, Altfelder bleiben. Wertverlauf nur mit gültigem Datum und Zahl. `theme` nur `light`/`dark`. Anzahl übersprungener Einträge steht im Bestätigungsdialog.
- Abwärtskompatibilität: Neue Felder immer optional behandeln. Alte Daten und alte Backups müssen weiter ladbar bleiben. Bei Strukturänderungen `version` erhöhen und eine Migration beim Laden/Wiederherstellen einbauen.
- DB-Name und Keys nie ändern, sonst gehen Daten "verloren".

## Fachregeln (nicht ohne Rückfrage ändern)
- Nominale (`SWISS_COIN_TYPES`): 5 Rappen, 10 Rappen, 20 Rappen, ½ Franken, 1 Franken, 2 Franken, 5 Franken. Nur Umlaufmünzen.
- Nennwerte in CHF (`FACE_VALUE_CHF`): 0.05 / 0.10 / 0.20 / 0.50 / 1.00 / 2.00 / 5.00.
- Effektiver Wert einer Münze = Nennwert (`effectiveValue`). Es gibt keinen Marktwert, keinen Kaufpreis, keinen Gewinn/Verlust.
- Gesamtwert = Summe der effektiven Werte.
- Pro Kombination (Nominal, Jahrgang) maximal 1 Münze: keine Dubletten, keine Anzahl. Prüfung im Formular und beim Speichern. Der Mehrfach-Modus überspringt Duplikate mit Meldung.
- Jahrgangsgrenzen: min. 1850 (`JAHRGANG_MIN`), max. aktuelles Jahr (`JAHRGANG_MAX`).
- Sollbereich: Standard 1850 bis aktuelles Jahr, unter "Mehr" einstellbar, nur innerhalb der Jahrgangsgrenzen. "Bis Jahr" leer = immer aktuelles Jahr (wächst beim Jahreswechsel mit). Er steuert Dashboard-Fortschritt, Fehlende, Statistik und das Jahrgangsraster in "Neue Münze".
- Geprägte Jahrgänge (`MINTED_YEARS`): Quelle Swissmint, «Prägungen von Schweizer Münzen ab 1850», Ausgabe 2026, vom Besitzer freigegeben (851 Kombinationen 1850–2026). Jährlich mit der neuen Ausgabe nachführen (`MINTED_LIST_UNTIL`); spätere Jahre gelten bis dahin als geprägt. Nie aus dem Gedächtnis ergänzen.
  - Nicht geprägt: blass, nicht antippbar (Fehlende, Neue Münze), zählt nicht zum Soll.
  - Kleinstauflagen (`RARE_MINTAGE`, unter 1000 Stück, 7 Kombinationen von 1857 und 1896): gestrichelt, antippbar, zählen zum Soll.
  - Erfasste, aber nicht geprägte Jahrgänge bleiben erhalten, sind rot umrandet und in der Sammlung aufgelistet, zählen nicht zum Fortschritt.
- Fortschritt je Münztyp = vorhandene / geprägte Jahre im Sollbereich. Der Gesamtfortschritt steht oberhalb davon. Prozente werden abgerundet (`percentOf`), 100 % heisst wirklich vollständig.
- "Fehlende" = geprägte Jahre im Sollbereich ohne Münze.
- Ansichten und Navigation:
  - Tabs: Übersicht, Sammlung, Fehlende, Mehr.
  - Statistiken nur über den Link auf der Übersicht erreichbar (kein Tab).
  - FAB "+" nur in Sammlung (Kupferfarbe, dunkler).
- Sammlung: 7 Spalten (je Nominal), Jahrgänge absteigend, in der Kachel nur der Jahrgang. Suche und Filter (Nominal, Jahr von/bis). Suchleiste und Spaltenköpfe bleiben fix, nur die Jahrgänge scrollen. Scrollbalken ausgeblendet.
- Fehlende: 7 Spalten, neueste Jahre zuoberst. Spaltenköpfe bleiben fix. Gleicher Kachelabstand, nur beim Dekadenwechsel (9→10) doppelter Abstand. Fehlendes Jahr antippen → Rückfrage → Münze wird erfasst (Dublettenprüfung, Scrollposition bleibt). Vorhandene Jahre reagieren nicht.
- Fehlende-Liste teilen (Mehr → Export): `.txt` über das Teilen-Menü, je Nominal Anzahl und fehlende Jahre als Bereiche (z. B. `1850–1879, 1881`), Total.
- Backup-Erinnerung: Hinweisbox mit Knopf «Backup erstellen» oben auf der Übersicht, wenn Münzen vorhanden und noch nie bzw. vor ≥ N Tagen gesichert (N unter Mehr einstellbar, 0 = aus). Unter Mehr → Backup steht das Datum des letzten Backups.
- Neue Münze: erst Münztyp (7 Kacheln in einer Zeile), dann Jahrgangsraster (10 Spalten = Endziffer, neueste Dekade zuoberst, innerhalb der Dekade aufsteigend). Knöpfe unten fixiert. Vorhandene Jahrgänge sind ausgegraut, Auswahlfarben wie sonst. Mehrfachauswahl nur beim Neuerfassen. Bearbeiten = Einzelauswahl mit Löschen. Beim Wechsel des Nominals bleibt der Jahrgang gewählt, ausser er ist dort schon vergeben oder nicht geprägt.
- Rückgängig (Meldung unten, nur im Arbeitsspeicher): nach dem Löschen 8 s, nach dem Wiederherstellen eines Backups 30 s. Jede weitere Datenänderung beendet die Möglichkeit.
- Tages-/Jahreswechsel: `refreshIfNewDay()` führt beim Zurückkehren in die App `JAHRGANG_MAX` und die Backup-Erinnerung nach.
- Statistik: Wertverlauf (ab 2 Datenpunkten, Tagesschlüssel in lokaler Zeit über `localDateKey()`, nicht UTC) und "Anzahl Münzen pro Jahrgang" (absteigend, alle Jahre im Sollbereich, auch mit 0). Anzeige «x von y Münzen», y = in diesem Jahr geprägte Nominale; voller Balken = vollständig. Jahre ganz ohne Prägung: blass, «nicht geprägt», ohne Balken.
- Entfernt, nicht wieder einbauen: Wunschliste, Fotos, Bemerkungen, Material/Merkmale, Bewertung, Gewinn/Verlust, Auswertungen, Kachel "Münztypen", "Zuletzt hinzugefügt".
- Titel in der Kopfzeile überall nur "Münzsammlung", immer fix.
- Schrift: Aptos als erste Wahl, Fallback Segoe UI / system-ui / -apple-system. Aptos ist nicht einbettbar und auf dem iPhone nicht vorhanden, dort greift der Fallback.
- Design: Kupfer `#B5652D` / `#8A4C20` (Dark Mode `#D68A4C` / `#B5692B`), Hell-/Dunkelmodus per Schalter oben rechts. Schrift auf Kupfer über `--on-copper` (hell weiss, dunkel fast schwarz).
- Exporte: CSV (Semikolon, BOM), Excel als HTML-Tabelle mit `.xls`-Endung, PDF selbst erzeugt (`buildCollectionPdf`, A4, Helvetica/WinAnsi, kein `window.print()`). Alle über `shareOrDownload()`. Spalten: Land, Nominalwert, Jahrgang, Münztyp, Effektiver Wert (CHF).
- Backup: JSON in "Mehr". Wiederherstellen überschreibt nach Bestätigung alle Daten.

## Technische Grundregeln
- Keine CDN-Abhängigkeiten. Bibliotheken, falls je nötig, lokal im Repo.
- Keine Schlüssel, Passwörter oder persönlichen Daten im Repo (öffentlich).
- Alles in einer `index.html`, ausser es gibt einen guten Grund.
- Teilen unter iOS: `navigator.share({ files })` ohne `title` und `text`, über `shareOrDownload()`. Inhalte vorab bereithalten (`backupSource`), kein `await` vor dem Aufruf im Tipp-Handler.
- `[hidden]{display:none !important;}` ist global gesetzt.
- Service Worker: network-first für `index.html`/`manifest.json`, cache-first für Icons, `skipWaiting` + `clients.claim`. Beim fetch von `index.html` `cache: 'no-store'` verwenden (Abruf per URL, nur erfolgreiche Antworten cachen). Nach 4 s ohne Antwort wird die gespeicherte Version geladen.

## iOS-Erkenntnisse
- `apple-mobile-web-app-status-bar-style` = `default`, weil `black-translucent` seit iOS 26.1 fehlerhaft ist.
- Höhen nicht per `100vh`/`100dvh`/`svh`/`innerHeight` lösen (mehrfach gescheitert, ebenso Flex-/Grid-Shell und fixed main). Funktionierendes Rezept:
  - Topbar und Tabbar `position:fixed` mit Safe-Area-Padding.
  - Ihre Höhen per JS messen (`--topbar-h`, `--tabbar-h`) und als Body-Padding setzen.
  - Messung auch bei `resize`, `orientationchange`, `pageshow`, `visibilitychange` und `document.fonts.ready`.
  - Sticky-Unterköpfe mit `top:var(--topbar-h)`.
  - Fade-Animation nur über `opacity`.
- Eingabefelder mindestens 16 px (global für input/select/textarea und `.search-input` gesetzt), sonst zoomt iOS hinein.
- Zoom unterbinden: `maximum-scale=1` im Viewport und `touch-action: manipulation`.
- Fokus synchron im Tipp-Handler setzen (nicht in Timeouts), sonst öffnet iOS die Tastatur nicht.
- Bei Layoutproblemen zuerst nach Screenshot und iOS-Version fragen. Nicht auf Cache tippen, ohne es zu prüfen.
- Safari-Tab und Homescreen-App haben getrennte Speicher. Daten aus dem Tab sind in der installierten App nicht sichtbar.
- Ob Web-App-Daten im iCloud-Backup landen, ist schwach dokumentiert. Nicht darauf verlassen, JSON-Backup nutzen.

## Bekannte offene Punkte und Einschränkungen
- Seit v25 umgestellt, auf dem iPhone noch nicht bestätigt:
  - `status-bar-style` = `default` (vorher `black-translucent`). Topbar-Position unter der Statusleiste prüfen.
  - Backup, Fehlende-Liste, CSV, Excel und PDF per Teilen-Menü.
  - Seitenposition nach dem Schliessen der Tastatur (seit v27 bleibt sie stehen).
- Ein vor v25 gespeicherter Sollbereich hat eine feste "Bis"-Zahl. Er wächst erst mit, wenn "Bis Jahr" einmal geleert und gespeichert wird.
- Layout, nie bestätigt gelöst:
  - Fusszeile in "Sammlung" vs. andere Ansichten.
  - Wandernde Sticky-Köpfe.
  - Verschobenes Layout nach längerer Pause.
- Kein automatisches Backup in die Dateien-App und kein Hintergrund-Sync möglich (Kenntnisstand, nicht aktuell geprüft).
