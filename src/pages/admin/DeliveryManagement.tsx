import { useEffect, useState } from 'react'
import { MapPin, Plus, Trash2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { DeliveryAddress } from '../../lib/address'
import { checkPizzeriaOrigin, DeliveryValidationError } from '../../lib/delivery'

interface DeliverySettings extends DeliveryAddress {
  origin_house_number: string
  origin_latitude: number | null
  origin_longitude: number | null
  radius_km: number
}

interface DeliveryRule {
  id: string
  rule_type: 'allow' | 'exclude'
  target_type: 'city' | 'postal_code'
  target_value: string
}

const initialSettings: DeliverySettings = {
  street: 'Karlsstraße',
  house_number: '',
  postal_code: '89073',
  city: 'Ulm',
  origin_house_number: '',
  origin_latitude: null,
  origin_longitude: null,
  radius_km: 5,
}

export default function DeliveryManagement() {
  const [settings, setSettings] = useState<DeliverySettings>(initialSettings)
  const [rules, setRules] = useState<DeliveryRule[]>([])
  const [targetType, setTargetType] = useState<'city' | 'postal_code'>('postal_code')
  const [targetValue, setTargetValue] = useState('')
  const [ruleType, setRuleType] = useState<'allow' | 'exclude'>('allow')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const load = async () => {
    const [settingsResult, rulesResult] = await Promise.all([
      supabase.from('delivery_settings').select('*').eq('id', 1).single(),
      supabase.from('delivery_area_rules').select('*').order('created_at'),
    ])
    if (settingsResult.data) {
      const data = settingsResult.data
      setSettings({
        street: data.origin_street,
        house_number: data.origin_house_number,
        postal_code: data.origin_postal_code,
        city: data.origin_city,
        origin_house_number: data.origin_house_number,
        origin_latitude: data.origin_latitude,
        origin_longitude: data.origin_longitude,
        radius_km: Number(data.radius_km),
      })
    }
    if (rulesResult.data) setRules(rulesResult.data as DeliveryRule[])
    if (settingsResult.error || rulesResult.error) setError('Liefergebietseinstellungen konnten nicht geladen werden.')
    setLoading(false)
  }

  useEffect(() => { void load() }, [])

  const saveSettings = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    setMessage('')
    if (!Number.isFinite(settings.radius_km) || settings.radius_km < 0.1 || settings.radius_km > 100) {
      setError('Der Lieferradius muss zwischen 0,1 und 100 km liegen.')
      return
    }
    let origin: { latitude: number; longitude: number }
    const hasLatitude = settings.origin_latitude !== null && Number.isFinite(settings.origin_latitude)
    const hasLongitude = settings.origin_longitude !== null && Number.isFinite(settings.origin_longitude)
    if (hasLatitude !== hasLongitude) {
      setError('Bitte gib sowohl Breitengrad als auch Längengrad an.')
      return
    }
    if (hasLatitude && hasLongitude) {
      origin = { latitude: settings.origin_latitude as number, longitude: settings.origin_longitude as number }
      if (origin.latitude < -90 || origin.latitude > 90 || origin.longitude < -180 || origin.longitude > 180) {
        setError('Breitengrad muss zwischen -90 und 90 und Längengrad zwischen -180 und 180 liegen.')
        return
      }
    } else {
      try {
        origin = await checkPizzeriaOrigin({
          street: settings.street,
          house_number: settings.origin_house_number,
          postal_code: settings.postal_code,
          city: settings.city,
        })
      } catch (geocodeError) {
        setError(geocodeError instanceof DeliveryValidationError
          ? `${geocodeError.message} Trage alternativ die Koordinaten des Standorts ein.`
          : 'Standort konnte nicht geokodiert werden. Trage alternativ die Koordinaten des Standorts ein.')
        return
      }
    }
    setSaving(true)
    try {
      const { error: saveError } = await supabase.rpc('admin_save_delivery_settings', {
        p_origin_street: settings.street.trim(),
        p_origin_house_number: settings.origin_house_number.trim(),
        p_origin_postal_code: settings.postal_code.trim(),
        p_origin_city: settings.city.trim(),
        p_origin_latitude: origin.latitude,
        p_origin_longitude: origin.longitude,
        p_radius_km: settings.radius_km,
      })
      if (saveError) throw new Error(saveError.message)
      setSettings(current => ({ ...current, origin_latitude: origin.latitude, origin_longitude: origin.longitude }))
      setMessage('Standort und Lieferradius gespeichert.')
    } catch (saveError) {
      setError(saveError instanceof DeliveryValidationError ? saveError.message : 'Standort konnte nicht gespeichert werden. Bitte prüfe die Eingaben und Adminrechte.')
    } finally {
      setSaving(false)
    }
  }

  const addRule = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    setMessage('')
    const value = targetValue.trim()
    if (targetType === 'postal_code' ? !/^[0-9]{5}$/.test(value) : !value || /[0-9]/.test(value)) {
      setError(targetType === 'postal_code' ? 'Die PLZ muss aus genau fünf Ziffern bestehen.' : 'Bitte gib einen gültigen Ortsnamen ohne Ziffern ein.')
      return
    }
    const { error: addError } = await supabase.rpc('admin_add_delivery_area_rule', {
      p_rule_type: ruleType,
      p_target_type: targetType,
      p_target_value: value,
    })
    if (addError) setError(addError.code === '23505' ? 'Diese Regel ist bereits vorhanden.' : addError.message)
    else {
      setTargetValue('')
      await load()
      setMessage('Liefergebietsregel gespeichert.')
    }
  }

  const removeRule = async (id: string) => {
    const { error: deleteError } = await supabase.from('delivery_area_rules').delete().eq('id', id)
    if (deleteError) setError('Liefergebietsregel konnte nicht entfernt werden.')
    else setRules(current => current.filter(rule => rule.id !== id))
  }

  if (loading) return <div className="py-16 flex justify-center"><div className="animate-spin rounded-full h-9 w-9 border-4 border-pizza-red border-t-transparent" /></div>

  return (
    <div className="max-w-4xl space-y-10">
      <section>
        <div className="mb-5">
          <h2 className="font-display font-bold text-xl">Standort und Lieferradius</h2>
            <p className="text-sm text-gray-500">Die vollständige Kundenadresse wird geokodiert und als Luftlinie geprüft. Trage den echten Standort der Pizzeria ein.</p>
        </div>
        <form onSubmit={saveSettings} className="grid sm:grid-cols-2 gap-4">
          <label className="block text-sm font-medium text-gray-600">Ausgangsstraße
            <input value={settings.street} onChange={event => setSettings(current => ({ ...current, street: event.target.value, origin_latitude: null, origin_longitude: null }))} className="input-field mt-1" required />
          </label>
          <label className="block text-sm font-medium text-gray-600">Hausnummer (optional)
            <input value={settings.origin_house_number} onChange={event => setSettings(current => ({ ...current, origin_house_number: event.target.value, origin_latitude: null, origin_longitude: null }))} className="input-field mt-1" />
          </label>
          <label className="block text-sm font-medium text-gray-600">Postleitzahl
            <input value={settings.postal_code} onChange={event => setSettings(current => ({ ...current, postal_code: event.target.value, origin_latitude: null, origin_longitude: null }))} inputMode="numeric" maxLength={5} className="input-field mt-1" required />
          </label>
          <label className="block text-sm font-medium text-gray-600">Ort
            <input value={settings.city} onChange={event => setSettings(current => ({ ...current, city: event.target.value, origin_latitude: null, origin_longitude: null }))} className="input-field mt-1" required />
          </label>
          <label className="block text-sm font-medium text-gray-600 sm:col-span-2">Maximaler Lieferradius (km)
            <input type="number" min="0.1" max="100" step="0.1" value={settings.radius_km} onChange={event => setSettings(current => ({ ...current, radius_km: Number(event.target.value) }))} className="input-field mt-1 max-w-48" required />
          </label>
          <div className="sm:col-span-2">
            <p className="text-sm font-medium text-gray-600 mb-1">Standortkoordinaten (optional, WGS84)</p>
            <p className="text-xs text-gray-500 mb-2">Wenn die Adresse nicht gefunden wird, trage den Kartenpunkt manuell ein. Koordinaten sind aus OpenStreetMap kopierbar.</p>
            <div className="grid grid-cols-2 gap-3 max-w-md">
              <label className="text-xs text-gray-500">Breitengrad<input type="number" step="0.000001" min="-90" max="90" value={settings.origin_latitude ?? ''} onChange={event => setSettings(current => ({ ...current, origin_latitude: event.target.value === '' ? null : Number(event.target.value) }))} className="input-field mt-1" /></label>
              <label className="text-xs text-gray-500">Längengrad<input type="number" step="0.000001" min="-180" max="180" value={settings.origin_longitude ?? ''} onChange={event => setSettings(current => ({ ...current, origin_longitude: event.target.value === '' ? null : Number(event.target.value) }))} className="input-field mt-1" /></label>
            </div>
          </div>
          <div className="sm:col-span-2 flex flex-wrap items-center gap-4">
            <button disabled={saving} className="btn-primary flex items-center gap-2"><MapPin className="w-4 h-4" />{saving ? 'Standort wird geprüft...' : 'Standort und Radius speichern'}</button>
            {settings.origin_latitude !== null && settings.origin_longitude !== null
              ? <span className="text-xs text-gray-500">Standort verifiziert · {settings.origin_latitude.toFixed(6)}, {settings.origin_longitude.toFixed(6)}</span>
              : <span className="text-xs text-amber-700">Standort noch nicht verifiziert. Lieferungen bleiben gesperrt, bis der echte Standort gespeichert ist.</span>}
          </div>
        </form>
      </section>

      <section>
        <div className="mb-5">
          <h2 className="font-display font-bold text-xl">Ausnahmen</h2>
          <p className="text-sm text-gray-500">Freigaben erlauben Orte außerhalb des Radius; Ausschlüsse haben immer Vorrang.</p>
        </div>
        <form onSubmit={addRule} className="grid sm:grid-cols-[9rem_10rem_minmax(0,1fr)_auto] gap-2 items-end mb-5">
          <label className="block text-xs text-gray-500">Regel
            <select value={ruleType} onChange={event => setRuleType(event.target.value as 'allow' | 'exclude')} className="input-field mt-1">
              <option value="allow">Freigeben</option><option value="exclude">Ausschließen</option>
            </select>
          </label>
          <label className="block text-xs text-gray-500">Gilt für
            <select value={targetType} onChange={event => setTargetType(event.target.value as 'city' | 'postal_code')} className="input-field mt-1">
              <option value="postal_code">Postleitzahl</option><option value="city">Ort</option>
            </select>
          </label>
          <label className="block text-xs text-gray-500">{targetType === 'postal_code' ? 'PLZ' : 'Ort'}
            <input value={targetValue} onChange={event => setTargetValue(event.target.value)} maxLength={targetType === 'postal_code' ? 5 : 80} inputMode={targetType === 'postal_code' ? 'numeric' : 'text'} className="input-field mt-1" required />
          </label>
          <button className="btn-primary flex items-center justify-center gap-2"><Plus className="w-4 h-4" /> Hinzufügen</button>
        </form>
        <div className="divide-y divide-pizza-cream-dark/50 border-y border-pizza-cream-dark/50">
          {rules.map(rule => (
            <div key={rule.id} className="py-3 flex items-center gap-3">
              <span className={`text-xs font-semibold px-2.5 py-1 rounded-md ${rule.rule_type === 'allow' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>{rule.rule_type === 'allow' ? 'Freigabe' : 'Ausschluss'}</span>
              <span className="flex-1 font-medium">{rule.target_value}</span>
              <span className="text-xs text-gray-500">{rule.target_type === 'postal_code' ? 'PLZ' : 'Ort'}</span>
              <button type="button" onClick={() => void removeRule(rule.id)} aria-label={`${rule.target_value} entfernen`} title="Regel entfernen" className="p-2 text-gray-500 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
          {rules.length === 0 && <p className="py-4 text-sm text-gray-500">Keine Ausnahmen konfiguriert.</p>}
        </div>
      </section>
      {error && <p role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-sm">{error}</p>}
      {message && <p role="status" className="text-green-800 bg-green-50 border border-green-200 rounded-lg p-3 text-sm">{message}</p>}
    </div>
  )
}
