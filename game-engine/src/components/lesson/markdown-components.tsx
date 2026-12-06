/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Components } from 'react-markdown'

// Heading classes differ between the lesson reading (larger) and the tutor chat bubbles; the
// rest of the Markdown styling is shared.
export interface HeadingClasses { h1: string; h2: string; h3: string; h4: string }

export const READING_HEADINGS: HeadingClasses = {
  h1: 'text-3xl font-bold mb-6 text-blue-600',
  h2: 'text-2xl font-semibold mb-4 mt-8 text-blue-600',
  h3: 'text-xl font-semibold mb-3 mt-6',
  h4: 'text-lg font-medium mb-2 mt-4',
}

export const CHAT_HEADINGS: HeadingClasses = {
  h1: 'text-xl font-bold mb-4 text-blue-600',
  h2: 'text-lg font-semibold mb-3 mt-6',
  h3: 'text-md font-semibold mb-2 mt-4',
  h4: 'font-medium mb-2 mt-4',
}

export function lessonMarkdownComponents(headings: HeadingClasses): Components {
  return {
    h1: ({ children }: any) => <h1 className={headings.h1}>{children}</h1>,
    h2: ({ children }: any) => <h2 className={headings.h2}>{children}</h2>,
    h3: ({ children }: any) => <h3 className={headings.h3}>{children}</h3>,
    h4: ({ children }: any) => <h4 className={headings.h4}>{children}</h4>,
    table: ({ children }: any) => (
      <div className="overflow-x-auto my-4">
        <table className="min-w-full border-collapse border border-gray-300">
          {children}
        </table>
      </div>
    ),
    th: ({ children }: any) => (
      <th className="border border-gray-300 bg-gray-100 px-4 py-2 text-left">
        {children}
      </th>
    ),
    td: ({ children }: any) => (
      <td className="border border-gray-300 px-4 py-2">
        {children}
      </td>
    ),
    p: ({ children }: any) => (
      <p className="mb-4 last:mb-0 whitespace-pre-wrap">
        {children}
      </p>
    ),
    ul: ({ children }: any) => <ul className="list-disc pl-6 mb-4">{children}</ul>,
    ol: ({ children }: any) => <ol className="list-decimal pl-6 mb-4">{children}</ol>,
    li: ({ children }: any) => <li className="mb-1">{children}</li>,
    // Quotes, including the "💡 **Tip:**" notes in older lessons, are plain quotes
    blockquote: ({ children }: any) => (
      <blockquote className="border-l-4 border-gray-300 pl-4 py-1 mb-4 italic text-gray-700">
        {children}
      </blockquote>
    ),
    code: ({ children, className }) => {
      const match = /language-(\w+)/.exec(className || '')
      if (match) {
        return (
          <div className="my-6 border-l-4 border-blue-500">
            <pre className="pl-4 py-4 bg-blue-50 overflow-x-auto text-gray-800 font-mono text-sm">
              <code className={className}>{children}</code>
            </pre>
          </div>
        )
      }
      return <code className="px-1.5 py-0.5 bg-blue-50 rounded text-blue-600 font-mono text-sm">{children}</code>
    },
  }
}
