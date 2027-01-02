import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import UsageClient from './UsageClient'

export default async function UsagePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: logs } = await supabase
    .from('ai_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(1000)

  return <UsageClient logs={logs ?? []} demoUser={user.email === process.env.DEMO_EMAIL} />
}
