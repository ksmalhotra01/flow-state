import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import PrepClient from './PrepClient'

export default async function PrepPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: sessions } = await supabase
    .from('sessions')
    .select('id, problem, created_at, confidence')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  const { data: weaknessRows } = await supabase
    .from('weakness_profile')
    .select('session_id, pattern')
    .eq('user_id', user.id)

  const patternBySession = new Map(weaknessRows?.map(r => [r.session_id, r.pattern as string]) ?? [])
  const sessionsWithPattern = (sessions ?? []).map(s => ({ ...s, pattern: patternBySession.get(s.id) }))

  return <PrepClient sessions={sessionsWithPattern} demoUser={user.email === process.env.DEMO_EMAIL} />
}
