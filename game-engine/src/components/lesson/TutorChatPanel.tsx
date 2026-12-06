"use client"

import type { RefObject } from 'react'
import Image from 'next/image'
import { Image as ImageIcon, Maximize2, Minimize2, Send, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MentorAvatar } from '@/components/MentorAvatar'
import type { GameMentor } from '@/lib/mentor'
import type { ChatMessage } from '@/types/lesson'
import type { GameVisualTemplate } from '@/types/game'
import { TutorChatMessage } from './TutorChatMessage'

export const MAX_TUTOR_IMAGE_BYTES = 5 * 1024 * 1024

// The AI tutor side panel (a dialog on narrow screens or when expanded). It stays mounted while
// closed so the draft and conversation survive; the lesson page owns all of its state.
export function TutorChatPanel({
  panelRef, scrollRef, threadRef, inputRef, fileInputRef, followChat,
  open, modal, expanded, mentor, template, messages, prompts,
  input, onInputChange, imagePreview, onImageSelected, onCancelImage,
  sendDisabled, onSend, onInsertPrompt, onToggleExpand, onClose,
}: {
  panelRef: RefObject<HTMLDivElement | null>
  scrollRef: RefObject<HTMLDivElement | null>
  threadRef: RefObject<HTMLDivElement | null>
  inputRef: RefObject<HTMLTextAreaElement | null>
  fileInputRef: RefObject<HTMLInputElement | null>
  /** Whether the thread keeps scrolling to the newest message (off while the student reads back) */
  followChat: RefObject<boolean>
  open: boolean
  modal: boolean
  expanded: boolean
  mentor: Pick<GameMentor, 'name' | 'role' | 'tagline'>
  template: GameVisualTemplate
  messages: ChatMessage[]
  prompts: ReadonlyArray<{ label: string; prompt: string }>
  input: string
  onInputChange: (value: string) => void
  imagePreview: string | null
  /** A picture picked or pasted, already read as a data URL */
  onImageSelected: (dataUrl: string) => void
  onCancelImage: () => void
  sendDisabled: boolean
  onSend: () => void
  onInsertPrompt: (prompt: string) => void
  onToggleExpand: () => void
  onClose: () => void
}) {
  const readImage = (file: Blob) => {
    const reader = new FileReader()
    reader.onloadend = () => onImageSelected(reader.result as string)
    reader.readAsDataURL(file)
  }

  return (
    <div ref={panelRef} id="mentor-panel" role={modal ? 'dialog' : 'complementary'}
      aria-modal={open && modal ? true : undefined}
      aria-label={`${mentor.name} AI 助教`} inert={!open} aria-hidden={!open}
      className={`lesson-chat ${open ? 'is-open' : ''}`}>
      <div className="h-full flex flex-col">
        <div className="lesson-chat-header">
          <div className="flex items-center gap-3">
            <div className="lesson-avatar-large">
              <MentorAvatar template={template} className="w-full h-full" />
            </div>
            <div>
              <h2 className="font-semibold text-gray-900 text-lg">{mentor.name} · {mentor.role}</h2>
              <p className="text-sm text-gray-500">{mentor.tagline}</p>
            </div>
          </div>
          <div className="lesson-chat-header-actions">
            <Button
              variant="ghost"
              onClick={onToggleExpand}
              aria-label={expanded ? '縮小 AI 助教面板' : '展開 AI 助教面板'}
              title={expanded ? '縮小 AI 助教面板' : '展開 AI 助教面板'}
              className="lesson-chat-control lesson-chat-expand-button"
            >
              {expanded ? (
                <Minimize2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{expanded ? '縮小' : '展開'}</span>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label="關閉 AI 助教"
              title="關閉 AI 助教"
              className="lesson-chat-control lesson-chat-close-button"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </Button>
          </div>
        </div>

        <div ref={scrollRef} tabIndex={0} role="region" aria-label="助教對話紀錄"
          className="lesson-chat-scroll flex-1 min-h-0"
          onScroll={event => {
            const { scrollHeight, clientHeight, scrollTop } = event.currentTarget
            followChat.current = scrollHeight - clientHeight - scrollTop <= 48
          }}>
          <div ref={threadRef} className="lesson-chat-thread mx-auto space-y-5">
            <details className="lesson-chat-help"><summary>如何使用 AI 助教？</summary><p>可以請助教解釋教材、釐清題意或提供解題方向。也可以上傳互動教材的截圖請教。AI 回覆可能有誤，請對照老師的教材。</p></details>
            {messages.map(message => (
              <TutorChatMessage
                key={message.id}
                message={message.content}
                isUser={message.isUser}
                imageUrl={message.imageUrl}
                template={template}
              />
            ))}
          </div>
        </div>

        <div className="lesson-chat-composer">
          {imagePreview && (
            <div className="max-w-3xl mx-auto mb-4 relative">
              <div className="border rounded-xl p-2 overflow-hidden">
                <Image
                  src={imagePreview}
                  alt="Preview"
                  width={400}
                  height={200}
                  className="max-h-48 rounded mx-auto object-contain"
                />
                <button
                  type="button"
                  aria-label="移除待上傳圖片"
                  onClick={onCancelImage}
                  className="absolute top-2 right-2 bg-gray-800 bg-opacity-50 text-white rounded-full p-1 hover:bg-opacity-70"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          <div className="lesson-prompt-buttons" aria-label="提問方向">
            {prompts.map(item => <button key={item.label} type="button" onClick={() => onInsertPrompt(item.prompt)} title={item.prompt}>{item.label}</button>)}
          </div>

          <div className="lesson-message-input">
            <input
              type="file"
              accept="image/*"
              onChange={event => {
                const file = event.target.files?.[0]
                if (!file) return
                if (!file.type.startsWith('image/')) {
                  alert('請上傳圖片檔案')
                  return
                }
                if (file.size > MAX_TUTOR_IMAGE_BYTES) {
                  alert('圖片大小不能超過 5MB')
                  return
                }
                readImage(file)
              }}
              ref={fileInputRef}
              className="hidden"
              id="image-upload"
            />
            <textarea
              value={input}
              onChange={event => onInputChange(event.target.value)}
              ref={inputRef}
              onInput={event => {
                event.currentTarget.style.height = 'auto'
                event.currentTarget.style.height = `${event.currentTarget.scrollHeight}px`
              }}
              onKeyDown={event => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  onSend()
                  event.preventDefault()
                }
              }}
              onPaste={event => {
                const items = event.clipboardData?.items
                if (!items) return
                for (let i = 0; i < items.length; i++) {
                  if (items[i].type.indexOf('image') === -1) continue
                  const blob = items[i].getAsFile()
                  if (!blob) continue
                  if (blob.size > MAX_TUTOR_IMAGE_BYTES) {
                    alert('圖片大小不能超過 5MB')
                    return
                  }
                  readImage(blob)
                  // Keep the picture from being pasted as text
                  event.preventDefault()
                  break
                }
              }}
              aria-label={`給${mentor.name}的問題`}
              placeholder={`告訴${mentor.name}，你卡在哪一步…`}
              className="lesson-chat-textarea"
            />

            <div className="lesson-composer-actions">
              <button type="button" aria-label={`上傳圖片給${mentor.name} AI 助教`} onClick={() => fileInputRef.current?.click()} className="lesson-upload-button">
                <ImageIcon className="h-4 w-4" />
                <span>加入圖片</span>
              </button>
              <span className="lesson-composer-hint">Enter 發送 · Shift + Enter 換行</span>
              <Button
                type="button"
                onClick={onSend}
                className="lesson-send-button"
                disabled={sendDisabled}
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>發送</span>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
