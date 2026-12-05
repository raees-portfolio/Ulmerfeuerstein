import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'

export default function AuthCallback() {
  const navigate = useNavigate()
  const [error, setError] = useState('')

  useEffect(() => {
    const completeConfirmation = async () => {
      const params = new URLSearchParams(window.location.search)
      const code = params.get('code')

      if (code) {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code)
        if (exchangeError) {
          setError(exchangeError.message)
          return
        }
        navigate('/konto', { replace: true })
        return
      }

      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
      const authError = params.get('error_description') || hashParams.get('error_description')
      if (authError) {
        setError(authError)
        return
      }

      const { data } = await supabase.auth.getSession()
      navigate(data.session ? '/konto' : '/konto', { replace: true })
    }

    void completeConfirmation()
  }, [navigate])

  return (
    <main className="flex min-h-screen items-center justify-center bg-pizza-cream px-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-xl">
        {error ? (
          <>
            <h1 className="font-display text-2xl font-bold text-pizza-charcoal">Bestätigung fehlgeschlagen</h1>
            <p className="mt-3 text-sm leading-relaxed text-red-700">{error}</p>
            <Link to="/konto" className="btn-primary mt-6 inline-flex">Zum Konto</Link>
          </>
        ) : (
          <>
            <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-pizza-cream-dark border-t-pizza-red" />
            <p className="mt-5 font-semibold text-pizza-charcoal">E-Mail wird bestätigt...</p>
          </>
        )}
      </div>
    </main>
  )
}
