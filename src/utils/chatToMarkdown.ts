import type { Chat } from '../types';
import { expandBlankLines, stripThought } from './docExport/markdownBlocks';

export interface ChatMarkdownLabels {
  user: string;
  assistant: string;
  attached: string;
}

export function chatToMarkdown(chat: Chat, labels: ChatMarkdownLabels): string {
  const parts: string[] = [];
  const title = (chat.title || '').replace(/[\r\n]+/g, ' ').trim();
  if (title) parts.push(`# ${title}`);

  let first = true;
  for (const m of chat.messages) {
    if (m.isError) continue;
    let body = stripThought(m.content || '');
    if (m.role === 'assistant' && m.userEdited) body = expandBlankLines(body);

    const attachments = [...(m.files || []), ...(m.images || [])].map((a) => a.name).filter(Boolean);
    if (!body.trim() && !attachments.length) continue;

    const attachLine = attachments.length ? `*${labels.attached}: ${attachments.join(', ')}*` : '';

    if (m.role === 'user') {
      if (!first) parts.push('---');
      const lines = [`**${labels.user}**`, '', ...(attachLine ? [attachLine, ''] : []), ...body.trim().split('\n')];
      parts.push(lines.map((l) => (l ? `> ${l}` : '>')).join('\n'));
    } else {
      parts.push(`**${labels.assistant}**`);
      if (body.trim()) parts.push(body.trim());
    }
    first = false;
  }
  return parts.join('\n\n');
}
