import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { X } from 'lucide-react'

interface AuthModalProps {
  isOpen: boolean
  onClose: () => void
}

export default function AuthModal({ isOpen, onClose }: AuthModalProps) {
  const { signIn, signUp } = useAuth()
  const [isLogin, setIsLogin] = useState(true)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  if (!isOpen) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    if (isLogin) {
      const { error } = await signIn(email, password)
      if (error) {
        setError(error.message || 'Fehler beim Anmelden')
      } else {
        onClose()
      }
    } else {
      if (!fullName.trim() || !phone.trim() || !address.trim()) {
        setError('Bitte alle Felder für das Konto ausfüllen.')
        setLoading(false)
        return
      }
      const { error } = await signUp(email, password, fullName, phone, address)
      if (error) {
        setError(error.message || 'Fehler bei der Registrierung')
      } else {
        onClose()
      }
    }
    setLoading(false)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 relative shadow-xl">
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

        <form onSubmit={handleSubmit} className="space-y-4">
          {!isLogin && (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1">Vollständiger Name *</label>
                <input type="text" value={fullName} onChange={e => setFullName(e.target.value)} className="input-field" required />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1">Telefonnummer *</label>
                <input type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="0173 1234567" className="input-field" required />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1">Standard-Lieferadresse *</label>
                <input type="text" value={address} onChange={e => setAddress(e.target.value)} placeholder="Straße Nr., PLZ Ort" className="input-field" required />
              </div>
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
          <button 
            type="button" 
            onClick={() => setIsLogin(!isLogin)} 
            className="text-sm text-pizza-red hover:underline font-medium"
          >
            {isLogin ? 'Noch kein Konto? Jetzt registrieren' : 'Bereits ein Konto? Anmelden'}
          </button>
        </div>
      </div>
    </div>
  )
}