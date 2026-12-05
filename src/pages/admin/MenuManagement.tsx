import { useState } from 'react'
import {
  Check, Edit3, Eye, EyeOff, FolderOpen, ImageIcon, LayoutGrid, Plus, ScanLine, Search, Sparkles, Trash2, Upload, X,
} from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { MenuCategory, MenuItem, Topping } from '../../types'
import { recognize } from 'tesseract.js'

interface Props {
  categories: MenuCategory[]
  items: MenuItem[]
  toppings: Topping[]
  onReload: () => Promise<void>
}

interface VariantForm {
  name: string
  price: string
}

interface ImportedItem {
  categoryId: string
  name: string
  price: string
}

type Section = 'items' | 'categories' | 'toppings' | 'import'

const euro = (value: unknown) => `${Number(value).toFixed(2).replace('.', ',')} €`

/* ───────────── kleine Bausteine ───────────── */

function Switch({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 ${checked ? 'bg-pizza-green' : 'bg-gray-300'}`}
    >
      <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200 ${checked ? 'translate-x-[1.375rem]' : 'translate-x-0.5'}`} />
    </button>
  )
}

function IconButton({ onClick, title, danger = false, children }: { onClick: () => void; title: string; danger?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className={`grid h-9 w-9 place-items-center rounded-xl text-gray-500 transition ${danger ? 'hover:bg-red-50 hover:text-red-600' : 'hover:bg-pizza-red/10 hover:text-pizza-red'}`}
    >
      {children}
    </button>
  )
}

function Panel({ title, subtitle, action, children }: { title: string; subtitle?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5 sm:p-6">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-pizza-charcoal">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-gray-500">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

function Alert({ children }: { children: React.ReactNode }) {
  return <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">{children}</p>
}

/* ───────────── Hauptkomponente ───────────── */

export default function MenuManagement({ categories, items, toppings, onReload }: Props) {
  const [section, setSection] = useState<Section>('items')
  const [categoryName, setCategoryName] = useState('')
  const [categoryError, setCategoryError] = useState('')
  const [savingCategory, setSavingCategory] = useState(false)
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [itemSearch, setItemSearch] = useState('')
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null)
  const [creatingItem, setCreatingItem] = useState(false)
  const [error, setError] = useState('')
  const [editingToppingId, setEditingToppingId] = useState<string | null>(null)
  const [toppingName, setToppingName] = useState('')
  const [toppingPrice, setToppingPrice] = useState('')
  const [toppingError, setToppingError] = useState('')
  const [savingTopping, setSavingTopping] = useState(false)
  const [importFile, setImportFile] = useState<File | null>(null)
  const [importing, setImporting] = useState(false)
  const [savingImport, setSavingImport] = useState(false)
  const [importError, setImportError] = useState('')
  const [importItems, setImportItems] = useState<ImportedItem[]>([])

  const addCategory = async (event: React.FormEvent) => {
    event.preventDefault()
    setCategoryError('')
    const name = categoryName.trim()
    const slug = name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    if (name.length < 2 || !slug) {
      setCategoryError('Bitte einen gültigen Kategorienamen eingeben.')
      return
    }
    setSavingCategory(true)
    const { error: saveError } = await supabase.from('menu_categories').insert({
      name,
      slug,
      sort_order: categories.length * 10 + 10,
    })
    if (saveError) setCategoryError(saveError.code === '23505' ? 'Diese Kategorie gibt es bereits.' : 'Kategorie konnte nicht gespeichert werden.')
    else {
      setCategoryName('')
      await onReload()
    }
    setSavingCategory(false)
  }

  const toggleCategory = async (category: MenuCategory) => {
    const { error: saveError } = await supabase.from('menu_categories').update({
      is_active: !category.is_active,
      updated_at: new Date().toISOString(),
    }).eq('id', category.id)
    if (saveError) setCategoryError('Kategorie konnte nicht aktualisiert werden.')
    else await onReload()
  }

  const toggleItem = async (item: MenuItem) => {
    const { error: saveError } = await supabase.from('menu_items').update({
      is_active: !item.is_active,
      updated_at: new Date().toISOString(),
    }).eq('id', item.id)
    if (saveError) setError('Gericht konnte nicht aktualisiert werden.')
    else await onReload()
  }

  const saveTopping = async (event: React.FormEvent) => {
    event.preventDefault()
    setToppingError('')
    const name = toppingName.trim()
    const price = Number(toppingPrice.replace(',', '.'))
    if (name.length < 2 || !Number.isFinite(price) || price < 0) {
      setToppingError('Bitte Name und einen gültigen Preis ab 0 eingeben.')
      return
    }
    setSavingTopping(true)
    const query = editingToppingId
      ? supabase.from('toppings').update({ name, price }).eq('id', editingToppingId)
      : supabase.from('toppings').insert({ name, price, sort_order: toppings.length * 10 + 10 })
    const { error: saveError } = await query
    if (saveError) setToppingError('Extra-Belag konnte nicht gespeichert werden.')
    else {
      setEditingToppingId(null)
      setToppingName('')
      setToppingPrice('')
      await onReload()
    }
    setSavingTopping(false)
  }

  const toggleTopping = async (topping: Topping) => {
    const { error: saveError } = await supabase.from('toppings').update({ is_active: !topping.is_active }).eq('id', topping.id)
    if (saveError) setToppingError('Extra-Belag konnte nicht aktualisiert werden.')
    else await onReload()
  }

  const deleteTopping = async (topping: Topping) => {
    if (!window.confirm(`Extra-Belag „${topping.name}“ wirklich endgültig löschen?`)) return
    const { error: deleteError } = await supabase.from('toppings').delete().eq('id', topping.id)
    if (deleteError) setToppingError(deleteError.message)
    else await onReload()
  }

  const deleteCategory = async (category: MenuCategory) => {
    if (!window.confirm(`Kategorie „${category.name}“ und alle enthaltenen Gerichte wirklich endgültig löschen?`)) return
    const { error: deleteError } = await supabase.rpc('admin_delete_menu_category', { p_category_id: category.id })
    if (deleteError) setCategoryError(deleteError.message)
    else await onReload()
  }

  const deleteItem = async (item: MenuItem) => {
    if (!window.confirm(`Gericht „${item.name}“ wirklich endgültig löschen?`)) return
    const { error: deleteError } = await supabase.rpc('admin_delete_menu_item', { p_item_id: item.id })
    if (deleteError) setError(deleteError.message)
    else await onReload()
  }

  const scanMenu = async () => {
    if (!importFile) {
      setImportError('Bitte zuerst ein Foto oder PDF der Speisekarte auswählen.')
      return
    }
    setImporting(true)
    setImportError('')
    setImportItems([])
    try {
      const result = await recognize(importFile, 'deu', {
        logger: () => undefined,
      })
      const defaultCategoryId = categories[0]?.id || ''
      const rows = result.data.text
        .split(/\r?\n/)
        .map(line => line.trim())
        .map(line => line.replace(/\s+/g, ' '))
        .map(line => {
          const priceMatch = line.match(/([0-9]{1,3}[,.][0-9]{2})\s*(?:€|eur)?\s*$/i)
          if (!priceMatch) return null
          const name = line.slice(0, priceMatch.index).replace(/^[0-9]+\s*[.)\-]?\s*/, '').replace(/[.·-]+\s*$/g, '').trim()
          const price = priceMatch[1].replace(',', '.')
          return name.length >= 2 && Number(price) > 0 ? { categoryId: defaultCategoryId, name, price } : null
        })
        .filter((row): row is ImportedItem => Boolean(row))
      setImportItems(rows)
      if (!rows.length) setImportError('Es wurden keine eindeutigen Gericht-Zeilen mit Preisen erkannt. Bitte prüfe Fotoqualität oder füge die Daten manuell hinzu.')
    } catch (scanError) {
      setImportError(scanError instanceof Error ? scanError.message : 'Speisekarte konnte nicht gelesen werden.')
    } finally {
      setImporting(false)
    }
  }

  const saveImportedItems = async () => {
    if (!importItems.length) return
    if (importItems.some(item => !item.categoryId || item.name.trim().length < 2 || !Number.isFinite(Number(item.price)))) {
      setImportError('Bitte alle importierten Zeilen prüfen und gültige Kategorie, Name und Preis setzen.')
      return
    }
    setSavingImport(true)
    setImportError('')
    for (const item of importItems) {
      const { error: saveError } = await supabase.rpc('admin_save_menu_item', {
        p_item_id: null,
        p_category_id: item.categoryId,
        p_name: item.name.trim(),
        p_description: '',
        p_ingredients: '',
        p_image_url: '',
        p_variants: [{ name: 'Standard', price: Number(item.price.replace(',', '.')) }],
      })
      if (saveError) {
        setImportError(saveError.message || 'Mindestens ein Gericht konnte nicht gespeichert werden.')
        setSavingImport(false)
        return
      }
    }
    setSavingImport(false)
    setImportItems([])
    setImportFile(null)
    await onReload()
    setSection('items')
  }

  const startToppingEdit = (topping: Topping) => {
    setEditingToppingId(topping.id)
    setToppingName(topping.name)
    setToppingPrice(String(topping.price))
    setToppingError('')
  }
  const cancelToppingEdit = () => {
    setEditingToppingId(null)
    setToppingName('')
    setToppingPrice('')
  }

  const normalizedSearch = itemSearch.trim().toLocaleLowerCase('de-DE')
  const visibleItems = items.filter(item =>
    (selectedCategory === 'all' || item.category_id === selectedCategory) &&
    (!normalizedSearch || `${item.name} ${item.description} ${item.ingredients}`.toLocaleLowerCase('de-DE').includes(normalizedSearch)))
  const hiddenItems = items.filter(item => !item.is_active).length

  const sections: { id: Section; label: string; icon: typeof LayoutGrid; count?: number }[] = [
    { id: 'items', label: 'Gerichte', icon: LayoutGrid, count: items.length },
    { id: 'categories', label: 'Kategorien', icon: FolderOpen, count: categories.length },
    { id: 'toppings', label: 'Extras', icon: Sparkles, count: toppings.length },
    { id: 'import', label: 'Einscannen', icon: ScanLine },
  ]

  return (
    <div className="space-y-6">
      {/* Kopf */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gray-400">Verwaltung</p>
          <h2 className="font-display text-2xl font-bold text-pizza-charcoal sm:text-3xl">Speisekarte</h2>
          <p className="mt-1 text-sm text-gray-500">
            {items.length} Gerichte · {categories.length} Kategorien · {toppings.length} Extras
            {hiddenItems > 0 && <> · <span className="font-semibold text-gray-600">{hiddenItems} ausgeblendet</span></>}
          </p>
        </div>
        <button
          type="button"
          disabled={!categories.length}
          onClick={() => { setCreatingItem(true); setEditingItem(null); setError('') }}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-pizza-red px-5 py-3 font-bold text-white shadow-lg shadow-pizza-red/25 transition hover:bg-pizza-red-dark active:scale-[0.98] disabled:opacity-50"
        >
          <Plus className="h-5 w-5" /> Neues Gericht
        </button>
      </div>

      {/* Unter-Navigation */}
      <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
        {sections.map(entry => {
          const Icon = entry.icon
          const active = section === entry.id
          return (
            <button
              key={entry.id}
              type="button"
              onClick={() => setSection(entry.id)}
              className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold transition ${active ? 'bg-pizza-charcoal text-white shadow-md' : 'bg-white text-gray-600 ring-1 ring-black/5 hover:text-pizza-charcoal'}`}
            >
              <Icon className="h-4 w-4" />
              {entry.label}
              {entry.count !== undefined && <span className={`rounded-full px-1.5 text-xs ${active ? 'bg-white/20' : 'bg-gray-100'}`}>{entry.count}</span>}
            </button>
          )
        })}
      </nav>

      {/* ───── Gerichte ───── */}
      {section === 'items' && (
        <section className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:px-0 [&::-webkit-scrollbar]:hidden">
              {[{ id: 'all', name: 'Alle', count: items.length }, ...categories.map(category => ({ id: category.id, name: category.name, count: items.filter(item => item.category_id === category.id).length }))].map(entry => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedCategory(entry.id)}
                  className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${selectedCategory === entry.id ? 'bg-pizza-red text-white shadow-md shadow-pizza-red/20' : 'bg-white text-gray-600 ring-1 ring-black/5 hover:text-pizza-red'}`}
                >
                  {entry.name} <span className="opacity-70">{entry.count}</span>
                </button>
              ))}
            </div>
            <div className="relative w-full lg:w-72">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input value={itemSearch} onChange={event => setItemSearch(event.target.value)} placeholder="Gericht suchen" className="input-field pl-10" />
            </div>
          </div>

          {error && <Alert>{error}</Alert>}

          {visibleItems.length ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {visibleItems.map(item => (
                <article key={item.id} className={`group flex flex-col overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-black/5 transition hover:shadow-lg ${item.is_active ? '' : 'opacity-60'}`}>
                  <div className="relative aspect-[16/9] overflow-hidden bg-pizza-cream">
                    {item.image_url ? (
                      <img src={item.image_url} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                    ) : (
                      <div className="grid h-full w-full place-items-center text-gray-300"><ImageIcon className="h-10 w-10" /></div>
                    )}
                    <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-pizza-charcoal shadow-sm">
                      {item.menu_categories?.name || 'Ohne Kategorie'}
                    </span>
                    {!item.is_active && (
                      <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-pizza-charcoal/90 px-2.5 py-1 text-[11px] font-semibold text-white">
                        <EyeOff className="h-3 w-3" /> Ausgeblendet
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <h3 className="font-display text-lg font-bold leading-tight text-pizza-charcoal">{item.name}</h3>
                    <p className="mt-1 line-clamp-2 min-h-[2.5rem] text-sm text-gray-500">{item.description || item.ingredients || <span className="italic text-gray-400">Keine Beschreibung</span>}</p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {(item.menu_item_variants || []).map(variant => (
                        <span key={variant.id} className="inline-flex items-baseline gap-1 rounded-lg bg-pizza-cream px-2 py-1 text-xs">
                          <span className="font-semibold text-pizza-charcoal">{variant.name}</span>
                          <span className="font-bold text-pizza-red">{euro(variant.price)}</span>
                        </span>
                      ))}
                    </div>
                    <div className="mt-auto flex items-center justify-between gap-2 border-t border-gray-100 pt-3 mt-4">
                      <label className="flex items-center gap-2 text-xs font-semibold text-gray-500">
                        <Switch checked={item.is_active} onChange={() => void toggleItem(item)} label={item.is_active ? 'Gericht ausblenden' : 'Gericht einblenden'} />
                        {item.is_active ? 'Sichtbar' : 'Versteckt'}
                      </label>
                      <div className="flex gap-1">
                        <IconButton onClick={() => { setCreatingItem(false); setEditingItem(item); setError('') }} title="Gericht bearbeiten"><Edit3 className="h-4 w-4" /></IconButton>
                        <IconButton onClick={() => void deleteItem(item)} title="Gericht endgültig löschen" danger><Trash2 className="h-4 w-4" /></IconButton>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="rounded-3xl border-2 border-dashed border-pizza-cream-dark bg-white/60 px-6 py-12 text-center">
              <LayoutGrid className="mx-auto mb-3 h-10 w-10 text-pizza-cream-dark" />
              <p className="font-display text-lg font-bold text-pizza-charcoal">{normalizedSearch ? 'Nichts gefunden' : 'Noch keine Gerichte'}</p>
              <p className="mt-1 text-sm text-gray-500">{normalizedSearch ? 'Versuche einen anderen Suchbegriff.' : 'Lege das erste Gericht für diese Kategorie an.'}</p>
            </div>
          )}
        </section>
      )}

      {/* ───── Kategorien ───── */}
      {section === 'categories' && (
        <Panel title="Kategorien" subtitle="Gruppiere die Speisekarte, z. B. Pizza, Pasta, Getränke.">
          <form onSubmit={addCategory} className="mb-5 flex flex-col gap-2 sm:flex-row">
            <input value={categoryName} onChange={event => setCategoryName(event.target.value)} placeholder="Neue Kategorie, z. B. Döner" className="input-field" required />
            <button disabled={savingCategory} className="btn-primary flex shrink-0 items-center justify-center gap-2"><Plus className="h-4 w-4" /> Hinzufügen</button>
          </form>
          {categoryError && <Alert>{categoryError}</Alert>}
          {categories.length ? (
            <ul className="grid gap-3 sm:grid-cols-2">
              {categories.map(category => {
                const count = items.filter(item => item.category_id === category.id).length
                return (
                  <li key={category.id} className={`flex items-center gap-3 rounded-2xl border border-gray-100 bg-gray-50/60 p-3.5 ${category.is_active ? '' : 'opacity-60'}`}>
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-pizza-red/10 font-display text-lg font-bold text-pizza-red">{category.name.charAt(0).toUpperCase()}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-pizza-charcoal">{category.name}</p>
                      <p className="text-xs text-gray-500">{count} {count === 1 ? 'Gericht' : 'Gerichte'} · {category.is_active ? 'sichtbar' : 'ausgeblendet'}</p>
                    </div>
                    <Switch checked={category.is_active} onChange={() => void toggleCategory(category)} label={category.is_active ? 'Kategorie ausblenden' : 'Kategorie einblenden'} />
                    <IconButton onClick={() => void deleteCategory(category)} title="Kategorie endgültig löschen" danger><Trash2 className="h-4 w-4" /></IconButton>
                  </li>
                )
              })}
            </ul>
          ) : <p className="py-6 text-center text-sm text-gray-500">Noch keine Kategorien angelegt.</p>}
        </Panel>
      )}

      {/* ───── Extras ───── */}
      {section === 'toppings' && (
        <Panel title="Extras" subtitle="Zusätze und Aufpreise für Pizzen. Preis 0 bedeutet kostenlos.">
          <form onSubmit={saveTopping} className={`mb-5 grid gap-2 rounded-2xl p-3 sm:grid-cols-[1fr_9rem_auto_auto] ${editingToppingId ? 'bg-amber-50 ring-1 ring-amber-200' : 'bg-gray-50'}`}>
            <input value={toppingName} onChange={event => setToppingName(event.target.value)} placeholder="Extra, z. B. Extra Käse" className="input-field" required />
            <div className="relative">
              <input inputMode="decimal" value={toppingPrice} onChange={event => setToppingPrice(event.target.value)} placeholder="Preis" className="input-field pr-8" required />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">€</span>
            </div>
            <button disabled={savingTopping} className="btn-primary flex items-center justify-center gap-2">
              {editingToppingId ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {savingTopping ? 'Speichert...' : editingToppingId ? 'Speichern' : 'Hinzufügen'}
            </button>
            {editingToppingId && <button type="button" onClick={cancelToppingEdit} className="btn-secondary">Abbrechen</button>}
          </form>
          {toppingError && <Alert>{toppingError}</Alert>}
          {toppings.length ? (
            <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-100">
              {toppings.map(topping => (
                <li key={topping.id} className={`flex items-center gap-3 px-4 py-3 ${editingToppingId === topping.id ? 'bg-amber-50' : ''} ${topping.is_active ? '' : 'opacity-60'}`}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-pizza-charcoal">{topping.name}</p>
                    {!topping.is_active && <p className="text-xs text-gray-400">Ausgeblendet</p>}
                  </div>
                  <span className={`shrink-0 rounded-lg px-2 py-1 text-sm font-bold tabular-nums ${Number(topping.price) === 0 ? 'bg-green-50 text-green-700' : 'bg-pizza-red/10 text-pizza-red'}`}>
                    {Number(topping.price) === 0 ? 'kostenlos' : `+${euro(topping.price)}`}
                  </span>
                  <Switch checked={topping.is_active} onChange={() => void toggleTopping(topping)} label={topping.is_active ? 'Extra ausblenden' : 'Extra einblenden'} />
                  <IconButton onClick={() => startToppingEdit(topping)} title="Extra bearbeiten"><Edit3 className="h-4 w-4" /></IconButton>
                  <IconButton onClick={() => void deleteTopping(topping)} title="Extra endgültig löschen" danger><Trash2 className="h-4 w-4" /></IconButton>
                </li>
              ))}
            </ul>
          ) : <p className="py-6 text-center text-sm text-gray-500">Noch keine Extras angelegt.</p>}
        </Panel>
      )}

      {/* ───── Einscannen ───── */}
      {section === 'import' && (
        <Panel title="Speisekarte einscannen" subtitle="Foto der Speisekarte hochladen – Gerichte und Preise werden erkannt und erst nach deiner Kontrolle übernommen.">
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <label className={`flex cursor-pointer items-center gap-4 rounded-2xl border-2 border-dashed p-5 transition ${importFile ? 'border-pizza-green bg-green-50/50' : 'border-gray-200 hover:border-pizza-red/50 hover:bg-pizza-cream/50'}`}>
              <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${importFile ? 'bg-pizza-green text-white' : 'bg-pizza-red/10 text-pizza-red'}`}>
                {importFile ? <Check className="h-6 w-6" /> : <Upload className="h-6 w-6" />}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-semibold text-pizza-charcoal">{importFile ? importFile.name : 'Foto auswählen oder aufnehmen'}</span>
                <span className="text-xs text-gray-500">{importFile ? 'Klicken, um ein anderes Foto zu wählen' : 'JPG oder PNG, gut ausgeleuchtet und gerade fotografiert'}</span>
              </span>
              <input type="file" accept="image/*" capture="environment" onChange={event => setImportFile(event.target.files?.[0] || null)} className="sr-only" />
            </label>
            <button type="button" disabled={!importFile || importing} onClick={() => void scanMenu()} className="btn-primary flex items-center justify-center gap-2 disabled:opacity-50">
              {importing ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <ScanLine className="h-4 w-4" />}
              {importing ? 'Liest Speisekarte...' : 'Menü auslesen'}
            </button>
          </div>
          {importError && <div className="mt-4"><Alert>{importError}</Alert></div>}
          {importItems.length > 0 && (
            <div className="mt-6">
              <div className="mb-3 flex items-center justify-between">
                <p className="font-semibold text-pizza-charcoal">{importItems.length} erkannte Gerichte – bitte prüfen</p>
                <button type="button" onClick={() => setImportItems([])} className="text-sm font-semibold text-gray-500 hover:text-pizza-red">Alle entfernen</button>
              </div>
              <div className="space-y-2">
                {importItems.map((item, index) => (
                  <div key={`${item.name}-${index}`} className="grid items-center gap-2 rounded-2xl bg-gray-50 p-3 sm:grid-cols-[11rem_1fr_8rem_auto]">
                    <select value={item.categoryId} onChange={event => setImportItems(current => current.map((entry, i) => i === index ? { ...entry, categoryId: event.target.value } : entry))} className="input-field" aria-label="Kategorie">
                      {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
                    </select>
                    <input value={item.name} onChange={event => setImportItems(current => current.map((entry, i) => i === index ? { ...entry, name: event.target.value } : entry))} className="input-field" aria-label="Gerichtsname" />
                    <input value={item.price} onChange={event => setImportItems(current => current.map((entry, i) => i === index ? { ...entry, price: event.target.value } : entry))} className="input-field" aria-label="Preis" />
                    <IconButton onClick={() => setImportItems(current => current.filter((_, i) => i !== index))} title="Zeile entfernen" danger><Trash2 className="h-4 w-4" /></IconButton>
                  </div>
                ))}
              </div>
              <button type="button" disabled={savingImport} onClick={() => void saveImportedItems()} className="btn-primary mt-4 flex w-full items-center justify-center gap-2 sm:w-auto">
                <Check className="h-4 w-4" />
                {savingImport ? 'Übernimmt...' : `${importItems.length} Gerichte übernehmen`}
              </button>
            </div>
          )}
        </Panel>
      )}

      {(creatingItem || editingItem) && (
        <MenuItemEditor
          categories={categories}
          item={editingItem}
          onClose={() => { setCreatingItem(false); setEditingItem(null) }}
          onSaved={async () => { setCreatingItem(false); setEditingItem(null); await onReload() }}
        />
      )}
    </div>
  )
}

/* ───────────── Editor ───────────── */

function MenuItemEditor({ categories, item, onClose, onSaved }: {
  categories: MenuCategory[]
  item: MenuItem | null
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [categoryId, setCategoryId] = useState(item?.category_id || categories[0]?.id || '')
  const [name, setName] = useState(item?.name || '')
  const [description, setDescription] = useState(item?.description || '')
  const [ingredients, setIngredients] = useState(item?.ingredients || '')
  const [imageUrl, setImageUrl] = useState(item?.image_url || '')
  const [imageBroken, setImageBroken] = useState(false)
  const [variants, setVariants] = useState<VariantForm[]>(item?.menu_item_variants?.map(variant => ({ name: variant.name, price: String(variant.price) })) || [{ name: 'Standard', price: '' }])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    const parsedVariants = variants.map(variant => ({ name: variant.name.trim(), price: Number(variant.price.replace(',', '.')) }))
    if (name.trim().length < 2 || !categoryId || !parsedVariants.length || parsedVariants.some(variant => !variant.name || !Number.isFinite(variant.price) || variant.price <= 0)) {
      setError('Bitte Gericht, Kategorie sowie gültige Namen und Preise für alle Varianten angeben.')
      return
    }
    if (new Set(parsedVariants.map(variant => variant.name.toLocaleLowerCase('de-DE'))).size !== parsedVariants.length) {
      setError('Die Namen der Preisvarianten müssen eindeutig sein.')
      return
    }
    setSaving(true)
    const { error: saveError } = await supabase.rpc('admin_save_menu_item', {
      p_item_id: item?.id || null,
      p_category_id: categoryId,
      p_name: name.trim(),
      p_description: description.trim(),
      p_ingredients: ingredients.trim(),
      p_image_url: imageUrl.trim(),
      p_variants: parsedVariants,
    })
    if (saveError) {
      setError(saveError.message || 'Gericht konnte nicht gespeichert werden.')
      setSaving(false)
      return
    }
    await onSaved()
    setSaving(false)
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4" onClick={event => { if (event.target === event.currentTarget) onClose() }}>
      <form onSubmit={save} className="flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[1.75rem] bg-white shadow-2xl sm:rounded-3xl">
        {/* Kopf */}
        <div className="flex shrink-0 items-center justify-between border-b border-gray-100 px-5 py-4 sm:px-6">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-gray-400">{item ? 'Bearbeiten' : 'Neu'}</p>
            <h2 className="font-display text-xl font-bold text-pizza-charcoal">{item ? item.name : 'Gericht hinzufügen'}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Schließen" className="grid h-9 w-9 place-items-center rounded-full bg-gray-100 transition hover:bg-pizza-red hover:text-white"><X className="h-4 w-4" /></button>
        </div>

        {/* Inhalt */}
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
          {/* Bild */}
          <div className="grid gap-4 sm:grid-cols-[9rem_1fr] sm:items-center">
            <div className="mx-auto grid aspect-square w-36 place-items-center overflow-hidden rounded-2xl bg-pizza-cream ring-1 ring-black/5 sm:mx-0">
              {imageUrl && !imageBroken
                ? <img src={imageUrl} alt="Vorschau" onError={() => setImageBroken(true)} className="h-full w-full object-cover" />
                : <ImageIcon className="h-10 w-10 text-gray-300" />}
            </div>
            <label className="block text-sm font-medium text-gray-600">Bild-URL
              <input type="url" value={imageUrl} onChange={event => { setImageUrl(event.target.value); setImageBroken(false) }} placeholder="https://..." className="input-field mt-1" />
              <span className="mt-1 block text-xs text-gray-400">{imageBroken ? 'Bild konnte nicht geladen werden – bitte Link prüfen.' : 'Am besten ein quadratisches Foto von oben.'}</span>
            </label>
          </div>

          {/* Grunddaten */}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-medium text-gray-600">Name *
              <input value={name} onChange={event => setName(event.target.value)} placeholder="z. B. Pizza Margherita" className="input-field mt-1" required />
            </label>
            <label className="block text-sm font-medium text-gray-600">Kategorie *
              <select value={categoryId} onChange={event => setCategoryId(event.target.value)} className="input-field mt-1" required>
                {categories.map(category => <option key={category.id} value={category.id}>{category.name}{category.is_active ? '' : ' (ausgeblendet)'}</option>)}
              </select>
            </label>
          </div>
          <label className="block text-sm font-medium text-gray-600">Beschreibung
            <input value={description} onChange={event => setDescription(event.target.value)} placeholder="Kurzer Satz, der Appetit macht" className="input-field mt-1" />
          </label>
          <label className="block text-sm font-medium text-gray-600">Zutaten
            <textarea value={ingredients} onChange={event => setIngredients(event.target.value)} rows={2} placeholder="Durch Komma getrennt, z. B. Tomatensauce, Mozzarella, Basilikum" className="input-field mt-1 resize-y" />
          </label>

          {/* Varianten */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-pizza-charcoal">Größen &amp; Preise *</p>
                <p className="text-xs text-gray-400">z. B. Mittel / Groß oder 26 cm / 32 cm</p>
              </div>
              <button type="button" onClick={() => setVariants(current => [...current, { name: '', price: '' }])} className="inline-flex items-center gap-1 rounded-full bg-pizza-red/10 px-3 py-1.5 text-sm font-semibold text-pizza-red transition hover:bg-pizza-red hover:text-white">
                <Plus className="h-4 w-4" /> Variante
              </button>
            </div>
            <div className="space-y-2">
              {variants.map((variant, index) => (
                <div key={index} className="grid grid-cols-[1fr_7.5rem_auto] items-center gap-2 rounded-2xl bg-gray-50 p-2">
                  <input value={variant.name} onChange={event => setVariants(current => current.map((entry, i) => i === index ? { ...entry, name: event.target.value } : entry))} placeholder="z. B. Mittel" aria-label="Variantenname" className="input-field" required />
                  <div className="relative">
                    <input inputMode="decimal" value={variant.price} onChange={event => setVariants(current => current.map((entry, i) => i === index ? { ...entry, price: event.target.value } : entry))} placeholder="Preis" aria-label="Variantenpreis" className="input-field pr-7" required />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">€</span>
                  </div>
                  <button type="button" disabled={variants.length === 1} onClick={() => setVariants(current => current.filter((_, i) => i !== index))} aria-label="Variante entfernen" className="grid h-9 w-9 place-items-center rounded-xl text-gray-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-30 disabled:hover:bg-transparent"><X className="h-4 w-4" /></button>
                </div>
              ))}
            </div>
          </div>

          {error && <Alert>{error}</Alert>}
        </div>

        {/* Fuß */}
        <div className="flex shrink-0 gap-3 border-t border-gray-100 bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-6">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">Abbrechen</button>
          <button type="submit" disabled={saving} className="btn-primary flex flex-1 items-center justify-center gap-2">
            {saving ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <Eye className="h-4 w-4" />}
            {saving ? 'Speichert...' : 'Speichern & veröffentlichen'}
          </button>
        </div>
      </form>
    </div>
  )
}