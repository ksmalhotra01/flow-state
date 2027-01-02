# FlowState

**Live:** https://flow-state-rosy-ten.vercel.app/

A mock technical interviewer that learns your weak patterns. It runs a 30-minute timed session with a fresh AI-generated problem, asks the questions a real interviewer would, and builds a weakness profile across your sessions so you know which patterns to practice next.

<!-- screenshots to be added -->

## What it does

**Interview mode.** Pick a difficulty (Junior, Mid, or Senior) and optionally filter by up to 3 algorithm patterns. Claude generates a fresh problem, starts a 30-minute timer, and runs a structured interview: clarification, approach, code, review. No hints. If time allows, a second problem or a follow-up is added. When the session ends you get a scorecard with scores across communication, problem solving, and code quality, a verdict (Not Ready / Getting Close / Ready), and a specific next problem to try.

**Weakness profile.** After each session, a background analysis identifies the algorithm pattern the problem tested and the stage where you struggled most: pattern identification, brute force, optimization, edge cases, complexity analysis, or coding. The weakness page shows a radar chart of strength by pattern, trend arrows across your last sessions, and one specific piece of advice based on your most common failure point.

**Practice mode.** Paste a problem or type a name like "Two Sum" and the app coaches you through it using the Socratic method: questions only, no solutions. Uses open questions, MCQs, true/false, and fill-in-the-blank formats. Sessions feed the same weakness profile as interview mode.

**Chrome extension.** One click on any LeetCode problem page opens FlowState with that problem pre-filled in the practice form. Load the `extension/` folder in Chrome developer mode.

## How it works

The app uses Next.js server actions for all mutations. Pages are server-rendered; client components handle interactivity (the chat input, code editor, and resizable panels). Supabase handles auth and the database, with row-level security policies on every table so users can only access their own data.

| AI call | Model | Why |
|---------|-------|-----|
| Chat messages (both modes) | claude-sonnet-4-6 | Good quality for interview coaching at a reasonable cost |
| Interview problem generation | claude-sonnet-4-6 | Needs to calibrate difficulty and pattern alignment accurately |
| Session analysis (pattern + breakdown point) | claude-haiku-4-5-20251001 | Structured classification, cheap and fast |
| Problem reconstruction (short name to full problem) | claude-haiku-4-5-20251001 | Straightforward lookup |
| Feedback scorecard | claude-haiku-4-5-20251001 | JSON scoring from a transcript |
| Eval judge | claude-haiku-4-5-20251001 | Classifies AI responses in CI |

## Reliability

Every AI call goes through a `loggedGenerate` wrapper that records input tokens, output tokens, cost, and latency to an `ai_logs` table. The Usage page at `/dashboard/usage` shows a 14-day token chart and a per-action cost and latency breakdown.

The eval suite has 21 fixture files covering cases like fresh starts at each confidence level, correct and incorrect code submissions, stalling detection, structured question formats, the session wrap sequence, and prompt injection attempts. Each fixture specifies a conversation history, an expected action type, and rules (required substrings, forbidden substrings, a question mark check, or a fuzzy description). The runner generates 3 responses per fixture and passes if 2 of 3 pass. A Haiku judge classifies responses for cases where a substring check is not enough.

| | Pass rate | Cost per run |
|-|-----------|--------------|
| Baseline | TBD | TBD |
| After model upgrade | TBD | TBD |

CI runs the evals automatically in GitHub Actions when any prompt file, rubric, or fixture changes.

## Stack

- Next.js 16 (App Router, server actions)
- Supabase (auth and database with RLS)
- Anthropic Claude API via Vercel AI SDK
- Tailwind CSS
- Vercel (deployment)
- Upstash Redis (rate limiting)
- CodeMirror 6 (in-browser code editor)
- Recharts (weakness profile charts)

## Running locally

```bash
npm install
```

Create `.env.local` with the following variables (values not included):

```
ANTHROPIC_API_KEY=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=
```

The Upstash variables are optional. If not set, rate limiting is disabled in development.

Optional. Enables the "Try the demo" button on the login page:

```
DEMO_EMAIL=your_demo_account_email
DEMO_PASSWORD=your_demo_account_password
```

```bash
npm run dev
```

To run the eval suite (requires Playwright and a Chromium install):

```bash
npm run eval
```

## Known limitations

Session completion is detected by checking whether the AI response contains the phrase "That wraps up our session." This works because the system prompts require the phrase, but it is fragile. The planned fix is to switch to tool calling with typed actions so the AI signals session state explicitly rather than through text patterns.
