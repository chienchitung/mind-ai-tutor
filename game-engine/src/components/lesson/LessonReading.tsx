import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Card } from '@/components/ui/card'
import { lessonMarkdownComponents, READING_HEADINGS } from './markdown-components'

const readingMarkdown = lessonMarkdownComponents(READING_HEADINGS)

export function InteractiveMaterial({ url, title }: { url: string; title?: string }) {
  return <div className="lesson-interactive-material">
    <div className="lesson-interactive">
      <iframe title={title ? `${title} · 互動教材` : '互動教材'} src={url} loading="lazy" allowFullScreen />
    </div>
    <a href={url} target="_blank" rel="noopener noreferrer">在新分頁開啟互動教材</a>
  </div>
}

// The lesson's reading: its Markdown (or, for older lessons, the plain teaching text) and the
// interactive material when it is not shown on the challenge tab instead
export function LessonReading({ loading, markdown, interactiveUrl, title }: {
  loading: boolean
  markdown?: string | null
  interactiveUrl?: string | null
  title?: string
}) {
  return (
    <Card className="lesson-content-card bg-white rounded-2xl shadow-sm border border-gray-100">
      <div className="bg-gray-900 text-white p-4 rounded-t-2xl">
        <h2 className="text-lg md:text-xl font-semibold">課程內容</h2>
      </div>
      <div className="p-6">
        {loading ? (
          <div className="animate-pulse space-y-4">
            <div className="h-6 bg-gray-200 rounded w-3/4"></div>
            <div className="h-4 bg-gray-200 rounded w-5/6"></div>
            <div className="h-4 bg-gray-200 rounded w-2/3"></div>
            <div className="space-y-2">
              <div className="h-4 bg-gray-200 rounded w-4/5"></div>
              <div className="h-4 bg-gray-200 rounded w-3/4"></div>
              <div className="h-4 bg-gray-200 rounded w-5/6"></div>
            </div>
            <div className="h-32 bg-gray-200 rounded"></div>
          </div>
        ) : (
          <div className="prose max-w-none">
            {markdown ? (
              // Older lessons only have teaching_content (plain teacher-authored text, not HTML):
              // it goes through the same Markdown pipeline, never dangerouslySetInnerHTML.
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={readingMarkdown}>{markdown}</ReactMarkdown>
            ) : (
              <p>課程內容加載失敗，請刷新頁面重試。</p>
            )}
          </div>
        )}

        {interactiveUrl && (
          <section className="mt-8 border-t pt-8" aria-label="互動教材">
            <h3 className="mb-4 text-xl font-semibold">互動教材</h3>
            <InteractiveMaterial url={interactiveUrl} title={title} />
          </section>
        )}
      </div>
    </Card>
  )
}
