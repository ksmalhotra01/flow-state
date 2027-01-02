'use client'

import { useActionState, useState, useEffect } from 'react'
import { createSession } from '@/app/actions/sessions'
import Nav from '@/app/components/Nav'
import SessionSidebar, { type SessionSummary } from '@/app/components/SessionSidebar'
import { AI_MODELS, MODEL_LABELS, isComingSoon, type AIModel } from '@/lib/ai/client'

const confidenceLevels = [
  { value: 'low', label: 'Low', description: "Not sure where to start" },
  { value: 'medium', label: 'Medium', description: 'I have some ideas' },
  { value: 'high', label: 'High', description: 'I know the approach' },
]

export default function PrepClient({ sessions, demoUser = false }: { sessions: SessionSummary[]; demoUser?: boolean }) {
  const [state, action, pending] = useActionState(createSession, undefined)
  const [problemValue, setProblemValue] = useState('')
  const [showSidebar, setShowSidebar] = useState(false)

  useEffect(() => {
    setShowSidebar(localStorage.getItem('flowstate-sidebar') === 'true')
    const params = new URLSearchParams(window.location.search)
    const p = params.get('problem')
    if (p) setProblemValue(p)
  }, [])

  function toggleSidebar() {
    const next = !showSidebar
    setShowSidebar(next)
    localStorage.setItem('flowstate-sidebar', String(next))
  }

  return (
    <div className="flex h-screen flex-col bg-stone-950 text-stone-200">

      {pending && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-stone-950/95 backdrop-blur">
          <div className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-stone-500 animate-pulse [animation-delay:0ms]" />
            <span className="h-1.5 w-1.5 rounded-full bg-stone-500 animate-pulse [animation-delay:200ms]" />
            <span className="h-1.5 w-1.5 rounded-full bg-stone-500 animate-pulse [animation-delay:400ms]" />
          </div>
          <p className="text-sm font-medium text-stone-300">Preparing your problem…</p>
          <p className="text-xs text-stone-600">This usually takes a few seconds</p>
        </div>
      )}

      <Nav demoUser={demoUser} />

      <div className="flex flex-1 overflow-hidden">

        <SessionSidebar
          sessions={sessions}
          currentSessionId=""
          isVisible={showSidebar}
          onToggle={toggleSidebar}
        />

        <div className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-2xl px-4 py-12">

            <div className="mb-8">
              <h1 className="text-xl font-semibold tracking-tight text-stone-100">Prep Mode</h1>
              <p className="mt-1 text-sm text-stone-500">Paste a problem, then walk through your thinking with Socratic guidance.</p>
            </div>

            <div className="rounded-2xl border border-stone-800 bg-stone-900/50 p-6">
              <form action={action} className="space-y-5">

                <div className="space-y-2">
                  <label htmlFor="problem" className="text-xs font-medium text-stone-500">
                    Problem
                  </label>
                  <textarea
                    id="problem"
                    name="problem"
                    rows={5}
                    value={problemValue}
                    onChange={e => setProblemValue(e.target.value)}
                    placeholder="Paste a problem, or just type a name — 'Two Sum', 'LeetCode 1', 'easy sliding window'…"
                    className="w-full rounded-xl border border-stone-700 bg-stone-800 px-4 py-3 text-sm leading-relaxed text-stone-200 placeholder-stone-600 transition-colors focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                  />
                </div>

                <div className="space-y-3">
                  <p className="text-xs font-medium text-stone-500">Confidence</p>
                  <div className="grid grid-cols-3 gap-3">
                    {confidenceLevels.map(({ value, label, description }) => (
                      <label
                        key={value}
                        className="relative flex cursor-pointer flex-col rounded-xl border border-stone-700 bg-stone-800 p-4 transition-colors hover:border-stone-600 has-checked:border-orange-500 has-checked:bg-orange-950/40"
                      >
                        <input type="radio" name="confidence" value={value} className="sr-only" />
                        <span className="text-sm font-semibold text-stone-200">{label}</span>
                        <span className="mt-1 text-xs text-stone-500">{description}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium text-stone-500">AI Model</p>
                  <div className="flex gap-2">
                    {AI_MODELS.map((m: AIModel) => (
                      <label
                        key={m}
                        className={`relative flex cursor-pointer items-center gap-2 rounded-lg border border-stone-700 bg-stone-800 px-3 py-2 text-xs transition-colors has-checked:border-orange-500 has-checked:bg-orange-950/40 ${
                          isComingSoon(m) ? 'opacity-40 cursor-not-allowed' : 'hover:border-stone-600'
                        }`}
                      >
                        <input
                          type="radio"
                          name="model"
                          value={m}
                          defaultChecked={m === 'claude'}
                          disabled={isComingSoon(m)}
                          className="sr-only"
                        />
                        <span className="font-medium text-stone-200">{MODEL_LABELS[m]}</span>
                        {isComingSoon(m) && (
                          <span className="text-stone-600">Soon</span>
                        )}
                      </label>
                    ))}
                  </div>
                </div>

                {state?.error && (
                  <p className="rounded-xl border border-red-800/50 bg-red-950/50 px-4 py-2.5 text-sm text-red-400">
                    {state.error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={pending}
                  className="w-full rounded-xl bg-orange-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-orange-500 disabled:opacity-50"
                >
                  {pending ? 'Preparing problem…' : 'Start thinking →'}
                </button>

              </form>
            </div>

          </div>
        </div>

      </div>
    </div>
  )
}
