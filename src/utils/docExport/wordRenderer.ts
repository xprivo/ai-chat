import {
  AlignmentType,
  BorderStyle,
  ExternalHyperlink,
  HeadingLevel,
  LevelFormat,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  UnderlineType,
  VerticalAlign,
  WidthType,
} from 'docx';
import type { Align, Block, InlineToken } from './markdownBlocks';
import { inlineTextLength, parseMarkdown } from './markdownBlocks';

export const WORD_CONTENT_WIDTH = 9638;
export const WORD_PAGE = {
  size: { width: 11906, height: 16838 },
  margin: { top: 1134, right: 1134, bottom: 1134, left: 1134 },
};

const CODE_FONT = 'Consolas';
let curScale = 1;
const LINK_COLOR = '1D4ED8';

export interface WordBody {
  children: (Paragraph | Table)[];
  numbering: any[];
}

export interface WordStyleOptions {
  font: string;
  fontSize?: number;
}

function alignOf(a?: Align): any {
  if (a === 'center') return AlignmentType.CENTER;
  if (a === 'right') return AlignmentType.RIGHT;
  return AlignmentType.LEFT;
}

function runsFor(
  tokens: InlineToken[],
  o: { font: string; size?: number; bold?: boolean; color?: string }
): (TextRun | ExternalHyperlink)[] {
  const out: (TextRun | ExternalHyperlink)[] = [];
  for (const t of tokens) {
    if (t.type === 'br') {
      out.push(new TextRun({ break: 1 }));
      continue;
    }
    const run = new TextRun({
      text: t.text,
      bold: o.bold || t.bold || undefined,
      italics: t.italic || undefined,
      strike: t.strike || undefined,
      font: t.code ? CODE_FONT : o.font,
      size: t.code ? Math.round(20 * curScale) : o.size,
      color: t.href ? LINK_COLOR : o.color,
      underline: t.href ? { type: UnderlineType.SINGLE } : undefined,
      shading: t.code ? { type: ShadingType.CLEAR, fill: 'EEF0F3', color: 'auto' } : undefined,
    });
    if (t.href) out.push(new ExternalHyperlink({ link: t.href, children: [run] }));
    else out.push(run);
  }
  return out;
}

function levelsFor(ordered: boolean): any[] {
  const bullets = ['•', '–', '▪'];
  const levels: any[] = [];
  for (let lvl = 0; lvl < 6; lvl++) {
    levels.push({
      level: lvl,
      format: ordered ? LevelFormat.DECIMAL : LevelFormat.BULLET,
      text: ordered ? `%${lvl + 1}.` : bullets[lvl % 3],
      alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 540 + lvl * 360, hanging: 270 } } },
    });
  }
  return levels;
}

const HEADINGS: any[] = [
  HeadingLevel.HEADING_1,
  HeadingLevel.HEADING_1,
  HeadingLevel.HEADING_2,
  HeadingLevel.HEADING_3,
  HeadingLevel.HEADING_4,
  HeadingLevel.HEADING_5,
  HeadingLevel.HEADING_6,
];

export function wordDocumentStyles(font: string, fontSize = 11): any {
  const k = Math.min(Math.max(fontSize, 6), 40) / 11;
  const hs = (pt: number) => Math.round(pt * k * 2);
  const h = (pt: number, before: number, after: number) => ({
    run: { font, size: hs(pt), bold: true, color: '111827' },
    paragraph: { spacing: { before, after } },
  });
  return {
    default: {
      document: { run: { font, size: Math.round(fontSize * 2) }, paragraph: { spacing: { after: 120, line: 276 } } },
      heading1: h(18, 320, 120),
      heading2: h(15, 280, 100),
      heading3: h(13, 240, 80),
      heading4: h(12, 200, 60),
      heading5: h(11, 160, 60),
      heading6: h(11, 160, 60),
    },
  };
}

export function buildWordBody(markdown: string, style: WordStyleOptions): WordBody {
  const numbering: any[] = [{ reference: 'xp-bullets', levels: levelsFor(false) }];
  const seenLists = new Set<number>();
  const children: (Paragraph | Table)[] = [];
  const font = style.font;
  curScale = Math.min(Math.max(style.fontSize ?? 11, 6), 40) / 11;

  const render = (blocks: Block[], quoteDepth: number) => {
    for (const b of blocks) {
      switch (b.type) {
        case 'heading':
          children.push(
            new Paragraph({
              heading: HEADINGS[Math.min(b.level, 6)],
              alignment: alignOf(b.align),
              children: runsFor(b.inline, { font }),
              keepNext: true,
            })
          );
          break;

        case 'paragraph':
          children.push(
            new Paragraph({
              alignment: alignOf(b.align),
              children: runsFor(b.inline, { font, color: quoteDepth ? '4B5563' : undefined }),
              indent: quoteDepth ? { left: 360 * quoteDepth } : undefined,
              border: quoteDepth
                ? { left: { style: BorderStyle.SINGLE, size: 18, color: '9CA3AF', space: 10 } }
                : undefined,
            })
          );
          break;

        case 'listItem': {
          let reference = 'xp-bullets';
          if (b.ordered) {
            reference = `xp-ol-${b.listId}`;
            if (!seenLists.has(b.listId)) {
              seenLists.add(b.listId);
              numbering.push({ reference, levels: levelsFor(true) });
            }
          }
          const prefix =
            b.checked !== null ? [new TextRun({ text: b.checked ? '☑ ' : '☐ ', font })] : [];
          children.push(
            new Paragraph({
              numbering: { reference, level: b.level },
              spacing: { after: 60 },
              children: [...prefix, ...runsFor(b.inline, { font })],
            })
          );
          break;
        }

        case 'quote':
          render(b.blocks, quoteDepth + 1);
          break;

        case 'code': {
          const lines = b.lines.length ? b.lines : [''];
          lines.forEach((line, i) => {
            children.push(
              new Paragraph({
                shading: { type: ShadingType.CLEAR, fill: 'F3F4F6', color: 'auto' },
                spacing: { before: 0, after: i === lines.length - 1 ? 160 : 0, line: 252 },
                indent: { left: 120, right: 120 },
                children: [
                  new TextRun({ text: line.replace(/\t/g, '    ') || ' ', font: CODE_FONT, size: Math.round(18 * curScale), color: '1F2937' }),
                ],
              })
            );
          });
          break;
        }

        case 'spacer':
          children.push(new Paragraph({ children: [] }));
          break;

        case 'hr':
          children.push(
            new Paragraph({
              spacing: { before: 120, after: 120 },
              border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'D1D5DB', space: 1 } },
              children: [],
            })
          );
          break;

        case 'table': {
          const n = b.header.length;
          if (!n) break;
          const weights: number[] = new Array(n).fill(6);
          const consider = (cells: InlineToken[][]) =>
            cells.forEach((c, i) => {
              weights[i] = Math.max(weights[i], Math.min(inlineTextLength(c), 48));
            });
          consider(b.header);
          b.rows.forEach(consider);
          const total = weights.reduce((a, x) => a + x, 0);
          const minShare = 0.1;
          let widths = weights.map((w) => Math.max(w / total, minShare));
          const sum = widths.reduce((a, x) => a + x, 0);
          widths = widths.map((w) => Math.floor((w / sum) * WORD_CONTENT_WIDTH));
          const border = { style: BorderStyle.SINGLE, size: 4, color: 'C8CCD2' };
          const mkCell = (tokens: InlineToken[], c: number, header: boolean) =>
            new TableCell({
              width: { size: widths[c], type: WidthType.DXA },
              verticalAlign: VerticalAlign.TOP,
              margins: { top: 70, bottom: 70, left: 110, right: 110 },
              shading: header ? { type: ShadingType.CLEAR, fill: 'ECEEF2', color: 'auto' } : undefined,
              children: [
                new Paragraph({
                  alignment: alignOf(b.align[c]),
                  spacing: { after: 0 },
                  children: runsFor(tokens, { font, size: Math.round(20 * curScale), bold: header }),
                }),
              ],
            });
          const rows = [
            new TableRow({
              tableHeader: true,
              cantSplit: true,
              children: b.header.map((t, c) => mkCell(t, c, true)),
            }),
            ...b.rows.map(
              (r) => new TableRow({ cantSplit: true, children: r.map((t, c) => mkCell(t, c, false)) })
            ),
          ];
          children.push(
            new Table({
              layout: TableLayoutType.FIXED,
              width: { size: widths.reduce((a, x) => a + x, 0), type: WidthType.DXA },
              columnWidths: widths,
              rows,
              borders: {
                top: border,
                bottom: border,
                left: border,
                right: border,
                insideHorizontal: border,
                insideVertical: border,
              },
            })
          );
          children.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
          break;
        }
      }
    }
  };

  render(parseMarkdown(markdown), 0);
  if (!children.length) children.push(new Paragraph({ children: [] }));
  return { children, numbering };
}
