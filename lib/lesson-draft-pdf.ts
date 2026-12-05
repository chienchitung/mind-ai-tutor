import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { lessonDraftLimits, type LessonPdfPage } from '@/lib/lesson-draft';

export async function openLessonPdf(file: File) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
  }
  const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
  try {
    return { pdf: await task.promise, destroy: () => task.destroy() };
  } catch (error) {
    await task.destroy();
    throw error;
  }
}

export async function extractLessonPdfPages(
  pdf: PDFDocumentProxy,
  startPage: number,
  endPage: number,
  signal: AbortSignal,
): Promise<LessonPdfPage[]> {
  const pages: LessonPdfPage[] = [];
  const canvas = document.createElement('canvas');
  try {
    for (let number = startPage; number <= endPage; number++) {
      signal.throwIfAborted();
      const page = await pdf.getPage(number);
      try {
        const content = await page.getTextContent();
        const text = content.items
          .map(item => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '')
          .join('').trim().slice(0, lessonDraftLimits.pageText);
        // The image preserves diagrams and supports scans with no text layer.
        const original = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 1440 / Math.max(original.width, original.height) });
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({ canvas, viewport }).promise;
        let jpeg = '';
        for (const quality of [0.75, 0.5, 0.3]) {
          jpeg = canvas.toDataURL('image/jpeg', quality).split(',')[1] ?? '';
          if (jpeg.length <= lessonDraftLimits.pageImage) break;
        }
        if (!jpeg || jpeg.length > lessonDraftLimits.pageImage) throw new Error('PDF_PAGE_IMAGE_TOO_LARGE');
        pages.push({ page: number, text, jpeg });
      } finally {
        page.cleanup();
      }
    }
    return pages;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
