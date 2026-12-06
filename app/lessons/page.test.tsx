// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LanguageProvider } from "@/app/contexts/LanguageContext";
import LessonsPage from "./page";
const mocks = vi.hoisted(() => ({
  select: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
  eq: vi.fn(),
  toast: vi.fn(),
}));
vi.mock("@/lib/supabase", () => ({
  supabase: () => ({
    from: () => ({ select: mocks.select, insert: mocks.insert, update: mocks.update }),
  }),
}));
vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: mocks.toast }),
}));
vi.mock("@/app/components/ui/MarkdownEditor", () => ({
  default: ({
    value,
    onChange,
  }: {
    value: string;
    onChange: (s: string) => void;
  }) => (
    <textarea
      aria-label="教材 Markdown"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));
const lesson = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  title: "IF 條件函數",
  description: "學會使用 IF 做判斷",
  duration: 30,
  level: "Beginner",
  topics: ["Excel"],
  markdown_content: "# IF 函數",
  genially_link: "",
  teaching_content: "IF 條件判斷",
  practice_exercises: [
    { question: "問題一", answer: "答案一", explanation: "說明一" },
    { question: "問題二", answer: "答案二", explanation: "說明二" },
  ],
  metadata: {
    game_role: "standard",
    game_number: 2,
    learning_objective: "能使用 IF 做條件判斷",
  },
  created_at: "2026-08-31",
};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.select.mockResolvedValue({
    data: [structuredClone(lesson)],
    error: null,
  });
  mocks.update.mockReturnValue({ eq: mocks.eq });
  mocks.eq.mockResolvedValue({ error: null });
  mocks.insert.mockImplementation(([values]) => ({
    select: () => ({ single: async () => ({ data: { ...values, id: lesson.id }, error: null }) }),
  }));
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue({
        ok: true,
        json: async () => ({
          question: "AI 新題",
          answer: "AI 答案",
          explanation: "AI 說明",
        }),
      }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function renderLessonsPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <LessonsPage />
      </LanguageProvider>
    </QueryClientProvider>,
  );
}

async function edit() {
  renderLessonsPage();
  fireEvent.click(
    await screen.findByRole("button", { name: "編輯" }, { timeout: 5000 }),
  );
  await screen.findByDisplayValue("問題二");
}
function openAdvancedSettings() {
  fireEvent.click(screen.getByText("進階設定", { exact: true }));
}

describe("lesson editor experience", () => {
  it("creates a lesson with a title, material and discussion question alone", async () => {
    mocks.select.mockResolvedValue({ data: [], error: null });
    renderLessonsPage();
    fireEvent.click(await screen.findByRole("button", { name: "建立課程" }));
    expect((await screen.findByText("進階設定")).closest("details")?.open).toBe(false);
    fireEvent.change(screen.getByLabelText("標題"), { target: { value: "開放時段" } });
    fireEvent.change(screen.getByLabelText("教材 Markdown"), { target: { value: "# 圖書館個案\n\n比較早上與午休的借閱需求。" } });
    fireEvent.change(screen.getByLabelText("挑戰題型"), { target: { value: "discussion" } });
    fireEvent.change(screen.getByLabelText("核心問題"), { target: { value: "你支持哪個方案？" } });
    fireEvent.click(screen.getAllByRole("button", { name: "建立課程" })[0]);
    await waitFor(() => expect(mocks.insert).toHaveBeenCalledOnce());
    expect(mocks.insert.mock.calls[0][0][0]).toMatchObject({
      title: "開放時段",
      duration: 30,
      level: "Beginner",
      description: "比較早上與午休的借閱需求。",
      topics: [],
      metadata: { learning_flow: "content_first", challenge_type: "discussion" },
    });
  });

  it("previews AI content before applying and keeps a previously written challenge", async () => {
    await edit();
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        title: "生成的標題",
        cardDescription: "生成的摘要",
        learningObjective: "生成的學習目標",
        markdownContent: "生成的教材內容",
        practiceExercise: { question: "生成的題目", answer: "答案", explanation: "解釋" },
      }),
    } as Response);
    fireEvent.click(screen.getByRole("button", { name: "AI 起草" }));
    fireEvent.change(screen.getByLabelText("課程主題或教材筆記"), { target: { value: "條件判斷" } });
    fireEvent.click(screen.getByRole("button", { name: "生成草稿" }));
    await screen.findByText("生成的教材內容");
    expect(screen.getByLabelText<HTMLTextAreaElement>("教材 Markdown").value).toBe(lesson.markdown_content);
    expect(mocks.update).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "套用並替換教材" }));
    expect(screen.getByDisplayValue("生成的教材內容")).toBeTruthy();
    expect(screen.getByDisplayValue(lesson.title)).toBeTruthy();
    expect(screen.getByDisplayValue("問題一")).toBeTruthy();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("loads and saves all exercises without truncation", async () => {
    await edit();
    fireEvent.change(screen.getByLabelText("標題"), {
      target: { value: "IF 條件函數更新" },
    });
    expect(screen.queryByText("學生任務流程 · 即時預覽")).toBeNull();
    if (process.env.LIVE_PREVIEW_DIR) {
      mkdirSync(process.env.LIVE_PREVIEW_DIR, { recursive: true });
      writeFileSync(
        join(process.env.LIVE_PREVIEW_DIR, "lesson-editor.html"),
        `<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="style.css"><body><main style="max-width:1200px;margin:auto;padding:24px">${document.body.innerHTML}</main></body></html>`,
      );
    }
    fireEvent.click(screen.getAllByRole("button", { name: "儲存變更" })[0]);
    await waitFor(() => expect(mocks.update).toHaveBeenCalled());
    expect(mocks.update.mock.calls[0][0].practice_exercises).toEqual(
      lesson.practice_exercises,
    );
  });
  it("adds and removes exercises while keeping form values in sync", async () => {
    await edit();
    fireEvent.click(screen.getByRole("button", { name: "新增題目" }));
    expect(screen.getByRole("heading", { name: "練習 3" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "刪除練習 3" }));
    fireEvent.click(screen.getByRole("button", { name: "刪除練習 1" }));
    expect(screen.getByDisplayValue("問題二")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "儲存變更" })[0]);
    await waitFor(() => expect(mocks.update).toHaveBeenCalled());
    expect(mocks.update.mock.calls[0][0].practice_exercises).toEqual([
      lesson.practice_exercises[1],
    ]);
  });
  it("appends an AI exercise instead of overwriting existing work", async () => {
    await edit();
    fireEvent.click(screen.getByRole("button", { name: /生成練習/ }));
    await screen.findByDisplayValue("AI 新題");
    expect(screen.getByDisplayValue("問題一")).toBeTruthy();
    expect(screen.getByDisplayValue("問題二")).toBeTruthy();
  });
  it("shows a clickable error summary that focuses the first invalid field", async () => {
    await edit();
    fireEvent.change(screen.getByLabelText("標題"), {
      target: { value: "" },
    });
    fireEvent.click(screen.getAllByRole("button", { name: "儲存變更" })[0]);
    const summaryLink = await screen.findByRole("link", { name: "基本資料" });
    fireEvent.click(summaryLink);
    expect(document.activeElement).toBe(screen.getByLabelText("標題"));
  });
  it("flags when a question and its explanation reference different model numbers", async () => {
    await edit();
    fireEvent.change(screen.getAllByLabelText("問題")[0], {
      target: { value: "請問 iPhone 16 的螢幕尺寸是多少？" },
    });
    fireEvent.change(screen.getAllByLabelText("解釋")[0], {
      target: { value: "iPhone 14 的螢幕尺寸是 6.1 吋。" },
    });
    await screen.findByText("「iPhone 14」跟題目對不上，請確認內容前後一致。");
  });
  it("saves manually-written exercises even when the AI prompt field is left blank", async () => {
    await edit();
    openAdvancedSettings();
    fireEvent.change(screen.getByLabelText("出題參考（選填）"), { target: { value: "" } });
    fireEvent.click(screen.getAllByRole("button", { name: "儲存變更" })[0]);
    await waitFor(() => expect(mocks.update).toHaveBeenCalled());
    expect(mocks.toast).not.toHaveBeenCalledWith(
      expect.objectContaining({ variant: "destructive" }),
    );
  });
  it("keeps the editor and draft on a rejected save without a partial retry", async () => {
    await edit();
    mocks.eq.mockResolvedValue({ error: { message: "column does not exist" } });
    fireEvent.click(screen.getAllByRole("button", { name: "儲存變更" })[0]);
    await waitFor(() =>
      expect(mocks.toast).toHaveBeenCalledWith(
        expect.objectContaining({ variant: "destructive" }),
      ),
    );
    expect(mocks.update).toHaveBeenCalledOnce();
    expect(screen.getByDisplayValue("問題二")).toBeTruthy();
  });
  it("hides published material while retaining its link to reopen later", async () => {
    const url = "https://view.genially.com/example";
    mocks.select.mockResolvedValue({
      data: [{ ...lesson, genially_link: url }],
      error: null,
    });
    await edit();
    openAdvancedSettings();
    const toggle = screen.getByRole("switch", { name: "顯示互動教材", checked: true });
    expect(screen.getByRole("link", { name: "預覽互動教材" }).getAttribute("href")).toBe(url);
    fireEvent.click(toggle);
    expect(screen.getByRole("switch", { name: "顯示互動教材", checked: false })).toBe(toggle);
    expect(screen.getByLabelText<HTMLInputElement>("Genially／Canva 連結").value).toBe(url);
    expect(mocks.update).not.toHaveBeenCalled();
    expect(screen.queryByText("查看互動教材")).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: "儲存變更" })[0]);
    await waitFor(() => expect(mocks.update).toHaveBeenCalled());
    const patch = mocks.update.mock.calls[0][0];
    expect(patch).toMatchObject({ genially_link: "", metadata: { genially_link: url } });
    fireEvent.click(await screen.findByRole("button", { name: "編輯" }));
    openAdvancedSettings();
    await screen.findByRole("switch", { name: "顯示互動教材", checked: false });
    fireEvent.click(screen.getByRole("switch", { name: "顯示互動教材" }));
    expect(screen.getByDisplayValue(url)).toBeTruthy();
  });

  it("starts a new reading lesson with the interactive controls off after editing another lesson", async () => {
    const url = "https://view.genially.com/existing";
    mocks.select.mockResolvedValue({ data: [{ ...lesson, genially_link: url }], error: null });
    await edit();
    fireEvent.click(screen.getAllByRole("button", { name: "取消" })[0]);
    fireEvent.click(await screen.findByRole("button", { name: "建立課程" }));
    openAdvancedSettings();
    expect(screen.getByRole("switch", { name: "顯示互動教材", checked: false })).toBeTruthy();
    expect(screen.getByLabelText<HTMLSelectElement>("學習順序").value).toBe("content_first");
    expect(screen.queryByDisplayValue(url)).toBeNull();
  });

  it("validates an enabled material and saves the learning sequence shown in the challenge hint", async () => {
    await edit();
    openAdvancedSettings();
    fireEvent.click(screen.getByRole("switch", { name: "顯示互動教材" }));
    fireEvent.click(screen.getAllByRole("button", { name: "儲存變更" })[0]);
    await screen.findByText("請輸入有效的 HTTPS 教材連結。");
    expect(mocks.update).not.toHaveBeenCalled();
    const url = "https://www.canva.com/design/ABC/example/view";
    fireEvent.change(screen.getByLabelText("Genially／Canva 連結"), { target: { value: url } });
    expect(screen.getByRole("link", { name: "預覽互動教材" }).getAttribute("href")).toBe(url + "?embed=");
    fireEvent.change(screen.getByLabelText("學習順序"), { target: { value: "content_first" } });
    expect(screen.getByText("先閱讀教材，答對理解檢查後完成關卡。")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "儲存變更" })[0]);
    await waitFor(() => expect(mocks.update).toHaveBeenCalled());
    expect(mocks.update.mock.calls[0][0]).toMatchObject({
      genially_link: url,
      metadata: { learning_flow: "content_first" },
    });
  });

  it("saves an open discussion with a prompt alone and describes its completion", async () => {
    mocks.select.mockResolvedValue({
      data: [{
        ...lesson,
        practice_exercises: [
          { question: "問題一", answer: "", explanation: "" },
          { question: "問題二", answer: "", explanation: "" },
        ],
      }],
      error: null,
    });
    await edit();
    const challengeType = screen.getByLabelText<HTMLSelectElement>("挑戰題型");
    expect(challengeType.value).toBe("standard");
    fireEvent.change(challengeType, { target: { value: "discussion" } });
    expect(screen.queryByLabelText("答案")).toBeNull();
    expect(screen.getByText(/提交自己的觀點後完成關卡/)).toBeTruthy();
    const prompt = screen.getByLabelText("核心問題");
    const save = screen.getAllByRole("button", { name: "儲存變更" })[0];
    fireEvent.change(prompt, { target: { value: "   " } });
    fireEvent.click(save);
    await screen.findByRole("alert");
    expect(mocks.update).not.toHaveBeenCalled();

    fireEvent.change(prompt, { target: { value: "哪個方案較可行？請引用一項證據。" } });
    fireEvent.click(save);
    await waitFor(() => expect(mocks.update).toHaveBeenCalledOnce());
    expect(mocks.update.mock.calls[0][0]).toMatchObject({
      metadata: { challenge_type: "discussion" },
      practice_exercises: [
        { question: "哪個方案較可行？請引用一項證據。", answer: "", explanation: "" },
        { question: "問題二", answer: "", explanation: "" },
      ],
    });
  });

  it("saves learning design without overwriting game builder metadata", async () => {
    await edit();
    openAdvancedSettings();
    fireEvent.change(screen.getByLabelText("學生完成後能做到什麼"), {
      target: { value: "能建立完整的 IF 判斷公式" },
    });
    fireEvent.click(screen.getAllByRole("button", { name: "儲存變更" })[0]);
    await waitFor(() => expect(mocks.update).toHaveBeenCalled());
    expect(mocks.update.mock.calls[0][0].metadata).toEqual(
      expect.objectContaining({
        game_role: "standard",
        game_number: 2,
        learning_objective: "能建立完整的 IF 判斷公式",
      }),
    );
  });
});
