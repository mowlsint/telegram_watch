# Daily Telegram Watch

`index.html` im Browser öffnen oder [Telegram Watch](https://mowlsint.github.io/telegram_watch/) aufrufen. Die jüngste gespeicherte Magic-Paws-Tagesausgabe wird automatisch geladen.

## Magic-Paws-Tagesausgabe

Der Workflow **Build Daily Telegram Watch** liest das vorhandene Tagesarchiv des Telegram-Ingests aus Magic Paws. Der Berichtszeitraum richtet sich nach dem Abrufdatum in **Europe/Berlin**. Geplante Läufe starten um **20:32 UTC** (21:32 Uhr MEZ oder 22:32 Uhr MESZ). Über **Run workflow** lässt sich ein bestimmtes Abrufdatum im Format `JJJJ-MM-TT` nachtragen oder neu erzeugen.

Für den automatischen Abruf braucht dieses Repository unter **Settings → Secrets and variables → Actions** das Secret `MAGICPAWS_READ_TOKEN`. Verwende dafür einen fine-grained GitHub-Token mit Zugriff ausschließlich auf `mowlsint/MagicPaws` und der Berechtigung **Contents: Read-only**. Die Ablage im Telegram-Watch-Repo nutzt den eigenen Workflow-Token. Fehlt das Tagesarchiv oder schlägt der Abruf fehl, meldet der Workflow einen Fehler und pflegt das Archiv trotzdem.

Die öffentliche Markdown-Ausgabe liegt unter `watches/ingest/JJJJ/MM/Daily_Telegram_Watch_JJJJ-MM-TT.md`. Sie enthält den Abrufstatus, die Zahl der Quellen und Meldungen sowie maritime Kandidaten mit öffentlichen Telegram-Beitragslinks, Veröffentlichungszeiten und automatischen Themen- und Regionslabels. Originaltexte, interne Quellendiagnosen und Rohdaten verbleiben in Magic Paws. Die Datei eines Tages wird bei erneutem Lauf aktualisiert. Redaktionelle Ausgaben liegen weiterhin unter `watches/JJJJ/MM/`.

**PDF speichern oder drucken** öffnet den Druckdialog des Browsers. Dort **Als PDF speichern** oder einen Drucker wählen. Unter **Andere Ausgabe oder eigener Text** kann eine frühere Ausgabe nach Datum geladen werden.

Der tägliche Workflow entfernt automatische und redaktionelle Watch-Markdowns, deren Watch-Datum mehr als sechs Kalendermonate zurückliegt. Am Stichtag bleiben sie erhalten. Die Frist richtet sich nach dem Datum in Europe/Berlin. Die Löschung gilt für den aktuellen Repository-Stand. Frühere Git-Commits bleiben in der Historie.

## Watch im Repository speichern

1. **Andere Ausgabe oder eigener Text** öffnen, Watch-Text einfügen und Datum sowie Stand prüfen.
2. Unter **GitHub einrichten** einen [fine-grained Personal Access Token](https://github.com/settings/personal-access-tokens/new) eingeben. Als Repository nur `mowlsint/telegram_watch` auswählen und die Repository-Berechtigung **Contents: Read and write** erteilen. Ein Ablaufdatum setzen.
3. **Im Repository speichern** klicken. Die Erfolgsmeldung verlinkt die gespeicherte Datei.

Repository und Branch sind mit `mowlsint/telegram_watch` und `main` vorbelegt. Diese beiden Einstellungen werden nach erfolgreichem Speichern lokal gemerkt. Der Token bleibt ausschließlich im Eingabefeld des geöffneten Tabs; er wird weder in Local Storage noch im Repository gespeichert. **Schlüssel entfernen** leert das Feld. Die GitHub-Verbindung in ChatGPT stellt der eigenständigen HTML-Anwendung keinen Token zur Verfügung; deshalb ist diese Einrichtung erforderlich.

Die Ablage erfolgt als UTF-8-Markdown unter `watches/JJJJ/MM/`. Jede Speicherung erhält einen eindeutigen Dateinamen mit Watch-Datum, UTC-Speicherzeit und UUID. Datum und Stand stehen zusätzlich im YAML-Kopf der Datei. Mehrere Ausgaben desselben Tages überschreiben einander nicht. Der Markdown-Text wird aus dem aktuellen Eingabefeld erzeugt, auch ohne vorherige Vorschauaktualisierung. PDF bleibt ein separater Druckexport.

Bei einem Verbindungsabbruch zunächst im Repository prüfen, ob die Datei bereits angekommen ist. Geschützte Branches können direkte Schreibzugriffe verhindern. In öffentlichen Repositories sind auch die gespeicherten Watches öffentlich.

## Lokale Prüfung

`node --test tests/repository-save.test.cjs`

Die Tests verwenden simulierte GitHub-Antworten und schreiben keine Dateien nach GitHub.
