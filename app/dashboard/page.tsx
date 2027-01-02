import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import Nav from '@/app/components/Nav'

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  return (
    <div className="flex h-screen flex-col bg-stone-950 text-stone-200">
      <Nav demoUser={user.email === process.env.DEMO_EMAIL} />

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-2xl px-4 py-16">

          <div className="mb-12 text-center">
            <h1 className="text-2xl font-semibold tracking-tight text-stone-100">A mock technical interviewer that learns your weak patterns.</h1>
            <p className="mt-3 text-sm leading-relaxed text-stone-400 max-w-md mx-auto">
              After each session it updates your weakness profile so you know which patterns to practice next.
            </p>
          </div>

          <div className="space-y-3">

            <Link
              href="/dashboard/interview"
              className="group flex flex-col rounded-2xl border border-stone-700 bg-stone-900 p-8 transition-colors hover:border-red-500 hover:bg-red-950/15"
            >
              <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-red-950/50 text-red-400 transition-colors group-hover:bg-red-950">
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </span>
              <span className="text-base font-semibold text-stone-100">Interview</span>
              <span className="mt-2 text-sm leading-relaxed text-stone-400">
                30 minutes, a fresh AI-generated problem, and a strict interviewer. No hints. Scorecard at the end.
              </span>
              <span className="mt-6 text-sm font-medium text-red-500 group-hover:text-red-400 transition-colors">
                Start an interview →
              </span>
            </Link>

            <Link
              href="/dashboard/prep"
              className="group flex items-center gap-4 rounded-xl border border-stone-800 bg-stone-900/40 p-5 transition-colors hover:border-orange-500/60 hover:bg-orange-950/15"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-orange-950/60 text-orange-400 transition-colors group-hover:bg-orange-950">
                <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />
                </svg>
              </span>
              <div className="flex flex-col min-w-0">
                <span className="text-sm font-semibold text-stone-200">Practice</span>
                <span className="mt-0.5 text-xs text-stone-500">A warm-up with guided questions. Sessions feed your weakness profile.</span>
              </div>
              <span className="ml-auto shrink-0 text-xs font-medium text-orange-500/70 group-hover:text-orange-400 transition-colors">
                Go →
              </span>
            </Link>

          </div>

        </div>
      </div>
    </div>
  )
}
