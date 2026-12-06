# Ulmerfeuerstein

[![Open in Bolt](https://bolt.new/static/open-in-bolt.svg)](https://bolt.new/~/sb1-xx6rca9v)

## Lokal starten

Im Projektverzeichnis `.env` anhand von `.env.example` einrichten und danach
`npm run dev` ausführen. Die Anwendung verwendet die dort konfigurierte
Supabase-Datenbank: Testbestellungen nur in einem separaten Testprojekt oder
nach Absprache mit dem Restaurant durchführen. Der Supabase-Service-Role-Key
gehört niemals in `VITE_`-Variablen oder in den Browser.

## Vor dem Livegang

- Impressum und Datenschutzerklärung ergänzen und rechtlich prüfen lassen.
  Adresse, Telefonnummer, Öffnungszeiten, Speisekarte, Preise und Allergene
  anhand der tatsächlichen Betriebsdaten prüfen.
- Das richtige Supabase-Projekt konfigurieren, alle Migrationen anwenden und
  die Edge Functions `register-customer` und `validate-delivery-address`
  deployen. Der GitHub-Pages-Workflow deployt nur das Frontend.
- Adminrechte, RLS-Regeln, HTTPS, sichere Admin-Zugänge, Backups,
  Wiederherstellung und datenschutzgerechte Löschfristen prüfen.
- Die aktuelle Registrierung bestätigt E-Mail-Adressen automatisch. Vor
  Livegang E-Mail-Bestätigung und Missbrauchsschutz einrichten und testen.
- Liefergebiet und Restaurantstandort im Adminbereich konfigurieren.
  Für bestimmte Ulmer Postleitzahlen existiert ein Fallback ohne echte
  Geokodierung; dessen Verhalten muss ausdrücklich geprüft werden.
- In einer Testumgebung Registrierung, Anmeldung, Lieferung und Abholung,
  Preise und Gutscheine, Bestellbestätigung, Admin-Statuswechsel sowie
  Fehlermeldungen und Wiederanläufe vollständig testen.
- Bestellbenachrichtigungen im Restaurant unter realen Bedingungen prüfen.
  Browserbenachrichtigungen sind kein verlässlicher Ersatz für einen
  dauerhaft überwachten Bestelleingang.
