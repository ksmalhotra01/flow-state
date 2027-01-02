'use client'

import { useActionState, useOptimistic, useEffect, useRef, startTransition, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import dynamic from 'next/dynamic'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark } from 'react-syntax-highlighter/dist/cjs/styles/prism'
import Link from 'next/link'
import { sendMessage, type Message, type MessagesState } from '@/app/actions/messages'
import { endSession } from '@/app/actions/endSession'
import { generateFeedback, type Feedback } from '@/app/actions/generateFeedback'
import Nav from '@/app/components/Nav'
import SessionSidebar, { type SessionSummary } from '@/app/components/SessionSidebar'
import ContextPanel from '@/app/components/ContextPanel'
import InterviewTimer from '@/app/components/InterviewTimer'
import { parseQuestion, type ParsedQuestion } from '@/lib/parseQuestion'

const CodeEditor = dynamic(() => import('@/app/components/CodeEditor'), { ssr: false })

type MCQQuestion = { type: 'mcq'; question: string; options: string[] }
type TFQuestion = { type: 'tf'; statement: string }
type FillQuestion = { type: 'fill'; template: string }

function fixExponents(text: string): string {
  return text.replace(/\^(\d+)/g, (_, n) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[parseInt(n)] ?? `^${n}`)
}

function ProblemText({ text }: { text: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        p({ children }) {
          return <p className="mb-2 text-sm leading-relaxed text-stone-100 last:mb-0">{children}</p>
        },
        ul({ children }) {
          return <ul className="mb-2 list-disc list-inside space-y-0.5">{children}</ul>
        },
        ol({ children }) {
          return <ol className="mb-2 list-decimal list-inside space-y-0.5">{children}</ol>
        },
        li({ children }) {
          return <li className="text-sm text-stone-200">{children}</li>
        },
        code(props) {
          const { children, className } = props
          const match = /language-(\w+)/.exec(className || '')
          const isBlock = match || String(children).includes('\n')
          if (isBlock) {
            return (
              <SyntaxHighlighter
                style={oneDark}
                language={match?.[1] ?? 'text'}
                PreTag="div"
                customStyle={{ borderRadius: '0.5rem', fontSize: '0.8rem', margin: '0.5rem 0' }}
              >
                {String(children).replace(/\n$/, '')}
              </SyntaxHighlighter>
            )
          }
          return (
            <code className="rounded bg-stone-800 px-1 py-0.5 font-mono text-xs text-orange-300">{children}</code>
          )
        },
        strong({ children }) {
          return <strong className="font-semibold text-stone-100">{children}</strong>
        },
      }}
    >
      {fixExponents(text)}
    </ReactMarkdown>
  )
}

function MessageContent({ content }: { content: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        code(props) {
          const { children, className } = props
          const match = /language-(\w+)/.exec(className || '')
          const isBlock = match || String(children).includes('\n')

          if (isBlock) {
            return (
              <SyntaxHighlighter
                style={oneDark}
                language={match?.[1] ?? 'text'}
                PreTag="div"
                customStyle={{ borderRadius: '0.5rem', fontSize: '0.8rem', margin: '0.75rem 0' }}
              >
                {String(children).replace(/\n$/, '')}
              </SyntaxHighlighter>
            )
          }

          return (
            <code className="rounded bg-stone-950 px-1.5 py-0.5 font-mono text-xs text-orange-300">
              {children}
            </code>
          )
        },
        p({ children }) {
          return <p className="mb-3 leading-relaxed last:mb-0">{children}</p>
        },
        ul({ children }) {
          return <ul className="mb-3 list-inside list-disc space-y-1">{children}</ul>
        },
        ol({ children }) {
          return <ol className="mb-3 list-inside list-decimal space-y-1">{children}</ol>
        },
        strong({ children }) {
          return <strong className="font-semibold text-stone-100">{children}</strong>
        },
      }}
    >
      {content}
    </ReactMarkdown>
  )
}

function FillQuestion({
  question,
  onSubmit,
  disabled,
}: {
  question: FillQuestion
  onSubmit: (answer: string) => void
  disabled: boolean
}) {
  const parts = question.template
    .replace(/type your answer in the box below\.?/gi, '')
    .trim()
    .split('___')
  const [answers, setAnswers] = useState<string[]>(new Array(parts.length - 1).fill(''))

  function handleSubmit() {
    const filled = parts.map((part, i) => part + (i < answers.length ? answers[i] : '')).join('')
    onSubmit(filled.trim())
  }

  return (
    <div className="space-y-4">
      <p className="text-sm leading-loose text-stone-300">
        {parts.map((part, i) => (
          <span key={i}>
            {part}
            {i < parts.length - 1 && (
              <input
                value={answers[i]}
                onChange={(e) => {
                  const next = [...answers]
                  next[i] = e.target.value
                  setAnswers(next)
                }}
                disabled={disabled}
                placeholder="..."
                className="inline-block mx-1.5 w-28 rounded border border-orange-500 bg-stone-800 px-2 py-0.5 text-sm text-stone-100 placeholder-stone-600 focus:outline-none focus:ring-1 focus:ring-orange-400 disabled:opacity-50"
              />
            )}
          </span>
        ))}
      </p>
      <button
        onClick={handleSubmit}
        disabled={disabled || answers.some(a => !a.trim())}
        className="rounded-lg bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-500 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        Submit
      </button>
    </div>
  )
}

function InteractiveQuestion({
  question,
  onSubmit,
  disabled,
}: {
  question: ParsedQuestion
  onSubmit: (answer: string) => void
  disabled: boolean
}) {
  if (question.type === 'mcq') {
    return (
      <div className="space-y-3">
        <p className="text-sm leading-relaxed text-stone-300">{question.question}</p>
        <div className="space-y-2">
          {question.options.map((option, i) => (
            <button
              key={i}
              onClick={() => onSubmit(option)}
              disabled={disabled}
              className="w-full text-left rounded-lg border border-stone-700 px-4 py-2.5 text-sm text-stone-300 hover:border-orange-500 hover:bg-orange-950 hover:text-stone-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span className="font-mono text-orange-400 mr-2">{String.fromCharCode(65 + i)})</span>
              {fixExponents(option)}
            </button>
          ))}
        </div>
      </div>
    )
  }

  if (question.type === 'tf') {
    return (
      <div className="space-y-3">
        <p className="text-sm leading-relaxed text-stone-300">{fixExponents(question.statement)}</p>
        <div className="flex gap-3">
          <button
            onClick={() => onSubmit('True')}
            disabled={disabled}
            className="flex-1 rounded-lg border border-stone-700 px-4 py-2.5 text-sm font-medium text-stone-300 hover:border-green-500 hover:bg-green-950 hover:text-green-300 transition-colors disabled:opacity-50"
          >
            True
          </button>
          <button
            onClick={() => onSubmit('False')}
            disabled={disabled}
            className="flex-1 rounded-lg border border-stone-700 px-4 py-2.5 text-sm font-medium text-stone-300 hover:border-red-500 hover:bg-red-950 hover:text-red-300 transition-colors disabled:opacity-50"
          >
            False
          </button>
        </div>
      </div>
    )
  }

  if (question.type === 'fill') {
    return <FillQuestion question={question} onSubmit={onSubmit} disabled={disabled} />
  }

  return null
}

export default function ThinkingPad({
  sessionId,
  problem,
  initialMessages,
  allSessions,
  mode = 'prep',
  model = 'claude',
  outcome = null,
}: {
  sessionId: string
  problem: string
  initialMessages: Message[]
  allSessions: SessionSummary[]
  mode?: 'prep' | 'interview'
  model?: string
  outcome?: string | null
}) {
  const [state, serverAction, pending] = useActionState<MessagesState, FormData>(sendMessage, {
    messages: initialMessages,
  })

  const bottomRef = useRef<HTMLDivElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const confirmedMessages = state?.messages ?? initialMessages

  const [optimisticMessages, addOptimistic] = useOptimistic(
    confirmedMessages,
    (current: Message[], newMessage: Message) => [...current, newMessage]
  )

  const [codeMode, setCodeMode] = useState(false)
  const [inputHeight, setInputHeight] = useState(240)
  const [timeUp, setTimeUp] = useState(false)
  const [giveUpConfirm, setGiveUpConfirm] = useState(false)
  const [sessionEnded, setSessionEnded] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [showFeedback, setShowFeedback] = useState(false)
  // Snapshot message count when session ends so in-flight AI responses don't appear after give-up
  const [messageCountAtEnd, setMessageCountAtEnd] = useState<number | null>(null)

  const wasAlreadyAbandoned = mode === 'interview' && outcome === 'abandoned'
  const isAbandoned = wasAlreadyAbandoned || sessionEnded
  const isSessionOver = isAbandoned || timeUp

  async function handleGiveUp() {
    setGiveUpConfirm(false)
    setSessionEnded(true)
    setMessageCountAtEnd(optimisticMessages.length)
    if (optimisticMessages.length >= 5) {
      setShowFeedback(true)
      const [, fb] = await Promise.all([
        endSession(sessionId, 'abandoned'),
        generateFeedback(sessionId),
      ])
      if (fb) setFeedback(fb)
      else setShowFeedback(false)
    } else {
      await endSession(sessionId, 'abandoned')
    }
  }

  async function handleTimeUp() {
    setTimeUp(true)
    setMessageCountAtEnd(optimisticMessages.length)
    setShowFeedback(true)
    const [, fb] = await Promise.all([
      endSession(sessionId, 'timed_out'),
      generateFeedback(sessionId),
    ])
    if (fb) setFeedback(fb)
    else setShowFeedback(false)
  }
  const isInputResizing = useRef(false)
  const startInputY = useRef(0)
  const startInputHeight = useRef(240)

  const [problemPanelWidth, setProblemPanelWidth] = useState(320)
  const isProblemResizing = useRef(false)
  const startProblemX = useRef(0)
  const startProblemWidth = useRef(320)

  // Both panels start collapsed — user preference persisted in localStorage
  const [showSidebar, setShowSidebar] = useState(false)
  const [showContext, setShowContext] = useState(false)

  useEffect(() => {
    setShowSidebar(localStorage.getItem('flowstate-sidebar') === 'true')
    setShowContext(localStorage.getItem('flowstate-context') === 'true')
  }, [])

  function toggleSidebar() {
    const next = !showSidebar
    setShowSidebar(next)
    localStorage.setItem('flowstate-sidebar', String(next))
  }

  function toggleContext() {
    const next = !showContext
    setShowContext(next)
    localStorage.setItem('flowstate-context', String(next))
  }

  const visibleMessages = messageCountAtEnd !== null
    ? optimisticMessages.slice(0, messageCountAtEnd)
    : optimisticMessages

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [optimisticMessages])

  useEffect(() => {
    if (feedback) return
    const last = optimisticMessages.findLast(m => m.role === 'assistant')
    if (last?.content.includes('That wraps up our session.')) {
      setTimeUp(true)
      setMessageCountAtEnd(optimisticMessages.length)
      generateFeedback(sessionId).then(fb => { if (fb) { setFeedback(fb); setShowFeedback(true) } })
    }
  }, [optimisticMessages])

  const prevPendingRef = useRef(false)
  useEffect(() => {
    if (prevPendingRef.current && !pending) {
      textareaRef.current?.focus()
    }
    prevPendingRef.current = pending
  }, [pending])

  useEffect(() => {
    function onMouseMove(e: MouseEvent) {
      if (isInputResizing.current) {
        const delta = startInputY.current - e.clientY
        setInputHeight(Math.max(120, Math.min(560, startInputHeight.current + delta)))
      }
      if (isProblemResizing.current) {
        const delta = startProblemX.current - e.clientX
        setProblemPanelWidth(Math.max(200, Math.min(600, startProblemWidth.current + delta)))
      }
    }
    function onMouseUp() {
      if (isInputResizing.current || isProblemResizing.current) {
        isInputResizing.current = false
        isProblemResizing.current = false
        document.body.style.userSelect = ''
        document.body.style.cursor = ''
      }
    }
    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)
    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [])

  function startInputResize(e: React.MouseEvent) {
    isInputResizing.current = true
    startInputY.current = e.clientY
    startInputHeight.current = inputHeight
    document.body.style.userSelect = 'none'
    document.body.style.cursor = 'row-resize'
    e.preventDefault()
  }

  function startProblemResize(e: React.MouseEvent) {
    isProblemResizing.current = true
    startProblemX.current = e.clientX
    startProblemWidth.current = problemPanelWidth
    document.body.style.userSelect = 'none'
    document.body.style.cursor = 'col-resize'
    e.preventDefault()
  }

  function formAction(formData: FormData) {
    const content = formData.get('content') as string
    if (!content?.trim()) return
    addOptimistic({
      id: `optimistic-${Date.now()}`,
      role: 'user',
      content: content.trim(),
      created_at: new Date().toISOString(),
    })
    if (textareaRef.current) {
      textareaRef.current.value = ''
      textareaRef.current.focus()
    }
    serverAction(formData)
  }

  function submitAnswer(answer: string) {
    const fd = new FormData()
    fd.set('content', answer)
    fd.set('session_id', sessionId)
    fd.set('model', model)
    startTransition(() => formAction(fd))
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      formRef.current?.requestSubmit()
    }
  }

  return (
    <div className="flex h-screen flex-col bg-stone-950 text-stone-200">

      {/* Feedback overlay — shown after timer or give-up; shows skeleton while AI generates */}
      {showFeedback && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/95 backdrop-blur p-4">
          <div className="w-full max-w-md rounded-2xl border border-stone-700 bg-stone-900 p-6 space-y-5">
            {feedback ? (
              <>
                <div className="flex items-center justify-between">
                  <p className="text-lg font-semibold text-stone-100">Interview Scorecard</p>
                  <span className={`rounded px-2 py-0.5 text-xs font-medium ${
                    feedback.verdict === 'Ready' ? 'bg-green-900 text-green-300'
                    : feedback.verdict === 'Getting Close' ? 'bg-yellow-900 text-yellow-300'
                    : 'bg-red-900 text-red-300'
                  }`}>
                    {feedback.verdict}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  {([
                    { label: 'Communication', value: feedback.communication },
                    { label: 'Problem Solving', value: feedback.problemSolving },
                    { label: 'Code Quality', value: feedback.codeQuality },
                  ] as const).map(({ label, value }) => (
                    <div key={label} className="rounded-xl border border-stone-700 bg-stone-800 p-3 text-center">
                      <p className="text-2xl font-bold text-stone-100">{value}<span className="text-sm text-stone-500">/5</span></p>
                      <p className="mt-1 text-xs text-stone-400">{label}</p>
                    </div>
                  ))}
                </div>
                {feedback.observations?.length > 0 && (
                  <ul className="space-y-2">
                    {feedback.observations.map((obs, i) => (
                      <li key={i} className="flex gap-2 text-sm text-stone-300">
                        <span className="text-stone-500 shrink-0">•</span>
                        {obs}
                      </li>
                    ))}
                  </ul>
                )}
                {feedback.improvements?.length > 0 && (
                  <div className="rounded-xl border border-stone-700 bg-stone-800/50 p-4 space-y-2">
                    <p className="text-xs font-medium text-stone-500">Work on before next session</p>
                    <ul className="space-y-2">
                      {feedback.improvements.map((item, i) => (
                        <li key={i} className="flex gap-2 text-sm text-stone-300">
                          <span className="text-orange-500 shrink-0">→</span>
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {feedback.nextProblem && (
                  <Link
                    href={`/dashboard?problem=${encodeURIComponent(feedback.nextProblem)}`}
                    className="flex items-center justify-between rounded-xl border border-stone-700 bg-stone-800 px-4 py-3 text-sm hover:border-orange-500 hover:bg-orange-950/30 transition-colors"
                  >
                    <span className="text-stone-400">Try next</span>
                    <span className="font-medium text-stone-200">{feedback.nextProblem} →</span>
                  </Link>
                )}
                <div className="flex gap-2">
                  <button
                    onClick={() => setShowFeedback(false)}
                    className="flex-1 rounded-xl bg-stone-700 px-4 py-2.5 text-sm font-semibold text-stone-200 hover:bg-stone-600 transition-colors"
                  >
                    Review session
                  </button>
                  <Link
                    href="/dashboard"
                    className="flex-1 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-500 transition-colors text-center"
                  >
                    Back to Dashboard
                  </Link>
                </div>
              </>
            ) : (
              <div className="animate-pulse space-y-5">
                <div className="flex items-center justify-between">
                  <div className="h-6 w-40 rounded bg-stone-800" />
                  <div className="h-6 w-24 rounded-full bg-stone-800" />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  {[...Array(3)].map((_, i) => (
                    <div key={i} className="h-20 rounded-xl bg-stone-800" />
                  ))}
                </div>
                <div className="space-y-2">
                  {[...Array(3)].map((_, i) => (
                    <div key={i} className="h-4 rounded bg-stone-800" style={{ width: `${75 + i * 8}%` }} />
                  ))}
                </div>
                <div className="rounded-xl bg-stone-800/60 p-4 space-y-2">
                  {[...Array(2)].map((_, i) => (
                    <div key={i} className="h-4 rounded bg-stone-800" style={{ width: `${80 + i * 10}%` }} />
                  ))}
                </div>
                <p className="text-center text-sm text-stone-500">Analysing your session…</p>
              </div>
            )}
          </div>
        </div>
      )}

      <Nav locked={mode === 'interview' && !isSessionOver} />

      {/* Below the nav: three-column layout that fills the rest of the screen */}
      <div className="flex flex-1 overflow-hidden">

        {/* Left column: session history — hidden in interview mode */}
        {mode !== 'interview' && (
          <SessionSidebar
            sessions={allSessions}
            currentSessionId={sessionId}
            isVisible={showSidebar}
            onToggle={toggleSidebar}
          />
        )}

        {/* Center column: messages + input */}
        <div className="flex flex-1 flex-col overflow-hidden">

          {/* Interview header — timer and controls. Not shown in prep (problem is in left panel). */}
          {mode === 'interview' && (
            <div className="shrink-0 border-b border-stone-800 bg-stone-900 py-4">
              <div className="mx-auto max-w-3xl px-4">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-medium text-red-400">
                    Interview
                  </span>
                  {initialMessages.length === 0 && !sessionEnded && (
                    <InterviewTimer
                      durationSeconds={1800}
                      onTimeUp={handleTimeUp}
                    />
                  )}
                  <div className="flex-1" />
                  {!isAbandoned && optimisticMessages.length > 0 && (
                    giveUpConfirm ? (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-stone-400">Abandon this session?</span>
                        <button
                          onClick={handleGiveUp}
                          className="rounded px-2 py-0.5 text-xs font-semibold bg-red-700 text-white hover:bg-red-600 transition-colors"
                        >
                          Yes, abandon
                        </button>
                        <button
                          onClick={() => setGiveUpConfirm(false)}
                          className="rounded px-2 py-0.5 text-xs font-semibold text-stone-400 hover:text-stone-200 transition-colors"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setGiveUpConfirm(true)}
                        className="rounded-lg bg-red-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-600 transition-colors"
                      >
                        I give up
                      </button>
                    )
                  )}
                  {feedback && !showFeedback && (
                    <button
                      onClick={() => setShowFeedback(true)}
                      className="rounded px-2 py-0.5 text-xs font-semibold border border-stone-600 text-stone-300 hover:border-stone-400 hover:text-stone-100 transition-colors"
                    >
                      View Scorecard
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 overflow-y-auto py-8">
            <div className="mx-auto max-w-3xl space-y-4 px-4">

              {visibleMessages.length === 0 && (
                <p className="mt-16 text-center text-sm text-stone-500">
                  Explain your initial approach to the problem.
                </p>
              )}

              <AnimatePresence initial={false}>
                {visibleMessages.map((message) => {
                  const question = message.role === 'assistant' ? parseQuestion(message.content) : null

                  return (
                    <motion.div
                      key={message.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, ease: 'easeOut' }}
                      className={`rounded-xl border p-5 text-sm ${
                        message.role === 'assistant'
                          ? 'border-stone-700 bg-stone-900 text-stone-200 border-l-2 border-l-orange-600/60'
                          : 'border-stone-700 bg-stone-800 text-white'
                      }`}
                    >
                      <p className={`mb-3 text-xs font-medium ${
                        message.role === 'assistant' ? 'text-orange-400' : 'text-stone-500'
                      }`}>
                        {message.role === 'assistant' ? 'Interviewer' : 'You'}
                      </p>
                      {message.role === 'assistant' ? (
                        question && mode !== 'interview' ? (
                          <InteractiveQuestion
                            question={question}
                            onSubmit={submitAnswer}
                            disabled={pending}
                          />
                        ) : (
                          <MessageContent content={message.content.replace(/```question[\s\S]*?```/g, '')} />
                        )
                      ) : (
                        <MessageContent content={message.content} />
                      )}
                    </motion.div>
                  )
                })}
              </AnimatePresence>

              {pending && !isSessionOver && (
                <div className="rounded-xl border border-stone-700 bg-stone-900 p-5 border-l-2 border-l-orange-600/60">
                  <p className="mb-3 text-xs font-medium text-orange-400">
                    Interviewer
                  </p>
                  <div className="flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-stone-500 animate-pulse [animation-delay:0ms]" />
                    <span className="h-1.5 w-1.5 rounded-full bg-stone-500 animate-pulse [animation-delay:200ms]" />
                    <span className="h-1.5 w-1.5 rounded-full bg-stone-500 animate-pulse [animation-delay:400ms]" />
                  </div>
                </div>
              )}

              <div ref={bottomRef} />
            </div>
          </div>

          {/* Input panel — resizable from the top edge */}
          <div
            style={{ height: isSessionOver ? 'auto' : inputHeight }}
            className="shrink-0 flex flex-col bg-stone-950"
          >

            {!isSessionOver && (
              <div
                onMouseDown={startInputResize}
                className="group flex h-3 shrink-0 cursor-row-resize items-center justify-center border-t border-stone-800 hover:border-orange-500/50 transition-colors"
              >
                <div className="h-0.5 w-12 rounded-full bg-stone-700 group-hover:bg-orange-500/70 transition-colors" />
              </div>
            )}

            {isSessionOver ? (
              <div className="border-t border-stone-800 px-4 py-4 text-center space-y-2">
                {isAbandoned ? (
                  <p className="text-sm text-red-400">This session was abandoned. No further input is allowed.</p>
                ) : (
                  <p className="text-sm text-stone-400">This session is complete.</p>
                )}
                <p className="text-xs text-stone-600">Start a new session from the dashboard.</p>
              </div>
            ) : (
              <>
                {/* Tabs */}
                <div className="flex shrink-0 border-b border-stone-800">
                  <button
                    onClick={() => setCodeMode(false)}
                    className={`px-5 py-2.5 text-sm font-semibold transition-colors border-b-2 -mb-px ${
                      !codeMode
                        ? 'border-orange-500 text-white'
                        : 'border-transparent text-stone-500 hover:text-stone-300'
                    }`}
                  >
                    Chat
                  </button>
                  <button
                    onClick={() => setCodeMode(true)}
                    className={`px-5 py-2.5 text-sm font-semibold transition-colors border-b-2 -mb-px ${
                      codeMode
                        ? 'border-orange-500 text-white'
                        : 'border-transparent text-stone-500 hover:text-stone-300'
                    }`}
                  >
                    Code
                  </button>
                </div>

                {/* Content — flex-col so children can fill the height */}
                <div className="flex flex-1 flex-col overflow-hidden px-4 py-3 gap-2 min-h-0">
                  {state?.error && (
                    <p className="shrink-0 text-xs text-red-400">{state.error}</p>
                  )}
                  {codeMode ? (
                    <div className="flex-1 min-h-0">
                      <CodeEditor onSubmit={submitAnswer} disabled={pending} />
                    </div>
                  ) : (
                    <form ref={formRef} action={formAction} className="flex flex-col flex-1 min-h-0">
                      <input type="hidden" name="session_id" value={sessionId} />
                      <input type="hidden" name="model" value={model} />
                      <div className="relative flex flex-col flex-1 min-h-0">
                        <textarea
                          ref={textareaRef}
                          name="content"
                          placeholder="Explain your thinking… (Enter to send · Shift+Enter for new line)"
                          disabled={pending}
                          onKeyDown={handleKeyDown}
                          className="flex-1 min-h-0 w-full resize-none rounded-xl border border-stone-700 bg-stone-800 px-4 py-3 pr-24 text-sm text-stone-200 placeholder-stone-500 focus:outline-none focus:ring-2 focus:ring-orange-500 disabled:opacity-50"
                        />
                        <button
                          type="submit"
                          disabled={pending}
                          className="absolute bottom-3 right-3 rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-500 disabled:opacity-50"
                        >
                          Send
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </>
            )}

          </div>

        </div>

        {/* Right: problem panel — both modes */}
        <div style={{ width: problemPanelWidth }} className="relative flex shrink-0 flex-col border-l border-stone-800 bg-stone-900">
          <div
            onMouseDown={startProblemResize}
            className="absolute left-0 top-0 z-10 h-full w-1 cursor-col-resize bg-transparent hover:bg-orange-500/40 transition-colors"
          />
          <div className="flex items-center justify-between border-b border-stone-800 px-4 py-3 gap-2">
            <span className="text-xs font-medium text-stone-500">Problem</span>
            {mode !== 'interview' && (
              <div className="flex items-center gap-2 shrink-0">
                {feedback && !showFeedback && (
                  <button
                    onClick={() => setShowFeedback(true)}
                    className="rounded px-2 py-0.5 text-xs font-semibold border border-stone-600 text-stone-300 hover:border-stone-400 hover:text-stone-100 transition-colors"
                  >
                    View Scorecard
                  </button>
                )}
                {!isAbandoned && optimisticMessages.length > 0 && (
                  giveUpConfirm ? (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-stone-400">Abandon?</span>
                      <button
                        onClick={handleGiveUp}
                        className="rounded px-2 py-0.5 text-xs font-semibold bg-red-700 text-white hover:bg-red-600 transition-colors"
                      >
                        Yes
                      </button>
                      <button
                        onClick={() => setGiveUpConfirm(false)}
                        className="rounded px-2 py-0.5 text-xs font-semibold text-stone-400 hover:text-stone-200 transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setGiveUpConfirm(true)}
                      className="rounded px-2 py-0.5 text-xs font-semibold bg-red-700 text-white hover:bg-red-600 transition-colors"
                    >
                      I give up
                    </button>
                  )
                )}
              </div>
            )}
          </div>
          <div className="flex-1 overflow-y-auto px-4 py-4">
            <ProblemText text={problem} />
          </div>
        </div>

        {/* Right: context panel — prep mode only, starts collapsed */}
        {mode !== 'interview' && (
          <ContextPanel
            messages={optimisticMessages}
            isVisible={showContext}
            onToggle={toggleContext}
          />
        )}

      </div>
    </div>
  )
}
