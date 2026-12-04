
import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Search, UtensilsCrossed, ChevronRight } from 'lucide-react'
import Header from '../components/Header'
import Footer from '../components/Footer'
import PizzaCard from '../components/PizzaCard'
import { supabase } from '../lib/supabase'
import { MenuCategory, MenuItem, Topping } from '../types'

export default function Menu() {
  const [searchParams] = useSearchParams()
  const [categories, setCategories] = useState<MenuCategory[]>([])
  const [items, setItems] = useState<MenuItem[]>([])
  const [toppings, setToppings] = useState<Topping[]>([])
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [search, setSearch] = useState(searchParams.get('search') || '')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadMenu = useCallback(async () => {
    const [categoryResult, itemResult, toppingResult] = await Promise.all([
      supabase
        .from('menu_categories')
        .select('*')
        .eq('is_active', true)
        .order('sort_order'),

      supabase
        .from('menu_items')
        .select('*, menu_categories!inner(name, slug), menu_item_variants!inner(*)')
        .eq('is_active', true)
        .eq('menu_categories.is_active', true)
        .eq('menu_item_variants.is_active', true)
        .order('sort_order'),

      supabase
        .from('toppings')
        .select('*')
        .eq('is_active', true)
        .order('sort_order'),
    ])

    if (categoryResult.error || itemResult.error || toppingResult.error) {
      setError(
        'Die Speisekarte kann gerade nicht geladen werden. Bitte versuche es später erneut.'
      )
    } else {
      setError('')

      setCategories(categoryResult.data as MenuCategory[])

      setItems(
        (itemResult.data as MenuItem[]).map(item => ({
          ...item,
          menu_item_variants: [...(item.menu_item_variants || [])].sort(
            (a, b) => a.sort_order - b.sort_order
          ),
        }))
      )

      setToppings(toppingResult.data as Topping[])
    }

    setLoading(false)
  }, [])

  useEffect(() => {
    void loadMenu()

    const channel = supabase
      .channel('public-menu')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'menu_categories' },
        () => void loadMenu()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'menu_items' },
        () => void loadMenu()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'menu_item_variants' },
        () => void loadMenu()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'toppings' },
        () => void loadMenu()
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [loadMenu])

  const normalizedSearch = search.trim().toLocaleLowerCase('de-DE')

  const visibleItems = items.filter(item => {
    const matchesCategory =
      selectedCategory === 'all' || item.category_id === selectedCategory

    const searchableText = `
      ${item.name}
      ${item.description}
      ${item.ingredients}
      ${item.menu_categories?.name || ''}
    `.toLocaleLowerCase('de-DE')

    return (
      matchesCategory &&
      (!normalizedSearch || searchableText.includes(normalizedSearch))
    )
  })

  const displayedCategories =
    selectedCategory === 'all'
      ? categories
      : categories.filter(category => category.id === selectedCategory)

  return (
    <div className="customer-page min-h-screen bg-pizza-cream">
      <Header />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-28 pb-20">

        {/* Page heading */}
        <div className="mb-10">
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-pizza-red transition-colors"
          >
            Startseite
            <ChevronRight className="w-4 h-4" />
            <span className="text-pizza-charcoal font-medium">Speisekarte</span>
          </Link>

          <div className="mt-7 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
            <div>
              <span className="inline-flex items-center gap-2 text-pizza-red text-sm font-bold uppercase tracking-widest mb-3">
                <UtensilsCrossed className="w-4 h-4" />
                Mit Liebe zubereitet
              </span>

              <h1 className="font-display font-bold text-4xl sm:text-5xl text-pizza-charcoal">
                Unsere Speisekarte
              </h1>

              <p className="text-gray-500 mt-3 max-w-xl leading-relaxed">
                Entdecke unsere frisch zubereiteten Pizzen und leckeren
                Spezialitäten. Finde deinen neuen Favoriten.
              </p>
            </div>

            {/* Search */}
            <div className="w-full lg:max-w-sm">
              <label className="relative block">
                <span className="sr-only">Speisekarte durchsuchen</span>

                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 pointer-events-none" />

                <input
                  value={search}
                  onChange={event => setSearch(event.target.value)}
                  placeholder="Pizza oder Zutat suchen ..."
                  className="w-full h-13 pl-12 pr-4 rounded-2xl bg-white border border-pizza-cream-dark/70 shadow-sm text-pizza-charcoal placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-pizza-red/20 focus:border-pizza-red transition-all"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Category navigation */}
        <div className="mb-9">
          <div
            className="category-scroll flex items-center gap-2.5 overflow-x-auto pb-3"
            role="tablist"
            aria-label="Speisekarten-Kategorien"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategory === 'all'}
              onClick={() => setSelectedCategory('all')}
              className={`shrink-0 px-5 py-3 rounded-full text-sm font-semibold transition-all ${
                selectedCategory === 'all'
                  ? 'bg-pizza-red text-white shadow-md shadow-pizza-red/20'
                  : 'bg-white text-gray-600 border border-pizza-cream-dark/60 hover:border-pizza-red/40 hover:text-pizza-red'
              }`}
            >
              Alle Gerichte
            </button>

            {categories.map(category => (
              <button
                key={category.id}
                type="button"
                role="tab"
                aria-selected={selectedCategory === category.id}
                onClick={() => setSelectedCategory(category.id)}
                className={`shrink-0 px-5 py-3 rounded-full text-sm font-semibold transition-all ${
                  selectedCategory === category.id
                    ? 'bg-pizza-red text-white shadow-md shadow-pizza-red/20'
                    : 'bg-white text-gray-600 border border-pizza-cream-dark/60 hover:border-pizza-red/40 hover:text-pizza-red'
                }`}
              >
                {category.name}
              </button>
            ))}
          </div>
        </div>

        {/* Menu content */}
        {loading ? (
          <div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
            aria-label="Speisekarte wird geladen"
          >
            {Array.from({ length: 6 }, (_, index) => (
              <div
                key={index}
                className="overflow-hidden rounded-3xl border border-pizza-cream-dark/60 bg-white"
              >
                <div className="aspect-[4/3] skeleton-shimmer" />

                <div className="p-5 space-y-3">
                  <div className="h-5 w-2/3 rounded-lg skeleton-shimmer" />
                  <div className="h-3 w-full rounded skeleton-shimmer" />
                  <div className="h-3 w-1/2 rounded skeleton-shimmer" />
                  <div className="h-10 w-full rounded-xl skeleton-shimmer mt-4" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div
            role="alert"
            className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-5"
          >
            {error}
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="bg-white rounded-3xl border border-pizza-cream-dark/60 px-5 py-16 text-center">
            <div className="w-16 h-16 rounded-full bg-pizza-cream mx-auto flex items-center justify-center mb-5">
              <Search className="w-7 h-7 text-gray-400" />
            </div>

            <h2 className="font-display font-bold text-xl text-pizza-charcoal">
              Keine Gerichte gefunden
            </h2>

            <p className="text-gray-500 mt-2">
              {items.length
                ? 'Versuche einen anderen Suchbegriff oder wähle eine andere Kategorie.'
                : 'Unsere Speisekarte ist momentan leer.'}
            </p>

            {(search || selectedCategory !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  setSelectedCategory('all')
                }}
                className="mt-5 text-pizza-red font-semibold hover:underline"
              >
                Filter zurücksetzen
              </button>
            )}
          </div>
        ) : (
          <div key={selectedCategory} className="space-y-12 animate-fade-in">
            {displayedCategories.map(category => {
              const categoryItems = visibleItems.filter(
                item => item.category_id === category.id
              )

              if (!categoryItems.length) return null

              return (
                <section
                  key={category.id}
                  aria-labelledby={`category-${category.id}`}
                >
                  <div className="flex items-center justify-between gap-4 mb-5">
                    <div>
                      <h2
                        id={`category-${category.id}`}
                        className="font-display font-bold text-2xl sm:text-3xl text-pizza-charcoal"
                      >
                        {category.name}
                      </h2>
                      <p className="text-sm text-gray-400 mt-1">
                        Entdecke unsere Auswahl
                      </p>
                    </div>

                    <span className="shrink-0 text-xs sm:text-sm font-semibold text-gray-500 bg-white border border-pizza-cream-dark/60 rounded-full px-3 py-2">
                      {categoryItems.length}{' '}
                      {categoryItems.length === 1 ? 'Gericht' : 'Gerichte'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {categoryItems.map(item => (
                      <PizzaCard
                        key={item.id}
                        item={item}
                        toppings={toppings}
                      />
                    ))}
                  </div>
                </section>
              )
            })}
          </div>
        )}
      </main>

      <Footer />
    </div>
  )
}
