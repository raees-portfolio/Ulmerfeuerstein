import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ShoppingBag, Plus, Minus, Trash2, Truck, Store, Check, Ticket } from 'lucide-react'
import { useCart } from '../context/CartContext'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import AuthModal from '../components/AuthModal'
import AddressFields from '../components/AddressFields'
import { AddressErrors, DeliveryAddress, validateDeliveryAddress, validatePersonName, validatePhone } from '../lib/address'
import { checkDeliveryAddress, DeliveryValidationError } from '../lib/delivery'
import { getScheduledSlots } from '../lib/scheduling'

export default function Checkout() {
  const { items, total, removeItem, updateQuantity, clearCart } = useCart()
  const { user, profile } = useAuth()
  const navigate = useNavigate()

  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState<DeliveryAddress>({ street: '', house_number: '', postal_code: '', city: '' })
  const [deliveryInstructions, setDeliveryInstructions] = useState('')
  const [type, setType] = useState<'lieferung' | 'abholung'>('lieferung')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<AddressErrors>({})
  const [authOpen, setAuthOpen] = useState(false)
  const [pickupTime, setPickupTime] = useState('')
  const [voucherCode, setVoucherCode] = useState('')
  const [voucherMessage, setVoucherMessage] = useState('')
  const [voucherReserved, setVoucherReserved] = useState(false)
  const pickupSlots = getScheduledSlots()

  useEffect(() => {
    if (!profile) return
    setFirstName(current => current || profile.first_name || profile.full_name.split(/\s+/)[0] || '')
    setLastName(current => current || profile.last_name || profile.full_name.split(/\s+/).slice(1).join(' '))
    setPhone(current => current || profile.phone || '')
    setAddress(current => current.street ? current : {
      street: profile.street || '',
      house_number: profile.house_number || '',
      postal_code: profile.postal_code || '',
      city: profile.city || '',
    })
    setDeliveryInstructions(current => current || profile.delivery_instructions || '')
  }, [profile])

  const reserveVoucher = async () => {
    setVoucherMessage('')
    setVoucherReserved(false)
    if (!voucherCode.trim()) {
      setVoucherMessage('Bitte einen Gutschein-Code eingeben.')
      return
    }
    const { data, error: voucherError } = await supabase.rpc('reserve_loyalty_voucher', {
      p_code: voucherCode.trim(),
    })
    if (voucherError) {
      setVoucherMessage(voucherError.message)
      return
    }
    const result = data as { reward_description: string }
    setVoucherReserved(true)
    setVoucherMessage(`${result.reward_description} wurde für diese Bestellung reserviert.`)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setFieldErrors({})

    if (!user) {
      setError('Bitte melde dich an oder erstelle ein Kundenkonto, um sicher zu bestellen.')
      setAuthOpen(true)
      return
    }

    if (type === 'abholung' && !pickupTime) {
      setError('Bitte wähle eine Abholzeit.')
      return
    }

    const errors: AddressErrors = {
      first_name: validatePersonName(firstName),
      last_name: validatePersonName(lastName),
      phone: validatePhone(phone),
      ...(type === 'lieferung' ? validateDeliveryAddress(address) : {}),
    }
    setFieldErrors(errors)
    if (Object.values(errors).some(Boolean)) {
      setError('Bitte prüfe deine Kontaktdaten und Lieferadresse.')
      return
    }

    if (items.length === 0) {
      setError('Dein Warenkorb ist leer.')
      return
    }
    if (items.length > 30 || items.some(item => !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20)) {
      setError('Der Warenkorb darf höchstens 30 Positionen mit jeweils 1 bis 20 Artikeln enthalten. Bitte passe ihn an.')
      return
    }
    if (items.some(item => !item.menu_item_id || !item.variant_id || item.toppings.some(topping => !topping.id))) {
      setError('Ein gespeicherter Warenkorbartikel ist veraltet. Bitte entferne ihn und füge das Gericht erneut über die aktuelle Speisekarte hinzu.')
      return
    }

    setSubmitting(true)

    try {
      const deliveryCheckId = type === 'lieferung'
        ? await checkDeliveryAddress(address)
        : null

      const { data, error: orderError } = await supabase.rpc('place_order', {
        p_order: {
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          phone: phone.trim(),
          type,
          street: type === 'lieferung' ? address.street.trim() : '',
          house_number: type === 'lieferung' ? address.house_number.trim() : '',
          postal_code: type === 'lieferung' ? address.postal_code.trim() : '',
          city: type === 'lieferung' ? address.city.trim() : '',
          delivery_check_id: deliveryCheckId,
          delivery_instructions: type === 'lieferung' ? deliveryInstructions.trim() : '',
          delivery_time: type === 'abholung' ? pickupTime : null,
          loyalty_voucher_code: voucherReserved ? voucherCode.trim().toUpperCase() : null,
          notes: notes.trim(),
        },
        p_items: items.map(item => ({
          menu_item_id: item.menu_item_id,
          variant_id: item.variant_id,
          quantity: item.quantity,
          topping_ids: item.toppings.map(topping => topping.id),
        })),
      })
      if (orderError) throw new Error(orderError.message)
      if (!data || typeof data.order_number !== 'number') throw new Error('Bestellung wurde nicht bestätigt. Bitte versuche es erneut.')

      clearCart()
      navigate(`/bestellt/${data.order_number}`)

    } catch (submitError) {
      console.error('Fehler bei der Bestellung:', submitError)
      if (submitError instanceof DeliveryValidationError) {
        setFieldErrors(current => ({ ...current, ...submitError.fieldErrors }))
      }
      setError(submitError instanceof DeliveryValidationError
        ? submitError.code === 'outside_delivery_area'
          ? 'Leider liefern wir aktuell nicht in dieses Gebiet.'
          : submitError.message
        : submitError instanceof Error
          ? submitError.message
          : 'Bestellung konnte nicht gesendet werden. Bitte versuche es erneut.')
    } finally {
      setSubmitting(false)
    }
  }

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-pizza-cream flex flex-col items-center justify-center px-4 pt-20">
        <ShoppingBag className="w-20 h-20 text-pizza-cream-dark mb-6" />
        <h1 className="text-3xl font-display font-bold text-pizza-charcoal mb-3">Dein Warenkorb ist leer</h1>
        <p className="text-gray-500 mb-6 text-center">Schau dir unser Menü an und wähle deine Lieblingspizza!</p>
        <Link to="/" className="btn-primary">Zum Menü</Link>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-pizza-cream pt-20 pb-12">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <Link to="/" className="inline-flex items-center gap-2 text-gray-600 hover:text-pizza-red transition-colors mb-6">
          <ArrowLeft className="w-4 h-4" /> Weiter bestellen
        </Link>

        <h1 className="text-4xl font-display font-bold text-pizza-charcoal mb-8">Checkout</h1>

        <div className="grid lg:grid-cols-5 gap-6">
          <div className="lg:col-span-3">
            <form id="checkout-submit" onSubmit={handleSubmit} className="space-y-6">
              <div className="card p-5">
                <h2 className="font-display font-bold text-xl mb-4">Lieferung oder Abholung?</h2>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setType('lieferung')}
                    className={`flex items-center gap-3 rounded-xl border-2 p-4 transition-all ${
                      type === 'lieferung'? 'border-pizza-red bg-pizza-red/5' : 'border-pizza-cream-dark hover:border-pizza-red/50'
                    }`}
                  >
                    <Truck className={`w-6 h-6 ${type === 'lieferung'? 'text-pizza-red' : 'text-gray-400'}`} />
                    <div className="text-left">
                      <p className="font-bold">Lieferung</p>
                      <p className="text-xs text-gray-500">nach Hause</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setType('abholung')}
                    className={`flex items-center gap-3 rounded-xl border-2 p-4 transition-all ${
                      type === 'abholung'? 'border-pizza-red bg-pizza-red/5' : 'border-pizza-cream-dark hover:border-pizza-red/50'
                    }`}
                  >
                    <Store className={`w-6 h-6 ${type === 'abholung'? 'text-pizza-red' : 'text-gray-400'}`} />
                    <div className="text-left">
                      <p className="font-bold">Abholung</p>
                      <p className="text-xs text-gray-500">selbst abholen</p>
                    </div>
                  </button>
                </div>
                {type === 'abholung' && (
                  <label className="mt-4 block text-sm font-medium text-gray-600">Gewünschte Abholzeit *
                    <select value={pickupTime} onChange={event => setPickupTime(event.target.value)} className="input-field mt-1" required>
                      <option value="">Zeit auswählen</option>
                      {pickupSlots.map(slot => (
                        <option key={slot.value} value={slot.value}>{slot.label}</option>
                      ))}
                    </select>
                    <span className="mt-1 block text-xs text-gray-500">Die Abholzeit kann in 15-Minuten-Schritten gewählt werden.</span>
                  </label>
                )}
              </div>

              <div className="card p-5 space-y-4">
                <h2 className="font-display font-bold text-xl">Kontaktdaten</h2>
                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="block text-sm font-medium text-gray-600">Vorname *
                    <input type="text" autoComplete="given-name" value={firstName} onChange={event => setFirstName(event.target.value)} className="input-field mt-1" required aria-invalid={Boolean(fieldErrors.first_name)} />
                    {fieldErrors.first_name && <span className="block text-xs text-red-700 mt-1">{fieldErrors.first_name}</span>}
                  </label>
                  <label className="block text-sm font-medium text-gray-600">Nachname *
                    <input type="text" autoComplete="family-name" value={lastName} onChange={event => setLastName(event.target.value)} className="input-field mt-1" required aria-invalid={Boolean(fieldErrors.last_name)} />
                    {fieldErrors.last_name && <span className="block text-xs text-red-700 mt-1">{fieldErrors.last_name}</span>}
                  </label>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-600 mb-1.5">Telefonnummer *</label>
                  <input type="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="z.B. 0173 1234567" className="input-field" required aria-invalid={Boolean(fieldErrors.phone)} />
                  {fieldErrors.phone && <span className="block text-xs text-red-700 mt-1">{fieldErrors.phone}</span>}
                </div>
                {type === 'lieferung' && (
                  <>
                    <AddressFields address={address} errors={fieldErrors} idPrefix="checkout" onChange={(field, value) => setAddress(current => ({ ...current, [field]: value }))} />
                    <label className="block text-sm font-medium text-gray-600">Lieferhinweise (optional)
                      <input type="text" value={deliveryInstructions} onChange={event => setDeliveryInstructions(event.target.value)} maxLength={240} placeholder="Etage, Wohnungsnummer, Klingelschild..." className="input-field mt-1" />
                    </label>
                  </>
                )}
                {user && (
                  <p className="text-sm text-pizza-green">Bestellung wird sicher deinem Kundenkonto zugeordnet.</p>
                )}
                {!user && (
                  <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                    Für eine sichere Bestellung ist ein Kundenkonto erforderlich. <button type="button" onClick={() => setAuthOpen(true)} className="font-semibold underline">Anmelden oder Konto erstellen</button>
                  </div>
                )}
                <div>
                  <label className="block text-sm font-medium text-gray-600 mb-1.5">Notiz (optional)</label>
                  <textarea value={notes} onChange={e => setNotes(e.target.value)} placeholder="z.B. ohne Zwiebeln, klingeln bei..." rows={3} className="input-field resize-none" />
                </div>
              </div>

              <div className="card p-5">
                <div className="mb-3 flex items-center gap-2">
                  <Ticket className="h-5 w-5 text-pizza-red" />
                  <h2 className="font-display font-bold text-xl">Gutschein einlösen</h2>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    value={voucherCode}
                    onChange={event => {
                      setVoucherCode(event.target.value.toUpperCase())
                      setVoucherReserved(false)
                      setVoucherMessage('')
                    }}
                    placeholder="Gutschein-Code"
                    className="input-field flex-1 font-mono uppercase"
                  />
                  <button type="button" onClick={() => void reserveVoucher()} className="btn-secondary shrink-0">Gutschein prüfen</button>
                </div>
                {voucherMessage && (
                  <p role="status" className={`mt-3 text-sm ${voucherReserved ? 'text-pizza-green' : 'text-red-700'}`}>{voucherMessage}</p>
                )}
              </div>

              <div className="card p-5 bg-pizza-cream-dark/20">
                <h2 className="font-display font-bold text-xl mb-2">Zahlung</h2>
                <div className="flex items-center gap-3 text-gray-700">
                  <div className="bg-pizza-green/10 text-pizza-green rounded-lg px-3 py-2 font-semibold text-sm">Barzahlung</div>
                  <span className="text-sm text-gray-500">{type === 'lieferung'? 'Bei Lieferung bar bezahlen' : 'Bei Abholung bar bezahlen'}</span>
                </div>
              </div>

              {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm">{error}</div>}

              <button type="submit" disabled={submitting || !user} className="btn-primary w-full text-lg py-4 flex items-center justify-center gap-2 disabled:opacity-60">
                {submitting? (
                  <>
                    <div className="animate-spin rounded-full h-5 w-5 border-2 border-white border-t-transparent" />
                    Bestellung wird gesendet...
                  </>
                ) : (
                  <>
                    <Check className="w-5 h-5" /> Bestellung abschicken ({total.toFixed(2).replace('.', ',')}€)
                  </>
                )}
              </button>
            </form>
          </div>

          <div className="lg:col-span-2">
            <div className="card p-5 sticky top-24">
              <h2 className="font-display font-bold text-xl mb-4">Warenkorb ({items.length})</h2>
              <div className="space-y-4 max-h-[400px] overflow-y-auto pr-1">
                {items.map(item => (
                  <div key={item.id} className="flex gap-3 pb-4 border-b border-pizza-cream-dark/30 last:border-0 last:pb-0">
                    <img src={item.pizza_image_url} alt={item.pizza_name} className="w-16 h-16 rounded-lg object-cover flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm truncate">{item.pizza_name}</p>
                      <p className="text-xs text-gray-500">{item.size}</p>
                      {item.toppings.length > 0 && <p className="text-xs text-pizza-green mt-0.5">+ {item.toppings.map(t => t.name).join(', ')}</p>}
                      <div className="flex items-center justify-between mt-2">
                        <div className="flex items-center gap-1.5">
                          <button type="button" onClick={() => updateQuantity(item.id, item.quantity - 1)} className="w-7 h-7 rounded-lg border border-pizza-cream-dark flex items-center justify-center hover:border-pizza-red transition-colors"><Minus className="w-3 h-3" /></button>
                          <span className="text-sm font-bold w-6 text-center">{item.quantity}</span>
                          <button type="button" onClick={() => updateQuantity(item.id, item.quantity + 1)} disabled={item.quantity >= 20} aria-label="Menge erhöhen" className="w-7 h-7 rounded-lg border border-pizza-cream-dark flex items-center justify-center hover:border-pizza-red transition-colors disabled:opacity-40"><Plus className="w-3 h-3" /></button>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-pizza-red text-sm">{item.line_total.toFixed(2).replace('.', ',')}€</span>
                          <button type="button" onClick={() => removeItem(item.id)} className="text-gray-400 hover:text-red-500 transition-colors"><Trash2 className="w-4 h-4" /></button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 pt-4 border-t border-pizza-cream-dark/30">
                <div className="flex items-center justify-between mb-1"><span className="text-gray-600">Zwischensumme</span><span className="font-semibold">{total.toFixed(2).replace('.', ',')} €</span></div>
                <div className="flex items-center justify-between mb-3"><span className="text-gray-600">Lieferkosten</span><span className="font-semibold text-pizza-green">{type === 'lieferung' ? 'Kostenlos' : '—'}</span></div>
                <div className="flex items-center justify-between text-lg"><span className="font-bold">Gesamt</span><span className="font-bold text-pizza-red">{total.toFixed(2).replace('.', ',')} €</span></div>
              </div>
              <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}