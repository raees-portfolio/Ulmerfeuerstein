import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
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

const MODAL_STYLES = `
  @keyframes pc-fade { from { opacity: 0 } to { opacity: 1 } }
  @keyframes pc-sheet { from { transform: translateY(100%) } to { transform: translateY(0) } }
  @keyframes pc-pop { from { opacity: 0; transform: translateY(16px) scale(.97) } to { opacity: 1; transform: none } }
  @keyframes pc-plate { from { opacity: 0; transform: rotate(-40deg) scale(.8) } to { opacity: 1; transform: none } }
  .pc-overlay { animation: pc-fade .25s ease-out both }
  .pc-panel { animation: pc-sheet .45s cubic-bezier(.2,.8,.2,1) both }
  @media (min-width: 768px) { .pc-panel { animation: pc-pop .35s cubic-bezier(.2,.8,.2,1) both } }
  .pc-plate { animation: pc-plate .7s .1s cubic-bezier(.2,.8,.2,1) both }
  @media (prefers-reduced-motion: reduce) { .pc-overlay, .pc-panel, .pc-plate { animation: none } }
`

function PlateImage({ item, className, filterId, hoverSpin = false }: { item: MenuItem; className: string; filterId: string; hoverSpin?: boolean }) {
  return (
    <div className={`relative ${className}`}>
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
            className={`h-full w-full object-cover transition-transform duration-700 ease-out ${hoverSpin ? 'group-hover:rotate-[14deg] group-hover:scale-110' : ''}`}
          />
        ) : (
          <div className="grid h-full w-full place-items-center bg-pizza-cream-dark/60 text-4xl" aria-hidden="true">🍕</div>
        )}
      </div>
    </div>
  )
}

function SectionTitle({ title, hint, required = false }: { title: string; hint?: string; required?: boolean }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <div>
        <h3 style={SERIF} className="text-lg font-bold text-pizza-charcoal">{title}</h3>
        {hint && <p className="text-xs text-gray-400">{hint}</p>}
      </div>
      <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${required ? 'bg-pizza-red/10 text-pizza-red' : 'bg-gray-100 text-gray-500'}`}>
        {required ? 'Pflicht' : 'Optional'}
      </span>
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

  /* ====================== Bestell-Fenster ====================== */
  const modal = (
    <div
      className="pc-overlay fixed inset-0 z-[100] flex items-end justify-center bg-black/70 backdrop-blur-sm md:items-center md:p-6"
      onClick={event => {
        // Klicks im Fenster nicht bis zur Karte durchreichen (sonst öffnet sie sich sofort wieder)
        event.stopPropagation()
        if (event.target === event.currentTarget) setSelected(false)
      }}
    >
      <style>{MODAL_STYLES}</style>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={`item-${item.id}-title`}
        className="pc-panel flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[1.75rem] bg-white shadow-2xl md:grid md:max-h-[86vh] md:max-w-4xl md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] md:rounded-[2rem]"
      >
        {/* ---------- Produkt (dunkel, wie der Hero) ---------- */}
        <div className="relative shrink-0 overflow-hidden bg-[#232323] text-white">
          <div aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_25%_20%,rgba(255,255,255,0.07),transparent_50%),radial-gradient(circle_at_85%_95%,rgba(214,40,30,0.25),transparent_55%)]" />

          {/* Griff + Schließen (Handy) */}
          <div aria-hidden className="relative mx-auto mt-2.5 h-1.5 w-11 rounded-full bg-white/25 md:hidden" />
          <button
            type="button"
            onClick={() => setSelected(false)}
            className="absolute right-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white ring-1 ring-white/15 transition hover:bg-white hover:text-pizza-charcoal md:hidden"
            aria-label="Schließen"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="relative flex items-center gap-4 px-5 pb-5 pt-3 md:h-full md:flex-col md:justify-center md:gap-0 md:px-8 md:py-10 md:text-center">
            <div className="pc-plate shrink-0 p-2 md:mb-7 md:p-0">
              <PlateImage item={item} className="h-24 w-24 md:h-60 md:w-60" filterId={`pc-modal-${item.id}`} />
            </div>
            <div className="min-w-0 flex-1 md:flex-none">
              {item.menu_categories?.name && (
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.35em] text-white/50 md:text-[11px]">{item.menu_categories.name}</p>
              )}
              <h2 id={`item-${item.id}-title`} style={SERIF} className="break-words text-2xl font-bold leading-tight text-white md:text-4xl">
                {item.name}
              </h2>
              {item.description && <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-white/70 md:line-clamp-none md:mx-auto md:max-w-xs">{item.description}</p>}
              {ingredients.length > 0 && (
                <ul className="mt-5 hidden flex-wrap justify-center gap-1.5 md:flex">
                  {ingredients.map(ingredient => (
                    <li key={ingredient} className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] text-white/80 ring-1 ring-white/10">{ingredient}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        {/* ---------- Auswahl ---------- */}
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="hidden shrink-0 items-center justify-between border-b border-gray-100 px-7 py-4 md:flex">
            <p className="text-[11px] font-semibold uppercase tracking-[0.35em] text-gray-400">Zusammenstellen</p>
            <button type="button" onClick={() => setSelected(false)} className="grid h-9 w-9 place-items-center rounded-full bg-gray-100 text-pizza-charcoal transition hover:rotate-90 hover:bg-pizza-red hover:text-white" aria-label="Schließen">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-7 overflow-y-auto overscroll-contain px-5 py-6 md:px-7">
            {ingredients.length > 0 && (
              <div className="md:hidden">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.25em] text-gray-400">Zutaten</p>
                <ul className="flex flex-wrap gap-1.5">
                  {ingredients.map(ingredient => (
                    <li key={ingredient} className="rounded-full bg-pizza-cream px-2.5 py-1 text-xs text-pizza-charcoal/75">{ingredient}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Größe */}
            <div>
              <SectionTitle title="Größe" hint="Bitte eine auswählen" required />
              {variants.length ? (
                <div className={`grid gap-2.5 ${variants.length >= 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
                  {variants.map(variant => {
                    const active = selectedVariant?.id === variant.id
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        onClick={() => setSelectedVariantId(variant.id)}
                        disabled={getValidPrice(variant.price) === null}
                        aria-pressed={active}
                        className={`relative min-w-0 rounded-2xl border-2 px-3 py-3.5 text-left transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${
                          active ? 'border-pizza-red bg-pizza-red/[0.06] shadow-[0_8px_24px_-12px_rgba(214,40,30,0.6)]' : 'border-gray-200 bg-white hover:border-gray-300'
                        }`}
                      >
                        <span className={`absolute right-2.5 top-2.5 grid h-5 w-5 place-items-center rounded-full border-2 transition-all ${active ? 'border-pizza-red bg-pizza-red text-white' : 'border-gray-300'}`}>
                          {active && <Check className="h-3 w-3" strokeWidth={3} />}
                        </span>
                        <span className="block truncate pr-6 text-[15px] font-bold text-pizza-charcoal">{variant.name}</span>
                        <span className={`mt-0.5 block text-sm font-semibold ${active ? 'text-pizza-red' : 'text-gray-500'}`}>{formatPrice(variant.price)}</span>
                      </button>
                    )
                  })}
                </div>
              ) : <p role="alert" className="text-sm text-red-700">Für dieses Gericht ist keine aktive Preisvariante verfügbar.</p>}
            </div>

            {/* Extras */}
            {availableToppings.length > 0 && (
              <div>
                <SectionTitle
                  title="Extras"
                  hint={selectedToppings.length ? `${selectedToppings.length} gewählt · +${formatPrice(toppingsTotal)}` : 'Mach sie zu deiner Pizza'}
                />
                <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200">
                  {availableToppings.map(topping => {
                    const isSelected = selectedToppings.some(selectedTopping => selectedTopping.id === topping.id)
                    const price = getValidPrice(topping.price)
                    return (
                      <li key={topping.id}>
                        <button
                          type="button"
                          onClick={() => toggleTopping(topping)}
                          disabled={price === null}
                          aria-pressed={isSelected}
                          className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${isSelected ? 'bg-pizza-red/[0.04]' : 'hover:bg-gray-50'}`}
                        >
                          <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 transition-all ${isSelected ? 'border-pizza-red bg-pizza-red text-white' : 'border-gray-300'}`}>
                            {isSelected && <Check className="h-3 w-3" strokeWidth={3} />}
                          </span>
                          <span className={`min-w-0 flex-1 truncate text-sm ${isSelected ? 'font-semibold text-pizza-charcoal' : 'text-pizza-charcoal/85'}`}>{topping.name}</span>
                          <span className="shrink-0 text-sm tabular-nums text-gray-500">{price === null ? 'Preis fehlt' : `+ ${formatPrice(price)}`}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </div>

          {/* ---------- Fixe Leiste unten ---------- */}
          <div className="shrink-0 border-t border-gray-100 bg-white px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3.5 shadow-[0_-12px_30px_-20px_rgba(0,0,0,0.25)] md:px-7 md:pb-5">
            <div className="flex items-center gap-3">
              <div className="flex h-14 shrink-0 items-center rounded-full border border-gray-200 bg-white px-1">
                <button type="button" onClick={() => setQuantity(current => Math.max(1, current - 1))} disabled={quantity <= 1} className="grid h-11 w-11 place-items-center rounded-full text-pizza-charcoal transition hover:bg-gray-100 disabled:opacity-30 disabled:hover:bg-transparent" aria-label="Menge verringern">
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-7 text-center text-lg font-bold tabular-nums" aria-live="polite">{quantity}</span>
                <button type="button" onClick={() => setQuantity(current => Math.min(20, current + 1))} disabled={quantity >= 20} className="grid h-11 w-11 place-items-center rounded-full text-pizza-charcoal transition hover:bg-gray-100 disabled:opacity-30 disabled:hover:bg-transparent" aria-label="Menge erhöhen">
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleAddToCart}
                disabled={added || total === null}
                className={`flex h-14 min-w-0 flex-1 items-center justify-between gap-2 rounded-full pl-5 pr-2 font-bold text-white transition-all duration-300 active:scale-[0.98] disabled:cursor-not-allowed ${
                  added ? 'bg-pizza-green' : 'bg-pizza-red shadow-lg shadow-pizza-red/30 hover:bg-pizza-red-dark'
                } ${total === null ? 'opacity-50' : ''}`}
              >
                {added ? (
                  <span className="flex w-full items-center justify-center gap-2 pr-3"><Check className="h-5 w-5" /> Hinzugefügt</span>
                ) : total === null ? (
                  <span className="w-full truncate pr-3 text-center">Preis nicht verfügbar</span>
                ) : (
                  <>
                    <span className="flex min-w-0 items-center gap-2">
                      <ShoppingBag className="h-5 w-5 shrink-0" />
                      <span className="truncate">Hinzufügen</span>
                    </span>
                    <span className="shrink-0 rounded-full bg-white/20 px-3.5 py-2 text-[15px] tabular-nums">{formatPrice(total)}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  )

  return (
    <>
      {/* ====================== Karte ====================== */}
      <article
        className="group relative mt-24 flex h-full cursor-pointer flex-col rounded-[2rem] bg-white px-5 pb-5 text-center shadow-sm ring-1 ring-black/5 transition-all duration-500 hover:-translate-y-2 hover:shadow-2xl hover:shadow-pizza-red/10"
        onClick={() => setSelected(true)}
      >
        <div className="relative mx-auto -mt-24 mb-4">
          <PlateImage item={item} className="h-44 w-44 sm:h-48 sm:w-48" filterId={`pc-brush-${item.id}`} hoverSpin />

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

      {/* Das Fenster wird direkt an <body> gehängt – so kann es nie im Karussell abgeschnitten werden */}
      {selected && createPortal(modal, document.body)}
    </>
  )
}