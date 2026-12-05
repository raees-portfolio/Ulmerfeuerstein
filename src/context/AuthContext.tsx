import { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import { User, Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { requestBrowserNotifications } from '../lib/notifications'

interface UserProfile {
  first_name: string
  last_name: string
  full_name: string
  phone: string
  address: string
  street: string
  house_number: string
  postal_code: string
  city: string
  delivery_instructions: string
}

interface CustomerProfileInput {
  first_name: string
  last_name: string
  phone: string
  street: string
  house_number: string
  postal_code: string
  city: string
  delivery_instructions: string
}

const getAppUrl = () => {
  const configuredUrl = import.meta.env.VITE_APP_URL?.trim()
  const baseUrl = configuredUrl || window.location.origin
  return `${baseUrl.replace(/\/$/, '')}/auth/callback`
}

interface AuthContextType {
  user: User | null
  session: Session | null
  profile: UserProfile | null
  loading: boolean
  signIn: (email: string, password: string) => Promise<{ error: any }>
  signUp: (email: string, password: string, profile: CustomerProfileInput, deliveryCheckId: string | null) => Promise<{ error: any; confirmationRequired: boolean }>
  signOut: () => Promise<void>
  updateProfile: (profile: CustomerProfileInput, deliveryCheckId: string | null) => Promise<{ error: any }>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // Aktuelle Session abrufen
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setUser(session?.user ?? null)
      if (session?.user) {
        fetchProfile(session.user.id)
      } else {
        setLoading(false)
      }
    })

    // Auf Auth-Änderungen lauschen (Login, Logout etc.)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      setUser(session?.user ?? null)
      if (session?.user) {
        fetchProfile(session.user.id)
      } else {
        setProfile(null)
        setLoading(false)
      }
    })

    return () => subscription.unsubscribe()
  }, [])

const fetchProfile = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle() // <--- Verhindert den 406-Fehler!

      if (error) {
        console.error('Fehler beim Laden des Profils:', error.message)
      } else if (data) {
        setProfile(data)
      }
    } catch (err) {
      console.error('Fehler beim Laden des Profils:', err)
    } finally {
      setLoading(false)
    }
  }

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (!error) void requestBrowserNotifications()
    return { error }
  }

  const signUp = async (email: string, password: string, customerProfile: CustomerProfileInput, deliveryCheckId: string | null) => {
    const { data, error } = await supabase.functions.invoke('register-customer', {
      body: {
        email,
        password,
        profile: {
          ...customerProfile,
          full_name: `${customerProfile.first_name} ${customerProfile.last_name}`,
          delivery_check_id: deliveryCheckId,
        },
      },
    })
    if (error) {
      const context = (error as { context?: Response }).context
      const result = context ? await context.clone().json().catch(() => null) : null
      return {
        error: new Error(result?.message || 'Die Konto-Erstellung konnte nicht abgeschlossen werden.'),
        confirmationRequired: false,
      }
    }
    if (!data?.created) {
      return { error: new Error(data?.message || 'Konto konnte nicht erstellt werden.'), confirmationRequired: false }
    }

    const signInResult = await supabase.auth.signInWithPassword({ email, password })
    if (!signInResult.error) void requestBrowserNotifications()
    return { error: signInResult.error, confirmationRequired: false }
  }

  const signOut = async () => {
    await supabase.auth.signOut()
    setProfile(null)
  }

  const updateProfile = async (updatedData: CustomerProfileInput, deliveryCheckId: string | null) => {
    if (!user) return { error: 'Nicht eingeloggt' }

    const { error } = await supabase.rpc('save_customer_profile', {
      p_profile: { ...updatedData, delivery_check_id: deliveryCheckId },
    })

    if (!error) {
      setProfile({
        ...updatedData,
        full_name: `${updatedData.first_name} ${updatedData.last_name}`,
        address: updatedData.street ? `${updatedData.street} ${updatedData.house_number}, ${updatedData.postal_code} ${updatedData.city}` : '',
        delivery_instructions: updatedData.delivery_instructions,
      })
    }
    return { error }
  }

  return (
    <AuthContext.Provider value={{ user, session, profile, loading, signIn, signUp, signOut, updateProfile }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within an AuthProvider')
  return context
}