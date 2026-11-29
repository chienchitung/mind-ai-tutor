import { describe, expect, it, vi } from 'vitest';
import { LessonChatLog, MAX_MESSAGE_LENGTH, type LoggedMessage } from './chat-log';

const message = (content: string, is_user = true): LoggedMessage => ({ content, is_user, timestamp: '2026-11-29T08:00:00Z' });
const greeting = message('歡迎', false);

function steps(attached: number | null) {
  return {
    attach: vi.fn(async () => attached),
    saveWithRecord: vi.fn(async () => true),
    countQuestions: vi.fn(async () => true),
  };
}

describe('LessonChatLog', () => {
  it('saves messages as they are sent, the greeting with the first question, and links them at completion', async () => {
    const sent: string[] = [];
    const save = async (m: LoggedMessage) => { sent.push(m.content); return true; };
    const log = new LessonChatLog();
    log.reset([greeting]);
    expect(sent).toEqual([]);
    await log.add(message('怎麼用 VLOOKUP？'), save);
    await log.add(message('先看第一欄', false), save);
    expect(sent).toEqual(['歡迎', '怎麼用 VLOOKUP？', '先看第一欄']);

    const done = steps(1);
    await log.complete(done);
    expect(done.attach).toHaveBeenCalledTimes(1);
    // The attach RPC counts the questions it links
    expect(done.saveWithRecord).not.toHaveBeenCalled();
    expect(done.countQuestions).not.toHaveBeenCalled();
    expect(log.questions).toBe(0);
  });

  it('keeps what could not be saved as sent, in order, and saves it with the record', async () => {
    const save = async () => false;
    const log = new LessonChatLog();
    log.reset([greeting]);
    await log.add(message('第一題'), save);
    await log.add(message('回答', false), save);
    await log.add(message('第二題'), save);
    expect(log.questions).toBe(2);

    const done = steps(0);
    await log.complete(done);
    expect(done.saveWithRecord.mock.calls.map(([m]) => m.content)).toEqual(['歡迎', '第一題', '回答', '第二題']);
    expect(done.countQuestions).toHaveBeenCalledWith(2);
  });

  it('retries from the first unsaved message once saving works again', async () => {
    let online = false;
    const sent: string[] = [];
    const save = async (m: LoggedMessage) => { if (online) sent.push(m.content); return online; };
    const log = new LessonChatLog();
    log.reset([greeting]);
    await log.add(message('離線時問的'), save);
    online = true;
    await log.add(message('連線後問的'), save);
    expect(sent).toEqual(['歡迎', '離線時問的', '連線後問的']);
  });

  it('counts the questions saved as sent itself when linking them fails', async () => {
    let calls = 0;
    const save = async () => ++calls <= 2;
    const log = new LessonChatLog();
    log.reset([greeting]);
    await log.add(message('已存'), save);
    await log.add(message('沒存'), save);
    const done = steps(null);
    await log.complete(done);
    expect(done.saveWithRecord.mock.calls.map(([m]) => m.content)).toEqual(['沒存']);
    expect(done.countQuestions).toHaveBeenCalledWith(2);
  });

  it('waits for a save in flight before completing', async () => {
    let release!: () => void;
    const save = () => new Promise<boolean>(resolve => { release = () => resolve(true); });
    const log = new LessonChatLog();
    void log.add(message('問題'), save);
    const done = steps(1);
    const completing = log.complete(done);
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(done.attach).not.toHaveBeenCalled();
    release();
    await completing;
    expect(done.attach).toHaveBeenCalledTimes(1);
    expect(done.saveWithRecord).not.toHaveBeenCalled();
  });

  it('links messages saved in an earlier visit to the lesson even when none are in memory', async () => {
    const log = new LessonChatLog();
    log.reset([greeting]);
    const done = steps(3);
    await log.complete(done);
    expect(done.attach).toHaveBeenCalledTimes(1);
    expect(done.countQuestions).not.toHaveBeenCalled();
  });

  it('skips an empty message instead of letting it hold up the rest, still counting it as a question', async () => {
    const sent: string[] = [];
    const save = async (m: LoggedMessage) => { if (!m.content) return false; sent.push(m.content); return true; };
    const log = new LessonChatLog();
    await log.add(message(''), save);
    await log.add(message('之後的回答', false), save);
    expect(sent).toEqual(['之後的回答']);

    const offline = new LessonChatLog();
    await offline.add(message(''), async () => false);
    const done = steps(0);
    await offline.complete(done);
    expect(done.saveWithRecord).not.toHaveBeenCalled();
    expect(done.countQuestions).toHaveBeenCalledWith(1);
  });

  it('does not let a message the database rejects hold up the ones after it', async () => {
    const sent: string[] = [];
    const save = async (m: LoggedMessage) => { if (m.content === '被拒絕') return false; sent.push(m.content); return true; };
    const log = new LessonChatLog();
    await log.add(message('被拒絕'), save);
    await log.add(message('之後的問題'), save);
    expect(sent).toEqual(['之後的問題']);
    const done = steps(1);
    await log.complete(done);
    // Saved with the record at completion instead
    expect(done.saveWithRecord.mock.calls.map(([m]) => m.content)).toEqual(['被拒絕']);
  });

  it('cuts a message longer than the database takes to fit', async () => {
    const lengths: number[] = [];
    const log = new LessonChatLog();
    await log.add(message('字'.repeat(MAX_MESSAGE_LENGTH + 50)), async m => { lengths.push(Array.from(m.content).length); return true; });
    expect(lengths).toEqual([MAX_MESSAGE_LENGTH]);
  });

  it('saves nothing as sent without a saver', async () => {
    const save = vi.fn(async () => true);
    const log = new LessonChatLog();
    await log.add(message('問題'));
    expect(save).not.toHaveBeenCalled();
  });
});
