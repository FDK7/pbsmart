# PBSmart (Prototyp)

Papyrus-Base-Datenbanken auf iPhone und Android offline nachschlagen. Die App liest nur und verändert keine Datenbank.

## Am PC ausprobieren

    npm start          # http://localhost:8080
    npm test           # Tests für Einlesen, Formate, Suche
    npm run testdb     # künstliche Datenbank mit 15.000 Plätzen in testdaten/

Es sind keine Pakete zu installieren, Node genügt.

## Auf das iPhone bringen

1. Den Inhalt von `app/` (nur diesen Ordner) auf einen Webspace mit **HTTPS** legen. Ohne HTTPS gibt es keinen Offline-Betrieb.
2. Die Adresse in Safari öffnen, „Teilen“, „Zum Home-Bildschirm“.
3. Die App vom Home-Bildschirm starten und erst dort die Datenbank laden. Safari und installierte App haben getrennte Speicher.

## Auf ein Android-Gerät bringen

1. Die Adresse in Chrome öffnen, „⋮“, „Zum Startbildschirm hinzufügen“ oder „App installieren“.
2. Den Ordner mit der Datenbank auf das Gerät kopieren, z. B. nach `Dokumente`. `Download` selbst lässt sich nicht als Ordner auswählen.
3. Installierte App und Chrome teilen sich den Speicher. Wer in Chrome die Websitedaten löscht, löscht auch die geladenen Datenbanken.

## Wo die Daten liegen

Datenbanken gehören nicht auf den Webspace. Sie werden auf dem Gerät über die Dateiauswahl geladen und bleiben auf dem Gerät.

Nach jeder Änderung an `app/` die `FASSUNG` in `app/sw.js` erhöhen, sonst behalten installierte Geräte die alte Fassung.

## Bilder

„Ordner laden“ übernimmt Datenbank, `.log` und die benutzten Bilder zusammen (iPhone: ab iOS 18.4). Ohne Ordnerauswahl lassen sich Bilder über „Dateien laden“ zur geöffneten Datenbank nachladen. Gespeichert werden nur Bilder, die in der Datenbank vorkommen, große auf 1400 Pixel verkleinert. `backup.n`-Ordner werden übergangen.

## Aufbau

| Datei | Aufgabe |
|---|---|
| `app/js/pbparser.js` | `.pb` einlesen, `.log` einarbeiten (nur wenn `REORG_COUNT` und `REORG_TIME` passen) |
| `app/js/format.js` | Datum, Uhrzeit, Zahlen, Feldtext; nach pb2 |
| `app/js/ansicht.js` | Vorlage „Literatur“, allgemeine Vorgabe, eigene Anpassungen |
| `app/js/suche.js` | Suche, Rangfolge, Sortierung |
| `app/js/bilder.js` | Bildverweise finden, Dateien zuordnen, Bilder verkleinern |
| `app/js/speicher.js` | IndexedDB |
| `app/js/app.js` | Oberfläche |
| `app/js/count.js` | Zählskript von GoatCounter (unverändert von `https://gc.zgo.at/count.js`, ISC-Lizenz) |
| `app/sw.js` | Offline-Start |

## Besucherzählung

Aufrufe zählt GoatCounter (`fdkcounter.goatcounter.com`). Das Skript liegt bewusst in der App, damit kein fremd geladener Code an die Datenbanken kommt. Übertragen werden Seitenpfad, Titel, Herkunftsseite und Bildschirmbreite. Ohne Netz und auf `localhost` wird nicht gezählt.

## Noch nicht enthalten

Verknüpfte Dateien außer Bildern (nur der Name wird angezeigt), Relationen, passwortgeschützte Datenbanken, Bearbeiten, eigene Vorlage für Wörterbücher.
