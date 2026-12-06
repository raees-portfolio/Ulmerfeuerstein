import { useCallback, useEffect, useRef, useState } from 'react'
import { Award, Check, Edit3, Gift, Plus, QrCode, ScanLine, Stamp, X } from 'lucide-react'
import { Html5Qrcode } from 'html5-qrcode'
import { supabase } from '../../lib/supabase'
import { LoyaltyProgram, LoyaltyRuleType } from '../../types'

type View = 'scan' | 'programs'

const emptyProgram = {
  name: '',
  description: '',
  reward_description: '',
  rule_type: 'orders' as LoyaltyRuleType,
  target_value: 1,
  target_item_name: '',
  stamp_goal: 10,
  is_active: true,
}

const ruleText = (program: { rule_type: LoyaltyRuleType; stamp_goal: number; target_value: number | string; target_item_name: string }) =>
  program.rule_type === 'orders' ? 'Ein Stempel pro abgeschlossener Bestellung'
    : program.rule_type === 'spend' ? `Ein Stempel pro Bestellung ab ${Number(program.target_value).toFixed(2).replace('.', ',')} €`
      : `Ein Stempel je ${program.target_item_name || 'bestimmtem Produkt'}`

/** Vorschau einer Stempelkarte – gefüllte Kreise zeigen die Belohnung am Ende. */
function StampPreview({ goal, filled = 0, dark = false }: { goal: number; filled?: number; dark?: boolean }) {
  const total = Math.min(Math.max(goal || 1, 1), 20)
  return (
    <div className="grid grid-cols-5 gap-1.5">
      {Array.from({ length: total }, (_, index) => {
        const last = index === total - 1
        const done = index < filled
        return (
          <span
            key={index}
            className={`grid aspect-square place-items-center rounded-full border-2 text-[10px] ${
              last ? 'border-pizza-gold bg-pizza-gold/20 text-pizza-gold'
                : done ? 'border-pizza-red bg-pizza-red text-white'
                  : dark ? 'border-dashed border-white/25 text-white/30' : 'border-dashed border-gray-300 text-gray-300'
            }`}
          >
            {last ? <Gift className="h-3.5 w-3.5" /> : done ? <Check className="h-3.5 w-3.5" /> : index + 1}
          </span>
        )
      })}
    </div>
  )
}

export default function LoyaltyManagement() {
  const [view, setView] = useState<View>('scan')
  const [programs, setPrograms] = useState<LoyaltyProgram[]>([])
  const [form, setForm] = useState(emptyProgram)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const scannerRef = useRef<Html5Qrcode | null>(null)
  const [scannerOpen, setScannerOpen] = useState(false)
  const [cardCode, setCardCode] = useState('')
  const [selectedProgramId, setSelectedProgramId] = useState('')
  const [stampCount, setStampCount] = useState(1)
  const [actionMessage, setActionMessage] = useState<{ tone: 'ok' | 'error' | 'info'; text: string } | null>(null)
  const [orderNumber, setOrderNumber] = useState('')

  const loadPrograms = useCallback(async () => {
    setLoading(true)
    const { data, error: loadError } = await supabase
      .from('loyalty_programs')
      .select('*')
      .order('created_at', { ascending: false })
    if (loadError) setError('Stempelkarten konnten nicht geladen werden.')
    else {
      setError('')
      const loaded = (data || []) as LoyaltyProgram[]
      setPrograms(loaded)
      setSelectedProgramId(current => current || loaded.find(program => program.is_active)?.id || '')
    }
    setLoading(false)
  }, [])

  useEffect(() => { void loadPrograms() }, [loadPrograms])
  useEffect(() => () => { void scannerRef.current?.stop().catch(() => undefined) }, [])

  const resetForm = () => {
    setEditingId(null)
    setForm(emptyProgram)
    setFormOpen(false)
    setError('')
  }

  const saveProgram = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!form.name.trim() || !form.reward_description.trim() || form.stamp_goal < 1) {
      setError('Name, Belohnung und mindestens ein Stempel sind erforderlich.')
      return
    }
    if (form.rule_type === 'item' && !form.target_item_name.trim()) {
      setError('Bitte den Namen des Produkts für diese Stempelkarte angeben.')
      return
    }
    setSaving(true)
    setError('')
    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      reward_description: form.reward_description.trim(),
      rule_type: form.rule_type,
      target_value: form.rule_type === 'spend' ? Math.max(1, Number(form.target_value)) : 1,
      target_item_name: form.rule_type === 'item' ? form.target_item_name.trim() : '',
      stamp_goal: Math.round(form.stamp_goal),
      is_active: form.is_active,
      updated_at: new Date().toISOString(),
    }
    const result = editingId
      ? await supabase.from('loyalty_programs').update(payload).eq('id', editingId)
      : await supabase.from('loyalty_programs').insert(payload)
    if (result.error) setError('Stempelkarte konnte nicht gespeichert werden.')
    else {
      resetForm()
      await loadPrograms()
    }
    setSaving(false)
  }

  const editProgram = (program: LoyaltyProgram) => {
    setEditingId(program.id)
    setForm({
      name: program.name,
      description: program.description,
      reward_description: program.reward_description,
      rule_type: program.rule_type,
      target_value: Number(program.target_value),
      target_item_name: program.target_item_name,
      stamp_goal: program.stamp_goal,
      is_active: program.is_active,
    })
    setError('')
    setFormOpen(true)
  }

  const toggleProgram = async (program: LoyaltyProgram) => {
    const { error: updateError } = await supabase
      .from('loyalty_programs')
      .update({ is_active: !program.is_active, updated_at: new Date().toISOString() })
      .eq('id', program.id)
    if (updateError) setError('Aktivierung konnte nicht geändert werden.')
    else await loadPrograms()
  }

  const stopScanner = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop()
      } catch {
        // The scanner may already be stopped.
      }
    }
    scannerRef.current = null
    setScannerOpen(false)
  }

  const startScanner = async () => {
    setActionMessage(null)
    setScannerOpen(true)
    await new Promise(resolve => window.setTimeout(resolve, 50))
    try {
      const scanner = new Html5Qrcode('loyalty-scanner')
      scannerRef.current = scanner
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        decoded => {
          setCardCode(decoded.trim().toUpperCase())
          setActionMessage({ tone: 'info', text: 'Karten-Code wurde gescannt. Bitte Aktion bestätigen.' })
          void stopScanner()
        },
        () => undefined,
      )
    } catch {
      setScannerOpen(false)
      setActionMessage({ tone: 'error', text: 'Kamera konnte nicht gestartet werden. Verwende den manuellen Karten-Code.' })
    }
  }

  const verifyOrder = async () => {
    if (!cardCode.trim() || !orderNumber.trim()) {
      setActionMessage({ tone: 'error', text: 'Bitte Karten-Code und Bestellnummer eingeben.' })
      return
    }
    const { data, error: rpcError } = await supabase.rpc('admin_verify_completed_loyalty_order', {
      p_card_code: cardCode.trim(),
      p_order_number: Number(orderNumber),
    })
    if (rpcError) setActionMessage({ tone: 'error', text: rpcError.message })
    else {
      const result = data as { already_awarded: boolean; current_stamps: number; stamp_goal: number; customer_name: string; available_vouchers: number }
      setActionMessage(result.already_awarded
        ? { tone: 'ok', text: `Bestellung #${orderNumber} von ${result.customer_name} wurde bereits mit einem Stempel gewertet. Aktuell ${result.current_stamps}/${result.stamp_goal}.` }
        : { tone: 'info', text: `Bestellung #${orderNumber} ist abgeschlossen, wurde aber noch nicht bewertet.` })
    }
  }

  const grantStamp = async () => {
    if (!selectedProgramId || !cardCode.trim()) {
      setActionMessage({ tone: 'error', text: 'Bitte Karten-Code und Programm auswählen.' })
      return
    }
    setActionMessage(null)
    const { data, error: rpcError } = await supabase.rpc('admin_grant_loyalty_stamp', {
      p_card_code: cardCode.trim(),
      p_program_id: selectedProgramId,
      p_stamps: stampCount,
    })
    if (rpcError) setActionMessage({ tone: 'error', text: rpcError.message })
    else {
      const result = data as { current_stamps: number; stamp_goal: number }
      setActionMessage({ tone: 'ok', text: `Erfolgreich: ${stampCount} Stempel gutgeschrieben. Aktuell ${result.current_stamps} von ${result.stamp_goal}.` })
    }
  }

  const redeemCard = async () => {
    if (!selectedProgramId || !cardCode.trim()) {
      setActionMessage({ tone: 'error', text: 'Bitte Karten-Code und Programm auswählen.' })
      return
    }
    const confirmed = window.confirm('Belohnung jetzt einlösen und Stempel abziehen?')
    if (!confirmed) return
    const { data, error: rpcError } = await supabase.rpc('admin_redeem_loyalty_card', {
      p_card_code: cardCode.trim(),
      p_program_id: selectedProgramId,
    })
    if (rpcError) setActionMessage({ tone: 'error', text: rpcError.message })
    else {
      const result = data as { current_stamps: number; stamp_goal: number }
      setActionMessage({ tone: 'ok', text: `Belohnung eingelöst. Verbleibende Stempel: ${result.current_stamps}.` })
    }
  }

  const activePrograms = programs.filter(program => program.is_active)
  const messageClass = (tone: 'ok' | 'error' | 'info') =>
    tone === 'ok' ? 'bg-green-50 text-green-800 ring-green-200' : tone === 'error' ? 'bg-red-50 text-red-700 ring-red-200' : 'bg-amber-50 text-amber-800 ring-amber-200'

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gray-400">Kundenbindung</p>
          <h2 className="font-display text-2xl font-bold text-pizza-charcoal sm:text-3xl">Stempelkarten</h2>
          <p className="mt-1 text-sm text-gray-500">{activePrograms.length} aktiv · {programs.length} insgesamt</p>
        </div>
        <button type="button" onClick={() => { setForm(emptyProgram); setEditingId(null); setError(''); setView('programs'); setFormOpen(true) }} className="inline-flex items-center justify-center gap-2 rounded-xl bg-pizza-red px-5 py-3 font-bold text-white shadow-lg shadow-pizza-red/25 transition hover:bg-pizza-red-dark active:scale-[0.98]">
          <Plus className="h-5 w-5" /> Neue Karte
        </button>
      </div>

      <nav className="flex w-full gap-1 rounded-2xl bg-white p-1 shadow-sm ring-1 ring-black/5 sm:w-fit">
        {([['scan', 'Karte scannen', ScanLine], ['programs', 'Meine Karten', Award]] as const).map(([id, label, Icon]) => (
          <button key={id} type="button" onClick={() => setView(id)} className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition sm:flex-none ${view === id ? 'bg-pizza-charcoal text-white shadow' : 'text-gray-600 hover:text-pizza-charcoal'}`}>
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </nav>

      {/* ───── Scannen ───── */}
      {view === 'scan' && (
        <div className="mx-auto grid max-w-4xl gap-5 lg:grid-cols-[1fr_1fr]">
          <div className="rounded-3xl bg-pizza-charcoal p-5 text-white sm:p-6">
            <div className="mb-4 flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-pizza-red"><QrCode className="h-5 w-5" /></span>
              <div>
                <h3 className="font-display text-lg font-bold">Kundenkarte lesen</h3>
                <p className="text-xs text-white/55">Nur angemeldete Mitarbeitende können Stempel verbuchen.</p>
              </div>
            </div>
            {scannerOpen
              ? <div id="loyalty-scanner" className="mb-4 overflow-hidden rounded-2xl bg-black" />
              : (
                <button type="button" onClick={() => void startScanner()} className="mb-4 flex aspect-[16/10] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-white/20 text-white/70 transition hover:border-pizza-red hover:text-white">
                  <ScanLine className="h-10 w-10" />
                  <span className="text-sm font-semibold">QR-Code scannen</span>
                </button>
              )}
            {scannerOpen && <button type="button" onClick={() => void stopScanner()} className="mb-4 w-full rounded-xl bg-white/10 py-2.5 text-sm font-semibold hover:bg-white/20">Kamera schließen</button>}
            <label className="block text-xs font-semibold uppercase tracking-wider text-white/50">Oder Code eingeben
              <input value={cardCode} onChange={event => setCardCode(event.target.value.toUpperCase())} className="mt-1.5 w-full rounded-xl border border-white/15 bg-white/10 px-4 py-3 font-mono text-lg tracking-widest text-white outline-none placeholder:text-white/25 focus:border-pizza-red" placeholder="CODE" />
            </label>
          </div>

          <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5 sm:p-6">
            <h3 className="mb-4 font-display text-lg font-bold text-pizza-charcoal">Aktion wählen</h3>
            <label className="block text-sm font-medium text-gray-600">Stempelkarte
              <select value={selectedProgramId} onChange={event => setSelectedProgramId(event.target.value)} className="input-field mt-1">
                <option value="">Programm auswählen</option>
                {activePrograms.map(program => <option key={program.id} value={program.id}>{program.name}</option>)}
              </select>
            </label>

            <div className="mt-4 rounded-2xl bg-pizza-cream p-4">
              <p className="mb-2 text-sm font-semibold text-pizza-charcoal">Bestellung prüfen</p>
              <div className="flex gap-2">
                <input value={orderNumber} onChange={event => setOrderNumber(event.target.value.replace(/\D/g, '').slice(0, 10))} inputMode="numeric" className="input-field" placeholder="Bestellnr., z. B. 1042" aria-label="Bestellnummer" />
                <button type="button" onClick={() => void verifyOrder()} className="btn-primary shrink-0">Prüfen</button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="flex items-center justify-between rounded-2xl bg-gray-50 p-1.5">
                <button type="button" onClick={() => setStampCount(count => Math.max(1, count - 1))} className="grid h-10 w-10 place-items-center rounded-xl bg-white text-lg font-bold shadow-sm" aria-label="Weniger">−</button>
                <span className="font-display text-xl font-bold tabular-nums">{stampCount}</span>
                <button type="button" onClick={() => setStampCount(count => Math.min(20, count + 1))} className="grid h-10 w-10 place-items-center rounded-xl bg-white text-lg font-bold shadow-sm" aria-label="Mehr">+</button>
              </div>
              <button type="button" onClick={() => void grantStamp()} className="btn-primary flex items-center justify-center gap-2"><Stamp className="h-4 w-4" /> Stempeln</button>
            </div>
            <button type="button" onClick={() => void redeemCard()} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-pizza-gold bg-pizza-gold/10 py-3 font-bold text-pizza-charcoal transition hover:bg-pizza-gold/20">
              <Gift className="h-4 w-4 text-pizza-gold" /> Belohnung einlösen
            </button>

            {actionMessage && <p role="status" className={`mt-4 rounded-xl px-4 py-3 text-sm ring-1 ${messageClass(actionMessage.tone)}`}>{actionMessage.text}</p>}
          </div>
        </div>
      )}

      {/* ───── Programme ───── */}
      {view === 'programs' && (
        <>
          {error && !formOpen && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          {loading ? (
            <div className="flex justify-center py-10"><div className="h-9 w-9 animate-spin rounded-full border-4 border-pizza-red border-t-transparent" /></div>
          ) : programs.length === 0 ? (
            <div className="rounded-3xl border-2 border-dashed border-pizza-cream-dark bg-white/60 px-6 py-12 text-center">
              <Award className="mx-auto mb-3 h-10 w-10 text-pizza-cream-dark" />
              <p className="font-display text-lg font-bold text-pizza-charcoal">Noch keine Stempelkarte</p>
              <p className="mt-1 text-sm text-gray-500">Erstelle deine erste digitale Karte mit „Neue Karte“.</p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {programs.map(program => (
                <article key={program.id} className={`flex flex-col overflow-hidden rounded-3xl bg-pizza-charcoal text-white shadow-lg transition ${program.is_active ? '' : 'opacity-60 grayscale'}`}>
                  <div className="flex-1 p-5">
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="truncate font-display text-xl font-bold">{program.name}</h3>
                        <p className="mt-0.5 line-clamp-2 text-sm text-white/60">{program.description || 'Keine Beschreibung'}</p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${program.is_active ? 'bg-pizza-green text-white' : 'bg-white/15 text-white/70'}`}>{program.is_active ? 'Aktiv' : 'Inaktiv'}</span>
                    </div>
                    <StampPreview goal={program.stamp_goal} filled={Math.ceil(program.stamp_goal / 2)} dark />
                    <p className="mt-4 flex items-center gap-2 text-sm font-semibold text-pizza-gold"><Gift className="h-4 w-4 shrink-0" /> {program.reward_description}</p>
                    <p className="mt-1 text-xs text-white/45">{ruleText(program)} · {program.stamp_goal} Stempel</p>
                  </div>
                  <div className="flex border-t border-white/10">
                    <button type="button" onClick={() => editProgram(program)} className="flex flex-1 items-center justify-center gap-2 py-3 text-sm font-semibold text-white/80 transition hover:bg-white/10"><Edit3 className="h-4 w-4" /> Bearbeiten</button>
                    <button type="button" onClick={() => void toggleProgram(program)} className="flex flex-1 items-center justify-center gap-2 border-l border-white/10 py-3 text-sm font-semibold text-white/80 transition hover:bg-white/10">
                      {program.is_active ? <><X className="h-4 w-4" /> Deaktivieren</> : <><Check className="h-4 w-4" /> Aktivieren</>}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {/* ───── Formular ───── */}
      {formOpen && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4" onClick={event => { if (event.target === event.currentTarget) resetForm() }}>
          <form onSubmit={saveProgram} className="flex max-h-[94dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[1.75rem] bg-white shadow-2xl sm:rounded-3xl">
            <div className="flex shrink-0 items-center justify-between border-b border-gray-100 px-5 py-4">
              <h2 className="font-display text-xl font-bold text-pizza-charcoal">{editingId ? 'Stempelkarte bearbeiten' : 'Neue Stempelkarte'}</h2>
              <button type="button" onClick={resetForm} aria-label="Schließen" className="grid h-9 w-9 place-items-center rounded-full bg-gray-100 hover:bg-pizza-red hover:text-white"><X className="h-4 w-4" /></button>
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
              <div className="rounded-2xl bg-pizza-charcoal p-4">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-white/50">Vorschau</p>
                <StampPreview goal={form.stamp_goal} filled={Math.min(3, Math.max(0, form.stamp_goal - 1))} dark />
              </div>
              <label className="block text-sm font-medium text-gray-600">Name
                <input value={form.name} onChange={event => setForm(current => ({ ...current, name: event.target.value }))} className="input-field mt-1" placeholder="Pizzaliebhaber" />
              </label>
              <label className="block text-sm font-medium text-gray-600">Beschreibung
                <textarea value={form.description} onChange={event => setForm(current => ({ ...current, description: event.target.value }))} className="input-field mt-1" rows={2} />
              </label>
              <label className="block text-sm font-medium text-gray-600">Bedingung
                <select value={form.rule_type} onChange={event => setForm(current => ({ ...current, rule_type: event.target.value as LoyaltyRuleType }))} className="input-field mt-1">
                  <option value="orders">Nach abgeschlossenen Bestellungen</option>
                  <option value="spend">Nach Umsatz pro Bestellung</option>
                  <option value="item">Nach bestimmtem Produkt</option>
                </select>
              </label>
              {form.rule_type === 'spend' && (
                <label className="block text-sm font-medium text-gray-600">Ein Stempel ab jedem Umsatzbetrag (€)
                  <input type="number" min="1" step="0.01" value={form.target_value} onChange={event => setForm(current => ({ ...current, target_value: Number(event.target.value) }))} className="input-field mt-1" />
                </label>
              )}
              {form.rule_type === 'item' && (
                <label className="block text-sm font-medium text-gray-600">Exakter Produktname
                  <input value={form.target_item_name} onChange={event => setForm(current => ({ ...current, target_item_name: event.target.value }))} className="input-field mt-1" placeholder="Margherita" />
                </label>
              )}
              <label className="block text-sm font-medium text-gray-600">Anzahl Stempel bis zur Belohnung
                <input type="number" min="1" max="100" value={form.stamp_goal} onChange={event => setForm(current => ({ ...current, stamp_goal: Number(event.target.value) }))} className="input-field mt-1" />
              </label>
              <label className="block text-sm font-medium text-gray-600">Belohnung
                <input value={form.reward_description} onChange={event => setForm(current => ({ ...current, reward_description: event.target.value }))} className="input-field mt-1" placeholder="Kostenlose Pizza nach 10 Bestellungen" />
              </label>
              <label className="flex items-center justify-between rounded-2xl bg-gray-50 px-4 py-3 text-sm font-semibold text-pizza-charcoal">
                Karte aktiv
                <input type="checkbox" checked={form.is_active} onChange={event => setForm(current => ({ ...current, is_active: event.target.checked }))} className="h-5 w-5 accent-pizza-red" />
              </label>
              {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</p>}
            </div>
            <div className="flex shrink-0 gap-3 border-t border-gray-100 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
              <button type="button" onClick={resetForm} className="btn-secondary flex-1">Abbrechen</button>
              <button disabled={saving} className="btn-primary flex-1">{saving ? 'Speichert...' : editingId ? 'Speichern' : 'Erstellen'}</button>
            </div>
          </form>
        </div>
      )}
    </section>
  )
}