# Betrieb: Server, Domain, Branding, Deployment

Für die Person, die eine Installation betreut. Zurück zur [README](../README.md).

Dieses Dokument nennt bewusst keine Server, Domains oder Pfade einer echten Installation. Die stehen nur in der `.env` auf dem Server und in `deploy.config.ps1` (beide gitignored).

## Aufbau

- Ein Docker-Stack pro Umgebung: `db` (PostgreSQL), `backend` (API), `frontend` (Next.js).
- **Eine Domain** (`APP_DOMAIN`) für alles: Traefik schickt `https://<APP_DOMAIN>/api/…` an das Backend, alles andere an das Frontend. Dadurch braucht es kein CORS, und das Sitzungs-Cookie bleibt First-Party.
- Drei Netze pro Installation, wie im Cevi-Laden:

| Netz | Wer | Zweck |
| --- | --- | --- |
| `db` (intern) | Datenbank, Backend | Nur das Backend erreicht die Datenbank, kein veröffentlichter Port |
| `app` (intern) | Backend, Frontend | Frontend ruft das Backend unter `http://backend:4000` |
| `PROXY_NETWORK` | Backend, Frontend, Traefik | Einziger Weg herein und hinaus (Mail, später Geocoding) |

## Neue Installation

1. Auf dem Server das Proxy-Netz anlegen und Traefik daran anschliessen (nicht `--internal`, sonst kommt das Backend nicht an den Mailserver):
   ```bash
   docker network create zopf_prod_proxy   # bzw. zopf_dev_proxy
   ```
2. Ordner `<RemoteBase>/zopf-prod` (bzw. `zopf-dev`) anlegen, `.env.example` als `.env` hineinkopieren und ausfüllen. Für dev: `PROXY_NETWORK=zopf_dev_proxy` und `MAIL_ENV_LABEL=DEV`.
3. DNS-Eintrag für `APP_DOMAIN` auf den Server zeigen lassen.
4. Lokal `deploy.config.example.ps1` nach `deploy.config.ps1` kopieren und ausfüllen, dann `.\deploy.ps1 dev`.
5. Im Log des Backends steht beim ersten Start das Passwort für `admin` (oder es kommt aus `INITIAL_ADMIN_PASSWORD`): `docker compose -p zopf-dev logs backend`.

## Domain wechseln

`APP_DOMAIN` in der `.env` auf dem Server ändern, dann im Projektordner:

```bash
docker compose -f docker-compose.yml -p zopf-prod up -d
```

Traefik holt das Zertifikat selbst. Kein neuer Build nötig: Links in Mails, Traefik-Regeln und der Health-Check des Deploys lesen die Domain aus der `.env`. Soll die alte Adresse weiterleiten, braucht es dafür eine eigene Traefik-Regel (Redirect), z. B. in der dynamischen Konfiguration von Traefik.

## Branding

Alles zur Laufzeit, ohne neuen Build:

| Was | Wo |
| --- | --- |
| Vereinsname, Name der Aktion | `ORG_NAME`, `APP_NAME` |
| Farben | `BRAND_COLOR_PRIMARY`, `BRAND_COLOR_SECONDARY` (Hex). Die Textfarbe darauf (schwarz/weiss) wählt die App nach Kontrast |
| Logo | Ordner `branding/` neben der Compose-Datei: `logo.svg` (Webseite), `logo.png` (PDFs), optional `favicon.ico`. Wird read-only in beide Container gemountet. Fehlt eine Datei, gilt das Cevi-Logo |
| Kontakt, Impressum, Postadresse | `CONTACT_EMAIL`, `LEGAL_IMPRINT_URL`, `LEGAL_POSTAL_ADDRESS` |

Nach einer Änderung an der `.env`: `docker compose … up -d` (startet die Container mit den neuen Werten). Nach einer Änderung am Logo reicht ein Neuladen (Cache 1 Stunde).

## Deploy mit `deploy.ps1`

Übernommen aus dem Cevi-Laden, nur ohne fest eingetragene Domains:

- `.\deploy.ps1` (dev, Standard) bzw. `.\deploy.ps1 prod`. Optionen: `-SkipBackup`, `-Force` (nur im Notfall).
- Ablauf: Archiv packen (ohne `.env`, Dumps, CSV, `branding/`, `deploy.config.ps1`), prüfen, dass auf dem Server `.env` mit `APP_DOMAIN` und das Proxy-Netz da sind, DB-Dump, Images bauen (alte Container laufen weiter), Migrationen im neuen Image, Backend und Frontend einzeln per `docker rollout` tauschen, dann `https://<APP_DOMAIN>/api/health` und `https://<APP_DOMAIN>/` prüfen.
- **Prod nur mit geprüftem Stand:** alles committet, auf `master`, gepusht, CI für genau diesen Commit grün (`gh` angemeldet) und derselbe Stand vorher auf dev deployt.
- Images bekommen den Git-Stand als Tag; auf dem Server steht der laufende Stand in `REVISION`, die letzten 7 in `.revisions`.
- **Zurücksetzen:** `.\rollback.ps1 dev -List`, `.\rollback.ps1 prod -Revision <tag> -Reason "…"`. Die Datenbank bleibt, wie sie ist; Migrationen mit `DROP COLUMN/TABLE` nach dem Ziel-Stand stoppen den Rollback.
- **Kubernetes (GitOps):** CI baut die Images, dev wird automatisch aktualisiert. Prod: Nach jedem Dev-Deploy legt der Workflow im Infra-Repo einen Freigabe-PR `promote/zopf-prod` an (bzw. aktualisiert ihn) und listet die Commits seit dem aktuellen Prod-Stand als Kommentar. Nach Prüfung auf zopf-dev den PR mergen, Argo CD rollt Prod aus.
- Discord-Meldungen, wenn in `deploy.config.ps1` ein Webhook steht. Die Serveradresse steht nie in den Meldungen.

## Adressverzeichnis

Im Admin bei der Aktion: «Adressen importieren». Das Backend lädt das amtliche Gebäudeadressverzeichnis von swisstopo (CSV-ZIP, ca. 150 MB, täglich aktualisiert, Open Government Data mit Quellenangabe «© swisstopo»), behält nur die Adressen mit Status «real» in den Postleitzahlen der Aktion und rechnet die Koordinaten von LV95 in WGS84 um. Dauer etwa eine halbe Minute. Danach fragt die Adresssuche beim Bestellen niemanden mehr ausser der eigenen Datenbank.

- Der Download läuft aus dem Backend-Container über das Proxy-Netz; die Datei liegt nur während des Imports in `/tmp` des Containers.
- `ADDRESS_DIRECTORY_URL` zeigt bei Bedarf auf einen eigenen Spiegel, `ADDRESS_DIRECTORY_FILE` auf ein ZIP im Container (ohne Download).
- Für Adressen, die im Verzeichnis fehlen, fragt das Backend beim Bestellen einmal den SearchServer von geo.admin.ch (nur die Adresse, nie Name oder E-Mail). Findet er nichts, setzt das OK den Pin von Hand.

## Reihenfolge nach echten Wegen (OSRM)

Ohne OSRM ordnet die App die Stopps nach Luftlinie. Mit dem mitgelieferten Container `osrm` (Ordner `osrm/`) zählt der echte Weg, zu Fuss und mit dem Auto. In der `.env`:

```
COMPOSE_PROFILES=osrm
OSRM_URL=http://osrm:5000
OSRM_CAR_URL=http://osrm:5001
OSRM_BBOX=<Süd>,<West>,<Nord>,<Ost>
```

- `OSRM_BBOX` ist ein Rechteck in Grad (WGS84) um Liefergebiet und Startpunkte, mit 1 bis 2 km Rand. Liegt ein Stopp mehr als 500 m neben jedem bekannten Weg, rechnet die App für diese Route mit Luftlinie.
- Beim ersten Start lädt der Container das Wegnetz des Ausschnitts von OpenStreetMap (Overpass API; hinaus geht nur der Ausschnitt, nie eine Adresse) und bereitet es auf. Bei etwa 13 × 13 km dauerte das im Test rund eine Minute, danach brauchte er rund 50 MB Arbeitsspeicher und 50 MB Platz. Später startet er ohne Internet aus dem Volume.
- Ein anderer Ausschnitt wird automatisch neu geladen. Für aktuelle Kartendaten das Volume löschen und den Container neu starten.
- Fällt der Container aus, plant die App mit Luftlinie weiter; schon berechnete Routen bleiben.
- Daten © OpenStreetMap-Mitwirkende (ODbL).

## Mails

Versand über SMTP (`SMTP_*`, wie im Cevi-Laden). Was der Server nicht annimmt, wartet im Postausgang (`outbox_mails`) und wird nach 5 und 15 Minuten, 1, 4 und 12 Stunden erneut versucht; nach 14 Tagen räumt die Aufbewahrung auf. Ohne `SMTP_HOST` schreibt eine Test- oder lokale Installation (`MAIL_ENV_LABEL` gesetzt) die Mails samt Links ins Backend-Log, die Produktion warnt nur.

## Lieferansicht und Service Worker

Die Lieferansicht (`/route/<token>`) registriert einen Service Worker (`apps/web/public/sw.js`). Er hält nur die Seite, die Skripte unter `/_next/static/` und das Logo auf dem Handy und greift sonst nirgends ein. Routendaten und noch nicht gesendete Häkchen liegen im `localStorage` des Handys und werden gelöscht, sobald der Link ungültig ist und die Seite wieder geöffnet wird. Offline funktioniert nur das Produktions-Build; im Dev-Modus lädt Next.js zusätzliche Dateien nach.

## Logs

`docker compose -p zopf-prod logs -f backend`. Die Zeilen enthalten keine IP-Adressen, Header, Cookies oder Query-Strings, weil Links Geheimnisse tragen (Bestellung, Route).

## Grenzen

Das Backend verträgt mehrere Instanzen (z. B. zwei Replikas im Cluster):

- **Hintergrundjobs** (Aufräumen unbestätigter Bestellungen stündlich, Aufbewahrung täglich) laufen über eine Lease in `job_leases` auf genau einer Instanz. Der Postausgang beansprucht jede Mail einzeln.
- **Erinnerungsversand** ist ein Lauf in `reminder_runs`; ihn arbeitet die Instanz mit der Lease `reminder-run` ab. Stirbt sie, übernimmt nach spätestens zwei Minuten eine andere. Jeder Kontakt wird vor dem Versand als erinnert markiert, bekommt also nie zwei Mails (im schlimmsten Fall, Absturz genau dazwischen, keine).
- **Sperre nach Fehlanmeldungen** liegt in `login_throttles` (Schlüssel gehasht), gilt also für alle Instanzen und übersteht Neustarts.
- **Rate-Limits der öffentlichen Endpunkte** zählen weiterhin pro Instanz im Arbeitsspeicher; bei zwei Instanzen ist das Limit effektiv doppelt so hoch. Die grobe Begrenzung macht der Reverse Proxy davor.

## Health-Checks

| Pfad | Prüft | Wofür |
| --- | --- | --- |
| `/api/live` | Prozess antwortet (ohne Datenbank) | Liveness-Probe: ein kurzer Datenbank-Ausfall startet nicht alle Instanzen neu |
| `/api/health` | Prozess und Datenbank | Readiness-Probe und Check nach dem Deploy |

## WAF

Steht eine WAF (z. B. CrowdSec AppSec mit OWASP CRS) vor dem Server, kann sie Freitext blockieren. Freitext geht nur in benannten JSON-Feldern, nie als HTML; Markdown rendert das Backend.

| Pfad | Feld | Wofür |
| --- | --- | --- |
| `POST`/`PUT /api/v1/public/orders…` | `customerName`, `address.street`, `address.houseNumber`, `address.city`, `phone`, `notes` | Bestellformular, persönliche Bestellseite |
| `GET /api/v1/public/addresses` | `q` | Adresssuche |
| `POST /api/v1/public/routes/<token>/events` | `events[].value` | Notizen der Lieferteams |
| `/api/v1/admin/*` | `infoDe`, `infoEn`, `purposeDe`, `purposeEn`, Produktnamen und -beschreibungen | Texte der Aktion (Markdown) |
| `POST /api/v1/admin/campaigns/<id>/bank-file` | `contentBase64` | Bankdatei (camt.054); als Base64, daher normalerweise ohne Ausnahme |

Für eine CrowdSec-AppSec-Installation mit OWASP CRS reicht pro öffentlichem Pfad eine Regel, die nur diese Felder von den Regelgruppen 932/941/942 ausnimmt (am Pfad festgemacht, nicht an der Domain, so übersteht sie einen Domainwechsel). Alle anderen Felder, z. B. `email`, prüft die WAF weiter.

Alle Admin-Pfade liegen unter `/api/v1/admin/`, so dass eine WAF sie mit einer einzigen Regel von den Textfiltern ausnehmen kann (sie sind ohnehin nur mit Admin-Sitzung nutzbar).
