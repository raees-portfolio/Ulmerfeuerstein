import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ShoppingBag, Flame, UserRound, Search, Menu as MenuIcon, X, Clock, Phone, MapPin, ArrowRight } from 'lucide-react'
import { useCart } from '../context/CartContext'
import { useState, useEffect } from 'react'

export default function Header() {
  const { itemCount } = useCart()
  const location = useLocation()
  const navigate = useNavigate()
  const [scrolled, setScrolled] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [search, setSearch] = useState('')

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 20)
    handler()
    window.addEventListener('scroll', handler)
    return () => window.removeEventListener('scroll', handler)
  }, [])

  useEffect(() => {
    setMobileOpen(false)
    setSearchOpen(false)
  }, [location.pathname, location.hash])

  useEffect(() => {
    document.body.style.overflow = mobileOpen || searchOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [mobileOpen, searchOpen])

  const isHome = location.pathname === '/'
  const lightText = isHome && !scrolled
  const textClass = lightText || scrolled ? 'text-white' : 'text-pizza-charcoal'

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault()
    const query = search.trim()
    setSearchOpen(false)
    navigate(query ? `/menu?search=${encodeURIComponent(query)}` : '/menu')
  }

  const navItems = [
    { label: 'Menü', to: '/menu', active: location.pathname === '/menu' },
    { label: 'Über uns', to: '/#ueber-uns', active: isHome && location.hash === '#ueber-uns' },
    { label: 'Kontakt', to: '/#kontakt', active: isHome && location.hash === '#kontakt' },
  ]

  return (
    <>
      <header className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${scrolled ? 'bg-pizza-charcoal/95 py-2.5 shadow-[0_10px_35px_rgba(0,0,0,.18)] backdrop-blur-xl' : 'bg-transparent py-4 sm:py-5'}`}>
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="group flex min-w-0 items-center gap-2.5" aria-label="Zur Startseite">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-pizza-red shadow-lg shadow-pizza-red/20 transition-transform duration-300 group-hover:-rotate-6 sm:h-11 sm:w-11">
              <Flame className="h-5 w-5 text-white sm:h-6 sm:w-6" />
            </span>
            <span className="min-w-0">
              <span className={`block truncate font-display text-[13px] font-bold leading-none sm:text-xl ${textClass}`}>Ulmer Feuerstein</span>
              <span className="mt-1 block text-[9px] font-bold uppercase tracking-[0.28em] text-pizza-red sm:text-[10px]">Pizzeria</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-7 lg:flex" aria-label="Hauptnavigation">
            {navItems.map(item => (
              <Link
                key={item.label}
                to={item.to}
                className={`relative py-2 text-sm font-semibold transition-colors ${textClass} ${item.active ? 'text-pizza-red' : 'hover:text-pizza-red'} after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:origin-left after:rounded-full after:bg-pizza-red after:transition-transform after:duration-300 ${item.active ? 'after:scale-x-100' : 'after:scale-x-0 hover:after:scale-x-100'}`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-1 sm:gap-2">
            <button type="button" onClick={() => setSearchOpen(true)} className="grid h-10 w-10 place-items-center rounded-full bg-pizza-red text-white shadow-md shadow-pizza-red/20 transition-all duration-200 hover:-translate-y-0.5 hover:bg-pizza-red-dark" aria-label="Speisekarte durchsuchen">
              <Search className="h-4 w-4" />
            </button>
            <Link to="/konto" className={`hidden h-10 w-10 place-items-center rounded-full border transition-all sm:grid ${lightText ? 'border-white/25 text-white hover:bg-white hover:text-pizza-charcoal' : 'border-pizza-cream-dark text-pizza-charcoal hover:border-pizza-red hover:text-pizza-red'}`} aria-label="Kundenkonto">
              <UserRound className="h-4 w-4" />
            </Link>
            <Link to="/checkout" className="relative grid h-10 w-10 place-items-center rounded-full border border-pizza-red/30 bg-white text-pizza-charcoal shadow-md transition-all active:scale-95 sm:h-11 sm:w-auto sm:px-4" aria-label={`Warenkorb mit ${itemCount} Artikeln`}>
              <ShoppingBag className="h-4 w-4 sm:h-5 sm:w-5" />
              <span className="hidden text-sm font-bold sm:ml-2 sm:inline">Warenkorb</span>
              {itemCount > 0 && <span key={itemCount} className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-pizza-green px-1 text-[10px] font-bold text-white shadow animate-bounce-in">{itemCount}</span>}
            </Link>
            <button type="button" onClick={() => setMobileOpen(!mobileOpen)} className={`grid h-10 w-10 place-items-center rounded-full border lg:hidden ${lightText ? 'border-white/25 text-white' : 'border-pizza-cream-dark text-pizza-charcoal'}`} aria-expanded={mobileOpen} aria-label={mobileOpen ? 'Menü schließen' : 'Menü öffnen'}>
              {mobileOpen ? <X className="h-5 w-5" /> : <MenuIcon className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </header>

      <div className={`fixed inset-0 z-40 bg-pizza-charcoal text-white transition-all duration-500 lg:hidden ${mobileOpen ? 'pointer-events-auto translate-y-0 opacity-100' : 'pointer-events-none -translate-y-full opacity-0'}`} aria-hidden={!mobileOpen}>
        <div aria-hidden className="absolute inset-0 overflow-hidden">
          <div className="absolute -left-20 top-28 h-40 w-40 rounded-full border border-pizza-red/20" />
          <div className="absolute -right-16 bottom-24 h-32 w-32 rotate-12 rounded-[40%] border-2 border-dashed border-white/10" />
        </div>
        <div className="relative flex h-full flex-col px-5 pb-6 pt-24">
          <nav className="mt-8 flex flex-col" aria-label="Mobiles Menü">
            {[
              { label: 'Menü', to: '/menu' },
              { label: 'Über uns', to: '/#ueber-uns' },
              { label: 'Kontakt', to: '/#kontakt' },
              { label: 'Kundenkonto', to: '/konto' },
            ].map((item, index) => (
              <Link key={item.label} to={item.to} className="mobile-nav-link border-b border-white/10 py-4 font-display text-[clamp(2rem,10vw,3.5rem)] font-bold leading-none text-white transition-colors hover:text-pizza-red" style={{ transitionDelay: mobileOpen ? `${120 + index * 70}ms` : '0ms' }}>
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="mt-auto">
            <div className="mb-5 grid grid-cols-1 gap-2 text-sm text-white/65">
              <span className="flex items-center gap-2"><Clock className="h-4 w-4 text-pizza-red" />Täglich 11:00–22:00 Uhr</span>
              <a href="tel:07311234567" className="flex items-center gap-2"><Phone className="h-4 w-4 text-pizza-red" />0731 1234567</a>
              <span className="flex items-center gap-2"><MapPin className="h-4 w-4 text-pizza-red" />Frauenstraße 42, 89073 Ulm</span>
            </div>
            <Link to="/menu" className="flex w-full items-center justify-center gap-2 rounded-xl bg-pizza-red px-5 py-4 font-bold text-white">
              Jetzt bestellen <ArrowRight className="h-5 w-5" />
            </Link>
          </div>
        </div>
      </div>

      {searchOpen && (
        <div className="fixed inset-0 z-[70] flex items-start justify-center bg-pizza-charcoal/80 px-4 pt-24 backdrop-blur-md" role="dialog" aria-modal="true" aria-label="Speisekarte durchsuchen">
          <form onSubmit={submitSearch} className="w-full max-w-xl animate-slide-up rounded-3xl bg-white p-4 shadow-2xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-xl font-bold">Was möchtest du essen?</h2>
              <button type="button" onClick={() => setSearchOpen(false)} className="grid h-9 w-9 place-items-center rounded-full bg-pizza-cream text-pizza-charcoal" aria-label="Suche schließen"><X className="h-4 w-4" /></button>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-pizza-red" />
              <input autoFocus value={search} onChange={event => setSearch(event.target.value)} placeholder="Pizza, Döner, Getränke..." className="input-field py-4 pl-12" />
            </div>
            <button type="submit" className="btn-primary mt-3 w-full">Suchen</button>
          </form>
        </div>
      )}
    </>
  )
}
