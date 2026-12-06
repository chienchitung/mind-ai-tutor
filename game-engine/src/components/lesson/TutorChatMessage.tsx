"use client"

import { useEffect, useState } from 'react'
import Image from 'next/image'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { MentorAvatar } from '@/components/MentorAvatar'
import { remarkTutorLooseStrong } from '@/lib/tutor-markdown'
import type { GameVisualTemplate } from '@/types/game'
import { CHAT_HEADINGS, lessonMarkdownComponents } from './markdown-components'

const chatMarkdown = lessonMarkdownComponents(CHAT_HEADINGS)

// One bubble in the AI tutor chat. A tutor reply shows a typing indicator first; an empty reply
// keeps the indicator until its text arrives.
export function TutorChatMessage({ message, isUser, imageUrl, template }: { message: string; isUser: boolean; imageUrl?: string; template: GameVisualTemplate }) {
  const [isTyping, setIsTyping] = useState(!isUser)
  const [displayedMessage, setDisplayedMessage] = useState('')
  const [isVisible, setIsVisible] = useState(false)
  useEffect(() => {
    setIsVisible(true)
    if (!isUser) {
      setDisplayedMessage('')
      setIsTyping(true)

      if (message) {
        const timer = setTimeout(() => {
          setIsTyping(false)
          setDisplayedMessage(message)
        }, 800)
        return () => clearTimeout(timer)
      }
      return () => {}
    } else {
      setIsTyping(false)
      setDisplayedMessage(message)
    }
  }, [message, isUser])

  return (
    <div
      className={`message-container ${isUser ? 'user' : 'bot'} transition-all duration-300 ease-out ${
        isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
      }`}
    >
      <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} w-full`}>
        {!isUser && (
          <div className="flex w-full gap-3">
            <div className="flex-shrink-0">
              <div className="lesson-avatar-small">
                <MentorAvatar template={template} className="w-full h-full" />
              </div>
            </div>
            <div className="flex-grow">
              {isTyping ? (
                <div className="typing-indicator p-4 bg-gray-50 rounded-2xl">
                  <div className="flex gap-1">
                    <div className="typing-dot animate-bounce delay-0"></div>
                    <div className="typing-dot animate-bounce delay-150"></div>
                    <div className="typing-dot animate-bounce delay-300"></div>
                  </div>
                </div>
              ) : (
                <div className="chat-bubble bot transition-all duration-300 ease-out">
                  <div className="prose prose-base max-w-none dark:prose-invert markdown-content text-sm md:text-base [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
                    {imageUrl && (
                      <div className="mb-3">
                        <Image
                          src={imageUrl}
                          alt="Uploaded"
                          width={400}
                          height={300}
                          className="max-w-full rounded-lg"
                        />
                      </div>
                    )}
                    <ReactMarkdown remarkPlugins={[remarkGfm, remarkTutorLooseStrong]} components={chatMarkdown}>
                      {displayedMessage}
                    </ReactMarkdown>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
        {isUser && (
          <div className="chat-bubble user">
            {imageUrl && (
              <div className="mb-2 max-w-xs md:max-w-sm">
                <Image
                  src={imageUrl}
                  alt="Uploaded"
                  width={300}
                  height={200}
                  className="w-full rounded-lg object-contain"
                />
              </div>
            )}
            {displayedMessage.trim() ? (
              <span className="text-sm md:text-base whitespace-pre-wrap">{displayedMessage}</span>
            ) : imageUrl ? (
              <span className="text-sm md:text-base text-gray-300 italic">圖片</span>
            ) : null}
          </div>
        )}
      </div>
    </div>
  )
}
