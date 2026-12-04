import { useEffect, useState } from 'react'
import { Check, Minus, Plus, ShoppingBag, X } from 'lucide-react'
import { MenuItem, Topping } from '../types'
import { useCart } from '../context/CartContext'

interface Props {
  item: MenuItem
  toppings: Topping[]
}

const getValidPrice = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null
  const price = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(price) && price >= 0 ? price : null
}

const formatPrice = (value: unknown): string => {
  const price = getValidPrice(value)
  return price === null ? 'Preis fehlt' : `${price.toFixed(2).replace('.', ',')} €`
}

const SERIF = { fontFamily: "'Playfair Display', Georgia, serif" }

const SCALLOP = (() => {
  const points: string[] = []
  const spikes = 22
  for (let index = 0; index < spikes * 2; index += 1) {
    const radius = index % 2 === 0 ? 50 : 44
    const angle = (Math.PI * index) / spikes
    points.push(`${50 + radius * Math.cos(angle)},${50 + radius * Math.sin(angle)}`)
  }
  return points.join(' ')
})()

const splitIngredients = (value: string | null | undefined) =>
  (value || '').split(/[,;·]/).map(part => part.trim()).filter(Boolean)

function PlateImage({ item, size, filterId }: { item: MenuItem; size: string; filterId: string }) {
  return (
    <div className={`relative ${size}`}>
      <svg viewBox="0 0 200 200" className="absolute inset-[-9%] h-[118%] w-[118%]" aria-hidden>
        <defs>
          <filter id={filterId} x="-20%" y="-20%" width="140%" height="140%">
            <feTurbulence type="fractalNoise" baseFrequency="0.1" numOctaves="3" seed="4" />
            <feDisplacementMap in="SourceGraphic" scale="12" />
          </filter>
        </defs>
        <circle cx="100" cy="100" r="90" fill="#ebe7e1" filter={`url(#${filterId})`} />
      </svg>
      <div className="absolute inset-0 overflow-hidden rounded-full shadow-[0_18px_40px_-12px_rgba(0,0,0,0.45)] ring-4 ring-white">
        {item.image_url ? (
          <img
            src={item.image_url}
            alt={item.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:rotate-[14deg] group-hover:scale-110"
          />
        ) : (
          <div className="grid h-full w-full place-items-center bg-pizza-cream-dark/60 text-4xl" aria-hidden="true">🍕</div>
        )}
      </div>
    </div>
  )
}

export default function PizzaCard({ item, toppings }: Props) {
  const [selected, setSelected] = useState(false)
  const [selectedVariantId, setSelectedVariantId] = useState(item.menu_item_variants[0]?.id || '')
  const [quantity, setQuantity] = useState(1)
  const [selectedToppings, setSelectedToppings] = useState<Topping[]>([])
  const [added, setAdded] = useState(false)
  const { addItem } = useCart()

  const variants = item.menu_item_variants.filter(variant => variant.is_active)
  const selectedVariant = variants.find(variant => variant.id === selectedVariantId) || variants[0]
  const isPizza = item.menu_categories?.slug === 'pizza'
  const availableToppings = isPizza ? toppings.filter(topping => topping.is_active) : []
  const unitPrice = getValidPrice(selectedVariant?.price)
  const toppingsTotal = selectedToppings.reduce((sum, topping) => sum + (getValidPrice(topping.price) ?? 0), 0)
  const total = unitPrice === null ? null : Math.round((unitPrice + toppingsTotal) * 100) * quantity / 100
  const startingPrice = variants
    .map(variant => getValidPrice(variant.price))
    .filter((price): price is number => price !== null)
    .sort((a, b) => a - b)[0]
  const ingredients = splitIngredients(item.ingredients)

  useEffect(() => {
    if (!selected) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setSelected(false) }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [selected])

  const toggleTopping = (topping: Topping) => {
    setSelectedToppings(current => current.some(selectedTopping => selectedTopping.id === topping.id)
      ? current.filter(selectedTopping => selectedTopping.id !== topping.id)
      : [...current, topping])
  }

  const handleAddToCart = () => {
    if (!selectedVariant || unitPrice === null || quantity < 1 || quantity > 20) return
    if (selectedToppings.some(topping => getValidPrice(topping.price) === null)) return

    addItem(item, selectedVariant, selectedToppings, quantity)
    setAdded(true)
    window.setTimeout(() => {
      setAdded(false)
      setSelected(false)
      setSelectedToppings([])
      setQuantity(1)
    }, 1200)
  }

  return (
    <>
      {/* ====================== Karte ====================== */}
      <article
        className="group relative mt-24 flex h-full cursor-pointer flex-col rounded-[2rem] bg-white px-5 pb-5 text-center shadow-sm ring-1 ring-black/5 transition-all duration-500 hover:-translate-y-2 hover:shadow-2xl hover:shadow-pizza-red/10"
        onClick={() => setSelected(true)}
      >
        <div className="relative mx-auto -mt-24 mb-4">
          <PlateImage item={item} size="h-44 w-44 sm:h-48 sm:w-48" filterId={`pc-brush-${item.id}`} />

          {/* Preis-Badge */}
          <div className="absolute -right-6 top-1 h-[4.6rem] w-[4.6rem] transition-transform duration-500 group-hover:rotate-12 group-hover:scale-110">
            <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full drop-shadow-lg" aria-hidden>
              <polygon points={SCALLOP} fill="#d6281e" />
            </svg>
            <div className="absolute inset-[12%] grid place-items-center rounded-full border-[1.5px] border-white/90 text-center text-white">
              {startingPrice === undefined ? (
                <span className="px-1 text-[10px] font-semibold leading-tight">Preis fehlt</span>
              ) : (
                <span className="leading-none">
                  <span className="block text-[9px] font-semibold uppercase tracking-widest text-white/85">ab</span>
                  <span className="block text-sm font-bold">{formatPrice(startingPrice).replace(' €', '')}</span>
                  <span className="block text-[10px] font-semibold">€</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {item.menu_categories?.name && (
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.35em] text-pizza-charcoal/45">{item.menu_categories.name}</p>
        )}
        <h3 style={SERIF} className="text-2xl font-bold leading-tight text-pizza-charcoal transition-colors duration-300 group-hover:text-pizza-red">{item.name}</h3>
        {item.description && <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-gray-500 line-clamp-2">{item.description}</p>}

        {ingredients.length > 0 && (
          <ul className="mt-3 flex flex-wrap justify-center gap-1.5">
            {ingredients.slice(0, 4).map(ingredient => (
              <li key={ingredient} className="rounded-full bg-pizza-cream px-2.5 py-0.5 text-[11px] font-medium text-pizza-charcoal/70">{ingredient}</li>
            ))}
            {ingredients.length > 4 && <li className="rounded-full bg-pizza-cream px-2.5 py-0.5 text-[11px] font-medium text-pizza-charcoal/50">+{ingredients.length - 4}</li>}
          </ul>
        )}

        <div className="mt-auto pt-5">
          <div className="flex items-center justify-between gap-3 border-t-2 border-dashed border-pizza-cream-dark/70 pt-4">
            <div className="flex min-w-0 flex-wrap gap-1.5 text-left">
              {variants.length ? variants.map(variant => (
                <span key={variant.id} className="inline-flex items-baseline gap-1 rounded-lg bg-pizza-charcoal/[0.04] px-2 py-1 text-xs">
                  <span className="font-semibold text-pizza-charcoal">{variant.name}</span>
                  <span className="font-bold text-pizza-red">{formatPrice(variant.price)}</span>
                </span>
              )) : <span className="text-xs text-red-700">Keine Variante verfügbar</span>}
            </div>
            <button
              type="button"
              onClick={event => { event.stopPropagation(); setSelected(true) }}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-pizza-red text-white shadow-lg shadow-pizza-red/30 transition-all duration-300 hover:rotate-90 hover:bg-pizza-red-dark active:scale-90"
              aria-label={`${item.name} auswählen`}
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>
        </div>
      </article>

      {/* ====================== Auswahl-Fenster ====================== */}
      {selected && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm animate-fade-in sm:items-center sm:p-4"
          onClick={event => { if (event.target === event.currentTarget) setSelected(false) }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby={`item-${item.id}-title`}
            className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[2rem] bg-white shadow-2xl animate-slide-up sm:rounded-[2rem] md:grid md:max-h-[88vh] md:grid-cols-[0.95fr_1.05fr]"
          >
            {/* linke Seite – dunkel wie der Hero */}
            <div className="relative shrink-0 overflow-hidden bg-[#232323] px-6 pb-6 pt-8 text-center text-white md:flex md:flex-col md:items-center md:justify-center md:px-8 md:py-10">
              <div aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.06),transparent_50%),radial-gradient(circle_at_80%_90%,rgba(200,35,27,0.18),transparent_55%)]" />
              <button
                type="button"
                onClick={() => setSelected(false)}
                className="absolute right-4 top-4 z-10 grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white ring-1 ring-white/15 transition hover:bg-white hover:text-pizza-charcoal md:hidden"
                aria-label="Schließen"
              >
                <X className="h-5 w-5" />
              </button>
              <div className="relative mx-auto mb-5 flex justify-center">
                <PlateImage item={item} size="h-32 w-32 sm:h-40 sm:w-40 md:h-56 md:w-56" filterId={`pc-modal-brush-${item.id}`} />
              </div>
              <div className="relative">
                {item.menu_categories?.name && <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.4em] text-white/50">{item.menu_categories.name}</p>}
                <h2 id={`item-${item.id}-title`} style={SERIF} className="text-3xl font-bold uppercase leading-tight text-pizza-red md:text-4xl">{item.name}</h2>
                {item.description && <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-white/75">{item.description}</p>}
                {ingredients.length > 0 && (
                  <ul className="mt-4 hidden flex-wrap justify-center gap-1.5 sm:flex">
                    {ingredients.map(ingredient => (
                      <li key={ingredient} className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] text-white/80 ring-1 ring-white/10">{ingredient}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {/* rechte Seite – Auswahl */}
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="hidden items-center justify-between border-b border-pizza-cream-dark/60 px-6 py-4 md:flex">
                <p className="text-xs font-semibold uppercase tracking-[0.35em] text-pizza-charcoal/50">Zusammenstellen</p>
                <button type="button" onClick={() => setSelected(false)} className="grid h-9 w-9 place-items-center rounded-full bg-pizza-cream text-pizza-charcoal transition hover:bg-pizza-red hover:text-white" aria-label="Schließen">
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
                {ingredients.length > 0 && (
                  <div className="sm:hidden">
                    <p className="mb-1 text-xs font-semibold uppercase tracking-widest text-gray-400">Zutaten</p>
                    <p className="text-sm text-pizza-charcoal">{item.ingredients}</p>
                  </div>
                )}

                <div>
                  <p style={SERIF} className="mb-3 text-lg font-bold text-pizza-charcoal">Größe wählen</p>
                  {variants.length ? (
                    <div className="grid grid-cols-2 gap-3">
                      {variants.map(variant => {
                        const active = selectedVariant?.id === variant.id
                        return (
                          <button
                            key={variant.id}
                            type="button"
                            onClick={() => setSelectedVariantId(variant.id)}
                            disabled={getValidPrice(variant.price) === null}
                            aria-pressed={active}
                            className={`relative rounded-2xl border-2 p-4 text-center transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-50 ${
                              active ? 'border-pizza-red bg-pizza-red text-white shadow-lg shadow-pizza-red/25' : 'border-pizza-cream-dark bg-white hover:-translate-y-0.5 hover:border-pizza-red/50'
                            }`}
                          >
                            {active && <span className="absolute right-2 top-2 grid h-5 w-5 place-items-center rounded-full bg-white text-pizza-red"><Check className="h-3 w-3" /></span>}
                            <span className="block text-lg font-bold">{variant.name}</span>
                            <span className={`text-sm font-semibold ${active ? 'text-white/90' : 'text-pizza-red'}`}>{formatPrice(variant.price)}</span>
                          </button>
                        )
                      })}
                    </div>
                  ) : <p role="alert" className="text-sm text-red-700">Für dieses Gericht ist keine aktive Preisvariante verfügbar.</p>}
                </div>

                {availableToppings.length > 0 && (
                  <div>
                    <div className="mb-3 flex items-baseline justify-between">
                      <p style={SERIF} className="text-lg font-bold text-pizza-charcoal">Extras</p>
                      {selectedToppings.length > 0 && <span className="text-xs font-semibold text-pizza-green">{selectedToppings.length} gewählt · +{formatPrice(toppingsTotal)}</span>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {availableToppings.map(topping => {
                        const isSelected = selectedToppings.some(selectedTopping => selectedTopping.id === topping.id)
                        const price = getValidPrice(topping.price)
                        return (
                          <button
                            key={topping.id}
                            type="button"
                            onClick={() => toggleTopping(topping)}
                            disabled={price === null}
                            aria-pressed={isSelected}
                            className={`inline-flex items-center gap-1.5 rounded-full border-2 px-3.5 py-1.5 text-sm transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${
                              isSelected ? 'border-pizza-green bg-pizza-green text-white' : 'border-pizza-cream-dark bg-white text-pizza-charcoal hover:border-pizza-green/60'
                            }`}
                          >
                            {isSelected ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5 text-gray-400" />}
                            <span className="font-medium">{topping.name}</span>
                            <span className={`text-xs ${isSelected ? 'text-white/85' : 'text-gray-400'}`}>{price === null ? 'Preis fehlt' : `+${formatPrice(price)}`}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between rounded-2xl bg-pizza-cream/70 px-4 py-3">
                  <p style={SERIF} className="text-lg font-bold text-pizza-charcoal">Menge</p>
                  <div className="flex items-center gap-1 rounded-full bg-white p-1 shadow-sm ring-1 ring-black/5">
                    <button type="button" onClick={() => setQuantity(current => Math.max(1, current - 1))} disabled={quantity <= 1} className="grid h-9 w-9 place-items-center rounded-full text-pizza-charcoal transition hover:bg-pizza-red hover:text-white disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-pizza-charcoal" aria-label="Menge verringern">
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="w-8 text-center text-lg font-bold tabular-nums" aria-live="polite">{quantity}</span>
                    <button type="button" onClick={() => setQuantity(current => Math.min(20, current + 1))} disabled={quantity >= 20} className="grid h-9 w-9 place-items-center rounded-full text-pizza-charcoal transition hover:bg-pizza-red hover:text-white disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-pizza-charcoal" aria-label="Menge erhöhen">
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="shrink-0 border-t border-pizza-cream-dark/60 bg-white px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
                <button
                  type="button"
                  onClick={handleAddToCart}
                  disabled={added || total === null}
                  className={`flex w-full items-center justify-between gap-3 rounded-2xl px-5 py-4 text-lg font-bold text-white transition-all duration-300 active:scale-[0.98] disabled:cursor-not-allowed ${
                    added ? 'bg-pizza-green' : 'bg-pizza-red shadow-xl shadow-pizza-red/25 hover:bg-pizza-red-dark'
                  } ${total === null ? 'opacity-50' : ''}`}
                >
                  {added ? (
                    <span className="flex w-full items-center justify-center gap-2"><Check className="h-5 w-5" /> Hinzugefügt!</span>
                  ) : total === null ? (
                    <span className="w-full text-center">Preis nicht verfügbar</span>
                  ) : (
                    <>
                      <span className="flex items-center gap-2"><ShoppingBag className="h-5 w-5" /> In den Warenkorb</span>
                      <span className="rounded-xl bg-white/15 px-3 py-1 tabular-nums">{formatPrice(total)}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </>
  )
}