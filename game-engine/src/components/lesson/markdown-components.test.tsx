import { renderToStaticMarkup } from 'react-dom/server'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { describe, expect, it } from 'vitest'
import { CHAT_HEADINGS, lessonMarkdownComponents, READING_HEADINGS } from './markdown-components'

const render = (markdown: string, headings = READING_HEADINGS) => renderToStaticMarkup(
  <ReactMarkdown remarkPlugins={[remarkGfm]} components={lessonMarkdownComponents(headings)}>{markdown}</ReactMarkdown>,
)

describe('lesson Markdown components', () => {
  it('sizes headings for the reading and for chat bubbles', () => {
    expect(render('# 標題')).toContain('class="text-3xl font-bold mb-6 text-blue-600"')
    expect(render('# 標題', CHAT_HEADINGS)).toContain('class="text-xl font-bold mb-4 text-blue-600"')
  })

  it('shows quotes, including tip notes, as plain quotes', () => {
    expect(render('> 💡 **Tip:** 小提示')).toContain('<blockquote class="border-l-4 border-gray-300 pl-4 py-1 mb-4 italic text-gray-700">')
    expect(render('> 一般引用')).toContain('<blockquote class="border-l-4 border-gray-300')
  })

  it('wraps tables for scrolling and styles code', () => {
    expect(render('| A |\n|---|\n| 1 |')).toContain('<div class="overflow-x-auto my-4"><table')
    expect(render('```js\nx\n```')).toContain('border-l-4 border-blue-500')
    expect(render('用 `SUM`')).toContain('<code class="px-1.5 py-0.5 bg-blue-50')
  })
})
