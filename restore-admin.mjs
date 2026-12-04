import { createClient } from '@supabase/supabase-js'
import { createInterface } from 'node:readline/promises'
import { stdin as input, stdout as output } from 'node:process'

const rl = createInterface({ input, output })

try {
  const url = (await rl.question('Supabase Project URL: ')).trim()
  const serviceKey = (await rl.question('Secret Key (bleibt lokal): ')).trim()
  const adminId = (await rl.question('ID des bestehenden Admins: ')).trim()
  const newEmail = (await rl.question('Neue echte E-Mail: ')).trim()
  const newPassword = await rl.question('Neues Passwort (mind. 12 Zeichen): ')

  if (!url.startsWith('https://') ||
      !adminId ||
      !newEmail ||
      newPassword.length < 12) {
    throw new Error('Eingaben prüfen. Passwort muss mindestens 12 Zeichen haben.')
  }

  const supabase = createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false
    }
  })

  const { data, error } = await supabase.auth.admin.updateUserById(
    adminId,
    {
      email: newEmail,
      password: newPassword,
      email_confirm: true
    }
  )

  if (error) throw error

  console.log('Admin-Zugang aktualisiert:', data.user.email)
} catch (error) {
  console.error('Fehler:', error.message)
} finally {
  rl.close()
}