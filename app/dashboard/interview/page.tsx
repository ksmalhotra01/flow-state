import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import InterviewSetupClient from './InterviewSetupClient'

export default async function InterviewPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  return <InterviewSetupClient demoUser={user.email === process.env.DEMO_EMAIL} />
}
