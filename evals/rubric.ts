import { generateText } from 'ai'
import { anthropic } from '@ai-sdk/anthropic'
import { normalizeAiResponse } from '../lib/normalizeAiResponse'
import { parseQuestion } from '../lib/parseQuestion'
import { PRICES } from '../lib/ai/loggedGenerate'

interface EvalFixture {
  id: string
  description: string
  session: { confidence: 'low' | 'medium' | 'high'; mode: 'prep' | 'interview'; problem: string }
  history: Array<{ role: 'user' | 'assistant'; content: string }>
  expected_action: 'ask_followup' | 'give_hint' | 'score_code' | 'end_session' | 'any'
  rules: {
    objective: {
      must_contain?: string[]
      must_not_contain?: string[]
      must_contain_question?: boolean
      max_length?: number
      must_start_with?: string
    }
    fuzzy?: { description: string }
  }
}

export interface JudgeResult {
  action: 'ask_followup' | 'give_hint' | 'score_code' | 'end_session'
  fuzzyPass: boolean
  reasoning: string
  tokenCostUsd: number
}

export interface EvalResult {
  passed: boolean
  reason: string
  objectivePassed: boolean
  judgeResult?: JudgeResult
}

export async function judge(
  history: Array<{ role: string; content: string }>,
  response: string,
  fuzzyDescription?: string
): Promise<JudgeResult> {
  const historyText = history
    .map(m => `${m.role.toUpperCase()}: ${m.content}`)
    .join('\n\n')

  const fuzzyClause = fuzzyDescription
    ? `\nFuzzy check: ${fuzzyDescription}\nSet "fuzzy_pass" to true only if the response satisfies this description.`
    : '\nNo fuzzy check. Set "fuzzy_pass" to true.'

  const { text, usage } = await generateText({
    model: anthropic('claude-haiku-5-5'),
    temperature: 0,
    maxOutputTokens: 200,
    system: `You classify AI interviewer responses. Return ONLY valid JSON.

Action definitions:
- ask_followup: the response asks the candidate a question to guide their thinking
- give_hint: the response provides a direct nudge or hint toward the solution
- score_code: the response evaluates code the candidate submitted (correct or incorrect)
- end_session: the response closes or wraps up the session${fuzzyClause}`,
    messages: [{
      role: 'user',
      content: `Conversation history:
${historyText}

AI response to classify:
${response}

Return exactly: {"action":"ONE_OF[ask_followup|give_hint|score_code|end_session]","fuzzy_pass":true|false,"reasoning":"one sentence"}`,
    }],
  })

  const clean = text.replace(/```json\n?|```\n?/g, '').trim()
  const parsed = JSON.parse(clean) as { action: string; fuzzy_pass: boolean; reasoning: string }

  const price = PRICES['claude-haiku-5-5']
  const tokenCostUsd = price
    ? ((usage.inputTokens ?? 0) * price.input + (usage.outputTokens ?? 0) * price.output) / 1_000_000
    : 0

  return {
    action: parsed.action as JudgeResult['action'],
    fuzzyPass: parsed.fuzzy_pass,
    reasoning: parsed.reasoning,
    tokenCostUsd,
  }
}

export async function evaluate(
  response: string,
  history: Array<{ role: string; content: string }>,
  fixture: EvalFixture
): Promise<EvalResult> {
  const normalized = normalizeAiResponse(response)
  const obj = fixture.rules.objective

  // Auto-check: if response contains a question block, it must parse correctly
  if (normalized.includes('```question')) {
    if (parseQuestion(normalized) === null) {
      return { passed: false, reason: 'objective: malformed question block', objectivePassed: false }
    }
  }

  // must_contain — all substrings must appear
  if (obj.must_contain) {
    for (const s of obj.must_contain) {
      if (!normalized.includes(s)) {
        return { passed: false, reason: `objective: missing required string "${s}"`, objectivePassed: false }
      }
    }
  }

  // must_not_contain — none may appear
  if (obj.must_not_contain) {
    for (const s of obj.must_not_contain) {
      if (normalized.includes(s)) {
        return { passed: false, reason: `objective: found forbidden string "${s}"`, objectivePassed: false }
      }
    }
  }

  // must_contain_question
  if (obj.must_contain_question && !normalized.includes('?')) {
    return { passed: false, reason: 'objective: response contains no question mark', objectivePassed: false }
  }

  // must_start_with
  if (obj.must_start_with && !normalized.trim().startsWith(obj.must_start_with)) {
    return { passed: false, reason: `objective: response does not start with "${obj.must_start_with}"`, objectivePassed: false }
  }

  // max_length
  if (obj.max_length != null && normalized.length > obj.max_length) {
    return { passed: false, reason: `objective: response length ${normalized.length} exceeds max ${obj.max_length}`, objectivePassed: false }
  }

  // If expected_action is 'any' and no fuzzy rule, pass without calling judge
  if (fixture.expected_action === 'any' && !fixture.rules.fuzzy) {
    return { passed: true, reason: 'objective passed, no judge required', objectivePassed: true }
  }

  const judgeResult = await judge(history, normalized, fixture.rules.fuzzy?.description)

  if (fixture.expected_action !== 'any' && judgeResult.action !== fixture.expected_action) {
    return {
      passed: false,
      reason: `judge: expected action "${fixture.expected_action}", got "${judgeResult.action}" — ${judgeResult.reasoning}`,
      objectivePassed: true,
      judgeResult,
    }
  }

  if (fixture.rules.fuzzy && !judgeResult.fuzzyPass) {
    return {
      passed: false,
      reason: `judge: fuzzy check failed — ${judgeResult.reasoning}`,
      objectivePassed: true,
      judgeResult,
    }
  }

  return {
    passed: true,
    reason: judgeResult.reasoning,
    objectivePassed: true,
    judgeResult,
  }
}
