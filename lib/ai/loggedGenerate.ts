import { generateText } from 'ai'
import type { SupabaseClient } from '@supabase/supabase-js'

export const PRICES: Record<string, { input: number; output: number }> = {
  'claude-opus-4-7':          { input:  5.00, output: 25.00 },
  'claude-sonnet-4-6':        { input:  3.00, output: 15.00 },
  'claude-haiku-4-5-20251001':{ input:  1.00, output:  5.00 },
  'claude-opus-5-6':          { input:  4.00, output: 20.00 },
  'claude-sonnet-5-6':        { input:  2.00, output: 10.00 },
  // Haiku 5.5 prompts over 100k tokens cost $0.50/$2.50 instead
  'claude-haiku-5-5':         { input:  0.10, output:  0.50 },
}

export async function loggedGenerate(
  supabase: SupabaseClient,
  params: Parameters<typeof generateText>[0],
  meta: { action: string; modelId: string; sessionId?: string; userId: string }
): Promise<Awaited<ReturnType<typeof generateText>>> {
  const start = Date.now()

  let result: Awaited<ReturnType<typeof generateText>>
  try {
    result = await generateText(params)
  } catch (err) {
    const { error: logErr } = await supabase.from('ai_logs').insert({
      user_id: meta.userId,
      session_id: meta.sessionId ?? null,
      action: meta.action,
      model_id: meta.modelId,
      status: 'error',
      error: err instanceof Error ? err.message : String(err),
      latency_ms: Date.now() - start,
    })
    if (logErr) console.error('[loggedGenerate] failed to insert error log:', logErr.message)
    throw err
  }

  const usage = result.usage
  const inputTokens = usage.inputTokens ?? 0
  const outputTokens = usage.outputTokens ?? 0
  const cacheReadTokens = usage.inputTokenDetails?.cacheReadTokens ?? null
  const cacheWriteTokens = usage.inputTokenDetails?.cacheWriteTokens ?? null

  if (inputTokens > 100_000) {
    console.warn(`[loggedGenerate] large prompt: ${inputTokens} input tokens for action ${meta.action}`)
  }

  const price = PRICES[meta.modelId]
  const costUsd = price
    ? (inputTokens * price.input + outputTokens * price.output) / 1_000_000
    : null

  const { error: logErr } = await supabase.from('ai_logs').insert({
    user_id: meta.userId,
    session_id: meta.sessionId ?? null,
    action: meta.action,
    model_id: meta.modelId,
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    cache_read_tokens: cacheReadTokens,
    cache_write_tokens: cacheWriteTokens,
    cost_usd: costUsd,
    latency_ms: Date.now() - start,
    status: 'success',
  })
  if (logErr) console.error('[loggedGenerate] failed to insert log:', logErr.message)

  return result
}
