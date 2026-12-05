import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { X } from 'lucide-react'
import AddressFields from './AddressFields'
import { AddressErrors, DeliveryAddress, validateDeliveryAddress, validatePersonName, validatePhone } from '../lib/address'
import { checkDeliveryAddress, DeliveryValidationError } from '../lib/delivery'

interface AuthModalProps {
  isOpen: boolean
  onClose: () => void
}

export default function AuthModal({ isOpen, onClose }: AuthModalProps) {
  const { signIn, signUp } = useAuth()
  const [isLogin, setIsLogin] = useState(true)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState<DeliveryAddress>({ street: '', house_number: '', postal_code: '', city: '' })
  const [deliveryInstructions, setDeliveryInstructions] = useState('')
  const [addressEnabled, setAddressEnabled] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<AddressErrors>({})
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false)
  const confirmationRedirectUrl = `${(import.meta.env.VITE_APP_URL?.trim() || window.location.origin).replace(/\/$/, '')}/auth/callback`

  if (!isOpen) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setNotice('')
    setLoading(true)

    if (isLogin) {
      const { error } = await signIn(email, password)
      if (error) {
        setError(error.message || 'Fehler beim Anmelden')
      } else {
        onClose()
      }
    } else {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setError('Bitte gib eine gültige E-Mail-Adresse ein.')
        setLoading(false)
        return
      }
      if (password.length < 6) {
        setError('Das Passwort muss mindestens sechs Zeichen lang sein.')
        setLoading(false)
        return
      }
      const errors: AddressErrors = {
        first_name: validatePersonName(firstName),
        last_name: validatePersonName(lastName),
        phone: validatePhone(phone),
        ...(addressEnabled ? validateDeliveryAddress(address) : {}),
      }
      setFieldErrors(errors)
      if (Object.values(errors).some(Boolean)) {
        setLoading(false)
        return
      }
      let deliveryCheckId: string | null = null
      if (addressEnabled) {
        try {
          deliveryCheckId = await checkDeliveryAddress(address)
        } catch (validationError) {
          if (validationError instanceof DeliveryValidationError) {
            setFieldErrors(current => ({ ...current, ...validationError.fieldErrors }))
            setError(validationError.code === 'outside_delivery_area'
              ? 'Die angegebene Lieferadresse liegt nicht in unserem Liefergebiet.'
              : validationError.message || 'Bitte prüfe PLZ, Ort und Lieferadresse.')
          } else {
            setError('Die Adresse konnte nicht sicher geprüft werden. Bitte versuche es erneut.')
          }
          setLoading(false)
          return
        }
      }
      const { error, confirmationRequired } = await signUp(email, password, {
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        phone: phone.trim(),
        ...(addressEnabled ? address : { street: '', house_number: '', postal_code: '', city: '' }),
        delivery_instructions: deliveryInstructions.trim(),
      }, deliveryCheckId)
      if (error) {
        setError(error.message || 'Fehler bei der Registrierung')
      } else if (confirmationRequired) {
        setNotice('Bitte bestätige deine E-Mail-Adresse über den Link in deinem Postfach. Danach kannst du dich anmelden und bestellen.')
      } else {
        onClose()
      }
    }
    setLoading(false)
  }

  const handleResendConfirmation = async () => {
    setError('')
    setNotice('')
    if (!email.trim()) {
      setError('Gib zuerst deine E-Mail-Adresse ein.')
      return
    }
    setLoading(true)
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: { emailRedirectTo: confirmationRedirectUrl },
    })
    if (error) setError(error.message || 'Bestätigungslink konnte nicht gesendet werden.')
    else setNotice('Falls für diese Adresse eine Bestätigung aussteht, wurde ein neuer Link gesendet.')
    setLoading(false)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
      <div className="bg-white rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 relative shadow-xl">
        <button onClick={onClose} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600">
          <X className="w-5 h-5" />
        </button>

        <h2 className="text-2xl font-display font-bold text-pizza-charcoal mb-2">
          {isLogin ? 'Anmelden' : 'Konto erstellen'}
        </h2>
        <p className="text-sm text-gray-500 mb-6">
          {isLogin ? 'Melde dich an, um blitzschnell zu bestellen.' : 'Erstelle ein Konto für sicherere und schnellere Bestellungen.'}
        </p>

        {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm mb-4">{error}</div>}
        {notice && <div role="status" className="bg-green-50 border border-green-200 text-green-800 rounded-xl px-4 py-3 text-sm mb-4">{notice}</div>}

        <form onSubmit={handleSubmit} noValidate={!isLogin} className="space-y-4">
          {!isLogin && (
            <>
              <div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="signup-first-name" className="block text-sm font-medium text-gray-600 mb-1">Vorname *</label>
                    <input id="signup-first-name" type="text" autoComplete="given-name" value={firstName} onChange={e => setFirstName(e.target.value)} aria-invalid={Boolean(fieldErrors.first_name)} className="input-field" required />
                    {fieldErrors.first_name && <p role="alert" className="text-xs text-red-700 mt-1">{fieldErrors.first_name}</p>}
                  </div>
                  <div>
                    <label htmlFor="signup-last-name" className="block text-sm font-medium text-gray-600 mb-1">Nachname *</label>
                    <input id="signup-last-name" type="text" autoComplete="family-name" value={lastName} onChange={e => setLastName(e.target.value)} aria-invalid={Boolean(fieldErrors.last_name)} className="input-field" required />
                    {fieldErrors.last_name && <p role="alert" className="text-xs text-red-700 mt-1">{fieldErrors.last_name}</p>}
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1">Telefonnummer *</label>
                <input type="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="0173 1234567" aria-invalid={Boolean(fieldErrors.phone)} className="input-field" required />
                {fieldErrors.phone && <p role="alert" className="text-xs text-red-700 mt-1">{fieldErrors.phone}</p>}
              </div>
              <div>
                <label className="flex items-center gap-2 text-sm font-medium text-gray-600">
                  <input type="checkbox" checked={addressEnabled} onChange={event => { setAddressEnabled(event.target.checked); setFieldErrors(current => ({ ...current, street: undefined, house_number: undefined, postal_code: undefined, city: undefined })) }} />
                  Lieferadresse im Konto speichern (optional)
                </label>
                {addressEnabled && <div className="mt-3"><AddressFields address={address} errors={fieldErrors} idPrefix="signup" onChange={(field, value) => setAddress(current => ({ ...current, [field]: value }))} /></div>}
              </div>
              {addressEnabled && <div><label htmlFor="signup-delivery-instructions" className="block text-sm font-medium text-gray-600 mb-1">Lieferhinweise (optional)</label><textarea id="signup-delivery-instructions" value={deliveryInstructions} onChange={event => setDeliveryInstructions(event.target.value)} maxLength={240} rows={2} placeholder="z. B. Etage 2, bitte klingeln" className="input-field resize-y" /></div>}
            </>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-600 mb-1">E-Mail-Adresse *</label>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} className="input-field" required />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-600 mb-1">Passwort *</label>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} className="input-field" required minLength={6} />
          </div>

          <button type="submit" disabled={loading} className="btn-primary w-full py-3">
            {loading ? 'Wird geladen...' : (isLogin ? 'Anmelden' : 'Registrieren')}
          </button>
        </form>

        <div className="mt-4 text-center">
          {isLogin && (
            <button type="button" onClick={() => void handleResendConfirmation()} disabled={loading} className="block w-full text-sm text-gray-500 hover:text-pizza-red mb-3 disabled:opacity-50">
              Bestätigungsmail erneut senden
            </button>
          )}
          <button 
            type="button" 
            onClick={() => { setIsLogin(!isLogin); setNotice(''); setError('') }} 
            className="text-sm text-pizza-red hover:underline font-medium"
          >
            {isLogin ? 'Noch kein Konto? Jetzt registrieren' : 'Bereits ein Konto? Anmelden'}
          </button>
        </div>
      </div>
    </div>
  )
}