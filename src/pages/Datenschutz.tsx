import { Link } from 'react-router-dom'
import Header from '../components/Header'
import Footer from '../components/Footer'

export default function Datenschutz() {
  return (
    <div className="customer-page legal-page min-h-screen">
      <Header />
      <main className="max-w-4xl mx-auto px-5 sm:px-8 pt-28 pb-16">
        <Link to="/" className="legal-back">Zur Startseite</Link>
        <p className="legal-eyebrow mt-5">Rechtliches</p>
        <h1 className="legal-title">Datenschutzerklärung</h1>
        <p className="legal-lead">Informationen zur Verarbeitung personenbezogener Daten auf dieser Website.</p>
        <div className="legal-notice" role="note">
          Datenschutz-Entwurf: Betreiber, Kontakt, Speicherfristen, Rechtsgrundlagen und Auftragsverarbeitungsverträge müssen vor Veröffentlichung individuell geprüft und vervollständigt werden.
        </div>
        <div className="legal-content">
          <section>
            <h2>1. Verantwortlicher</h2>
            <p>Verantwortlich im Sinne der Datenschutz-Grundverordnung (DSGVO) ist:<br /><strong>[Vollständigen Namen des Betreibers eintragen]</strong><br />Pizzeria Ulmer Feuerstein<br />Karlstraße 19, 89073 Ulm<br />E-Mail: <strong>[geschäftliche E-Mail-Adresse eintragen]</strong><br />Telefon: <strong>[Telefonnummer eintragen]</strong></p>
          </section>
          <section>
            <h2>2. Hosting und technische Bereitstellung</h2>
            <p>Beim Aufruf der Website verarbeitet der Hosting-Anbieter technisch erforderliche Verbindungsdaten (z. B. IP-Adresse, Zeitpunkt, angeforderte Ressource und Browserinformationen), um die Website auszuliefern und Angriffe abzuwehren. Anbieter, Speicherort, Protokollierung und Löschfristen des tatsächlichen Webhostings sind vom Betreiber zu ergänzen: <strong>[Hosting-Anbieter und Datenschutzkontakt eintragen]</strong>.</p>
          </section>
          <section>
            <h2>3. Kundenkonto und Bestellungen</h2>
            <p>Wenn Sie ein Kundenkonto erstellen oder bestellen, verarbeitet die Anwendung insbesondere E-Mail-Adresse, Vor- und Nachname, Telefonnummer, Lieferadresse, Lieferhinweise, Bestellpositionen, Wunschzeit, Bestellstatus und Zeitpunkte. Die Daten dienen der Konto- und Bestellverwaltung, Lieferung oder Abholung, Kommunikation zur Bestellung und der Erfüllung gesetzlicher Pflichten.</p>
            <p>Die Konten werden über Supabase Auth und Anwendungsdaten in Supabase Postgres verwaltet. Projektregion, Anbieterangaben, Auftragsverarbeitungsvertrag, mögliche Unterauftragsverarbeiter und konkrete Speicherfristen sind anhand der eingesetzten Supabase-Verträge vom Betreiber zu verifizieren. Bestell- und Rechnungsdaten können gesetzlichen Aufbewahrungspflichten unterliegen.</p>
            <p>Rechtsgrundlage für Bestellungen und Konten ist regelmäßig Art. 6 Abs. 1 lit. b DSGVO; gesetzliche Aufbewahrungspflichten können Art. 6 Abs. 1 lit. c DSGVO begründen. Freiwillige Funktionen oder Einwilligungen sind gesondert zu beurteilen.</p>
          </section>
          <section>
            <h2>4. Prüfung von Lieferadressen</h2>
            <p>Zur Validierung von Straße, Hausnummer, Postleitzahl und Ort wird die eingegebene Adresse serverseitig an OpenStreetMap Nominatim und bei Bedarf an Photon (Komoot) übermittelt und geokodiert. Name, Telefonnummer und E-Mail-Adresse werden dabei nicht mitgesendet. Ohne eindeutiges Geocoding wird eine Lieferadresse nicht freigegeben. Der Betreiber muss die datenschutzrechtliche Rechtsgrundlage, Informationspflichten, Anbieterbedingungen und gegebenenfalls erforderliche Garantien für diese Übermittlung prüfen.</p>
          </section>
          <section>
            <h2>5. Cookies und lokaler Speicher</h2>
            <p>Die Anwendung verwendet Local Storage, um den Warenkorb auf Ihrem Gerät zwischen Seitenaufrufen vorzuhalten. Supabase Auth speichert die Sitzung im Browser, damit Sie angemeldet bleiben. Diese Speicherungen sind für die von Ihnen angeforderten Konto- und Bestellfunktionen erforderlich. Es werden keine Analyse- oder Werbe-Cookies durch die Anwendungslogik gesetzt. Der Service Worker kann App-Oberflächenressourcen für die PWA zwischenspeichern; Bestell- und Kontodaten werden nicht offline zwischengespeichert.</p>
          </section>
          <section>
            <h2>6. Echtzeitstatus und Browser-Benachrichtigungen</h2>
            <p>Bei aktiver Bestellansicht kann die Anwendung Statusänderungen über Supabase Realtime empfangen. Browser-Benachrichtigungen werden nur nach Ihrer Browserfreigabe angezeigt. Die Berechtigung können Sie jederzeit in den Einstellungen Ihres Browsers oder Geräts widerrufen. Echte Push-Zustellung bei geschlossener Anwendung ist nicht aktiviert.</p>
          </section>
          <section>
            <h2>7. Externe Inhalte und Links</h2>
            <p>Schriftarten, Bilder und Kartenlinks können von externen Diensten geladen werden. Dabei kann Ihre IP-Adresse an den jeweiligen Anbieter übertragen werden. Eingebundene externe Ressourcen und Anbieter sind vom Betreiber abschließend zu inventarisieren und hier konkret zu benennen. Links zu externen Websites unterliegen den Datenschutzbestimmungen der jeweiligen Anbieter.</p>
          </section>
          <section>
            <h2>8. Speicherdauer</h2>
            <p>Personenbezogene Daten werden gelöscht oder eingeschränkt, sobald der Verarbeitungszweck entfällt und keine gesetzlichen Aufbewahrungspflichten oder berechtigten Ansprüche entgegenstehen. Konkrete Fristen für Konten, Bestellungen, Supportanfragen und technische Protokolle sind vom Betreiber festzulegen: <strong>[Lösch- und Aufbewahrungsfristen eintragen]</strong>.</p>
          </section>
          <section>
            <h2>9. Ihre Rechte</h2>
            <p>Sie haben im gesetzlichen Umfang das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch. Erteilte Einwilligungen können Sie mit Wirkung für die Zukunft widerrufen. Außerdem können Sie sich bei einer Datenschutzaufsichtsbehörde beschweren, insbesondere bei der für Ihren gewöhnlichen Aufenthaltsort oder den Verantwortlichen zuständigen Behörde.</p>
          </section>
          <section>
            <h2>10. Pflicht zur Bereitstellung</h2>
            <p>Die für eine Bestellung als erforderlich gekennzeichneten Kontakt- und Lieferdaten werden benötigt, um die Bestellung anzunehmen und auszuführen. Ohne diese Daten kann eine Lieferung gegebenenfalls nicht angeboten werden; die Abholung kann hiervon abweichen.</p>
          </section>
          <section>
            <h2>11. Änderungen</h2>
            <p>Diese Erklärung ist auf den tatsächlichen Betrieb, eingesetzte Anbieter und Funktionen abzustimmen. Änderungen der Datenverarbeitung können eine Aktualisierung erforderlich machen.</p>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  )
}
