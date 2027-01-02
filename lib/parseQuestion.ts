export type ParsedQuestion =
  | { type: 'mcq'; question: string; options: string[] }
  | { type: 'tf'; statement: string }
  | { type: 'fill'; template: string }

export function parseQuestion(content: string): ParsedQuestion | null {
  const match = content.match(/```question\n([\s\S]*?)```/)
  if (!match) return null
  try {
    return JSON.parse(match[1].trim()) as ParsedQuestion
  } catch {
    return null
  }
}
