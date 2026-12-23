# Konzept: Zopfaktion

Bestell- und Lieferplattform für eine Zopfbackaktion eines Vereins (Standard: Cevi-Branding). Eine Instanz pro Verein, alles Vereinsspezifische kommt aus der Umgebung (`.env`) oder aus der Datenbank, nie aus dem Code. Das Repository ist öffentlich (AGPL-3.0).

Zurück zur [README](../README.md).

## Grundsätze

| Grundsatz | Umsetzung |
| --- | --- |
| Öffentliches Repo | Keine Domains, Serveradressen, IBAN, Webhooks, Personen- oder Kundendaten im Code, in Doku, Seeds oder Tests. Alles über `.env` (gitignored) bzw. `deploy.config.ps1` (gitignored). Vorlagen: `.env.*.example`, `deploy.config.example.ps1`. |
| Eine Instanz pro Verein | Kein Multi-Tenant. Ein Verein = ein Docker-Stack mit eigener Datenbank. |
| Branding per env | Name, Logo, Farben, Kontakt, Impressum und Zahlungskonto über Umgebungsvariablen. Standard: Cevi (Blau `#003d8f`, Rot `#e20031`, Cevi-Logo). Wird zur Laufzeit gelesen: ein Image für alle Vereine. |
| Eine Domain | Web und API laufen unter derselben Adresse (`https://<APP_DOMAIN>/` bzw. `/api`). Traefik verteilt nach Pfad. Kein CORS, Cookies bleiben First-Party. Domainwechsel = `.env` ändern, neu starten. |
| Sprachen | Deutsch und Englisch ab dem ersten Tag (Oberfläche, Mails, PDFs). Inhalte pro Aktion (Infotext, Produktnamen) zweisprachig in der DB. |
| Keine fremden Dienste im Browser | Keine Google Fonts, kein CDN, kein Tracking. Ausnahme: Kartenkacheln von swisstopo (in der Datenschutzerklärung genannt). |
| WAF | Freitext nur in klar benannten JSON-Feldern, nie rohes HTML. HTML für Mails und Infoseite rendert das Backend. |

## Technik

| Teil | Technik | Ordner |
| --- | --- | --- |
| Web (Bestellseite, Lieferansicht, Admin) | Next.js 16, React 19, Tailwind CSS 4, PWA für die Lieferansicht | `apps/web` |
| API | Fastify 5, Prisma 7, Zod 4 | `apps/backend` |
| Gemeinsam | Schemas, Typen, Übersetzungen, Branding-Standard | `packages/shared` |
| Datenbank | PostgreSQL 17 | Docker |
| PDF | `pdfkit` + `swissqrbill` (QR-Rechnung), `qrcode` (QR auf dem Routenblatt) | Backend |
| Mail | `nodemailer` (SMTP) mit Postausgang und Wiederholungen, optional IMAP wie im Cevi-Laden | Backend |
| Karte | Leaflet + Kacheln von swisstopo (WMTS) | Web |
| Adressen | Amtliches Gebäudeadressverzeichnis (swisstopo, Open Data), lokal in der DB | Backend |

Betrieb wie beim Cevi-Laden: Docker hinter Traefik, dev/prod getrennt, `deploy.ps1`/`rollback.ps1`, CI auf GitHub Actions. Siehe [betrieb.md](betrieb.md).

## Rollen

| Rolle | Zugang | Kann |
| --- | --- | --- |
| Kundschaft | Kein Konto. Persönlicher Link per Mail. | Bestellen, Bestellung per Mail bestätigen, bis Bestellschluss ansehen/ändern/stornieren, Rechnung herunterladen, Erinnerung fürs nächste Jahr abonnieren. |
| Lieferteam | Geheimer Link pro Route (auch als QR auf dem Routenblatt). Kein Login. | Nur die eigene Route sehen (Liste und Karte), abhaken: geliefert, nicht angetroffen, bezahlt (bar/TWINT), Notiz. Funktioniert offline. |
| Admin (OK) | Benutzername + Passwort. Keine Abstufungen. | Alles: Aktionen, Produkte, Bestellungen, Zahlungen, Routen, Mails, Benutzer, Export. |

Admin-Login wie im Cevi-Laden: bcrypt, Sitzung im httpOnly-Cookie (JWT mit `tokenVersion`), Sperre nach Fehlversuchen, beim ersten Start wird ein Admin angelegt (Passwort aus `INITIAL_ADMIN_PASSWORD` oder einmal im Log), Passwortwechsel beim ersten Login erzwungen.

## Abläufe

### 1. Aktion vorbereiten (Admin)

- Neue **Aktion** (Kampagne) anlegen oder die letzte kopieren (übernimmt Produkte, Grössen, Preise, Texte, Liefergebiet).
- Felder: Name, Liefertag, ungefähre Lieferzeit als Text («ab 7 Uhr»), Bestellschluss, Infotext und Zweck der Sammlung (DE/EN, Markdown, im Backend gerendert), Zahlungsfrist der Rechnung.
- **Produkte** mit beliebig vielen **Grössen**, je mit Preis. Reihenfolge per Drag-and-Drop.
- **Liefergebiet**: Liste von PLZ. Daraus wird das Adressverzeichnis importiert (siehe unten).
- Status: Entwurf → Offen → Geschlossen → Archiviert. Nur genau eine Aktion ist «offen».

### 2. Bestellen (Kundschaft)

1. Startseite zeigt Infos zur Aktion: wann geliefert wird, ungefähre Zeit, wofür gesammelt wird, Bestellschluss.
2. Produkte und Grössen wählen, Menge.
3. **Adresse**: Suchfeld mit Vorschlägen aus dem lokalen Adressverzeichnis (Strasse + Nummer, nur im Liefergebiet). Daneben **«Meine Adresse fehlt»**: freie Eingabe, die Bestellung wird als «Adresse prüfen» markiert. So wird niemand wegen eines Fehlers im Datensatz ausgeschlossen.
4. Name, E-Mail, Telefon (optional), Bemerkung für das Lieferteam.
5. **Zahlungsart**: QR-Rechnung per E-Mail (vorausgewählt, oben, empfohlen) oder Bar/TWINT bei der Übergabe.
6. Nicht vorangekreuzt: «Vor der nächsten Aktion einmal per E-Mail erinnern».
7. Pflicht: Hinweis auf die Datenschutzerklärung, Bestätigung «mind. 16 oder Eltern einverstanden» (wie im Cevi-Laden).
8. Antispam: Altcha (Proof-of-Work, ohne Drittanbieter) + Rate-Limit.

Danach: Mail mit **Bestätigungslink**. Erst der Klick macht die Bestellung gültig (`PENDING_CONFIRMATION` → `CONFIRMED`). Unbestätigte verfallen nach 48 h (`ORDER_CONFIRM_HOURS`). Nach der Bestätigung kommt die Bestellbestätigung, bei QR-Rechnung mit dem PDF im Anhang.

**Persönlicher Link** (`/bestellung/<token>`): Bestellung ansehen, bis Bestellschluss ändern oder stornieren, Rechnung herunterladen. Der Token steht nur gehasht in der DB; «Link erneut senden» erzeugt einen neuen. Jede Änderung erzeugt eine neue Rechnung (gleiche Nummer, neuer Betrag) und eine Mail.

**Bestellungen aus einer Liste**: Für Dinge, die nur noch verteilt werden müssen, übernimmt der Admin im Entwurf eine CSV (Name, Strasse, Hausnummer, PLZ, Ort, Artikel, Grösse, Anzahl, Gruppe, Bemerkung; UTF-8 oder Windows-1252). Zuerst eine Vorschau mit den Zeilen, die nicht passen, dann übernehmen: ohne E-Mail und Preis, pro Gruppe eine Route mit dem nächsten Startpunkt; ohne Gruppe bleibt die Bestellung «nicht zugeteilt». Schon vorhandene (gleicher Name, gleiche Adresse) übernehmen Artikel, Grösse und Anzahl aus der Liste und behalten Route und Kartenpunkt. Ein Entwurf ist nie öffentlich sichtbar.

### 3. Zahlung

- **Preise sind Mindestpreise.** Das Formular ermuntert zu mehr: Schnellwahl «Aufrunden auf …», +5, +10, +20 oder eigener Betrag. Der Zustupf steht als «Spende» in Bestellung, Mail und Rechnung und zählt zum Total.

- **QR-Rechnung**: wie im Cevi-Laden (`pdfkit` + `swissqrbill`, Konto aus `PAYMENT_*`), hängt an der Bestätigungs- und Änderungsmail und lässt sich auf der persönlichen Seite herunterladen. Mitteilung enthält die Bestellnummer (`ZOPF-2027-0142`). Jede Rechnung trägt eine strukturierte Referenz: bei einer normalen IBAN eine Creditor-Referenz nach ISO 11649 aus der Bestellnummer (`RF.. ZOPF20270042`), bei einer QR-IBAN eine QR-Referenz aus der Bestell-ID. Damit lassen sich Zahlungen eindeutig zuordnen, von Hand oder aus der Bankdatei (camt.054, siehe unten). Ohne vollständiges Konto in der env gibt es keine QR-Rechnung, die Option wird ausgeblendet.
- **Bar/TWINT bei Übergabe**: In der Lieferansicht steht «Kassieren: CHF 24.00». Statischer TWINT-QR aus `TWINT_QR_PAYLOAD` auf dem Routenblatt und in der App.
- **Bezahlt markieren**: von Hand im Admin (Liste mit Suche nach Nummer/Name/Betrag, Mehrfachauswahl) oder durch das Lieferteam (bar/TWINT).
- **Bankdatei (camt.054, auch camt.053)**: Im Admin unter «Bestellungen» die Datei aus dem E-Banking hochladen (XML oder ZIP, im Browser als Base64 verpackt, damit die WAF kein rohes XML sieht). Jede Gutschrift wird über die strukturierte Referenz, sonst über die Bestellnummer im Mitteilungstext einer Bestellung zugeordnet und markiert: passt, Betrag zu tief, schon bezahlt, doppelt bezahlt, keine Bestellung gefunden. Passende sind vorgewählt; gebucht wird erst auf Knopfdruck (bezahlt via Bank, mit dem Buchungsdatum).
- **Zahlungserinnerung**: von Hand auslösbar für ausgewählte Bestellungen; nur offene QR-Rechnungen bekommen eine (mit Rechnung «Zahlungserinnerung», zahlbar in 10 Tagen). Jede wird pro Bestellung protokolliert. Weil der persönliche Link nur gehasht gespeichert ist, enthält die Erinnerung einen neuen Link; der alte gilt dann nicht mehr.
- **Ab Liefertag**: Offene QR-Rechnungen erscheinen in der Route wie Barzahlende, «offen, bitte kassieren».

### 4. Backstube

- Übersicht der Stückzahlen pro Produkt und Grösse über alle bestätigten Bestellungen, live.
- Zusätzlich pro Route (zum Bereitstellen der Kisten).
- Druckbare Liste (PDF). Die Seite aktualisiert sich alle 30 Sekunden (für einen Bildschirm in der Küche).
- Export aller Bestellungen als CSV für Excel (Semikolon, UTF-8 mit BOM, eine Spalte pro Grösse). Werte, die mit `=`, `+`, `-` oder `@` beginnen, werden entschärft, damit Kundeneingaben nicht als Formel laufen.

### 5. Tourenplanung

Das OK gibt die Anzahl Routen ein. Zwei Verfahren, wählbar:

| Verfahren | Braucht | Ergebnis |
| --- | --- | --- |
| **Standard** | nichts | Ausgeglichenes k-Means nach Luftlinie (Routen etwa gleich viele *Zöpfe*, nicht nur Stopps). Innerhalb der Route Reihenfolge per Nearest-Neighbour, verbessert durch Umdrehen und Verschieben von Abschnitten mit mehreren Neustarts. Gut für Dorf/Quartier, zu Fuss oder mit dem Velo. |
| **Mit Strassennetz** | `OSRM_URL` (zu Fuss) und `OSRM_CAR_URL` (Auto), z. B. der mitgelieferte OSRM-Container | Gruppen wie oben, Reihenfolge nach echten Wegen: zu Fuss nach Distanz, mit dem Auto nach Fahrzeit (inkl. Einbahnen). Die Karte zeichnet den Weg entlang der Strassen. Unnötige Wechsel zwischen Parallelstrassen werden seltener, weil der Umweg um den Block zählt. Fehlt der Server oder liegt ein Stopp ausserhalb seines Gebiets, gilt die Luftlinie. |

Pro Route wählbar: **zu Fuss** (Standard) oder **mit dem Auto**. Ein Wechsel berechnet die Reihenfolge der Route neu; «Navigation» in der Lieferansicht öffnet die Karten-App im passenden Modus.

Beliebig viele **Startpunkte** pro Aktion (Backstube, Treffpunkte), je mit Name und Adresse aus dem Verzeichnis oder von Hand (Lage per geo.admin.ch). Jede Route startet bei einem davon. Danach von Hand: Stopp auf der Karte oder in der Liste anklicken und einer Route zuweisen, Reihenfolge mit Pfeilen ändern oder pro Route neu berechnen lassen, Routen umbenennen, Farbe, Leitende als Text, Startpunkt wählen. Automatisch planen ersetzt alle Routen und geht nur, solange noch keine an ein Lieferteam übergeben ist. Der Ausgleich gilt mit 15 % Spielraum; was danach noch ungleich ist, wird von Hand verschoben. Karte: Leaflet (npm, kein CDN) mit swisstopo-Kacheln. Bestellungen ohne Koordinate («Adresse prüfen») werden zuerst angezeigt; das OK setzt den Pin von Hand.

**Routenblatt (PDF, A4)**: Name, Farbe, Leitende, Anzahl Stopps und Zöpfe, Summe zu kassieren, **QR-Code mit dem geheimen Link** (im Branding, Technik aus schichtplan_v2: Fehlerkorrektur H, Logo in der Mitte), TWINT-QR, Ladeliste (Stück pro Produkt/Grösse), Stoppliste in Reihenfolge mit Adresse, Name, Telefon, Bemerkung, Produkten, Betrag und Kästchen zum Abhaken (Papier als Rückfallebene).

**Gruppen-Dashboard**: pro Route live Stopps, Zöpfe, davon geliefert, offene Beträge, kassiert, letzte Aktivität.

### 6. Liefern (Lieferteam)

- Link öffnet `/route/<token>` (PWA, auf dem Startbildschirm installierbar). Der Token wird per HMAC aus einem Server-Geheimnis (`ROUTE_LINK_SECRET`, sonst `JWT_SECRET`) und dem Freigabezeitpunkt abgeleitet, in der DB steht nur sein Hash. So lässt sich das Routenblatt jederzeit neu drucken; «Neuer Link» (neuer Freigabezeitpunkt) oder «Zurückziehen» macht den alten sofort ungültig. Gültigkeit: ab Freigabe bis 2 Tage nach dem Liefertag. Solange eine Route übergeben ist, ist «automatisch planen» gesperrt.
- Liste in Reihenfolge und Karte, «Navigation öffnen» (Link auf die Karten-App des Handys, keine eingebettete fremde Karte).
- Pro Stopp: Geliefert · Nicht angetroffen · Bezahlt (bar/TWINT) · Notiz. Grosser Hinweis «Kassieren CHF …» wenn offen.
- **Offline**: Service Worker cacht App und Routendaten. Häkchen gehen in eine Warteschlange (IndexedDB) und werden synchronisiert, sobald Netz da ist. Anzeige «3 Änderungen noch nicht gesendet». Jede Änderung trägt eine Client-ID und einen Zeitstempel; der Server ist idempotent und protokolliert alles (`delivery_events`). Konflikt (zwei Handys, gleiches Feld): spätere Änderung gewinnt, beide stehen im Protokoll.

### 7. Nach der Aktion

- Abschluss-Übersicht: Einnahmen nach Zahlungsart, offene Beträge, Stückzahlen, Export CSV/Excel.
- Aktion archivieren.
- **Erinnerung im Folgejahr**: Double-Opt-in über die Bestätigung der Bestellung. Bei der offenen Aktion: Vorschau, Testmail, dann «Erinnerung senden» an alle, die für diese Aktion noch keine bekommen haben (wer in dieser Aktion bestellt und ankreuzt, zählt schon als erinnert). Jede Mail mit Abmeldelink (Klick auf Knopf, nicht beim Öffnen) und Postadresse; ohne `LEGAL_POSTAL_ADDRESS` ist der Versand gesperrt. Versand im Hintergrund mit Pause zwischen den Mails (`MAIL_PACING_MS`, Standard 1.5 s). 90 Tage nach der Erinnerung wird der Kontakt gelöscht; ein neues Häkchen bei einer späteren Bestellung setzt das zurück.

## Adressen und Geocoding

1. **Adressverzeichnis**: Das amtliche Gebäudeadressverzeichnis von swisstopo (Open Data, CSV mit Koordinaten) wird im Admin für die PLZ des Liefergebiets importiert (Tabelle `addresses`). Die Suche beim Bestellen läuft nur gegen die eigene DB: kein Rate-Limit, keine Anfrage an Dritte, Koordinaten gleich dabei.
2. **«Adresse fehlt»**: Das Backend versucht einmal den SearchServer von geo.admin.ch (gratis, Fair Use; Ergebnis wird gespeichert, also höchstens eine Anfrage pro Bestellung). Findet er nichts, setzt das OK den Pin von Hand.
3. **Karte**: Kacheln von swisstopo (WMTS), Attribution sichtbar.

## Datenschutz und Aufbewahrung

- Datenschutzerklärung als eigene Seite (`/datenschutz`), Texte DE/EN, Verein und Postadresse aus der env.
- Personendaten von Bestellungen (Name, E-Mail, Telefon, Adresse, Bemerkung) werden **2 Jahre nach dem Liefertag** anonymisiert (`PERSONAL_DATA_RETENTION_MONTHS=24`). Beträge, Nummern, Mengen und PLZ bleiben für die Statistik. Hinweis: Falls Rechnungen als Buchungsbelege gelten, verlangt Art. 958f OR 10 Jahre; der Wert ist deshalb einstellbar.
- Erinnerungs-Kontakte (nur E-Mail und Sprache) bleiben bis zur Abmeldung.
- Unbestätigte Bestellungen werden nach Ablauf gelöscht. Postausgang nach 14 Tagen.
- IP-Adressen: nicht in Logs (wie im Cevi-Laden), im Protokoll nach 90 Tagen gelöscht.

## Datenmodell

Beträge in Rappen (`Int`). Übersicht, die Wahrheit steht in `apps/backend/prisma/schema.prisma`.

| Tabelle | Inhalt |
| --- | --- |
| `users` | Admins: Benutzername, Passwort-Hash, aktiv, Passwortwechsel nötig, `tokenVersion` |
| `campaigns` | Aktion: Slug, Name, Status, Liefertag, Lieferzeit-Text, Bestellschluss, Info/Zweck DE/EN, Zahlungsfrist, Startpunkt, PLZ-Liste, nächste Bestellnummer |
| `products`, `product_sizes` | Produkte (Name/Beschreibung DE/EN) mit Grössen (Bezeichnung DE/EN, Preis) |
| `addresses` | Importiertes Adressverzeichnis: Strasse, Nummer, PLZ, Ort, Koordinaten |
| `orders` | Bestellung: Nummer, Status, Kontakt, Adresse + Koordinate + Herkunft, Bemerkung, Zahlungsart/-status, Lieferstatus, Route + Reihenfolge, Opt-in, Sprache, Total, Token-Hashes |
| `order_items` | Positionen mit Namen und Preis zum Zeitpunkt der Bestellung |
| `routes` | Route: Name, Farbe, Leitende, Fortbewegung (zu Fuss/Auto), Reihenfolge, Token-Hash, Freigabe |
| `delivery_events` | Protokoll jeder Änderung aus der Lieferansicht (idempotent per Client-ID) |
| `reminder_contacts` | Opt-in für das Folgejahr: E-Mail, Sprache, bestätigt, Abmelde-Token |
| `order_mail_logs` | Welche Mail wann an welche Bestellung ging (Bestätigung, Rechnung, Erinnerung) |
| `outbox_mails` | Postausgang mit Wiederholungen |
| `reminder_runs` | Versandläufe der Erinnerung (höchstens einer offen pro Aktion), mit Zählern und Abbruchgrund |
| `job_leases` | Welche Backend-Instanz einen Hintergrundjob gerade ausführt (Lease mit Ablaufzeit) |
| `login_throttles` | Fehlanmeldungen pro (gehashtem) Schlüssel aus IP und Benutzername, für alle Instanzen gemeinsam |
| `audit_logs` | Wer hat was gemacht (Admin oder Route) |

## Konfiguration (Auszug)

| Variable | Zweck |
| --- | --- |
| `APP_DOMAIN` | Domain der Instanz, z. B. `zopf.example.ch`. Daraus: Traefik-Regeln, Links in Mails, Health-Check beim Deploy |
| `ORG_NAME`, `APP_NAME` | Vereinsname, Name der Aktion (Standard: «Cevi», «Zopfaktion») |
| `BRAND_COLOR_PRIMARY`, `BRAND_COLOR_SECONDARY` | Farben (Standard Cevi-Blau/-Rot) |
| `BRANDING_DIR` | Ordner mit `logo.svg`/`logo.png`/`favicon.ico` (Volume). Fehlt eine Datei, gilt der Standard |
| `CONTACT_EMAIL`, `LEGAL_IMPRINT_URL`, `LEGAL_POSTAL_ADDRESS` | Kontakt, Impressum, Postadresse |
| `PAYMENT_IBAN`, `PAYMENT_CREDITOR_*`, `PAYMENT_MESSAGE`, `TWINT_QR_PAYLOAD` | Konto und TWINT |
| `SMTP_*`, `IMAP_*`, `MAIL_ENV_LABEL` | Mailversand wie im Cevi-Laden |
| `OSRM_URL`, `OSRM_CAR_URL`, `OSRM_BBOX` | Optional: Reihenfolge nach echten Wegen (zu Fuss, Auto) und Kartenausschnitt des OSRM-Containers |
| `PERSONAL_DATA_RETENTION_MONTHS` | Aufbewahrung (Standard 24) |

Alle Variablen mit Erklärung: `.env.example`.

## Umsetzungsreihenfolge

1. **Gerüst**: Monorepo, Docker dev/prod, Deploy, CI, Branding, i18n, Prisma-Schema, Admin-Login. ✅
2. **Aktion und Produkte** im Admin, öffentliche Infoseite. ✅
3. **Adressverzeichnis**: Import, Suche, Geocoding für «Adresse fehlt». ✅ (das Feld selbst kommt mit dem Bestellformular)
4. **Bestellen**: Formular mit Spende (Preise sind Mindestpreise), Bestätigung per Mail, persönlicher Link, Postausgang, Datenschutzseite, Aufbewahrung. ✅
5. **QR-Rechnung** und Zahlungen im Admin, Erinnerungen; mehrere Startpunkte mit Adresse. ✅
6. **Backstube** und Exporte (Backliste live und als PDF, CSV für Excel, Kennzahlen, Storno durch das OK). ✅
7. **Tourenplanung**: Clustering, Karte, manuelle Anpassung. ✅ (Routenblatt kommt mit der Lieferansicht)
8. **Routenblatt** mit QR-Code zum geheimen Link, Übergabe an das Lieferteam, lesende Routenansicht. ✅
9. **Lieferansicht** mit Offline-Sync, TWINT-QR auf dem Bildschirm, Fortschritt im Admin. ✅
10. **Erinnerung im Folgejahr**: Vorschau, Testmail, Versand im Hintergrund, Abmelden, Löschung 90 Tage danach. ✅
11. **camt.054-Abgleich** im Admin (Vorschau, dann buchen). ✅
12. **Mehrere Backend-Instanzen**: Hintergrundjobs über Leases in der DB (je Job läuft genau eine Instanz), Erinnerungsversand als Lauf in der DB (übersteht Neustarts, nie doppelt), Login-Sperre in der DB, `/api/live` für die Liveness-Probe. ✅
13. **Höchstmenge pro Grösse** (bestätigte und unbestätigte Bestellungen zählen; Anzeige «Nur noch X» / «Ausverkauft»). ✅
14. **Mails am Liefertag**: «Nicht angetroffen» (Standard an, mit Notiz des Teams) und Dankesmail «Geliefert» (Standard aus), in den Einstellungen schaltbar, je Bestellung höchstens einmal. ✅
15. **Abschluss-Übersicht**: Eingang nach Zahlungsart und Vergleich mit der vorherigen Aktion. ✅
16. **OSRM-Container** mit Kartenausschnitt des Liefergebiets, pro Route zu Fuss (Standard) oder mit dem Auto. ✅
17. **Listen-Import** (CSV) in eine Aktion im Entwurf, pro Gruppe eine Route. ✅
18. **Tests**: Integrationstests gegen PostgreSQL und ein Browsertest (Playwright) für den Hauptablauf, beide in der CI. ✅
