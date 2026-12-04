import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Award,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Gift,
  History,
  LayoutDashboard,
  LogOut,
  Mail,
  MapPin,
  MessageSquare,
  Package,
  PackageCheck,
  Phone,
  Receipt,
  Save,
  ShoppingBag,
  Store,
  Truck,
  UserRound,
  XCircle,
  type LucideIcon,
} from 'lucide-react'
import Header from '../components/Header'
import AuthModal from '../components/AuthModal'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { LoyaltyCard, LoyaltyProgress, LoyaltyVoucher, MenuItem, Order, STATUS_COLORS, STATUS_FLOW, STATUS_LABELS, Topping } from '../types'
import AddressFields from '../components/AddressFields'
import { AddressErrors, DeliveryAddress, validateDeliveryAddress, validatePersonName, validatePhone } from '../lib/address'
import { checkDeliveryAddress, DeliveryValidationError } from '../lib/delivery'
import { showBrowserNotification } from '../lib/notifications'
import { useCart } from '../context/CartContext'
import Footer from '../components/Footer'
import { QRCodeSVG } from 'qrcode.react'

type TabId = 'uebersicht' | 'bestellungen' | 'historie' | 'treue' | 'daten'

const TABS: { id: TabId; label: string; short: string; icon: LucideIcon }[] = [
  { id: 'uebersicht', label: 'Übersicht', short: 'Start', icon: LayoutDashboard },
  { id: 'bestellungen', label: 'Aktuelle Bestellungen', short: 'Aktiv', icon: Package },
  { id: 'historie', label: 'Bestellhistorie', short: 'Historie', icon: History },
  { id: 'treue', label: 'Stempelkarte & Treue', short: 'Treue', icon: Award },
  { id: 'daten', label: 'Persönliche Daten', short: 'Daten', icon: UserRound },
]

const formatPrice = (value: number | string) => `${Number(value).toFixed(2).replace('.', ',')} €`

const getStampState = (progress: LoyaltyProgress) => {
  const program = progress.loyalty_programs!
  const stampCount = progress.current_stamps
  const currentCardStamps = stampCount % program.stamp_goal
  const completedCards = Math.floor(stampCount / program.stamp_goal)
  const stampsToShow = completedCards > 0 && currentCardStamps === 0 ? program.stamp_goal : currentCardStamps
  return { program, completedCards, stampsToShow }
}

export default function Account() {
  const { user, profile, loading: authLoading, updateProfile, signOut } = useAuth()
  const { addItem } = useCart()
  const [searchParams, setSearchParams] = useSearchParams()
  const [orders, setOrders] = useState<Order[]>([])
  const [ordersLoading, setOrdersLoading] = useState(true)
  const [orderError, setOrderError] = useState('')
  const [authOpen, setAuthOpen] = useState(false)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [phone, setPhone] = useState('')
  const [deliveryInstructions, setDeliveryInstructions] = useState('')
  const [address, setAddress] = useState<DeliveryAddress>({ street: '', house_number: '', postal_code: '', city: '' })
  const [fieldErrors, setFieldErrors] = useState<AddressErrors>({})
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileMessage, setProfileMessage] = useState('')
  const [reorderMessage, setReorderMessage] = useState('')
  const [loyaltyProgress, setLoyaltyProgress] = useState<LoyaltyProgress[]>([])
  const [loyaltyCard, setLoyaltyCard] = useState<LoyaltyCard | null>(null)
  const [loyaltyVouchers, setLoyaltyVouchers] = useState<LoyaltyVoucher[]>([])

  const tabParam = searchParams.get('tab')
  const tab: TabId = TABS.some(entry => entry.id === tabParam) ? (tabParam as TabId) : 'uebersicht'
  const goTo = (id: TabId) => {
    setSearchParams(id === 'uebersicht' ? {} : { tab: id })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  useEffect(() => {
    if (!profile) return
    setFirstName(profile.first_name || profile.full_name?.split(/\s+/)[0] || '')
    setLastName(profile.last_name || profile.full_name?.split(/\s+/).slice(1).join(' ') || '')
    setPhone(profile.phone || '')
    setDeliveryInstructions(profile.delivery_instructions || '')
    setAddress({ street: profile.street || '', house_number: profile.house_number || '', postal_code: profile.postal_code || '', city: profile.city || '' })
  }, [profile])

  useEffect(() => {
    if (!user) {
      setOrders([])
      setOrdersLoading(false)
      return
    }

    let active = true
    const loadOrders = async () => {
      const [ordersResult, progressResult, cardResult, vouchersResult] = await Promise.all([
        supabase.from('orders')
          .select('*, order_items(*)')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false }),
        supabase.from('loyalty_progress')
          .select('*, loyalty_programs(*)')
          .eq('user_id', user.id),
        supabase.rpc('ensure_loyalty_card'),
        supabase.from('loyalty_vouchers')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false }),
      ])
      const { data, error } = ordersResult
      if (!active) return
      if (error) setOrderError('Bestellungen konnten nicht geladen werden.')
      else {
        setOrderError('')
        setOrders((data || []) as Order[])
      }
      setLoyaltyProgress(progressResult.error ? [] : (progressResult.data || []) as LoyaltyProgress[])
      setLoyaltyCard(cardResult.error ? null : (cardResult.data as LoyaltyCard | null))
      setLoyaltyVouchers(vouchersResult.error ? [] : (vouchersResult.data || []) as LoyaltyVoucher[])
      setOrdersLoading(false)
    }
    void loadOrders()
    const channel = supabase.channel(`customer-orders-${user.id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders', filter: `user_id=eq.${user.id}` }, payload => {
        const previous = payload.old as Partial<Order>
        const updated = payload.new as Order
        if (previous.status !== 'abgeschlossen' && updated.status === 'abgeschlossen') {
          void showBrowserNotification('🎉 Bestellung abgeschlossen!', 'Guten Appetit!', `order-completed-${updated.id}`)
        }
        void loadOrders()
      })
      .subscribe()
    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [user?.id])

  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault()
    setProfileMessage('')
    const addressProvided = Object.values(address).some(value => value.trim())
    const errors: AddressErrors = {
      first_name: validatePersonName(firstName),
      last_name: validatePersonName(lastName),
      phone: validatePhone(phone),
      ...(addressProvided ? validateDeliveryAddress(address) : {}),
    }
    setFieldErrors(errors)
    if (Object.values(errors).some(Boolean)) return
    setSavingProfile(true)
    try {
      let deliveryCheckId: string | null = null
      if (addressProvided) deliveryCheckId = await checkDeliveryAddress(address)
      const { error } = await updateProfile({ first_name: firstName.trim(), last_name: lastName.trim(), phone: phone.trim(), ...address, delivery_instructions: deliveryInstructions.trim() }, deliveryCheckId)
      setProfileMessage(error ? 'Daten konnten nicht gespeichert werden.' : 'Kontaktdaten gespeichert.')
      if (error) setFieldErrors(current => ({ ...current, street: 'Die Adresse konnte nicht bestätigt werden.' }))
    } catch (validationError) {
      if (validationError instanceof DeliveryValidationError) {
        setFieldErrors(current => ({ ...current, ...validationError.fieldErrors }))
        setProfileMessage(validationError.message)
      } else setProfileMessage('Die Adresse konnte nicht sicher geprüft werden.')
    } finally {
      setSavingProfile(false)
    }
  }

  const reorder = async (order: Order) => {
    setReorderMessage('')
    const lineItems = order.order_items || []
    if (!lineItems.length || lineItems.some(item => !item.menu_item_id || !item.variant_id || item.toppings.some(topping => !topping.id))) {
      setReorderMessage(`Bestellung #${order.order_number} enthält ältere Positionen, die nicht mehr eindeutig zugeordnet werden können.`)
      return
    }
    const itemIds = [...new Set(lineItems.map(item => item.menu_item_id as string))]
    const toppingIds = [...new Set(lineItems.flatMap(item => item.toppings.map(topping => topping.id as string)))]
    const [itemResult, toppingResult] = await Promise.all([
      supabase.from('menu_items').select('*, menu_categories(name, slug), menu_item_variants(*)').in('id', itemIds).eq('is_active', true),
      toppingIds.length ? supabase.from('toppings').select('*').in('id', toppingIds).eq('is_active', true) : Promise.resolve({ data: [] as Topping[], error: null }),
    ])
    if (itemResult.error || toppingResult.error || !itemResult.data || !toppingResult.data) {
      setReorderMessage('Die gespeicherten Artikel konnten nicht geladen werden.')
      return
    }
    const itemsById = new Map((itemResult.data as MenuItem[]).map(item => [item.id, item]))
    const toppingsById = new Map((toppingResult.data as Topping[]).map(topping => [topping.id, topping]))
    const restored = lineItems.map(line => {
      const item = itemsById.get(line.menu_item_id as string)
      const variant = item?.menu_item_variants.find(option => option.id === line.variant_id && option.is_active)
      const extras = line.toppings.map(topping => toppingsById.get(topping.id as string))
      return item && variant && extras.every((extra): extra is Topping => Boolean(extra)) ? { item, variant, extras } : null
    })
    if (restored.some(line => !line)) {
      setReorderMessage('Mindestens ein Artikel, eine Variante oder ein Extra ist nicht mehr verfügbar. Es wurde nichts in den Warenkorb gelegt.')
      return
    }
    for (let index = 0; index < lineItems.length; index += 1) {
      const line = restored[index]!
      addItem(line.item, line.variant, line.extras, lineItems[index].quantity)
    }
    setReorderMessage(`Bestellung #${order.order_number} wurde mit den aktuellen Preisen in den Warenkorb gelegt.`)
  }

  const activeOrders = orders.filter(order => !['abgeschlossen', 'storniert'].includes(order.status))
  const historyOrders = orders.filter(order => ['abgeschlossen', 'storniert'].includes(order.status))
  const historyByMonth = historyOrders.reduce<Record<string, Order[]>>((groups, order) => {
    const key = new Date(order.created_at).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })
    groups[key] = [...(groups[key] || []), order]
    return groups
  }, {})
  const activeLoyalty = loyaltyProgress.filter(progress => progress.loyalty_programs?.is_active)
  const totalStamps = activeLoyalty.reduce((sum, progress) => sum + progress.current_stamps, 0)
  const availableRewards = activeLoyalty.reduce((sum, progress) => sum + getStampState(progress).completedCards, 0)
  const greetingName = profile?.first_name || profile?.full_name?.split(/\s+/)[0] || ''
  const initials = `${(profile?.first_name || greetingName || user?.email || '?').charAt(0)}${(profile?.last_name || '').charAt(0)}`.toUpperCase()
  const profileSaved = profileMessage === 'Kontaktdaten gespeichert.'
  const savedStreet = [profile?.street, profile?.house_number].filter(Boolean).join(' ')
  const savedCity = [profile?.postal_code, profile?.city].filter(Boolean).join(' ')
  const savedName = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ') || profile?.full_name || ''
  const badgeFor = (id: TabId) => (id === 'bestellungen' ? activeOrders.length : id === 'historie' ? historyOrders.length : id === 'treue' ? availableRewards : 0)

  if (authLoading || ordersLoading) {
    return (
      <div className="customer-page min-h-screen bg-pizza-cream">
        <Header />
        <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4">
          <div className="animate-spin rounded-full h-11 w-11 border-4 border-pizza-red border-t-transparent" />
          <p className="text-sm text-gray-500">Dein Konto wird geladen …</p>
        </div>
        <Footer />
      </div>
    )
  }

  return (
    <div className="customer-page min-h-screen bg-pizza-cream">
      <Header />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 pt-28 pb-16">
        <nav aria-label="Brotkrumen" className="mb-4 text-sm text-gray-500">
          <Link to="/" className="hover:text-pizza-red transition-colors">Startseite</Link>
          <span className="mx-2 text-gray-300">/</span>
          <span className="text-pizza-charcoal font-medium">Mein Konto</span>
        </nav>

        {!user ? (
          <section className="relative mx-auto max-w-2xl overflow-hidden rounded-3xl bg-white px-6 py-12 text-center shadow-xl ring-1 ring-black/5 sm:px-12">
            <div aria-hidden className="pointer-events-none absolute -top-20 -right-20 h-56 w-56 rounded-full bg-pizza-red/10 blur-3xl" />
            <div className="relative">
              <div className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-2xl bg-pizza-red/10 text-pizza-red">
                <UserRound className="h-8 w-8" />
              </div>
              <h1 className="font-display font-bold text-3xl sm:text-4xl text-pizza-charcoal">Mein Konto</h1>
              <h2 className="mt-3 font-semibold text-lg text-pizza-charcoal">Anmelden, um Bestellungen zu sehen</h2>
              <p className="mx-auto mt-2 max-w-md text-gray-600">Deine Bestellhistorie und der aktuelle Zubereitungsstatus sind nur in deinem Konto sichtbar.</p>
              <button type="button" onClick={() => setAuthOpen(true)} className="btn-primary mt-7">Anmelden oder registrieren</button>
            </div>
          </section>
        ) : (
          <>
            {/* Kopfbereich */}
            <section className="relative overflow-hidden rounded-3xl bg-pizza-charcoal p-5 text-white shadow-xl sm:p-7">
              <div aria-hidden className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-pizza-red/40 blur-3xl" />
              <div aria-hidden className="pointer-events-none absolute -bottom-32 -left-20 h-72 w-72 rounded-full bg-orange-400/20 blur-3xl" />
              <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-4">
                  <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/10 font-display text-xl font-bold ring-1 ring-white/20 sm:h-16 sm:w-16 sm:text-2xl">
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs uppercase tracking-widest text-white/50">Mein Konto</p>
                    <h1 className="truncate font-display text-2xl font-bold sm:text-3xl">{greetingName ? `Hallo, ${greetingName}!` : 'Willkommen zurück!'}</h1>
                    <p className="mt-1 flex items-center gap-1.5 truncate text-sm text-white/60"><Mail className="h-3.5 w-3.5 shrink-0" />{user.email}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="inline-flex items-center justify-center gap-2 self-start rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold ring-1 ring-white/15 transition hover:bg-white/20 sm:self-auto"
                >
                  <LogOut className="h-4 w-4" />Abmelden
                </button>
              </div>
            </section>

            <div className="mt-6 grid gap-6 lg:mt-8 lg:grid-cols-[15.5rem_minmax(0,1fr)] lg:gap-8">
              {/* Menü Desktop */}
              <nav aria-label="Kontobereiche" className="hidden lg:block">
                <div className="sticky top-28 rounded-3xl bg-white p-2.5 shadow-sm ring-1 ring-black/5">
                  <ul className="space-y-1">
                    {TABS.map(entry => {
                      const Icon = entry.icon
                      const selected = tab === entry.id
                      const badge = badgeFor(entry.id)
                      return (
                        <li key={entry.id}>
                          <button
                            type="button"
                            onClick={() => goTo(entry.id)}
                            aria-current={selected ? 'page' : undefined}
                            className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-3 text-left text-sm font-semibold transition-all ${
                              selected ? 'bg-pizza-red text-white shadow-md shadow-pizza-red/25' : 'text-gray-600 hover:bg-pizza-cream hover:text-pizza-charcoal'
                            }`}
                          >
                            <Icon className="h-5 w-5 shrink-0" />
                            <span className="flex-1">{entry.label}</span>
                            {badge > 0 && (
                              <span className={`min-w-[1.5rem] rounded-full px-1.5 py-0.5 text-center text-xs font-bold ${selected ? 'bg-white/25 text-white' : 'bg-pizza-red/10 text-pizza-red'}`}>{badge}</span>
                            )}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                  <div className="mt-2 border-t border-pizza-cream-dark/60 pt-2">
                    <button type="button" onClick={() => void signOut()} className="flex w-full items-center gap-3 rounded-2xl px-3.5 py-3 text-sm font-semibold text-gray-500 transition hover:bg-red-50 hover:text-red-700">
                      <LogOut className="h-5 w-5" />Abmelden
                    </button>
                  </div>
                </div>
              </nav>

              {/* Inhalt */}
              <div className="min-w-0">
                {orderError && <Notice tone="error">{orderError}</Notice>}
                {reorderMessage && <Notice tone="info">{reorderMessage}</Notice>}

                {tab === 'uebersicht' && (
                  <div className="space-y-6">
                    <PanelHeader title="Übersicht" subtitle="Alles Wichtige auf einen Blick." />
                    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                      <StatTile icon={Package} label="Aktive Bestellungen" value={activeOrders.length} onClick={() => goTo('bestellungen')} />
                      <StatTile icon={History} label="Bestellungen gesamt" value={orders.length} onClick={() => goTo('historie')} />
                      <StatTile icon={Award} label="Stempel gesammelt" value={totalStamps} onClick={() => goTo('treue')} />
                      <StatTile icon={Gift} label="Belohnungen offen" value={availableRewards} onClick={() => goTo('treue')} highlight={availableRewards > 0} />
                    </div>

                    <section>
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <h3 className="font-display text-lg font-bold text-pizza-charcoal">Aktuelle Bestellung</h3>
                        {activeOrders.length > 1 && <TextLink onClick={() => goTo('bestellungen')}>Alle {activeOrders.length} ansehen</TextLink>}
                      </div>
                      {activeOrders[0] ? (
                        <CustomerOrder order={activeOrders[0]} onReorder={() => void reorder(activeOrders[0])} />
                      ) : (
                        <EmptyState title="Gerade keine aktive Bestellung" text="Hunger? Stöbere durch unsere Speisekarte." action={<Link to="/menu" className="btn-primary inline-flex items-center gap-2"><ShoppingBag className="h-4 w-4" />Speisekarte ansehen</Link>} />
                      )}
                    </section>

                    <div className="grid gap-4 md:grid-cols-2">
                      <SummaryCard icon={Award} title="Treue & Stempel" onClick={() => goTo('treue')}>
                        {activeLoyalty[0] ? (() => {
                          const { program, stampsToShow, completedCards } = getStampState(activeLoyalty[0])
                          const percent = Math.min(100, Math.round((stampsToShow / program.stamp_goal) * 100))
                          return (
                            <>
                              <p className="text-sm font-semibold text-pizza-charcoal">{program.name}</p>
                              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-pizza-cream-dark/60">
                                <div className="h-full rounded-full bg-pizza-red transition-all duration-700" style={{ width: `${percent}%` }} />
                              </div>
                              <p className="mt-2 text-xs text-gray-500">{stampsToShow} / {program.stamp_goal} Stempel{completedCards > 0 ? ' · Belohnung verfügbar!' : ''}</p>
                            </>
                          )
                        })() : (
                          <p className="text-sm text-gray-500">{loyaltyCard?.is_active ? 'Deine persönliche Karte mit QR-Code ist bereit.' : 'Aktuell keine Treueprogramme aktiv.'}</p>
                        )}
                      </SummaryCard>

                      <SummaryCard icon={UserRound} title="Persönliche Daten" onClick={() => goTo('daten')}>
                        <ul className="space-y-1.5 text-sm text-gray-600">
                          <li className="flex items-center gap-2"><UserRound className="h-4 w-4 shrink-0 text-gray-400" /><span className="truncate">{savedName || 'Kein Name hinterlegt'}</span></li>
                          <li className="flex items-center gap-2"><Phone className="h-4 w-4 shrink-0 text-gray-400" /><span className="truncate">{profile?.phone || 'Keine Telefonnummer'}</span></li>
                          <li className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" /><span>{savedStreet || savedCity ? <>{savedStreet}{savedStreet && savedCity ? ', ' : ''}{savedCity}</> : 'Keine Lieferadresse hinterlegt'}</span></li>
                        </ul>
                      </SummaryCard>
                    </div>

                    {historyOrders[0] && (
                      <section>
                        <div className="mb-3 flex items-center justify-between gap-3">
                          <h3 className="font-display text-lg font-bold text-pizza-charcoal">Zuletzt bestellt</h3>
                          <TextLink onClick={() => goTo('historie')}>Gesamte Historie</TextLink>
                        </div>
                        <CustomerOrder order={historyOrders[0]} history onReorder={() => void reorder(historyOrders[0])} />
                      </section>
                    )}
                  {loyaltyVouchers.length > 0 && (
                    <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5">
                      <h3 className="mb-3 font-display text-lg font-bold text-pizza-charcoal">Meine Gutscheine</h3>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {loyaltyVouchers.map(voucher => (
                          <article key={voucher.id} className={`rounded-2xl border p-4 ${voucher.status === 'available' ? 'border-pizza-red/30 bg-pizza-red/[0.04]' : 'border-pizza-cream-dark/60 bg-pizza-cream/40'}`}>
                            <p className="font-bold text-pizza-charcoal">{voucher.reward_description}</p>
                            <p className="mt-1 font-mono text-sm tracking-widest text-pizza-red">{voucher.code}</p>
                            <p className="mt-2 text-xs text-gray-500">
                              {voucher.status === 'available' ? 'Verfügbar'
                                : voucher.status === 'reserved' ? 'Für eine Bestellung reserviert'
                                : voucher.status === 'used' ? 'Bereits eingelöst'
                                : 'Storniert'}
                            </p>
                            {voucher.expires_at && voucher.status !== 'used' && (
                              <p className="mt-1 text-xs text-gray-400">Gültig bis {new Date(voucher.expires_at).toLocaleDateString('de-DE')}</p>
                            )}
                          </article>
                        ))}
                      </div>
                      <p className="mt-3 text-xs text-gray-500">Gutschein-Code beim Checkout einlösen. Die Einlösung wird serverseitig geprüft und kann nicht mehrfach verwendet werden.</p>
                    </section>
                  )}
                  </div>
                )}

                {tab === 'bestellungen' && (
                  <div className="space-y-5">
                    <PanelHeader title="Aktuelle Bestellungen" subtitle="Statusänderungen werden automatisch aktualisiert." live />
                    {activeOrders.length > 0 ? (
                      <div className="grid gap-4">
                        {activeOrders.map(order => <CustomerOrder key={order.id} order={order} onReorder={() => void reorder(order)} />)}
                      </div>
                    ) : (
                      <EmptyState title="Keine aktiven Bestellungen" text="Sobald du bestellst, siehst du hier live, wie weit deine Bestellung ist." action={<Link to="/menu" className="btn-primary inline-flex items-center gap-2"><ShoppingBag className="h-4 w-4" />Speisekarte ansehen</Link>} />
                    )}
                  </div>
                )}

                {tab === 'historie' && (
                  <div className="space-y-5">
                    <PanelHeader title="Bestellhistorie" subtitle="Abgeschlossene und stornierte Bestellungen – mit einem Klick erneut bestellen." />
                    {historyOrders.length > 0 ? (
                      <div className="space-y-7">
                        {Object.entries(historyByMonth).map(([month, monthOrders]) => (
                          <section key={month}>
                            <h4 className="mb-2.5 flex items-center gap-3 text-xs font-bold uppercase tracking-wider text-gray-400">
                              <span className="capitalize">{month}</span>
                              <span className="h-px flex-1 bg-pizza-cream-dark/70" />
                              <span className="font-semibold normal-case tracking-normal">{monthOrders.length} {monthOrders.length === 1 ? 'Bestellung' : 'Bestellungen'}</span>
                            </h4>
                            <div className="space-y-2.5">
                              {monthOrders.map(order => <CustomerOrder key={order.id} order={order} history onReorder={() => void reorder(order)} />)}
                            </div>
                          </section>
                        ))}
                      </div>
                    ) : (
                      <EmptyState title="Noch keine Historie" text="Abgeschlossene Bestellungen erscheinen hier automatisch." />
                    )}
                  </div>
                )}

                {tab === 'treue' && (
                  <div className="space-y-5">
                    <PanelHeader title="Stempelkarte & Treue" subtitle="Sammle Stempel und löse deine Belohnungen ein." />
                    {!loyaltyCard?.is_active && activeLoyalty.length === 0 ? (
                      <EmptyState title="Aktuell keine Treueprogramme" text="Sobald ein Treueprogramm aktiv ist, findest du deine Karte hier." />
                    ) : (
                      <div className="grid items-start gap-5 xl:grid-cols-[19rem_minmax(0,1fr)]">
                        {loyaltyCard?.is_active && (
                          <section className="relative mx-auto w-full max-w-sm overflow-hidden rounded-3xl bg-gradient-to-br from-pizza-red to-pizza-charcoal p-6 text-white shadow-xl">
                            <div aria-hidden className="pointer-events-none absolute -top-16 -right-16 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
                            <div className="relative">
                              <div className="mb-5 flex items-center gap-2">
                                <Award className="h-5 w-5" />
                                <h2 className="font-display text-lg font-bold">Meine persönliche Karte</h2>
                              </div>
                              <div className="mx-auto w-fit rounded-2xl bg-white p-3 shadow-lg">
                                <QRCodeSVG value={loyaltyCard.card_code} size={176} level="M" marginSize={1} />
                              </div>
                              <p className="mt-4 text-center text-xs text-white/70">Beim nächsten Besuch vorzeigen.</p>
                              <p className="mt-1.5 select-all text-center font-mono text-sm font-bold tracking-[0.2em]">{loyaltyCard.card_code}</p>
                            </div>
                          </section>
                        )}
                        {activeLoyalty.length > 0 && (
                          <section className={loyaltyCard?.is_active ? '' : 'xl:col-span-2'}>
                            <h3 className="mb-3 flex items-center gap-2 font-display text-lg font-bold text-pizza-charcoal"><Award className="h-5 w-5 text-pizza-red" />Meine Stempelkarte</h3>
                            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
                              {activeLoyalty.map(progress => <StampProgram key={progress.program_id} progress={progress} />)}
                            </div>
                          </section>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {tab === 'daten' && (
                  <div className="space-y-5">
                    <PanelHeader title="Persönliche Daten" subtitle="Deine Kontakt- und Lieferdaten für schnellere Bestellungen." />
                    <form onSubmit={saveProfile} noValidate className="space-y-5">
                      <div className="grid items-start gap-5 md:grid-cols-2">
                        <fieldset className="space-y-4 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5 sm:p-6">
                          <legend className="sr-only">Kontaktdaten</legend>
                          <div className="flex items-center gap-3">
                            <span className="grid h-10 w-10 place-items-center rounded-xl bg-pizza-red/10 text-pizza-red"><UserRound className="h-5 w-5" /></span>
                            <div>
                              <h3 className="font-display font-bold text-pizza-charcoal">Kontaktdaten</h3>
                              <p className="text-xs text-gray-500">{user.email}</p>
                            </div>
                          </div>
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                              <label className="block text-sm font-medium text-gray-600">Vorname<input value={firstName} onChange={event => setFirstName(event.target.value)} className="input-field mt-1" required aria-invalid={Boolean(fieldErrors.first_name)} /></label>
                              {fieldErrors.first_name && <p role="alert" className="mt-1 text-xs text-red-700">{fieldErrors.first_name}</p>}
                            </div>
                            <div>
                              <label className="block text-sm font-medium text-gray-600">Nachname<input value={lastName} onChange={event => setLastName(event.target.value)} className="input-field mt-1" required aria-invalid={Boolean(fieldErrors.last_name)} /></label>
                              {fieldErrors.last_name && <p role="alert" className="mt-1 text-xs text-red-700">{fieldErrors.last_name}</p>}
                            </div>
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-600">Telefon<input value={phone} onChange={event => setPhone(event.target.value)} type="tel" className="input-field mt-1" aria-invalid={Boolean(fieldErrors.phone)} /></label>
                            {fieldErrors.phone && <p role="alert" className="mt-1 text-xs text-red-700">{fieldErrors.phone}</p>}
                          </div>
                        </fieldset>

                        <fieldset className="space-y-4 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5 sm:p-6">
                          <legend className="sr-only">Lieferadresse</legend>
                          <div className="flex items-center gap-3">
                            <span className="grid h-10 w-10 place-items-center rounded-xl bg-pizza-red/10 text-pizza-red"><MapPin className="h-5 w-5" /></span>
                            <div>
                              <h3 className="font-display font-bold text-pizza-charcoal">Lieferadresse</h3>
                              <p className="text-xs text-gray-500">Optional – wird beim Bestellen vorausgefüllt.</p>
                            </div>
                          </div>
                          <AddressFields address={address} errors={fieldErrors} idPrefix="profile" required={false} onChange={(field, value) => setAddress(current => ({ ...current, [field]: value }))} />
                          <label htmlFor="profile-delivery-instructions" className="block text-sm font-medium text-gray-600">
                            Lieferhinweise
                            <textarea id="profile-delivery-instructions" value={deliveryInstructions} onChange={event => setDeliveryInstructions(event.target.value)} maxLength={240} rows={2} placeholder="z. B. Etage 2, bitte klingeln" className="input-field mt-1 resize-y" />
                          </label>
                        </fieldset>
                      </div>

                      <div className="flex flex-col gap-3 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-black/5 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                        <div className="min-h-[1.5rem] text-sm">
                          {profileMessage ? (
                            <p role="status" className={`flex items-center gap-2 font-medium ${profileSaved ? 'text-green-700' : 'text-red-700'}`}>
                              {profileSaved ? <Check className="h-4 w-4 shrink-0" /> : <XCircle className="h-4 w-4 shrink-0" />}
                              {profileMessage}
                            </p>
                          ) : (
                            <p className="text-gray-500">Änderungen werden erst nach dem Speichern übernommen.</p>
                          )}
                        </div>
                        <button disabled={savingProfile} className="btn-primary flex items-center justify-center gap-2 disabled:opacity-60 sm:min-w-[12rem]">
                          <Save className="h-4 w-4" />{savingProfile ? 'Speichert...' : 'Daten speichern'}
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </main>

      {/* Menü Handy & Tablet */}
      {user && (
        <nav aria-label="Kontobereiche" className="fixed inset-x-0 bottom-0 z-40 border-t border-black/5 bg-white/90 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(0,0,0,0.06)] backdrop-blur-lg lg:hidden">
          <ul className="mx-auto grid max-w-lg grid-cols-5">
            {TABS.map(entry => {
              const Icon = entry.icon
              const selected = tab === entry.id
              const badge = badgeFor(entry.id)
              return (
                <li key={entry.id}>
                  <button
                    type="button"
                    onClick={() => goTo(entry.id)}
                    aria-current={selected ? 'page' : undefined}
                    aria-label={entry.label}
                    className={`relative flex w-full flex-col items-center gap-1 px-1 pb-2.5 pt-3 text-[11px] font-semibold transition-colors ${selected ? 'text-pizza-red' : 'text-gray-500'}`}
                  >
                    {selected && <span aria-hidden className="absolute top-0 h-1 w-8 rounded-b-full bg-pizza-red" />}
                    <span className={`relative grid h-8 w-12 place-items-center rounded-full transition-colors ${selected ? 'bg-pizza-red/10' : ''}`}>
                      <Icon className="h-5 w-5" />
                      {badge > 0 && <span className="absolute -right-0.5 -top-1 min-w-[1.1rem] rounded-full bg-pizza-red px-1 text-[10px] leading-[1.1rem] text-white">{badge}</span>}
                    </span>
                    {entry.short}
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>
      )}

      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} />
      <Footer />
      {user && <div aria-hidden className="h-20 lg:hidden" />}
    </div>
  )
}

function PanelHeader({ title, subtitle, live = false }: { title: string; subtitle: string; live?: boolean }) {
  return (
    <header>
      <h2 className="font-display text-2xl font-bold text-pizza-charcoal sm:text-3xl">{title}</h2>
      <p className="mt-1 flex items-center gap-2 text-sm text-gray-500">
        {live && (
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
          </span>
        )}
        {subtitle}
      </p>
    </header>
  )
}

function Notice({ tone, children }: { tone: 'error' | 'info'; children: React.ReactNode }) {
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={`mb-5 rounded-2xl p-3.5 text-sm ${tone === 'error' ? 'border border-red-200 bg-red-50 text-red-700' : 'border border-pizza-cream-dark bg-white text-gray-700 shadow-sm'}`}
    >
      {children}
    </p>
  )
}

function StatTile({ icon: Icon, label, value, onClick, highlight = false }: { icon: LucideIcon; label: string; value: number; onClick: () => void; highlight?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex flex-col items-start rounded-3xl p-4 text-left shadow-sm ring-1 transition hover:-translate-y-0.5 hover:shadow-md sm:p-5 ${
        highlight ? 'bg-pizza-red text-white ring-pizza-red' : 'bg-white ring-black/5'
      }`}
    >
      <span className={`grid h-10 w-10 place-items-center rounded-xl ${highlight ? 'bg-white/20' : 'bg-pizza-red/10 text-pizza-red'}`}><Icon className="h-5 w-5" /></span>
      <span className="mt-3 font-display text-3xl font-bold">{value}</span>
      <span className={`mt-0.5 text-xs font-medium ${highlight ? 'text-white/80' : 'text-gray-500'}`}>{label}</span>
    </button>
  )
}

function SummaryCard({ icon: Icon, title, onClick, children }: { icon: LucideIcon; title: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <section className="flex flex-col rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5">
      <div className="mb-4 flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-pizza-red/10 text-pizza-red"><Icon className="h-5 w-5" /></span>
        <h3 className="font-display font-bold text-pizza-charcoal">{title}</h3>
      </div>
      <div className="flex-1">{children}</div>
      <div className="mt-4 border-t border-pizza-cream-dark/50 pt-3">
        <TextLink onClick={onClick}>Öffnen</TextLink>
      </div>
    </section>
  )
}

function TextLink({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex items-center gap-1 text-sm font-semibold text-pizza-red transition hover:gap-1.5">
      {children}<ChevronRight className="h-4 w-4" />
    </button>
  )
}

function EmptyState({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className="rounded-3xl border-2 border-dashed border-pizza-cream-dark bg-white/60 px-6 py-12 text-center">
      <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-pizza-cream text-gray-400">
        <PackageCheck className="h-7 w-7" />
      </div>
      <p className="font-display text-lg font-bold text-pizza-charcoal">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-gray-500">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

function StampProgram({ progress }: { progress: LoyaltyProgress }) {
  const { program, completedCards, stampsToShow } = getStampState(progress)
  const visibleSlots = Math.min(program.stamp_goal, 10)
  return (
    <article className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="font-bold text-pizza-charcoal">{program.name}</h4>
          {program.description && <p className="mt-1 text-xs text-gray-500">{program.description}</p>}
        </div>
        {completedCards > 0 && <span className="shrink-0 rounded-full bg-green-100 px-2.5 py-1 text-xs font-bold text-green-700">{completedCards}× Belohnung</span>}
      </div>
      <div className="mt-4 grid gap-1.5 sm:gap-2" style={{ gridTemplateColumns: `repeat(${visibleSlots}, minmax(0, 1fr))` }}>
        {Array.from({ length: visibleSlots }, (_, index) => {
          const filled = index < Math.min(stampsToShow, 10)
          return (
            <span
              key={index}
              className={`flex aspect-square items-center justify-center rounded-full transition-all duration-300 ${
                filled ? 'bg-pizza-red text-white shadow-md shadow-pizza-red/30' : 'border-2 border-dashed border-pizza-cream-dark bg-pizza-cream/40 text-pizza-cream-dark'
              }`}
            >
              {filled ? <Award className="h-3.5 w-3.5" /> : <span className="text-[10px]">•</span>}
            </span>
          )
        })}
      </div>
      {program.stamp_goal > 10 && <p className="mt-2 text-xs text-gray-500">{stampsToShow} / {program.stamp_goal} Stempel</p>}
      <p className={`mt-4 flex items-start gap-1.5 rounded-xl px-3 py-2 text-xs ${completedCards > 0 ? 'bg-green-50 font-semibold text-green-700' : 'bg-pizza-cream/60 text-gray-600'}`}>
        <Gift className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>{completedCards > 0 ? 'Belohnung verfügbar: ' : 'Belohnung: '}{program.reward_description}</span>
      </p>
    </article>
  )
}

function CustomerOrder({ order, history = false, onReorder }: { order: Order; history?: boolean; onReorder: () => void }) {
  const isCancelled = order.status === 'storniert'
  const currentStep = STATUS_FLOW.indexOf(order.status)
  const date = new Date(order.created_at).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })
  const isDelivery = order.type === 'lieferung'

  const detail = (
    <>
      {!isCancelled && (
        <div className="my-6">
          <ol aria-label="Bestellstatus" className="grid grid-cols-5">
            {STATUS_FLOW.map((status, index) => {
              const done = index < currentStep
              const current = index === currentStep
              return (
                <li key={status} title={STATUS_LABELS[status]} className="relative flex flex-col items-center text-center">
                  {index > 0 && (
                    <span aria-hidden className={`absolute right-1/2 top-3.5 h-0.5 w-full transition-colors duration-500 ${index <= currentStep ? 'bg-pizza-red' : 'bg-pizza-cream-dark'}`} />
                  )}
                  <span
                    className={`relative z-10 grid h-7 w-7 place-items-center rounded-full border-2 text-xs font-bold transition-all duration-500 ${
                      done
                        ? 'border-pizza-red bg-pizza-red text-white'
                        : current
                          ? 'animate-pulse border-pizza-red bg-white text-pizza-red ring-4 ring-pizza-red/15'
                          : 'border-pizza-cream-dark bg-white text-gray-400'
                    }`}
                  >
                    {done ? <Check className="h-3.5 w-3.5" /> : index + 1}
                  </span>
                  <span className={`mt-2 hidden text-[11px] leading-tight sm:block ${current ? 'font-semibold text-pizza-charcoal' : 'text-gray-400'}`}>{STATUS_LABELS[status]}</span>
                </li>
              )
            })}
          </ol>
          {currentStep >= 0 && <p className="mt-3 text-center text-xs font-semibold text-pizza-charcoal sm:hidden">{STATUS_LABELS[order.status]}</p>}
        </div>
      )}
      {isCancelled && (
        <p className="my-4 flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700"><XCircle className="h-4 w-4 shrink-0" />Diese Bestellung wurde storniert.</p>
      )}
      {order.delivery_time && (
        <p className="mb-3 inline-flex items-center gap-2 rounded-xl bg-orange-50 px-3 py-2 text-sm font-medium text-orange-800">
          <CalendarClock className="h-4 w-4" />Wunschzeit: {new Date(order.delivery_time).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}
        </p>
      )}

      <ul className="divide-y divide-pizza-cream-dark/50 rounded-2xl bg-pizza-cream/40 px-3 ring-1 ring-pizza-cream-dark/40">
        {order.order_items?.map(item => (
          <li key={item.id} className="flex items-center gap-3 py-3">
            {item.pizza_image_url ? (
              <img src={item.pizza_image_url} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover ring-1 ring-black/5" />
            ) : (
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white text-gray-300 ring-1 ring-black/5"><ShoppingBag className="h-5 w-5" /></span>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-pizza-charcoal"><span className="text-pizza-red">{item.quantity}×</span> {item.pizza_name}</p>
              <p className="text-xs text-gray-500">{item.category_name} · {item.size}{item.toppings?.length ? ` · Extra: ${item.toppings.map(topping => topping.name).join(', ')}` : ''}</p>
            </div>
            <span className="shrink-0 text-sm font-semibold tabular-nums">{formatPrice(item.line_total)}</span>
          </li>
        ))}
      </ul>

      {(order.notes || order.delivery_instructions || order.address) && (
        <div className="mt-4 space-y-2 text-xs text-gray-600">
          {order.notes && <p className="flex items-start gap-2"><MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" /><span><span className="font-semibold">Bestellnotiz:</span> {order.notes}</span></p>}
          {order.delivery_instructions && <p className="flex items-start gap-2"><Receipt className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" /><span><span className="font-semibold">Lieferhinweis:</span> {order.delivery_instructions}</span></p>}
          {order.address && <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" /><span><span className="font-semibold">Lieferadresse:</span> {order.address}</span></p>}
        </div>
      )}

      {history && (
        <div className="mt-5 flex justify-stretch sm:justify-end">
          <button type="button" onClick={onReorder} className="btn-primary inline-flex w-full items-center justify-center gap-2 sm:w-auto"><ShoppingBag className="h-4 w-4" />Erneut bestellen</button>
        </div>
      )}
    </>
  )

  if (history) return (
    <details className="group rounded-2xl bg-white shadow-sm ring-1 ring-black/5 transition open:shadow-md hover:shadow-md">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 items-center gap-3">
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${isCancelled ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-600'}`}>
            {isCancelled ? <XCircle className="h-5 w-5" /> : <Check className="h-5 w-5" />}
          </span>
          <span className="min-w-0">
            <strong className="block text-sm text-pizza-charcoal">#{order.order_number}</strong>
            <span className="flex items-center gap-1 truncate text-xs text-gray-500"><Clock className="h-3 w-3 shrink-0" />{date}</span>
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2 sm:gap-3">
          <span className={`hidden rounded-full border px-2.5 py-1 text-xs font-semibold sm:inline-block ${STATUS_COLORS[order.status]}`}>{STATUS_LABELS[order.status]}</span>
          <strong className="tabular-nums text-pizza-red">{formatPrice(order.total)}</strong>
          <ChevronDown className="h-4 w-4 text-gray-400 transition-transform duration-300 group-open:rotate-180" />
        </span>
      </summary>
      <div className="border-t border-pizza-cream-dark/50 px-4 pb-4 pt-1">
        <span className={`mt-3 inline-block rounded-full border px-2.5 py-1 text-xs font-semibold sm:hidden ${STATUS_COLORS[order.status]}`}>{STATUS_LABELS[order.status]}</span>
        {detail}
      </div>
    </details>
  )

  return (
    <article className="relative overflow-hidden rounded-3xl bg-white p-5 shadow-md ring-1 ring-black/5 sm:p-6">
      <span aria-hidden className="absolute inset-y-0 left-0 w-1.5 bg-pizza-red" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-pizza-red/10 text-pizza-red">
            {isDelivery ? <Truck className="h-5 w-5" /> : <Store className="h-5 w-5" />}
          </span>
          <div className="min-w-0">
            <p className="font-display text-lg font-bold text-pizza-charcoal">Bestellung #{order.order_number}</p>
            <p className="flex items-center gap-1 text-xs text-gray-500"><Clock className="h-3 w-3 shrink-0" />{date} · {isDelivery ? 'Lieferung' : 'Abholung'}</p>
          </div>
        </div>
        <div className="text-right">
          <span className={`inline-block rounded-full border px-2.5 py-1 text-xs font-semibold ${STATUS_COLORS[order.status]}`}>{STATUS_LABELS[order.status]}</span>
          <p className="mt-1.5 font-display text-xl font-bold tabular-nums text-pizza-red">{formatPrice(order.total)}</p>
        </div>
      </div>
      {detail}
    </article>
  )
}