import { Message, ImageReference } from '../types';

export function getMessageImages(message: Message | undefined, availableImages: Record<string, ImageReference>): ImageReference[] {
  if (!message) return [];
  const out: ImageReference[] = [...(message.images ?? [])];
  const seen = new Set(out.map((i) => i.name));
  for (const m of message.content?.match(/@(\w+)/g) ?? []) {
    const ref = availableImages[m.slice(1)];
    if (ref && !seen.has(ref.name)) { seen.add(ref.name); out.push(ref); }
  }
  return out;
}
