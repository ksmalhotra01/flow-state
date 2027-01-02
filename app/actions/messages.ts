'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { analyzeSession } from '@/lib/analyzeSession'
import { resolveModel } from '@/lib/ai/client'
import { messageLimiter } from '@/lib/ratelimit'
import { loggedGenerate } from '@/lib/ai/loggedGenerate'
import { buildInterviewSystemPrompt, buildPrepSystemPrompt, CHAT_MODEL_ID } from '@/lib/ai/prompts'
import { normalizeAiResponse } from '@/lib/normalizeAiResponse'

export type Message = {
  id: string
  role: 'user' | 'assistant'
  content: string
  created_at: string
}

export type MessagesState = {
  messages: Message[]
  error?: string
} | undefined

export async function sendMessage(
  state: MessagesState,
  formData: FormData
): Promise<MessagesState> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { success } = await messageLimiter.limit(user.id)
  if (!success) return { messages: state?.messages ?? [], error: 'Too many messages. Please wait a moment before sending.' }

  const sessionId = formData.get('session_id') as string
  const content = formData.get('content') as string

  if (!content?.trim()) return state
  if (content.length > 5000) return { messages: state?.messages ?? [], error: 'Message too long (max 5000 characters).' }

  // Verify session belongs to this user and get the problem text
  const { data: session } = await supabase
    .from('sessions')
    .select('id, problem, confidence, mode, model')
    .eq('id', sessionId)
    .eq('user_id', user.id)
    .single()

  if (!session) return { messages: state?.messages ?? [], error: 'Session not found.' }

  // Save the user's message
  const { error: insertError } = await supabase
    .from('messages')
    .insert({ session_id: sessionId, role: 'user', content: content.trim() })

  if (insertError) return { messages: state?.messages ?? [], error: 'Failed to save message.' }

  // Load full conversation history to send to Claude
  const { data: history } = await supabase
    .from('messages')
    .select('role, content')
    .eq('session_id', sessionId)
    .order('created_at', { ascending: true })

  if ((history ?? []).length >= 200) {
    return { messages: state?.messages ?? [], error: 'Session limit reached. Start a new session from the dashboard.' }
  }

  const isInterview = session.mode === 'interview'

  const resolvedModel = resolveModel(session.model ?? 'claude')
  if (!resolvedModel) {
    const comingSoonMsg = `${(session.model ?? '').toUpperCase()} support is coming soon. Start a new session and select Claude to continue.`
    await supabase
      .from('messages')
      .insert({ session_id: sessionId, role: 'assistant', content: comingSoonMsg })
    const { data: updatedMessages } = await supabase
      .from('messages')
      .select('id, role, content, created_at')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: true })
    return { messages: updatedMessages ?? [] }
  }

  const { text: aiContent } = await loggedGenerate(
    supabase,
    {
      model: resolvedModel,
      temperature: 0.7,
      maxOutputTokens: 1024,
      system: isInterview
        ? buildInterviewSystemPrompt(session.problem)
        : buildPrepSystemPrompt(session.problem, session.confidence),
      messages: (history ?? []).map((m: { role: string; content: string }) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
    },
    { action: 'sendMessage', modelId: CHAT_MODEL_ID, sessionId, userId: user.id }
  )

  // Save Claude's response
  await supabase
    .from('messages')
    .insert({ session_id: sessionId, role: 'assistant', content: normalizeAiResponse(aiContent) })

  // Session wrap-up: AI signals end with exact phrase (both modes)
  if (aiContent.includes('That wraps up our session.')) {
    const hasCorrect = (history ?? []).some(
      (m: { role: string; content: string }) => m.role === 'assistant' && m.content.startsWith('Correct.')
    )
    await supabase.from('sessions').update({ outcome: hasCorrect ? 'completed' : 'ended' }).eq('id', sessionId)
    await analyzeSession(supabase, user.id, sessionId, history ?? [], session.problem)
  }

  // Return the full updated message list
  const { data: updatedMessages } = await supabase
    .from('messages')
    .select('id, role, content, created_at')
    .eq('session_id', sessionId)
    .order('created_at', { ascending: true })

  return { messages: updatedMessages ?? [] }
}
