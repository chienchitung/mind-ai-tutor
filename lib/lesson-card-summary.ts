export function lessonCardSummary(markdown: string, title: string, zh: boolean): string {
  const limit = 160;
  const prose = markdown
    .replace(/^\s*(```|~~~).*\r?\n[\s\S]*?^\s*\1\s*$/gm, '')
    .split(/\r?\n/)
    .map(line => line.trim())
    .find(line => line && !/^(?:[#|>*_~`<[\]-]|\d+[.)]\s)/.test(line));
  const summary = prose
    ?.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]*>|[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    || (zh ? '閱讀「' + title + '」的教材並完成本關任務。' : 'Read the material for “' + title + '” and complete the mission.');
  return summary.length > limit ? summary.slice(0, limit - 1).replace(/[\uD800-\uDBFF]$/, '') + '…' : summary;
}
