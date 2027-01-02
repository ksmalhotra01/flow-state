export function normalizeAiResponse(text: string): string {
  // Already has a structured question block — leave it untouched
  if (text.includes('```question')) return text

  // Contains fill-in-the-blank blanks but no JSON block — convert it
  if (text.includes('___')) {
    const template = text
      .replace(/^fill\s+in\s+the\s+blank[s]?[:\s\n]*/i, '')
      .trim()
    return '```question\n' + JSON.stringify({ type: 'fill', template }) + '\n```'
  }

  return text
}
