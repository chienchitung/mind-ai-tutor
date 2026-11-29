// A linked student's AI tutor chat for the lesson they are on.
//
// Messages are saved as they are sent, with no learning record yet (the record is
// only written when the lesson is completed), so the teacher sees the questions of
// a student who never finishes the lesson too. When the lesson is completed,
// `complete` links them to the new record. A message that could not be saved as
// sent (offline, or a database without the saved-as-sent migration) is kept and
// saved with the record at completion, as before.

export interface LoggedMessage {
  content: string;
  is_user: boolean;
  timestamp: string;
}

interface Entry extends LoggedMessage {
  saved: boolean;
}

export interface CompleteSteps {
  /** Links the messages saved as sent to the record; returns the questions it attached, or null if it failed. */
  attach: () => Promise<number | null>;
  /** Saves one message with the record. */
  saveWithRecord: (message: LoggedMessage) => Promise<unknown>;
  /** Adds questions to the record's count. */
  countQuestions: (count: number) => Promise<unknown>;
}

export class LessonChatLog {
  private entries: Entry[] = [];
  private saving: Promise<void> = Promise.resolve();

  /** A new lesson: start over from its opening messages (the mentor's greeting). */
  reset(opening: LoggedMessage[] = []) {
    this.entries = opening.map(message => ({ ...message, saved: false }));
  }

  /**
   * Adds a message. Given `saveAsSent` (saves one message with no learning record, resolving
   * true when saved), it is saved now, after any earlier message not saved yet: the greeting
   * is first saved with the first question, so a lesson nobody asks anything in leaves no rows.
   */
  add(message: LoggedMessage, saveAsSent?: (message: LoggedMessage) => Promise<boolean>): Promise<void> {
    this.entries.push({ ...message, saved: false });
    if (saveAsSent) {
      const entries = this.entries;
      this.saving = this.saving.then(() => saveUnsaved(entries, saveAsSent));
    }
    return this.saving;
  }

  /** Questions asked in this lesson so far. */
  get questions() {
    return this.entries.filter(entry => entry.is_user).length;
  }

  /** The lesson was completed and its learning record written: tie the chat to it. */
  async complete({ attach, saveWithRecord, countQuestions }: CompleteSteps) {
    await this.saving;
    const entries = this.entries;
    this.entries = [];
    const saved = entries.filter(entry => entry.saved);
    const unsaved = entries.filter(entry => !entry.saved);

    // Always: messages saved as sent in an earlier visit to the lesson (a reload, another day) count too
    const attached = await attach();
    for (const entry of unsaved) if (savable(entry)) await saveWithRecord(strip(entry));
    // Questions the record's count doesn't have yet: those saved now, and those saved as sent
    // if linking them failed
    const uncounted = unsaved.filter(entry => entry.is_user).length
      + (attached === null ? saved.filter(entry => entry.is_user).length : 0);
    if (uncounted > 0) await countQuestions(uncounted);
  }
}

async function saveUnsaved(entries: Entry[], save: (message: LoggedMessage) => Promise<boolean>) {
  for (const entry of entries) {
    // An empty message can never be saved
    if (entry.saved || !savable(entry)) continue;
    // One that fails is tried again with the next message, or saved with the record at completion;
    // it never holds up the ones after it (each keeps its own timestamp, which orders the chat)
    entry.saved = Boolean(await save(strip(entry)));
  }
}

function savable(entry: Entry) {
  return entry.content.trim().length > 0;
}

/** The longest message the database takes (chat_messages_insert_linked_student). */
export const MAX_MESSAGE_LENGTH = 10000;

function strip({ content, is_user, timestamp }: Entry): LoggedMessage {
  // A longer message is cut to fit rather than lost
  return { content: Array.from(content).slice(0, MAX_MESSAGE_LENGTH).join(''), is_user, timestamp };
}
