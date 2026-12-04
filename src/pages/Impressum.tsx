import { Link } from 'react-router-dom'
import Header from '../components/Header'
import Footer from '../components/Footer'

export default function Impressum() {
  return (
    <div className="customer-page legal-page min-h-screen">
      <Header />
      <main className="max-w-4xl mx-auto px-5 sm:px-8 pt-28 pb-16">
        <Link to="/" className="legal-back">Zur Startseite</Link>
        <p className="legal-eyebrow mt-5">Rechtliches</p>
        <h1 className="legal-title">Impressum</h1>
        <p className="legal-lead">Angaben gemäß § 5 Digitale-Dienste-Gesetz (DDG).</p>
        <div className="legal-notice" role="note">
          Diese Vorlage ist noch nicht veröffentlichungsfertig. Die markierten Angaben müssen vom Betreiber vollständig ergänzt und rechtlich geprüft werden.
        </div>
        <div className="legal-content">
          <section>
            <h2>Diensteanbieter</h2>
            <p><strong>Pizzeria Ulmer Feuerstein</strong><br />Inhaber / vertretungsberechtigte Person: <strong>[Vollständigen Namen eintragen]</strong><br />Karlstraße 19<br />89073 Ulm<br />Deutschland</p>
          </section>
          <section>
            <h2>Kontakt</h2>
            <p>Telefon: <strong>[Telefonnummer eintragen]</strong><br />E-Mail: <strong>[geschäftliche E-Mail-Adresse eintragen]</strong></p>
          </section>
          <section>
            <h2>Register und Umsatzsteuer</h2>
            <p>Registereintrag: <strong>[Register, Registergericht und Registernummer eintragen oder Abschnitt entfernen, falls nicht einschlägig]</strong><br />Umsatzsteuer-Identifikationsnummer gemäß § 27a UStG: <strong>[USt-IdNr. eintragen oder Hinweis „nicht erteilt“ nach Prüfung]</strong></p>
          </section>
          <section>
            <h2>Aufsichtsbehörde</h2>
            <p><strong>[Zuständige Lebensmittelüberwachungs- und Aufsichtsbehörde mit Anschrift eintragen]</strong></p>
          </section>
          <section>
            <h2>Verbraucherstreitbeilegung</h2>
            <p>Der Betreiber ist <strong>[zur Teilnahme an einem Streitbeilegungsverfahren bereit / nicht bereit / nicht verpflichtet]</strong>. Zuständige Verbraucherschlichtungsstelle: <strong>[Name und Anschrift eintragen oder Angaben nach Prüfung entfernen]</strong>.</p>
          </section>
          <section>
            <h2>Inhaltlich Verantwortliche</h2>
            <p>Verantwortlich gemäß § 18 Abs. 2 Medienstaatsvertrag: <strong>[Name und ladungsfähige Anschrift eintragen, falls einschlägig]</strong>.</p>
          </section>
          <section>
            <h2>Haftung für Inhalte</h2>
            <p>Die Inhalte dieser Website werden mit Sorgfalt erstellt. Für Richtigkeit, Vollständigkeit und Aktualität kann keine Gewähr übernommen werden, soweit gesetzlich zulässig. Gesetzliche Verpflichtungen zur Entfernung oder Sperrung der Nutzung von Informationen bleiben unberührt.</p>
          </section>
          <section>
            <h2>Urheberrecht</h2>
            <p>Die durch den Betreiber erstellten Inhalte und Werke unterliegen dem deutschen Urheberrecht. Eine Nutzung außerhalb der gesetzlichen Grenzen bedarf der vorherigen Zustimmung der jeweiligen Rechteinhaber.</p>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  )
}
