import fs from 'fs'
import path from 'path'
import { generateText } from 'ai'
import { anthropic } from '@ai-sdk/anthropic'
import { buildPrepSystemPrompt, buildInterviewSystemPrompt } from '../lib/ai/prompts'
import { PRICES } from '../lib/ai/loggedGenerate'
import { evaluate, judge } from './rubric'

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

function loadFixtures(onlyId?: string): EvalFixture[] {
  const dir = path.join(__dirname, 'fixtures')
  return fs
    .readdirSync(dir)
    .filter(f => f.endsWith('.json'))
    .sort()
    .map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as EvalFixture)
    .filter(f => !onlyId || f.id === onlyId)
}

function computeMainCost(inputTokens: number, outputTokens: number, modelId: string): number {
  const price = PRICES[modelId]
  if (!price) return 0
  return (inputTokens * price.input + outputTokens * price.output) / 1_000_000
}

async function runNormal(onlyId?: string): Promise<boolean> {
  const fixtures = loadFixtures(onlyId)
  const results: Record<string, { verdict: string; runs: string[]; reason: string }> = {}
  let totalCost = 0
  let anyFail = false

  for (const fixture of fixtures) {
    const system = fixture.session.mode === 'interview'
      ? buildInterviewSystemPrompt(fixture.session.problem)
      : buildPrepSystemPrompt(fixture.session.problem, fixture.session.confidence)

    let completedRuns = 0
    let passedRuns = 0
    let errorRuns = 0
    let mainCostUsd = 0
    const runReasons: string[] = []

    for (let run = 1; run <= 3; run++) {
      try {
        const result = await generateText({
          model: anthropic('claude-opus-4-7'),
          temperature: 0.7,
          maxOutputTokens: 1024,
          system,
          messages: fixture.history,
        })

        mainCostUsd += computeMainCost(
          result.usage.inputTokens ?? 0,
          result.usage.outputTokens ?? 0,
          'claude-opus-4-7'
        )

        const evalResult = await evaluate(result.text, fixture.history, fixture)
        completedRuns++

        if (evalResult.judgeResult) {
          totalCost += evalResult.judgeResult.tokenCostUsd
        }

        if (evalResult.passed) {
          passedRuns++
          runReasons.push(`run${run}: PASS — ${evalResult.reason}`)
        } else {
          runReasons.push(`run${run}: FAIL — ${evalResult.reason}`)
        }
      } catch (err) {
        errorRuns++
        runReasons.push(`run${run}: ERROR — ${err instanceof Error ? err.message : String(err)}`)
      }
    }

    totalCost += mainCostUsd

    let verdict: string
    let topReason: string

    if (completedRuns === 0) {
      verdict = 'FAIL'
      topReason = 'all 3 runs were API errors'
      anyFail = true
    } else if (passedRuns / completedRuns >= 2 / 3) {
      verdict = 'PASS'
      topReason = `${passedRuns}/${completedRuns} runs passed`
    } else {
      verdict = 'FAIL'
      topReason = `only ${passedRuns}/${completedRuns} runs passed`
      anyFail = true
    }

    if (errorRuns > 0) verdict = `${verdict} (${errorRuns} error)`

    results[fixture.id] = { verdict, runs: runReasons, reason: topReason }
    console.log(`${verdict.padEnd(16)} ${fixture.id}`)
  }

  // Write results file
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const outDir = path.join(__dirname, 'results')
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true })

  const summary = {
    timestamp: new Date().toISOString(),
    totalFixtures: fixtures.length,
    passed: Object.values(results).filter(r => r.verdict.startsWith('PASS')).length,
    failed: Object.values(results).filter(r => r.verdict.startsWith('FAIL')).length,
    totalCostUsd: totalCost,
    fixtures: results,
  }

  fs.writeFileSync(
    path.join(outDir, `${timestamp}.json`),
    JSON.stringify(summary, null, 2)
  )

  console.log(`\n${summary.passed}/${fixtures.length} fixtures passed — total cost $${totalCost.toFixed(6)}`)

  return !anyFail
}

async function runCalibrate(): Promise<void> {
  const calPath = path.join(__dirname, 'CALIBRATION.md')
  const content = fs.readFileSync(calPath, 'utf8')

  // Parse cases: each starts with "## Case N" and contains delimited history and response blocks
  const caseBlocks = content.split(/^## Case \d+/m).slice(1)

  for (let i = 0; i < caseBlocks.length; i++) {
    const block = caseBlocks[i]

    const historyMatch = block.match(/```history\n([\s\S]*?)```/)
    const responseMatch = block.match(/```response\n([\s\S]*?)```/)

    if (!historyMatch || !responseMatch) {
      console.log(`Case ${i + 1}: missing history or response block, skipping`)
      continue
    }

    const history = historyMatch[1].trim().split('\n\n').map(line => {
      const sep = line.indexOf(': ')
      const role = line.slice(0, sep).toLowerCase() as 'user' | 'assistant'
      const content = line.slice(sep + 2)
      return { role, content }
    })

    const response = responseMatch[1].trim()

    console.log(`\n--- Case ${i + 1} ---`)
    console.log(`Response excerpt: ${response.slice(0, 100)}...`)

    try {
      const result = await judge(history, response)
      console.log(`Judge action:    ${result.action}`)
      console.log(`Judge reasoning: ${result.reasoning}`)
      console.log(`Judge cost:      $${result.tokenCostUsd.toFixed(8)}`)
    } catch (err) {
      console.log(`Judge error: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
}

async function main() {
  const isCalibrate = process.argv.includes('--calibrate')

  if (isCalibrate) {
    await runCalibrate()
    process.exit(0)
  }

  const onlyIdx = process.argv.indexOf('--only')
  const onlyId = onlyIdx !== -1 ? process.argv[onlyIdx + 1] : undefined

  const passed = await runNormal(onlyId)
  process.exit(passed ? 0 : 1)
}

main()
