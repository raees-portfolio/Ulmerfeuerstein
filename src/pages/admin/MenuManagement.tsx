import { useState } from 'react'
import { Check, Edit3, Plus, Trash2, Upload, X } from 'lucide-react'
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

export default function MenuManagement({ categories, items, toppings, onReload }: Props) {
  const [categoryName, setCategoryName] = useState('')
  const [categoryError, setCategoryError] = useState('')
  const [savingCategory, setSavingCategory] = useState(false)
  const [selectedCategory, setSelectedCategory] = useState('all')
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
    const slug = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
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
  }

  const visibleItems = items.filter(item => selectedCategory === 'all' || item.category_id === selectedCategory)

  return (
    <div className="space-y-8">
      <section className="card p-5">
        <div className="flex items-center gap-2 mb-2">
          <Upload className="w-5 h-5 text-pizza-red" />
          <h2 className="font-display font-bold text-xl">Speisekarte einscannen</h2>
        </div>
        <p className="text-sm text-gray-500 mb-4">Foto der Speisekarte auswählen. Die erkannte Speisekarte wird erst nach deiner Kontrolle übernommen.</p>
        <div className="flex flex-col sm:flex-row gap-2">
          <input type="file" accept="image/*" capture="environment" onChange={event => setImportFile(event.target.files?.[0] || null)} className="input-field" />
          <button type="button" disabled={!importFile || importing} onClick={() => void scanMenu()} className="btn-primary shrink-0 disabled:opacity-50">
            {importing ? 'Liest Speisekarte...' : 'Menü auslesen'}
          </button>
        </div>
        {importError && <p role="alert" className="mt-3 text-sm text-red-700">{importError}</p>}
        {importItems.length > 0 && (
          <div className="mt-5">
            <div className="flex items-center justify-between mb-3">
              <p className="font-semibold">{importItems.length} erkannte Gerichte</p>
              <button type="button" onClick={() => setImportItems([])} className="text-sm text-gray-500 hover:text-pizza-red">Alle entfernen</button>
            </div>
            <div className="space-y-2">
              {importItems.map((item, index) => (
                <div key={`${item.name}-${index}`} className="grid sm:grid-cols-[10rem_1fr_8rem_auto] gap-2 items-center rounded-lg border border-pizza-cream-dark/60 p-3">
                  <select value={item.categoryId} onChange={event => setImportItems(current => current.map((entry, i) => i === index ? { ...entry, categoryId: event.target.value } : entry))} className="input-field" aria-label="Kategorie">
                    {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
                  </select>
                  <input value={item.name} onChange={event => setImportItems(current => current.map((entry, i) => i === index ? { ...entry, name: event.target.value } : entry))} className="input-field" aria-label="Gerichtsname" />
                  <input value={item.price} onChange={event => setImportItems(current => current.map((entry, i) => i === index ? { ...entry, price: event.target.value } : entry))} className="input-field" aria-label="Preis" />
                  <button type="button" onClick={() => setImportItems(current => current.filter((_, i) => i !== index))} className="p-2 text-gray-500 hover:text-red-600" title="Zeile entfernen"><Trash2 className="w-4 h-4" /></button>
                </div>
              ))}
            </div>
            <button type="button" disabled={savingImport} onClick={() => void saveImportedItems()} className="btn-primary mt-4">
              {savingImport ? 'Übernimmt...' : `${importItems.length} Gerichte kontrollieren und bestätigen`}
            </button>
          </div>
        )}
      </section>

      <section>
        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="font-display font-bold text-xl">Kategorien</h2>
            <p className="text-sm text-gray-500">Gruppiere die Speisekarte nach Gerichten.</p>
          </div>
        </div>
        <form onSubmit={addCategory} className="flex flex-col sm:flex-row gap-2 mb-4">
          <input value={categoryName} onChange={event => setCategoryName(event.target.value)} placeholder="Neue Kategorie, z. B. Döner" className="input-field" required />
          <button disabled={savingCategory} className="btn-primary shrink-0 flex items-center justify-center gap-2"><Plus className="w-4 h-4" /> Kategorie hinzufügen</button>
        </form>
        {categoryError && <p role="alert" className="text-sm text-red-700 mb-3">{categoryError}</p>}
        <div className="divide-y divide-pizza-cream-dark/50 border-y border-pizza-cream-dark/50">
          {categories.map(category => (
            <div key={category.id} className="py-3 flex items-center justify-between gap-4">
              <div>
                <p className="font-semibold">{category.name}</p>
                <p className="text-xs text-gray-400">{items.filter(item => item.category_id === category.id).length} Gerichte</p>
              </div>
              <button type="button" onClick={() => void toggleCategory(category)} title={category.is_active ? 'Kategorie ausblenden' : 'Kategorie einblenden'} className={`p-2 rounded-md ${category.is_active ? 'text-pizza-green hover:bg-pizza-green/10' : 'text-gray-400 hover:bg-gray-100'}`}>
                {category.is_active ? <Check className="w-5 h-5" /> : <X className="w-5 h-5" />}
              </button>
              <button type="button" onClick={() => void deleteCategory(category)} title="Kategorie endgültig löschen" className="p-2 rounded-md text-gray-500 hover:text-red-600 hover:bg-red-50">
                <Trash2 className="w-5 h-5" />
              </button>
            </div>
          ))}
          {categories.length === 0 && <p className="py-4 text-sm text-gray-500">Noch keine Kategorien angelegt.</p>}
        </div>
      </section>

      <section>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-4">
          <div>
            <h2 className="font-display font-bold text-xl">Gerichte und Preise</h2>
            <p className="text-sm text-gray-500">Preisvarianten, Sichtbarkeit und Beschreibungen pflegen.</p>
          </div>
          <button type="button" disabled={!categories.length} onClick={() => { setCreatingItem(true); setEditingItem(null); setError('') }} className="btn-primary shrink-0 flex items-center justify-center gap-2 disabled:opacity-50">
            <Plus className="w-4 h-4" /> Gericht hinzufügen
          </button>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-3 mb-3">
          <button type="button" onClick={() => setSelectedCategory('all')} className={`px-3 py-2 rounded-md text-sm font-medium shrink-0 ${selectedCategory === 'all' ? 'bg-pizza-charcoal text-white' : 'bg-white text-gray-600'}`}>Alle</button>
          {categories.map(category => <button key={category.id} type="button" onClick={() => setSelectedCategory(category.id)} className={`px-3 py-2 rounded-md text-sm font-medium shrink-0 ${selectedCategory === category.id ? 'bg-pizza-charcoal text-white' : 'bg-white text-gray-600'}`}>{category.name}</button>)}
        </div>
        {error && <p role="alert" className="text-sm text-red-700 mb-3">{error}</p>}
        <div className="grid gap-3">
          {visibleItems.map(item => (
            <article key={item.id} className="card p-4 flex items-center gap-4">
              {item.image_url ? <img src={item.image_url} alt="" className="w-16 h-16 rounded-md object-cover shrink-0" /> : <div className="w-16 h-16 rounded-md bg-pizza-cream-dark/50 shrink-0" />}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-bold truncate">{item.name}</p>
                  {!item.is_active && <span className="text-xs bg-gray-200 text-gray-600 px-2 py-0.5 rounded-full">Ausgeblendet</span>}
                </div>
                <p className="text-xs text-gray-500 truncate">{item.menu_categories?.name} · {item.description}</p>
                <p className="text-sm text-pizza-red font-semibold mt-1">
                  {(item.menu_item_variants || []).map(variant => `${variant.name}: ${Number(variant.price).toFixed(2).replace('.', ',')} €`).join(' · ')}
                </p>
              </div>
              <div className="flex gap-1 shrink-0">
                <button type="button" onClick={() => void toggleItem(item)} title={item.is_active ? 'Gericht ausblenden' : 'Gericht einblenden'} className={`p-2 rounded-md ${item.is_active ? 'text-pizza-green hover:bg-pizza-green/10' : 'text-gray-400 hover:bg-gray-100'}`}>
                  {item.is_active ? <Check className="w-5 h-5" /> : <X className="w-5 h-5" />}
                </button>
                <button type="button" onClick={() => { setCreatingItem(false); setEditingItem(item); setError('') }} title="Gericht bearbeiten" className="p-2 rounded-md text-gray-500 hover:text-pizza-red hover:bg-pizza-red/10">
                  <Edit3 className="w-5 h-5" />
                </button>
                <button type="button" onClick={() => void deleteItem(item)} title="Gericht endgültig löschen" className="p-2 rounded-md text-gray-500 hover:text-red-600 hover:bg-red-50">
                  <Trash2 className="w-5 h-5" />
                </button>
              </div>
            </article>
          ))}
          {visibleItems.length === 0 && <p className="py-8 text-center text-sm text-gray-500">In dieser Kategorie gibt es noch keine Gerichte.</p>}
        </div>
      </section>

      <section>
        <div className="mb-4">
          <h2 className="font-display font-bold text-xl">Optionale Extras</h2>
          <p className="text-sm text-gray-500">Für Gerichte verfügbare Zusätze und Aufpreise bearbeiten. Preis 0 ist kostenlos.</p>
        </div>
        <form onSubmit={saveTopping} className="grid sm:grid-cols-[1fr_10rem_auto_auto] gap-2 mb-4">
          <input value={toppingName} onChange={event => setToppingName(event.target.value)} placeholder="Extra-Belag" className="input-field" required />
          <input inputMode="decimal" value={toppingPrice} onChange={event => setToppingPrice(event.target.value)} placeholder="Preis €" className="input-field" required />
          <button disabled={savingTopping} className="btn-primary">{savingTopping ? 'Speichert...' : editingToppingId ? 'Änderungen speichern' : 'Hinzufügen'}</button>
          {editingToppingId && <button type="button" onClick={() => { setEditingToppingId(null); setToppingName(''); setToppingPrice('') }} className="btn-secondary">Abbrechen</button>}
        </form>
        {toppingError && <p role="alert" className="text-sm text-red-700 mb-3">{toppingError}</p>}
        <div className="divide-y divide-pizza-cream-dark/50 border-y border-pizza-cream-dark/50">
          {toppings.map(topping => (
            <div key={topping.id} className="py-3 flex items-center gap-3">
              <div className="flex-1"><p className="font-semibold">{topping.name}{!topping.is_active && <span className="text-xs text-gray-400 ml-2">Ausgeblendet</span>}</p></div>
              <span className="font-semibold text-pizza-red">{Number(topping.price) === 0 ? 'kostenlos' : `+${Number(topping.price).toFixed(2).replace('.', ',')} €`}</span>
              <button type="button" onClick={() => { setEditingToppingId(topping.id); setToppingName(topping.name); setToppingPrice(String(topping.price)); setToppingError('') }} title="Extra-Belag bearbeiten" className="p-2 text-gray-500 hover:text-pizza-red"><Edit3 className="w-4 h-4" /></button>
              <button type="button" onClick={() => void toggleTopping(topping)} title={topping.is_active ? 'Extra-Belag ausblenden' : 'Extra-Belag einblenden'} className={`p-2 ${topping.is_active ? 'text-pizza-green' : 'text-gray-400'}`}>{topping.is_active ? <Check className="w-4 h-4" /> : <X className="w-4 h-4" />}</button>
              <button type="button" onClick={() => void deleteTopping(topping)} title="Extra-Belag endgültig löschen" className="p-2 text-gray-500 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
          {toppings.length === 0 && <p className="py-4 text-sm text-gray-500">Noch keine Extras angelegt.</p>}
        </div>
      </section>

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
    <div className="fixed inset-0 z-[60] bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={event => { if (event.target === event.currentTarget) onClose() }}>
      <form onSubmit={save} className="bg-white rounded-t-3xl sm:rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-xl">{item ? 'Gericht bearbeiten' : 'Gericht hinzufügen'}</h2>
          <button type="button" onClick={onClose} aria-label="Schließen" className="p-2 hover:bg-gray-100 rounded-md"><X className="w-5 h-5" /></button>
        </div>
        <label className="block text-sm font-medium text-gray-600">Kategorie
          <select value={categoryId} onChange={event => setCategoryId(event.target.value)} className="input-field mt-1" required>
            {categories.map(category => <option key={category.id} value={category.id}>{category.name}{category.is_active ? '' : ' (ausgeblendet)'}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium text-gray-600">Name<input value={name} onChange={event => setName(event.target.value)} className="input-field mt-1" required /></label>
        <label className="block text-sm font-medium text-gray-600">Beschreibung<input value={description} onChange={event => setDescription(event.target.value)} className="input-field mt-1" /></label>
        <label className="block text-sm font-medium text-gray-600">Zutaten / Inhalt<textarea value={ingredients} onChange={event => setIngredients(event.target.value)} rows={2} className="input-field mt-1 resize-y" /></label>
        <label className="block text-sm font-medium text-gray-600">Bild-URL<input type="url" value={imageUrl} onChange={event => setImageUrl(event.target.value)} placeholder="https://..." className="input-field mt-1" /></label>
        <div>
          <div className="flex items-center justify-between mb-2"><p className="text-sm font-semibold">Preisvarianten</p><button type="button" onClick={() => setVariants(current => [...current, { name: '', price: '' }])} className="text-sm text-pizza-red font-semibold">+ Variante</button></div>
          <div className="space-y-2">
            {variants.map((variant, index) => (
              <div key={index} className="grid grid-cols-[1fr_8rem_auto] gap-2 items-center">
                <input value={variant.name} onChange={event => setVariants(current => current.map((entry, i) => i === index ? { ...entry, name: event.target.value } : entry))} placeholder="z. B. 26 cm" aria-label="Variantenname" className="input-field" required />
                <input inputMode="decimal" value={variant.price} onChange={event => setVariants(current => current.map((entry, i) => i === index ? { ...entry, price: event.target.value } : entry))} placeholder="Preis €" aria-label="Variantenpreis" className="input-field" required />
                <button type="button" disabled={variants.length === 1} onClick={() => setVariants(current => current.filter((_, i) => i !== index))} aria-label="Variante entfernen" className="p-2 text-gray-500 hover:text-red-600 disabled:opacity-30"><X className="w-4 h-4" /></button>
              </div>
            ))}
          </div>
        </div>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex gap-3 pt-2"><button type="button" onClick={onClose} className="btn-secondary flex-1">Abbrechen</button><button type="submit" disabled={saving} className="btn-primary flex-1">{saving ? 'Speichert...' : 'Speichern'}</button></div>
      </form>
    </div>
  )
}
