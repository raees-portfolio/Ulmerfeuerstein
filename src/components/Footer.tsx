import { Link, useLocation } from 'react-router-dom'
import { ArrowUp, ArrowUpRight, Clock, Flame, MapPin, Phone, ShoppingBag } from 'lucide-react'
import { useCart } from '../context/CartContext'

const mapsUrl = 'https://maps.google.com/?q=Karlstra%C3%9Fe+19%2C+89073+Ulm'

export default function Footer() {
  const { itemCount, total } = useCart()
  const location = useLocation()
  const showMobileCart = itemCount > 0
  const hour = new Date().getHours()
  const minute = new Date().getMinutes()
  const isOpen = hour > 11 || (hour === 11 && minute >= 0)
  const openNow = isOpen && hour < 22

  const scrollTop = () => window.scrollTo({ top: 0, behavior: 'smooth' })

  return (
    <>
      {showMobileCart && (location.pathname === '/checkout'
        ? <a href="#checkout-submit" className="mobile-cart-bar lg:hidden" aria-label={`Zur Bestellung, ${itemCount} Artikel, ${total.toFixed(2).replace('.', ',')} Euro`}>
          <span className="flex items-center gap-3"><ShoppingBag className="w-5 h-5" /><span>Zur Bestellung · {itemCount} Artikel</span></span>
          <strong>{total.toFixed(2).replace('.', ',')} €</strong>
        </a>
        : <Link to="/checkout" className="mobile-cart-bar lg:hidden" aria-label={`Zum Warenkorb, ${itemCount} Artikel, ${total.toFixed(2).replace('.', ',')} Euro`}>
        <span className="flex items-center gap-3"><ShoppingBag className="w-5 h-5" /><span>Zum Warenkorb · {itemCount} Artikel</span></span>
        <strong>{total.toFixed(2).replace('.', ',')} €</strong>
      </Link>)}
      <footer id="kontakt" className={`site-footer relative overflow-hidden bg-pizza-charcoal text-white ${showMobileCart ? 'site-footer-with-cart' : ''}`}>
        <div aria-hidden className="absolute -left-24 bottom-10 h-48 w-48 rounded-full border border-pizza-red/20" />
        <div aria-hidden className="absolute right-8 top-10 h-20 w-20 rotate-12 rounded-[35%] border-2 border-dashed border-white/10" />
        <div className="relative mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:py-16">
          <div className="grid grid-cols-1 gap-9 sm:grid-cols-2 xl:grid-cols-4">
            <div>
              <Link to="/" className="inline-flex items-center gap-3 mb-4">
                <span className="grid h-11 w-11 place-items-center rounded-full bg-pizza-red shadow-lg shadow-pizza-red/20"><Flame className="w-5 h-5" /></span>
                <span><strong className="block font-display text-lg">Ulmer Feuerstein</strong><span className="text-[10px] uppercase tracking-[0.25em] text-white/55">Pizzeria · Ulm</span></span>
              </Link>
              <p className="text-sm leading-6 text-white/65">Echte neapolitanische &amp; Steinofen-Pizza in Ulm.</p>
              <a href={mapsUrl} target="_blank" rel="noreferrer" className="footer-link mt-4"><MapPin className="w-4 h-4 shrink-0" />Karlstraße 19, 89073 Ulm<ArrowUpRight className="w-3.5 h-3.5" /></a>
            </div>
            <div>
              <h2 className="footer-heading">Öffnungszeiten &amp; Kontakt</h2>
              <p className="flex items-center gap-2 text-sm leading-6 text-white/65"><Clock className="h-4 w-4 text-pizza-red" />Täglich 11:00–22:00 Uhr</p>
              <p className={`mt-2 inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold ${openNow ? 'bg-pizza-green/15 text-green-300' : 'bg-white/10 text-white/60'}`}>
                <span className={`h-2 w-2 rounded-full ${openNow ? 'animate-pulse bg-green-400' : 'bg-gray-400'}`} />
                {openNow ? 'Jetzt geöffnet' : 'Derzeit geschlossen'}
              </p>
              <a href="tel:07311234567" className="footer-link mt-3"><Phone className="h-4 w-4" />0731 1234567</a>
            </div>
            <div>
              <h2 className="footer-heading">Schnelllinks</h2>
              <nav className="grid gap-2.5 text-sm">
                <Link className="footer-link" to="/menu">Speisekarte</Link>
                <Link className="footer-link" to="/#ueber-uns">Über uns</Link>
                <Link className="footer-link" to="/konto">Konto, Bestellungen &amp; Profil</Link>
                <Link className="footer-link" to="/checkout">Warenkorb</Link>
              </nav>
            </div>
            <div>
              <h2 className="footer-heading">Rechtliches</h2>
              <nav className="grid gap-2.5 text-sm">
                <Link className="footer-link" to="/impressum">Impressum</Link>
                <Link className="footer-link" to="/datenschutz">Datenschutz</Link>
              </nav>
            </div>
          </div>
          <div className="mt-10 flex flex-col gap-4 border-t border-white/10 pt-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-white/45">© {new Date().getFullYear()} Pizzeria Ulmer Feuerstein · Alle Rechte vorbehalten</p>
            <button type="button" onClick={scrollTop} className="group inline-flex items-center justify-center gap-2 self-start rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-white/70 transition hover:border-pizza-red hover:text-pizza-red sm:self-auto" aria-label="Nach oben">
              Nach oben <ArrowUp className="h-4 w-4 transition-transform group-hover:-translate-y-1" />
            </button>
          </div>
        </div>
      </footer>
    </>
  )
}
