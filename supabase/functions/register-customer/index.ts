import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function jsonResponse(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return jsonResponse(405, { message: 'Methode nicht erlaubt.' })

  try {
    const body = await request.json()
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const password = typeof body.password === 'string' ? body.password : ''
    const profile = body.profile && typeof body.profile === 'object' ? body.profile : {}

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse(422, { message: 'Bitte gib eine gültige E-Mail-Adresse ein.' })
    }
    if (password.length < 6) {
      return jsonResponse(422, { message: 'Das Passwort muss mindestens sechs Zeichen lang sein.' })
    }

    const url = Deno.env.get('SUPABASE_URL')
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!url || !serviceKey) throw new Error('Registrierung ist nicht konfiguriert.')

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: profile,
    })

    if (error) {
      const message = error.message.includes('already')
        ? 'Für diese E-Mail-Adresse existiert bereits ein Konto.'
        : error.message
      return jsonResponse(error.status === 422 ? 422 : 400, { message })
    }

    return jsonResponse(201, { created: true, userId: data.user.id })
  } catch (error) {
    return jsonResponse(500, {
      message: error instanceof Error ? error.message : 'Konto konnte nicht erstellt werden.',
    })
  }
})
