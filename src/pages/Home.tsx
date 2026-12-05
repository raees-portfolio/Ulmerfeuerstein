import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { MenuItem, Topping } from '../types'
import Header from '../components/Header'
import Footer from '../components/Footer'
import PizzaCard from '../components/PizzaCard'
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  MapPin,
  Phone,
  Pizza as PizzaIcon,
  Search,
  ShoppingBag,
  Truck,
  Wallet,
  X,
} from 'lucide-react'

/* ============================================================
   Einstellungen
   ============================================================ */

// Eigenes Pizza-Foto (am besten von oben fotografiert) als public/hero-pizza.jpg ablegen.
// Solange es fehlt, wird automatisch das Ersatzbild verwendet.
const HERO_IMAGE = '/hero-pizza.jpg'
const HERO_FALLBACK = 'https://images.pexels.com/photos/5953552/pexels-photo-5953552.jpeg?auto=compress&cs=tinysrgb&w=1400'
const ABOUT_IMAGE = 'https://images.pexels.com/photos/17626467/pexels-photo-17626467.jpeg?auto=compress&cs=tinysrgb&w=1200'

const OPEN_HOUR = 11
const CLOSE_HOUR = 22
const PHONE = '0731 1234567'
const ADDRESS = 'Frauenstraße 42, 89073 Ulm'

const HIGHLIGHTS = [
  'Steinofen-Pizzen seit 1998',
  'Lieferung innerhalb Ulms in 30 Min.',
  'Täglich 11:00 – 22:00 Uhr',
  'Original neapolitanisches Rezept',
  'Barzahlung bei Lieferung & Abholung',
]

/* ============================================================
   Hilfsfunktionen
   ============================================================ */

const isOpenNow = () => {
  const hour = new Date().getHours()
  return hour >= OPEN_HOUR && hour < CLOSE_HOUR
}

const categoryOf = (item: MenuItem) =>
  (item as unknown as { menu_categories?: { name?: string; slug?: string } | null }).menu_categories ?? null

const useInView = <T extends Element>(threshold = 0.15) => {
  const ref = useRef<T>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    if (!('IntersectionObserver' in window)) {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true)
        observer.disconnect()
      }
    }, { threshold, rootMargin: '0px 0px -40px 0px' })
    observer.observe(element)
    return () => observer.disconnect()
  }, [threshold])
  return { ref, visible }
}

function Reveal({ children, delay = 0, className = '' }: { children: ReactNode; delay?: number; className?: string }) {
  const { ref, visible } = useInView<HTMLDivElement>()
  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-all duration-700 ease-out motion-reduce:transition-none ${visible ? 'translate-y-0 opacity-100' : 'translate-y-8 opacity-0'} ${className}`}
    >
      {children}
    </div>
  )
}

function CountUp({ to, suffix = '' }: { to: number; suffix?: string }) {
  const { ref, visible } = useInView<HTMLSpanElement>(0.5)
  const [value, setValue] = useState(0)
  useEffect(() => {
    if (!visible) return
    const start = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / 1400)
      setValue(Math.round(to * (1 - Math.pow(1 - progress, 3))))
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [visible, to])
  return <span ref={ref}>{value}{suffix}</span>
}

function Kicker({ children, light = false }: { children: ReactNode; light?: boolean }) {
  return (
    <p className={`uf-sans mb-4 text-xs font-semibold uppercase tracking-[0.45em] sm:text-sm ${light ? 'text-white/80' : 'text-pizza-charcoal/60'}`}>
      {children}
    </p>
  )
}

/* ============================================================
   Deko-Elemente (wie in der Vorlage)
   ============================================================ */

const scallopPoints = (() => {
  const points: string[] = []
  const spikes = 28
  for (let index = 0; index < spikes * 2; index += 1) {
    const radius = index % 2 === 0 ? 50 : 45.5
    const angle = (Math.PI * index) / spikes
    points.push(`${50 + radius * Math.cos(angle)},${50 + radius * Math.sin(angle)}`)
  }
  return points.join(' ')
})()

function TomatoSlice({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <circle cx="50" cy="50" r="46" fill="#c8231b" />
      <circle cx="50" cy="50" r="38" fill="#e2392d" />
      {[0, 72, 144, 216, 288].map(deg => (
        <g key={deg} transform={`rotate(${deg} 50 50)`}>
          <path d="M50 50 L50 18" stroke="#c8231b" strokeWidth="5" strokeLinecap="round" />
          <ellipse cx="57" cy="30" rx="6" ry="9" fill="#f4a39a" />
          <circle cx="57" cy="28" r="2" fill="#fff3c4" />
        </g>
      ))}
      <circle cx="50" cy="50" r="8" fill="#c8231b" />
    </svg>
  )
}

function CherryTomato({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <radialGradient id="uf-tomato" cx="35%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#ff6b5b" />
          <stop offset="60%" stopColor="#d9261c" />
          <stop offset="100%" stopColor="#8f130d" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="55" r="40" fill="url(#uf-tomato)" />
      <ellipse cx="36" cy="40" rx="9" ry="5" fill="#fff" opacity="0.45" transform="rotate(-30 36 40)" />
      <path d="M50 20 l-14 -6 l9 12 l-16 4 l17 3 l-4 13 l8 -11 l8 11 l-4 -13 l17 -3 l-16 -4 l9 -12 z" fill="#2f8a2f" />
    </svg>
  )
}

function BasilLeaf({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <path d="M10 90 C 10 40, 50 8, 92 10 C 90 52, 58 90, 10 90 Z" fill="#3c9a3a" />
      <path d="M10 90 C 40 60, 62 38, 92 10" stroke="#2a7428" strokeWidth="3" fill="none" />
    </svg>
  )
}

function PepperRing({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <path d="M20 70 C 10 40, 40 18, 55 30 C 70 14, 95 40, 82 66 C 74 84, 30 88, 20 70 Z" fill="none" stroke="#2f9e35" strokeWidth="11" strokeLinejoin="round" />
    </svg>
  )
}

function Kernel({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 50" className={className} aria-hidden>
      <path d="M20 2 C 34 6, 38 30, 30 44 C 24 50, 16 50, 10 44 C 2 30, 6 6, 20 2 Z" fill="#f2b632" />
      <path d="M15 14 C 13 22, 13 30, 15 38" stroke="#ffd978" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  )
}

function Doodles() {
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <g fill="none" stroke="rgba(255,255,255,0.13)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {/* Olivenzweig */}
        <path d="M470 800 C 520 720, 560 660, 640 610" />
        {[[500, 745, -40], [530, 700, 30], [560, 680, -35], [590, 640, 25], [615, 625, -30]].map(([x, y, r], i) => (
          <ellipse key={i} cx={x} cy={y} rx="34" ry="11" transform={`rotate(${r} ${x} ${y})`} />
        ))}
        {[[540, 735], [575, 700], [610, 660]].map(([x, y], i) => (
          <ellipse key={`o${i}`} cx={x + 16} cy={y + 18} rx="12" ry="16" />
        ))}
        {/* Pizzastück */}
        <path d="M20 450 L120 420 L95 530 Z" />
        <path d="M20 450 C 50 430, 90 420, 120 420" strokeWidth="6" />
        <circle cx="70" cy="460" r="9" /><circle cx="95" cy="490" r="7" /><circle cx="60" cy="495" r="6" />
        {/* Pilz */}
        <path d="M380 790 C 380 740, 470 720, 500 770 C 480 775, 400 780, 380 790 Z" />
        <path d="M420 778 L415 800 M460 774 L465 800" />
        {/* Basilikumblatt */}
        <path d="M10 330 C 40 290, 90 280, 120 300 C 90 330, 40 345, 10 330 Z" />
        <path d="M10 330 C 50 315, 85 305, 120 300" />
        {/* Garnele */}
        <path d="M560 95 C 600 70, 650 90, 650 125 C 650 150, 620 160, 600 145 C 590 135, 600 120, 612 125" />
        <path d="M575 100 L570 120 M595 92 L592 115 M615 92 L618 112" />
      </g>
    </svg>
  )
}

/* ============================================================
   Seite
   ============================================================ */

export default function Home() {
  const [items, setItems] = useState<MenuItem[]>([])
  const [toppings, setToppings] = useState<Topping[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [loadError, setLoadError] = useState('')
  const [category, setCategory] = useState('alle')
  const [openNow, setOpenNow] = useState(isOpenNow)
  const [heroSrc, setHeroSrc] = useState(HERO_IMAGE)
  const menuTrackRef = useRef<HTMLDivElement>(null)

  const loadData = useCallback(async () => {
    const [itemRes, toppingRes] = await Promise.all([
      supabase.from('menu_items')
        .select('*, menu_categories!inner(name, slug), menu_item_variants!inner(*)')
        .eq('is_active', true)
        .eq('menu_categories.is_active', true)
        .eq('menu_item_variants.is_active', true)
        .order('sort_order'),
      supabase.from('toppings').select('*').eq('is_active', true).order('sort_order'),
    ])
    if (itemRes.error || toppingRes.error) {
      setLoadError('Die Speisekarte kann gerade nicht geladen werden. Bitte versuche es später erneut.')
    } else {
      setLoadError('')
      setItems((itemRes.data as MenuItem[]).map(item => ({
        ...item,
        menu_item_variants: [...(item.menu_item_variants || [])]
          .filter(variant => variant.is_active)
          .sort((a, b) => a.sort_order - b.sort_order),
      })))
      setToppings(toppingRes.data as Topping[])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    void loadData()
    const channel = supabase.channel(`home-menu-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'menu_categories' }, () => { void loadData() })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'menu_items' }, () => { void loadData() })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'menu_item_variants' }, () => { void loadData() })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'toppings' }, () => { void loadData() })
      .subscribe()
    return () => { void supabase.removeChannel(channel) }
  }, [loadData])

  useEffect(() => {
    const timer = window.setInterval(() => setOpenNow(isOpenNow()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const categories = useMemo(() => {
    const map = new Map<string, string>()
    items.forEach(item => {
      const cat = categoryOf(item)
      if (cat?.slug && cat.name) map.set(cat.slug, cat.name)
    })
    return [...map.entries()].map(([slug, name]) => ({ slug, name }))
  }, [items])

  const filteredItems = items.filter(item =>
    (category === 'alle' || categoryOf(item)?.slug === category) &&
    `${item.name} ${item.description} ${item.ingredients}`.toLocaleLowerCase('de-DE')
      .includes(search.trim().toLocaleLowerCase('de-DE'))
  )

  const scrollMenuTrack = (direction: -1 | 1) => {
    menuTrackRef.current?.scrollBy({
      left: direction * Math.min(window.innerWidth * 0.82, 360),
      behavior: 'smooth',
    })
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-pizza-cream">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Open+Sans:wght@300;400;600;700&family=Playfair+Display:ital,wght@0,600;0,700;0,800;1,600&display=swap');
        .uf-serif { font-family: 'Playfair Display', Georgia, serif; }
        .uf-sans { font-family: 'Open Sans', system-ui, sans-serif; }
        @keyframes uf-float { 0%,100% { transform: translateY(0) rotate(var(--r,0deg)); } 50% { transform: translateY(-14px) rotate(calc(var(--r,0deg) + 8deg)); } }
        @keyframes uf-spin { to { transform: rotate(360deg); } }
        @keyframes uf-marquee { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        @keyframes uf-rise { from { opacity: 0; transform: translateY(28px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes uf-pop { 0% { opacity: 0; transform: scale(.6) rotate(-20deg); } 70% { transform: scale(1.06) rotate(4deg); } 100% { opacity: 1; transform: scale(1) rotate(0); } }
        @keyframes uf-plate { from { opacity: 0; transform: translateX(60px) rotate(-12deg) scale(.94); } to { opacity: 1; transform: translateX(0) rotate(0) scale(1); } }
        .uf-float { animation: uf-float 6s ease-in-out infinite; }
        .uf-spin { animation: uf-spin 28s linear infinite; }
        .uf-marquee { animation: uf-marquee 34s linear infinite; }
        .uf-rise { opacity: 0; animation: uf-rise .9s cubic-bezier(.2,.7,.2,1) forwards; }
        .uf-pop { opacity: 0; animation: uf-pop .8s cubic-bezier(.2,.7,.2,1) forwards; }
        .uf-plate { opacity: 0; animation: uf-plate 1.2s cubic-bezier(.2,.7,.2,1) forwards; }
        @media (prefers-reduced-motion: reduce) {
          .uf-float, .uf-spin, .uf-marquee { animation: none; }
          .uf-rise, .uf-pop, .uf-plate { animation: none; opacity: 1; }
        }
      `}</style>

      <Header />

      {/* ======================= HERO ======================= */}
      <section className="relative isolate overflow-hidden bg-[#232323] text-white">
        <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_20%_30%,rgba(255,255,255,0.05),transparent_45%),radial-gradient(circle_at_70%_80%,rgba(200,35,27,0.12),transparent_50%)]" />
        <Doodles />

        {/* schwebende Zutaten */}
        <Kernel className="uf-float absolute left-[8%] top-[24%] h-5 w-5 [--r:20deg]" />
        <Kernel className="uf-float absolute left-[38%] top-[22%] h-5 w-5 [--r:-30deg] [animation-delay:1.2s]" />
        <Kernel className="uf-float absolute left-[46%] top-[62%] hidden h-5 w-5 [--r:40deg] [animation-delay:.6s] lg:block" />
        <BasilLeaf className="uf-float absolute -left-3 top-[70%] h-12 w-12 [--r:-20deg] [animation-delay:2s]" />
        <BasilLeaf className="uf-float absolute left-[44%] top-[78%] hidden h-10 w-10 [--r:60deg] [animation-delay:1s] lg:block" />
        <PepperRing className="uf-float absolute left-[28%] top-[86%] hidden h-14 w-14 [--r:10deg] [animation-delay:.3s] md:block" />
        <PepperRing className="uf-float absolute right-[30%] top-[10%] hidden h-12 w-12 [--r:120deg] [animation-delay:1.6s] lg:block" />

        <div className="relative mx-auto grid min-h-[100svh] max-w-7xl items-center gap-10 px-4 pb-24 pt-28 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:gap-6 lg:pb-16 lg:pt-24">
          {/* Text */}
          <div className="relative z-10 text-center lg:text-left">
            <div className="uf-rise mb-6 inline-flex items-center gap-2 rounded-full bg-white/5 px-4 py-1.5 text-xs font-semibold ring-1 ring-white/10 backdrop-blur sm:text-sm" style={{ animationDelay: '50ms' }}>
              <span className="relative flex h-2 w-2">
                {openNow && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />}
                <span className={`relative inline-flex h-2 w-2 rounded-full ${openNow ? 'bg-green-400' : 'bg-gray-400'}`} />
              </span>
              <span className="uf-sans">{openNow ? 'Jetzt geöffnet' : 'Gerade geschlossen'} · 11–22 Uhr</span>
            </div>

            <div className="uf-rise" style={{ animationDelay: '150ms' }}>
              <Kicker light>Italienische Küche</Kicker>
            </div>

            <h1 className="uf-serif uf-rise text-[2.25rem] font-bold uppercase leading-[0.95] tracking-tight text-pizza-red min-[380px]:text-[3.4rem] sm:text-7xl xl:text-[6.2rem]" style={{ animationDelay: '280ms' }}>
              Ulmer<br />Feuerstein
            </h1>

            <p className="uf-sans uf-rise mx-auto mt-7 max-w-md text-base leading-relaxed text-white/85 sm:text-lg lg:mx-0" style={{ animationDelay: '420ms' }}>
              Authentische italienische Pizzen aus dem Holzsteinofen – nach original neapolitanischem Rezept,
              frisch zubereitet und heiß geliefert.
            </p>

            <div className="uf-rise mt-9 flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start" style={{ animationDelay: '560ms' }}>
              <a href="#menu" className="uf-sans group inline-flex w-full items-center justify-center gap-2 rounded-xl bg-pizza-red px-8 py-4 text-base font-bold text-white shadow-xl shadow-pizza-red/30 transition-all duration-300 hover:-translate-y-0.5 hover:bg-pizza-red-dark hover:shadow-2xl active:scale-95 sm:w-auto">
                Jetzt bestellen
                <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
              </a>
              <a href="#ueber-uns" className="uf-sans inline-flex w-full items-center justify-center gap-2 rounded-xl px-6 py-4 text-base font-semibold text-white/85 ring-1 ring-white/20 transition-all duration-300 hover:bg-white/5 hover:text-white sm:w-auto">
                Unsere Geschichte
              </a>
            </div>

            <ul className="uf-rise mt-12 flex items-center justify-center gap-3 lg:justify-start" style={{ animationDelay: '700ms' }}>
              {[
                { icon: Phone, label: PHONE, href: `tel:${PHONE.replace(/\s/g, '')}` },
                { icon: MapPin, label: ADDRESS, href: `https://maps.google.com/?q=${encodeURIComponent(ADDRESS)}` },
                { icon: Clock, label: 'Täglich 11:00 – 22:00 Uhr', href: '#kontakt' },
              ].map(({ icon: Icon, label, href }) => (
                <li key={label}>
                  <a href={href} title={label} aria-label={label} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" className="grid h-9 w-9 place-items-center rounded-full bg-pizza-red text-white transition-all duration-300 hover:-translate-y-0.5 hover:scale-110 hover:shadow-lg hover:shadow-pizza-red/40">
                    <Icon className="h-4 w-4" />
                  </a>
                </li>
              ))}
              <li className="uf-sans hidden pl-2 text-sm text-white/60 sm:block">{ADDRESS}</li>
            </ul>
          </div>

          {/* Bild mit Pinselkreis */}
          <div className="relative mx-auto w-full max-w-[22rem] sm:max-w-md lg:max-w-none lg:translate-x-[12%]">
            <div className="uf-plate relative aspect-square" style={{ animationDelay: '200ms' }}>
              <svg viewBox="0 0 200 200" className="absolute inset-[-7%] h-[114%] w-[114%]" aria-hidden>
                <defs>
                  <filter id="uf-brush" x="-20%" y="-20%" width="140%" height="140%">
                    <feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="3" seed="7" />
                    <feDisplacementMap in="SourceGraphic" scale="14" />
                  </filter>
                </defs>
                <circle cx="100" cy="100" r="92" fill="#e8e5e0" filter="url(#uf-brush)" />
                <circle cx="100" cy="100" r="97" fill="none" stroke="#e8e5e0" strokeWidth="3" strokeDasharray="2 9 18 6" opacity="0.6" filter="url(#uf-brush)" />
              </svg>
              <div className="absolute inset-[6%] overflow-hidden rounded-full shadow-[0_30px_80px_-20px_rgba(0,0,0,0.7)] ring-8 ring-black/5">
                <img
                  src={heroSrc}
                  onError={() => setHeroSrc(HERO_FALLBACK)}
                  alt="Frische Steinofen-Pizza"
                  className="h-full w-full scale-105 object-cover transition-transform duration-[2s] hover:scale-110"
                />
              </div>

              {/* Badge */}
              <div className="uf-pop absolute -left-[6%] top-[30%] h-28 w-28 sm:h-36 sm:w-36" style={{ animationDelay: '900ms' }}>
                <svg viewBox="0 0 100 100" className="uf-spin absolute inset-0 h-full w-full drop-shadow-xl" aria-hidden>
                  <polygon points={scallopPoints} fill="#d6281e" />
                </svg>
                <div className="absolute inset-[13%] grid place-items-center rounded-full border-2 border-white/90 text-center text-white">
                  <div>
                    <p className="uf-sans text-2xl font-bold leading-none sm:text-3xl">100%</p>
                    <p className="uf-sans mt-1 text-[10px] font-semibold uppercase tracking-widest sm:text-xs">Steinofen</p>
                  </div>
                </div>
              </div>

              {/* Tomaten */}
              <TomatoSlice className="uf-float absolute -top-[6%] left-[14%] h-16 w-16 drop-shadow-2xl [--r:15deg] sm:h-20 sm:w-20" />
              <CherryTomato className="uf-float absolute left-[24%] top-[6%] h-14 w-14 drop-shadow-2xl [--r:-10deg] [animation-delay:1.4s] sm:h-16 sm:w-16" />
              <BasilLeaf className="uf-float absolute -bottom-[2%] left-[10%] h-12 w-12 drop-shadow-xl [--r:-40deg] [animation-delay:.8s]" />
            </div>
          </div>
        </div>
      </section>

      {/* ======================= LAUFBAND ======================= */}
      <div className="overflow-hidden bg-pizza-red py-4 text-white">
        <div className="uf-marquee flex w-max gap-12 whitespace-nowrap">
          {[...HIGHLIGHTS, ...HIGHLIGHTS].map((text, index) => (
            <span key={index} className="uf-serif flex items-center gap-12 text-lg italic sm:text-xl">
              {text}
              <Flame className="h-4 w-4 text-white/70" />
            </span>
          ))}
        </div>
      </div>

      {/* ======================= VORTEILE ======================= */}
      <section id="vorteile" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16 sm:px-6 sm:py-20">
        <div className="grid gap-4 sm:grid-cols-3 sm:gap-6">
          {[
            { icon: Truck, title: 'Lieferung', text: 'innerhalb Ulms 30 Min.' },
            { icon: Clock, title: 'Täglich geöffnet', text: '11:00 – 22:00 Uhr' },
            { icon: PizzaIcon, title: 'Steinofen', text: 'echte Holzofen-Qualität' },
          ].map(({ icon: Icon, title, text }, index) => (
            <Reveal key={title} delay={index * 120}>
              <div className="group flex h-full items-center gap-4 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl">
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-pizza-red/10 text-pizza-red transition-all duration-300 group-hover:rotate-6 group-hover:bg-pizza-red group-hover:text-white">
                  <Icon className="h-7 w-7" />
                </span>
                <div>
                  <p className="uf-serif text-xl font-bold text-pizza-charcoal">{title}</p>
                  <p className="uf-sans text-sm text-gray-500">{text}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ======================= SPEISEKARTE ======================= */}
      <section id="menu" className="scroll-mt-20 pb-20 sm:pb-28">
        <Reveal className="mx-auto mb-10 max-w-2xl px-4 text-center">
          <Kicker>Frisch aus dem Ofen</Kicker>
          <h2 className="uf-serif text-4xl font-bold uppercase text-pizza-red sm:text-6xl">Speisekarte</h2>
          <p className="uf-sans mt-4 text-lg text-gray-500">Wähle deine Lieblingspizza – in zwei Größen erhältlich</p>
        </Reveal>

        <div className="sticky top-16 z-30 border-y border-pizza-cream-dark/60 bg-pizza-cream/85 backdrop-blur-lg sm:top-20">
          <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 md:flex-row md:items-center md:justify-between">
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:px-0 md:pb-0 [&::-webkit-scrollbar]:hidden">
              {[{ slug: 'alle', name: 'Alle' }, ...categories].map(entry => {
                const selected = category === entry.slug
                return (
                  <button
                    key={entry.slug}
                    type="button"
                    onClick={() => setCategory(entry.slug)}
                    aria-pressed={selected}
                    className={`uf-sans shrink-0 rounded-full px-5 py-2 text-sm font-semibold transition-all duration-300 ${
                      selected
                        ? 'bg-pizza-red text-white shadow-md shadow-pizza-red/25'
                        : 'bg-white text-gray-600 ring-1 ring-pizza-cream-dark hover:text-pizza-red hover:ring-pizza-red/40'
                    }`}
                  >
                    {entry.name}
                  </button>
                )
              })}
            </div>
            <div className="relative w-full md:w-80">
              <input
                type="text"
                placeholder="Suchen"
                value={search}
                onChange={e => setSearch(e.target.value)}
                aria-label="Pizza suchen"
                className="uf-sans w-full rounded-full border-0 bg-pizza-red py-2.5 pl-5 pr-11 text-sm font-semibold text-white placeholder-white/80 shadow-md shadow-pizza-red/20 transition-all focus:outline-none focus:ring-4 focus:ring-pizza-red/25"
              />
              {search ? (
                <button type="button" onClick={() => setSearch('')} aria-label="Suche leeren" className="absolute right-3 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full bg-white/20 text-white transition hover:bg-white hover:text-pizza-red">
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : (
                <Search className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white" />
              )}
            </div>
          </div>
        </div>

        <div className="mx-auto mt-10 max-w-7xl px-4 sm:px-6">
          {loading ? (
            <div className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {Array.from({ length: 6 }, (_, index) => (
                <div key={index} className="mt-24 flex w-[82vw] max-w-[20rem] shrink-0 snap-start flex-col items-center rounded-[2rem] bg-white px-5 pb-6 ring-1 ring-black/5 sm:w-[18.5rem]">
                  <div className="-mt-24 mb-5 h-44 w-44 animate-pulse rounded-full bg-pizza-cream-dark/60 sm:h-48 sm:w-48" />
                  <div className="h-3 w-20 animate-pulse rounded-full bg-pizza-cream-dark/40" />
                  <div className="mt-3 h-6 w-2/3 animate-pulse rounded-full bg-pizza-cream-dark/60" />
                  <div className="mt-4 h-3 w-full animate-pulse rounded-full bg-pizza-cream-dark/40" />
                  <div className="mt-2 h-3 w-4/5 animate-pulse rounded-full bg-pizza-cream-dark/40" />
                  <div className="mt-6 h-11 w-full animate-pulse rounded-2xl bg-pizza-cream-dark/30" />
                </div>
              ))}
            </div>
          ) : loadError ? (
            <p role="alert" className="mx-auto max-w-2xl rounded-2xl border border-red-200 bg-red-50 p-5 text-center text-red-700">{loadError}</p>
          ) : (
            <>
              <p className="uf-sans mb-6 text-sm text-gray-500">
                {filteredItems.length} {filteredItems.length === 1 ? 'Gericht' : 'Gerichte'}
                {category !== 'alle' && <> in <span className="font-semibold text-pizza-charcoal">{categories.find(entry => entry.slug === category)?.name}</span></>}
              </p>
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs font-semibold text-gray-400">Wischen für mehr</p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => scrollMenuTrack(-1)} className="grid h-10 w-10 place-items-center rounded-full bg-white text-pizza-charcoal ring-1 ring-pizza-cream-dark transition hover:border-pizza-red hover:text-pizza-red" aria-label="Vorherige Gerichte">
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button type="button" onClick={() => scrollMenuTrack(1)} className="grid h-10 w-10 place-items-center rounded-full bg-pizza-red text-white shadow-md shadow-pizza-red/20 transition hover:bg-pizza-red-dark" aria-label="Weitere Gerichte">
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>
              </div>
              <div
                ref={menuTrackRef}
                className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-10 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {filteredItems.map((item, index) => (
                  <Reveal key={item.id} delay={(index % 4) * 70} className="flex w-[82vw] max-w-[20rem] shrink-0 snap-start flex-col sm:w-[18.5rem] [&>*]:flex-1">
                    <PizzaCard item={item} toppings={toppings} />
                  </Reveal>
                ))}
              </div>
            </>
          )}

          {!loading && !loadError && filteredItems.length === 0 && (
            <div className="mx-auto max-w-md rounded-3xl border-2 border-dashed border-pizza-cream-dark bg-white/60 px-6 py-12 text-center">
              <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-pizza-cream text-gray-400"><PizzaIcon className="h-7 w-7" /></div>
              <p className="uf-serif text-xl font-bold text-pizza-charcoal">{search ? `Keine Pizzen gefunden für „${search}".` : 'Keine Pizzen gefunden.'}</p>
              <button type="button" onClick={() => { setSearch(''); setCategory('alle') }} className="uf-sans mt-4 text-sm font-semibold text-pizza-red hover:underline">Filter zurücksetzen</button>
            </div>
          )}
        </div>
      </section>

      {/* ======================= SO GEHT'S ======================= */}
      <section id="ablauf" className="relative isolate overflow-hidden bg-[#232323] py-14 text-white sm:py-16">
        <Doodles />
        <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
          <Reveal className="mx-auto mb-14 max-w-2xl text-center">
            <Kicker light>So einfach geht's</Kicker>
            <h2 className="uf-serif text-4xl font-bold uppercase text-pizza-red sm:text-5xl">In drei Schritten<br />zur Pizza</h2>
          </Reveal>
          <div className="relative grid gap-12 md:grid-cols-3 md:gap-8">
            <div aria-hidden className="absolute left-[16%] right-[16%] top-12 hidden border-t-2 border-dashed border-white/15 md:block" />
            {[
              { icon: PizzaIcon, title: 'Pizza wählen', text: 'Stöbere durch die Speisekarte und stelle deine Lieblingspizza zusammen.' },
              { icon: Truck, title: 'Liefern oder abholen', text: 'Online bestellen und liefern lassen oder selbst abholen.' },
              { icon: Wallet, title: 'Bar bezahlen', text: 'Barzahlung bei Lieferung und Abholung – ganz unkompliziert.' },
            ].map(({ icon: Icon, title, text }, index) => (
              <Reveal key={title} delay={index * 150} className="relative text-center">
                <div className="relative mx-auto mb-6 h-24 w-24">
                  <svg viewBox="0 0 100 100" className="uf-spin absolute inset-0 h-full w-full" style={{ animationDuration: `${30 + index * 6}s` }} aria-hidden>
                    <polygon points={scallopPoints} fill="#d6281e" />
                  </svg>
                  <div className="absolute inset-[14%] grid place-items-center rounded-full border-2 border-white/90">
                    <Icon className="h-8 w-8" />
                  </div>
                  <span className="uf-serif absolute -right-1 -top-1 grid h-8 w-8 place-items-center rounded-full bg-white text-sm font-bold text-pizza-charcoal shadow-lg">{index + 1}</span>
                </div>
                <h3 className="uf-serif text-2xl font-bold">{title}</h3>
                <p className="uf-sans mx-auto mt-2 max-w-xs text-sm leading-relaxed text-white/60">{text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ======================= ÜBER UNS ======================= */}
      <section id="ueber-uns" className="scroll-mt-20 bg-white py-14 sm:py-16">
        <div className="mx-auto grid max-w-7xl items-center gap-16 px-4 sm:px-6 md:grid-cols-2 lg:gap-20">
          <Reveal className="relative mx-auto w-full max-w-md md:max-w-none">
            <div className="relative aspect-square">
              <svg viewBox="0 0 200 200" className="absolute inset-[-5%] h-[110%] w-[110%]" aria-hidden>
                <circle cx="100" cy="100" r="93" fill="#c8231b" opacity="0.1" filter="url(#uf-brush)" />
              </svg>
              <div className="absolute inset-[4%] overflow-hidden rounded-full shadow-2xl">
                <img src={ABOUT_IMAGE} alt="Pizzeria Innenraum" className="h-full w-full object-cover transition-transform duration-[1.5s] hover:scale-105" />
              </div>
              <div className="uf-float absolute bottom-[4%] right-[2%] h-28 w-28 sm:h-32 sm:w-32">
                <svg viewBox="0 0 100 100" className="uf-spin absolute inset-0 h-full w-full drop-shadow-xl" aria-hidden>
                  <polygon points={scallopPoints} fill="#d6281e" />
                </svg>
                <div className="absolute inset-[13%] grid place-items-center rounded-full border-2 border-white/90 text-center text-white">
                  <div>
                    <p className="uf-sans text-[10px] font-semibold uppercase tracking-widest">Seit</p>
                    <p className="uf-serif text-3xl font-bold leading-none">1998</p>
                  </div>
                </div>
              </div>
              <BasilLeaf className="uf-float absolute left-[2%] top-[6%] h-12 w-12 drop-shadow-lg [--r:-30deg]" />
            </div>
          </Reveal>

          <Reveal delay={150}>
            <Kicker>Unsere Geschichte</Kicker>
            <h2 className="uf-serif mb-6 text-4xl font-bold uppercase leading-tight text-pizza-red sm:text-5xl">Über uns</h2>
            <p className="uf-sans mb-4 text-lg leading-relaxed text-gray-600">
              Die Ulmer Feuerstein Pizzeria ist seit über 25 Jahren ein Begriff in Ulm. Was 1998 als
              kleiner Familienbetrieb begann, ist heute die erste Adresse für authentische italienische
              Pizza in der Region.
            </p>
            <p className="uf-sans mb-10 text-lg leading-relaxed text-gray-600">
              Unsere Pizzen werden nach original neapolitanischem Rezept zubereitet und im
              Holzsteinofen gebacken – für den unverwechselbaren Geschmack, den unsere Gäste lieben.
            </p>
            <div className="grid grid-cols-3 gap-3 sm:gap-4">
              {[
                { value: 25, suffix: '+', label: 'Jahre Erfahrung' },
                { value: 12, suffix: '', label: 'Pizza-Sorten' },
                { value: 100, suffix: '%', label: 'Steinofen' },
              ].map(stat => (
                <div key={stat.label} className="rounded-2xl bg-pizza-cream p-4 text-center ring-1 ring-pizza-cream-dark/60">
                  <p className="uf-serif text-3xl font-bold text-pizza-red sm:text-4xl"><CountUp to={stat.value} suffix={stat.suffix} /></p>
                  <p className="uf-sans mt-1 text-xs text-gray-500 sm:text-sm">{stat.label}</p>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* ======================= CALL TO ACTION ======================= */}
      <section className="px-4 py-14 sm:px-6 sm:py-16">
        <Reveal className="mx-auto max-w-6xl">
          <div className="relative isolate overflow-hidden rounded-[2rem] bg-pizza-red px-6 py-14 text-center text-white shadow-2xl shadow-pizza-red/30 sm:px-12 sm:py-16">
            <TomatoSlice className="uf-float absolute -left-6 -top-6 h-24 w-24 opacity-90 [--r:20deg]" />
            <BasilLeaf className="uf-float absolute -bottom-4 right-10 h-16 w-16 [--r:-30deg] [animation-delay:1s]" />
            <Kernel className="uf-float absolute right-[22%] top-8 h-5 w-5 [animation-delay:.5s]" />
            <div className="relative">
              <Kicker light>Hunger bekommen?</Kicker>
              <h2 className="uf-serif text-4xl font-bold uppercase sm:text-6xl">Jetzt bestellen</h2>
              <p className="uf-sans mx-auto mt-4 max-w-xl text-white/85 sm:text-lg">Frisch zubereitet, heiß geliefert – innerhalb Ulms in 30 Minuten bei dir.</p>
              <a href="#menu" className="uf-sans group mt-8 inline-flex items-center gap-2 rounded-xl bg-white px-8 py-4 text-lg font-bold text-pizza-red shadow-xl transition-all duration-300 hover:-translate-y-0.5 hover:shadow-2xl active:scale-95">
                <ShoppingBag className="h-5 w-5" />
                Zur Speisekarte
                <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
              </a>
            </div>
          </div>
        </Reveal>
      </section>

      <Footer />
    </div>
  )
}