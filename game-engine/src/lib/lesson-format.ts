// Text clean-up for exercises and explanations stored with escaped newlines ("\\n")

// The exercise question: keeps Markdown tables, restores line breaks and numbered lists, and shows
// Excel functions as code
export function formatExerciseContent(content: string) {
  // Check if the content contains table-like data with line-separated rows
  if (content.includes('\\n\\n')) {
    return content
      .split('\\n\\n')
      .map(line => (line.includes('|') ? line.replace(/\\n/g, '\n') : line))
      .join('\n\n')
  }
  // If it looks like a table with pipe separators
  if (content.includes('|')) {
    return content.replace(/\\n/g, '\n')
  }

  const formattedContent = content
    // Replace escaped newlines before numbered items with actual newlines
    .replace(/\\n(\d+)\./g, '\n$1.')
    // Replace all other escaped newlines with actual newlines
    .replace(/\\n/g, '\n')
    // Add a space after numbered bullets if missing
    .replace(/(\d+)\.([\S])/g, '$1. $2')

  // Format function names with backticks for code style
  return formattedContent
    .replace(/=([A-Z]+)\(/g, '=`$1(`')
    .replace(/\)/g, '`)')
}

// The worked explanation shown after answering
export function formatExplanation(explanation: string) {
  if (!explanation) return ''
  return explanation
    .replace(/\\n(\d+)\./g, '\n$1.')
    .replace(/\\n/g, '\n')
    .replace(/(\d+)\.([\S])/g, '$1. $2')
    // Format Excel functions as code
    .replace(/=([A-Z]+)\(([^)]+)\)/g, '`=$1($2)`')
}

// What the tutor says when /api/chat answers (or fails to)
export function tutorReply(ok: boolean, data: { response?: unknown; error?: unknown } | null): string {
  if (ok) return (typeof data?.response === 'string' && data.response) || '# 系統錯誤\n\n> 抱歉，我現在無法回應。請稍後再試。'
  if (data?.error === 'DAILY_LIMIT') return '# 今天先休息一下吧！\n\n> 你今天已經問了很多問題，AI 助教明天會繼續在這裡幫你喔！\n\n可以先跟老師或同學討論看看，或是複習一下課程內容。'
  if (data?.error === 'RATE_LIMITED') return '# 問得有點快喔\n\n> 先想一想剛才的回答，過一分鐘再問我吧！'
  return '# 系統錯誤\n\n> 抱歉，我現在無法回應。請稍後再試。'
}
