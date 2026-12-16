import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  ImageRun,
  Header,
  Footer,
  AlignmentType,
  TableLayoutType,
  Table,
  TableRow,
  TableCell,
  BorderStyle,
  WidthType,
  PageNumber
} from 'docx';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import JSZip from 'jszip';
import { stripThought } from './docExport/markdownBlocks';
import { PdfFlow, createAnswerPdf } from './docExport/pdfRenderer';
import { WORD_CONTENT_WIDTH, WORD_PAGE, buildWordBody, wordDocumentStyles } from './docExport/wordRenderer';

const EXPORT_V2 = true;

interface RichTextSegment {
  text: string;
  bold: boolean;
  italic: boolean;
}

interface CustomTemplateOptions {
  template: 'simple' | 'header' | 'footer';
  font: 'helvetica' | 'times' | 'courier';
  logo: string | null;
  position: 'top-left' | 'top-right' | 'top-center';
  response: string;
  senderInfo?: string;
  recipientInfo?: string;
  footerInfo?: string;
  showPageNumbers: boolean;
  fontSize?: number;
}

export async function downloadMultipleFiles(
  files: { name: string; blob: Blob }[],
  folderName: string
) {
  if (files.length === 0) return;

  if (files.length === 1) {
    await saveBlob(files[0].blob, files[0].name);
    return;
  }

  const zip = new JSZip();
  const usedNames = new Set<string>();
  for (const file of files) {
    let uniqueName = file.name;
    let counter = 1;
    const dot = file.name.lastIndexOf('.');
    const base = dot > 0 ? file.name.substring(0, dot) : file.name;
    const ext = dot > 0 ? file.name.substring(dot) : '';
    while (usedNames.has(uniqueName)) {
      uniqueName = `${base} (${counter})${ext}`;
      counter++;
    }
    usedNames.add(uniqueName);
    zip.file(uniqueName, file.blob);
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const safeName = (folderName || 'files').replace(/[^a-zA-Z0-9_\- ]/g, '_').trim() || 'files';
  await saveBlob(zipBlob, `${safeName}.zip`);
}

export async function saveBlob(blob: Blob, filename: string) {
  if (Capacitor.isNativePlatform()) {
    try {
      const base64Data = await convertBlobToBase64(blob) as string;
      const base64 = (base64Data as string).split(',')[1];

      const platform = Capacitor.getPlatform();

      const savedFile = await Filesystem.writeFile({
        path: filename,
        data: base64,
        directory: Directory.Cache,
        recursive: true,
      });

      const canShareResult = await Share.canShare();
      if (canShareResult.value) {
        await Share.share({
          title: filename,
          dialogTitle: platform === 'android' ? 'Save to Downloads' : 'Save file',
          files: [savedFile.uri], 
        });
      }
    } catch (error) {
      console.error('Mobile Save Error:', error);
      throw error;
    }
  } else {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  }
}

function convertBlobToBase64(blob: Blob): Promise<string | ArrayBuffer | null> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      resolve(reader.result);
    };
    reader.readAsDataURL(blob);
  });
}

function parseRichText(text: string): RichTextSegment[] {
  const segments: RichTextSegment[] = [];
  const regex = /(\*\*|__)(.*?)\1|(\*|_)(.*?)\3/g;

  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        text: text.substring(lastIndex, match.index),
        bold: false,
        italic: false
      });
    }

    if (match[1]) {
      segments.push({
        text: match[2],
        bold: true,
        italic: false
      });
    } else if (match[3]) {
      segments.push({
        text: match[4],
        bold: false,
        italic: true
      });
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    segments.push({
      text: text.substring(lastIndex),
      bold: false,
      italic: false
    });
  }

  return segments.length > 0 ? segments : [{ text: text, bold: false, italic: false }];
}

function cleanCellText(text: string): string {
  return text
    .replace(/\*\*/g, '')
    .replace(/__/g, '')
    .replace(/\*/g, '')
    .replace(/_/g, '')
    .trim();
}

function parseTableRow(line: string): string[] {
  let content = line.trim();
  if (content.startsWith('|')) content = content.substring(1);
  if (content.endsWith('|')) content = content.substring(0, content.length - 1);
  return content.split('|').map(cell => cell.trim());
}

function unwrapMarkdownTables(text: string): string {
  return text;
}

function printWrappedRichText(
  doc: jsPDF,
  segments: RichTextSegment[],
  margin: number,
  yPos: number,
  maxLineWidth: number,
  lineHeight: number,
  fontName: string = 'helvetica'
): number {
  let currentX = margin;

  segments.forEach(seg => {
    let style = 'normal';
    if (seg.bold && seg.italic) style = 'bolditalic';
    else if (seg.bold) style = 'bold';
    else if (seg.italic) style = 'italic';

    doc.setFont(fontName, style);
    const words = seg.text.split(/(\s+)/);

    words.forEach((word: string) => {
      const wordWidth = doc.getTextWidth(word);
      if (currentX + wordWidth > margin + maxLineWidth) {
        yPos += lineHeight;
        currentX = margin;
      }
      doc.text(word, currentX, yPos);
      currentX += wordWidth;
    });
  });

  return yPos + lineHeight;
}

function pageNumberFooter(font: string): Footer {
  return new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({
            children: [PageNumber.CURRENT, ' / ', PageNumber.TOTAL_PAGES],
            font,
            size: 18,
            color: '666666',
          }),
        ],
      }),
    ],
  });
}

function getImageDimensions(base64: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.width, height: img.height });
    };
    img.onerror = reject;
    img.src = base64;
  });
}

export async function downloadAsPDF(content: string) {
  if (EXPORT_V2) {
    const pdf = createAnswerPdf(stripThought(content), 'helvetica');
    await saveBlob(pdf.output('blob'), `response_${Date.now()}.pdf`);
    return;
  }
  content = stripThought(content);
  const doc = new jsPDF();
  const pageHeight = doc.internal.pageSize.height;
  const pageWidth = doc.internal.pageSize.width;
  const margin = 15;
  const maxLineWidth = pageWidth - (margin * 2);
  let yPos = 20;

  const rawResponse = unwrapMarkdownTables(content);
  const lines = rawResponse.split('\n');
  let tableBuffer: string[] = [];

  const flushTableBuffer = () => {
    if (tableBuffer.length === 0) return;
    const headers = parseTableRow(tableBuffer[0]);
    const body = tableBuffer.slice(2).map(line => parseTableRow(line));
    autoTable(doc, {
      startY: yPos,
      head: [headers],
      body: body,
      margin: { left: margin, right: margin },
      theme: 'grid',
      styles: { fontSize: 10, cellPadding: 2, overflow: 'linebreak' },
      headStyles: { fillColor: [41, 128, 185], fontStyle: 'bold' },
      didParseCell: (data: any) => {
        data.cell.text = data.cell.text.map((t: string) => cleanCellText(t));
      }
    });
    yPos = (doc as any).lastAutoTable.finalY + 10;
    tableBuffer = [];
  };

  lines.forEach((line: string) => {
    const trimmedLine = line.trim();
    if (trimmedLine.startsWith('|')) {
      tableBuffer.push(trimmedLine);
      return;
    } else {
      flushTableBuffer();
    }
    if (yPos > pageHeight - margin) {
      doc.addPage();
      yPos = 20;
    }

    let textToProcess = trimmedLine.replace(/^(#+)(?=[^ #])/g, '$1 ');
    let isCentered = false;
    if (textToProcess.match(/<center>/i)) {
      isCentered = true;
      textToProcess = textToProcess.replace(/<\/?center>/gi, '').trim();
    }

    let fontSize = 12;
    let isHeading = false;

    if (textToProcess.startsWith('### ')) {
      fontSize = 14;
      textToProcess = textToProcess.substring(4);
      isHeading = true;
    } else if (textToProcess.startsWith('## ')) {
      fontSize = 16;
      textToProcess = textToProcess.substring(3);
      isHeading = true;
    } else if (textToProcess.startsWith('# ')) {
      fontSize = 18;
      textToProcess = textToProcess.substring(2);
      isHeading = true;
    } else if (textToProcess.startsWith('- ') || textToProcess.startsWith('* ')) {
      textToProcess = '• ' + textToProcess.substring(2);
    }

    const segments = parseRichText(textToProcess);
    if (segments.length === 0 || (segments.length === 1 && segments[0].text === '')) {
      yPos += 7;
      return;
    }

    doc.setFontSize(fontSize);

    if (isCentered) {
      let totalWidth = 0;
      segments.forEach(s => {
        let style = 'normal';
        if(isHeading) style = 'bold';
        else if (s.bold && s.italic) style = 'bolditalic';
        else if (s.bold) style = 'bold';
        else if (s.italic) style = 'italic';
        doc.setFont("helvetica", style);
        totalWidth += doc.getTextWidth(s.text);
      });

      let currentX = (pageWidth - totalWidth) / 2;
      segments.forEach(s => {
        let style = 'normal';
        if(isHeading) style = 'bold';
        else if (s.bold && s.italic) style = 'bolditalic';
        else if (s.bold) style = 'bold';
        else if (s.italic) style = 'italic';

        doc.setFont("helvetica", style);
        doc.text(s.text, currentX, yPos);
        currentX += doc.getTextWidth(s.text);
      });
      yPos += fontSize/2 + 2;
      return;
    }

    if(isHeading) segments.forEach(s => s.bold = true);
    yPos = printWrappedRichText(doc, segments, margin, yPos, maxLineWidth, isHeading ? 10 : 7);
  });

  flushTableBuffer();
  const pdfBlob = doc.output('blob');
  await saveBlob(pdfBlob, `response_${Date.now()}.pdf`);
}

export async function downloadAsWord(content: string) {
  if (EXPORT_V2) {
    const body = buildWordBody(stripThought(content), { font: 'Calibri' });
    const doc = new Document({
      styles: wordDocumentStyles('Calibri'),
      numbering: { config: body.numbering },
      sections: [
        {
          properties: { page: WORD_PAGE },
          footers: { default: pageNumberFooter('Calibri') },
          children: body.children,
        },
      ],
    });
    await saveBlob(await Packer.toBlob(doc), `response_${Date.now()}.docx`);
    return;
  }
  content = stripThought(content);
  const rawResponse = unwrapMarkdownTables(content);
  const lines = rawResponse.split('\n');
  const docChildren: any[] = [];
  let tableBuffer: string[] = [];

  const flushTableBuffer = () => {
    if (tableBuffer.length === 0) return;
    const headerRow = parseTableRow(tableBuffer[0]);
    const bodyRows = tableBuffer.slice(2).map(line => parseTableRow(line));
    const totalTableWidth = 9000;
    const colWidth = Math.floor(totalTableWidth / headerRow.length);
    const columnWidthsArray = new Array(headerRow.length).fill(colWidth);

    const createCell = (text: string, isHeader: boolean) => {
      const cleanText = cleanCellText(text);
      return new TableCell({
        children: [new Paragraph({
          children: [new TextRun({ text: cleanText, bold: isHeader, size: 24, font: "Calibri" })]
        })],
        width: { size: colWidth, type: WidthType.DXA },
        shading: isHeader ? { fill: "E0E0E0" } : undefined
      });
    };

    const rows = [
      new TableRow({ children: headerRow.map(text => createCell(text, true)) }),
      ...bodyRows.map(row => new TableRow({ children: row.map(text => createCell(text, false)) }))
    ];

    docChildren.push(new Table({
      layout: TableLayoutType.FIXED,
      columnWidths: columnWidthsArray,
      rows: rows,
      width: { size: totalTableWidth, type: WidthType.DXA },
      borders: {
        top: { style: BorderStyle.SINGLE, size: 1 },
        bottom: { style: BorderStyle.SINGLE, size: 1 },
        left: { style: BorderStyle.SINGLE, size: 1 },
        right: { style: BorderStyle.SINGLE, size: 1 },
        insideVertical: { style: BorderStyle.SINGLE, size: 1 },
        insideHorizontal: { style: BorderStyle.SINGLE, size: 1 },
      }
    }));
    docChildren.push(new Paragraph({ text: "" }));
    tableBuffer = [];
  };

  lines.forEach((line: string) => {
    const trimmedLine = line.trim();
    if (trimmedLine.startsWith('|')) {
      tableBuffer.push(trimmedLine);
      return;
    } else {
      flushTableBuffer();
    }
    if (trimmedLine.length === 0) {
      docChildren.push(new Paragraph({ text: "" }));
      return;
    }

    let textToProcess = trimmedLine.replace(/^(#+)(?=[^ #])/g, '$1 ');
    let alignment: any = AlignmentType.LEFT;

    if (textToProcess.match(/<center>/i)) {
      alignment = AlignmentType.CENTER;
      textToProcess = textToProcess.replace(/<\/?center>/gi, '').trim();
    }

    let headingLevel: any = undefined;
    if (textToProcess.startsWith('# ')) {
      headingLevel = "Heading1";
      textToProcess = textToProcess.substring(2);
    } else if (textToProcess.startsWith('## ')) {
      headingLevel = "Heading2";
      textToProcess = textToProcess.substring(3);
    } else if (textToProcess.startsWith('### ')) {
      headingLevel = "Heading3";
      textToProcess = textToProcess.substring(4);
    } else if (textToProcess.startsWith('- ') || textToProcess.startsWith('* ')) {
      textToProcess = '• ' + textToProcess.substring(2);
    }

    const segments = parseRichText(textToProcess);
    const textRuns = segments.map(seg => new TextRun({
      text: seg.text,
      bold: seg.bold,
      italics: seg.italic,
      size: headingLevel ? undefined : 24,
      font: "Calibri"
    }));

    const pOpts: any = {
      children: textRuns,
      spacing: { after: 120 },
      alignment: alignment
    };
    if (headingLevel) pOpts.heading = headingLevel;

    docChildren.push(new Paragraph(pOpts));
  });

  flushTableBuffer();
  const doc = new Document({ sections: [{ properties: {}, children: docChildren }] });
  const blob = await Packer.toBlob(doc);
  await saveBlob(blob, `response_${Date.now()}.docx`);
}

export const DEFAULT_TEMPLATE_FONT_SIZE = 12;
export const MIN_TEMPLATE_FONT_SIZE = 8;
export const MAX_TEMPLATE_FONT_SIZE = 24;

function templateFontSize(opts: CustomTemplateOptions): number {
  const n = Number(opts.fontSize);
  if (!isFinite(n) || n <= 0) return DEFAULT_TEMPLATE_FONT_SIZE;
  return Math.min(MAX_TEMPLATE_FONT_SIZE, Math.max(MIN_TEMPLATE_FONT_SIZE, n));
}

function imageFormatOf(dataUrl: string): 'PNG' | 'JPEG' {
  return /^data:image\/jpe?g/i.test(dataUrl) ? 'JPEG' : 'PNG';
}

export async function buildCustomPdf(opts: CustomTemplateOptions): Promise<jsPDF> {
  const doc = new jsPDF();
  const fs = templateFontSize(opts);
  const width = doc.internal.pageSize.width;
  const height = doc.internal.pageSize.height;
  const margin = 20;
  const maxLineWidth = width - (margin * 2);

  doc.setFont(opts.font, 'normal');
  let currentY = margin;

  if (opts.logo) {
    try {
      const dim = await getImageDimensions(opts.logo);
      const ratio = dim.width / dim.height;
      const imgHeight = 20;
      const imgWidth = imgHeight * ratio;

      let imgX = margin;
      if (opts.position === 'top-right') imgX = width - margin - imgWidth;
      else if (opts.position === 'top-center') imgX = (width / 2) - (imgWidth / 2);

      doc.addImage(opts.logo, imageFormatOf(opts.logo), imgX, currentY, imgWidth, imgHeight);
      currentY += imgHeight + 10;
    } catch (e) {
      console.error("Error adding logo", e);
    }
  }

  if (opts.template === 'header' || opts.template === 'footer') {
    if (EXPORT_V2) {
      const hf = new PdfFlow(doc, { family: opts.font, left: margin, right: margin, top: 20, bottom: 20, fontSize: fs });
      const hs = Math.max(7, fs - 2);
      const colW = width / 2 - margin - 5;
      let senderH = 0;
      let recipientH = 0;
      if (opts.senderInfo) {
        hf.y = currentY;
        senderH = hf.plainBlock(opts.senderInfo, { x: margin, maxW: colW, size: hs }).height;
      }
      if (opts.recipientInfo) {
        hf.y = currentY;
        recipientH = hf.plainBlock(opts.recipientInfo, { rightEdge: width - margin, maxW: colW, size: hs }).height;
      }
      if (senderH || recipientH) currentY += Math.max(senderH, recipientH) + 12;
    } else {
    doc.setFontSize(10);

    if (opts.senderInfo) {
      const senderLines = doc.splitTextToSize(opts.senderInfo, (width / 2) - margin - 5);
      doc.text(senderLines, margin, currentY);
    }

    if (opts.recipientInfo) {
      const recipientLines = doc.splitTextToSize(opts.recipientInfo, (width / 2) - margin - 5);
      const xRight = width - margin;
      doc.text(recipientLines, xRight, currentY, { align: 'right' });
    }

    const senderH = opts.senderInfo ? doc.getTextDimensions(opts.senderInfo).h : 0;
    const recipientH = opts.recipientInfo ? doc.getTextDimensions(opts.recipientInfo).h : 0;
    currentY += Math.max(senderH, recipientH) + 15;
    }
  }

  if (EXPORT_V2) {
    const flow = new PdfFlow(doc, {
      family: opts.font,
      left: margin,
      right: margin,
      top: 20,
      bottom: opts.template === 'footer' && opts.footerInfo ? 30 : 20,
      startY: currentY,
      fontSize: fs,
    });
    flow.renderMarkdown(stripThought(opts.response));
  } else {
  let yPos = currentY;
  const rawResponse = unwrapMarkdownTables(opts.response);
  const lines = rawResponse.split('\n');
  let tableBuffer: string[] = [];

  const flushTableBuffer = () => {
    if (tableBuffer.length === 0) return;
    const headers = parseTableRow(tableBuffer[0]);
    const body = tableBuffer.slice(2).map(line => parseTableRow(line));

    autoTable(doc, {
      startY: yPos,
      head: [headers],
      body: body,
      margin: { left: margin, right: margin },
      theme: 'grid',
      styles: { fontSize: 10, cellPadding: 2, overflow: 'linebreak', font: opts.font },
      headStyles: { fillColor: [60, 60, 60], fontStyle: 'bold' },
      didParseCell: (data: any) => {
        data.cell.text = data.cell.text.map((t: string) => cleanCellText(t));
      }
    });
    yPos = (doc as any).lastAutoTable.finalY + 10;
    tableBuffer = [];
  };

  lines.forEach((line: string) => {
    const trimmedLine = line.trim();
    if (trimmedLine.startsWith('|')) {
      tableBuffer.push(trimmedLine);
      return;
    } else {
      flushTableBuffer();
    }

    if (yPos > height - margin - 15) {
      doc.addPage();
      yPos = 20;
    }

    let textToProcess = trimmedLine.replace(/^(#+)(?=[^ #])/g, '$1 ');
    let isCentered = false;
    if (textToProcess.match(/<center>/i)) {
      isCentered = true;
      textToProcess = textToProcess.replace(/<\/?center>/gi, '').trim();
    }

    let fontSize = 11;
    let fontType = 'normal';

    if (textToProcess.startsWith('# ')) {
      fontSize=16;
      fontType='bold';
      textToProcess = textToProcess.substring(2);
    } else if (textToProcess.startsWith('## ')) {
      fontSize=14;
      fontType='bold';
      textToProcess = textToProcess.substring(3);
    } else if (textToProcess.startsWith('### ')) {
      fontSize=12;
      fontType='bold';
      textToProcess = textToProcess.substring(4);
    } else if (textToProcess.startsWith('- ') || textToProcess.startsWith('* ')) {
      textToProcess = '• ' + textToProcess.substring(2);
    }

    if (!textToProcess) {
      yPos += 3;
      return;
    }

    doc.setFontSize(fontSize);
    doc.setFont(opts.font, fontType);

    const segments = parseRichText(textToProcess);
    if(fontType === 'bold') {
      segments.forEach(s => s.bold = true);
    }

    if (isCentered) {
      let cleanText = textToProcess.replace(/\*\*/g, '').replace(/__/g, '');
      const splitLines = doc.splitTextToSize(cleanText, maxLineWidth);
      doc.text(splitLines, width / 2, yPos, { align: 'center' });
      yPos += (splitLines.length * (fontSize * 0.5)) + 2;
    } else {
      const lineHeight = (fontSize * 0.5) + 2;
      yPos = printWrappedRichText(doc, segments, margin, yPos, maxLineWidth, lineHeight, opts.font);
    }
  });

  flushTableBuffer();
  }

  if (opts.template === 'footer' && opts.footerInfo) {
    const footerY = height - 20;
    doc.setFontSize(9);
    doc.setFont(opts.font, 'normal');
    doc.setTextColor(100);
    doc.setDrawColor(200);
    doc.line(margin, footerY - 5, width - margin, footerY - 5);

    if (EXPORT_V2) {
      const ff = new PdfFlow(doc, { family: opts.font, left: margin, right: margin, top: 0, bottom: 0, fontSize: fs });
      doc.setPage(doc.getNumberOfPages());
      ff.y = footerY - 3;
      ff.plainBlock(opts.footerInfo, { x: margin, maxW: maxLineWidth, size: Math.max(7, fs - 3), color: [100, 100, 100] });
    } else {
    const footerLines = doc.splitTextToSize(opts.footerInfo, maxLineWidth);
    doc.text(footerLines, margin, footerY);
    }
    doc.setTextColor(0);
  }

  if (opts.showPageNumbers) {
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFontSize(9);
      doc.text(`${i} / ${totalPages}`, width - margin, height - 10, { align: 'right' });
    }
  }

  return doc;
}

export async function generateCustomPDF(opts: CustomTemplateOptions) {
  const doc = await buildCustomPdf(opts);
  await saveBlob(doc.output('blob'), `custom_doc_${Date.now()}.pdf`);
}

export async function renderCustomPdfPreview(opts: CustomTemplateOptions): Promise<ArrayBuffer> {
  const doc = await buildCustomPdf(opts);
  return doc.output('arraybuffer');
}

export async function generateCustomWord(opts: CustomTemplateOptions) {
  const children: any[] = [];

  let fontName = "Arial";
  if (opts.font === 'times') fontName = "Times New Roman";
  else if (opts.font === 'courier') fontName = "Courier New";

  if (opts.logo) {
    try {
      const match = opts.logo.match(/data:image\/(.*?);base64/);
      let imgType = "png";
      if (match && match[1]) imgType = (match[1] === 'jpeg' || match[1] === 'jpg') ? "jpeg" : "png";

      const imageBuffer = Uint8Array.from(atob(opts.logo.split(',')[1]), c => c.charCodeAt(0));
      const dim = await getImageDimensions(opts.logo);
      const ratio = dim.width / dim.height;
      const targetHeight = 50;
      const targetWidth = targetHeight * ratio;

      let align: any = AlignmentType.LEFT;
      if(opts.position === 'top-right') align = AlignmentType.RIGHT;
      if(opts.position === 'top-center') align = AlignmentType.CENTER;

      children.push(new Paragraph({
        children: [new ImageRun({
          data: imageBuffer,
          transformation: { width: Math.round(targetWidth), height: Math.round(targetHeight) },
          type: imgType as any,
        })],
        alignment: align,
        spacing: { after: 200 }
      }));
    } catch (e) {
      console.error("Logo error", e);
    }
  }

  if ((opts.template === 'header' || opts.template === 'footer') && (opts.senderInfo || opts.recipientInfo)) {
    if (EXPORT_V2) {
      const fsW = templateFontSize(opts);
      const hs = Math.max(7, fsW - 2);
      const total = WORD_CONTENT_WIDTH;
      const measure = (text: string): number => {
        const d = new jsPDF();
        d.setFont(opts.font, 'normal');
        let w = 0;
        text.split(/\r?\n/).forEach((l) => {
          w = Math.max(w, (d.getStringUnitWidth(l, { doKerning: false } as any) * hs) / d.internal.scaleFactor);
        });
        return Math.round((w / 25.4) * 1440);
      };
      const recip = opts.recipientInfo || '';
      const rw = recip
        ? Math.min(Math.max(measure(recip) + 500, 1800), Math.floor(total * 0.55))
        : Math.floor(total / 2);
      const lw = total - rw;
      const noBorder = {
        top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      };
      const blockCell = (text: string, w: number, padLeft: number) =>
        new TableCell({
          width: { size: w, type: WidthType.DXA },
          borders: noBorder,
          margins: { top: 0, bottom: 0, left: padLeft, right: 0 },
          children: [
            new Paragraph({
              alignment: AlignmentType.LEFT,
              spacing: { after: 0 },
              children: text
                .replace(/\r\n?/g, '\n')
                .split('\n')
                .map((l, k) => new TextRun({ text: l, break: k ? 1 : undefined, font: fontName, size: Math.round(hs * 2) })),
            }),
          ],
        });
      children.push(
        new Table({
          layout: TableLayoutType.FIXED,
          width: { size: total, type: WidthType.DXA },
          columnWidths: [lw, rw],
          borders: { ...noBorder, insideHorizontal: noBorder.top, insideVertical: noBorder.top },
          rows: [new TableRow({ children: [blockCell(opts.senderInfo || '', lw, 0), blockCell(recip, rw, 200)] })],
        })
      );
      children.push(new Paragraph({ children: [], spacing: { after: 300 } }));
    } else {
    const colWidth = 4600;

    const senderCell = new TableCell({
      children: [new Paragraph({
        children: [new TextRun({ text: opts.senderInfo || '', font: fontName, size: 22 })]
      })],
      borders: {
        top: {style: BorderStyle.NONE},
        bottom: {style: BorderStyle.NONE},
        left: {style: BorderStyle.NONE},
        right: {style: BorderStyle.NONE}
      },
      width: { size: colWidth, type: WidthType.DXA }
    });

    const recipientCell = new TableCell({
      children: [new Paragraph({
        children: [new TextRun({ text: opts.recipientInfo || '', font: fontName, size: 22 })],
        alignment: AlignmentType.RIGHT
      })],
      borders: {
        top: {style: BorderStyle.NONE},
        bottom: {style: BorderStyle.NONE},
        left: {style: BorderStyle.NONE},
        right: {style: BorderStyle.NONE}
      },
      width: { size: colWidth, type: WidthType.DXA }
    });

    const headerTable = new Table({
      layout: TableLayoutType.FIXED,
      rows: [ new TableRow({ children: [senderCell, recipientCell] }) ],
      width: { size: 9200, type: WidthType.DXA },
      columnWidths: [colWidth, colWidth],
      borders: {
        top: {style: BorderStyle.NONE},
        bottom: {style: BorderStyle.NONE},
        left: {style: BorderStyle.NONE},
        right: {style: BorderStyle.NONE},
        insideVertical: {style: BorderStyle.NONE}
      }
    });

    children.push(headerTable);
    children.push(new Paragraph({ text: "", spacing: { after: 400 } }));
    }
  }

  let numberingConfig: any[] = [];
  if (EXPORT_V2) {
    const body = buildWordBody(stripThought(opts.response), { font: fontName, fontSize: templateFontSize(opts) });
    children.push(...body.children);
    numberingConfig = body.numbering;
  } else {
  const rawResponse = unwrapMarkdownTables(opts.response);
  const lines = rawResponse.split('\n');
  let tableBuffer: string[] = [];

  const flushTableBuffer = () => {
    if (tableBuffer.length === 0) return;
    const headerRow = parseTableRow(tableBuffer[0]);
    const bodyRows = tableBuffer.slice(2).map(line => parseTableRow(line));

    const totalTableWidth = 9000;
    const colWidth = Math.floor(totalTableWidth / headerRow.length);
    const columnWidthsArray = new Array(headerRow.length).fill(colWidth);

    const createCell = (text: string, isHeader: boolean) => {
      const cleanText = cleanCellText(text);
      return new TableCell({
        children: [new Paragraph({
          children: [new TextRun({ text: cleanText, bold: isHeader, size: 24, font: fontName })]
        })],
        width: { size: colWidth, type: WidthType.DXA },
        shading: isHeader ? { fill: "E0E0E0" } : undefined
      });
    };

    const rows = [
      new TableRow({ children: headerRow.map(text => createCell(text, true)) }),
      ...bodyRows.map(row => new TableRow({ children: row.map(text => createCell(text, false)) }))
    ];

    children.push(new Table({
      layout: TableLayoutType.FIXED,
      columnWidths: columnWidthsArray,
      rows: rows,
      width: { size: totalTableWidth, type: WidthType.DXA },
      borders: {
        top: { style: BorderStyle.SINGLE, size: 1 },
        bottom: { style: BorderStyle.SINGLE, size: 1 },
        left: { style: BorderStyle.SINGLE, size: 1 },
        right: { style: BorderStyle.SINGLE, size: 1 },
        insideVertical: { style: BorderStyle.SINGLE, size: 1 },
        insideHorizontal: { style: BorderStyle.SINGLE, size: 1 },
      }
    }));

    children.push(new Paragraph({ text: "" }));
    tableBuffer = [];
  };

  lines.forEach((line: string) => {
    let trimmedLine = line.trim();

    if (trimmedLine.startsWith('|')) {
      tableBuffer.push(trimmedLine);
      return;
    } else {
      flushTableBuffer();
    }

    if (trimmedLine.length === 0) {
      children.push(new Paragraph({ text: "" }));
      return;
    }

    let textToProcess = trimmedLine.replace(/^(#+)(?=[^ #])/g, '$1 ');
    let alignment: any = AlignmentType.LEFT;

    if (textToProcess.match(/<center>/i)) {
      alignment = AlignmentType.CENTER;
      textToProcess = textToProcess.replace(/<\/?center>/gi, '').trim();
    }

    let headingLevel: any = undefined;
    let bulletLevel = 0;

    if (textToProcess.startsWith('# ')) {
      headingLevel = "Heading1";
      textToProcess = textToProcess.substring(2);
    } else if (textToProcess.startsWith('## ')) {
      headingLevel = "Heading2";
      textToProcess = textToProcess.substring(3);
    } else if (textToProcess.startsWith('### ')) {
      headingLevel = "Heading3";
      textToProcess = textToProcess.substring(4);
    } else if (textToProcess.startsWith('- ') || textToProcess.startsWith('* ')) {
      bulletLevel = 1;
      textToProcess = textToProcess.substring(2);
    }

    const segments = parseRichText(textToProcess);
    const textRuns = segments.map(seg => new TextRun({
      text: seg.text,
      bold: seg.bold,
      italics: seg.italic,
      size: headingLevel ? undefined : 24,
      font: fontName
    }));

    const pOpts: any = {
      children: textRuns,
      spacing: { after: 120 },
      alignment: alignment
    };
    if (headingLevel) pOpts.heading = headingLevel;
    if (bulletLevel > 0) pOpts.bullet = { level: 0 };

    children.push(new Paragraph(pOpts));
  });

  flushTableBuffer();
  }

  const footers: any = {};

  if (opts.template === 'footer' && opts.footerInfo) {
    const firstChildren: Paragraph[] = [
      new Paragraph({
        children: [new TextRun({ text: opts.footerInfo, size: 18, color: "666666", font: fontName })],
        alignment: AlignmentType.CENTER,
        border: { top: { style: BorderStyle.SINGLE, size: 6, color: "CCCCCC" } }
      })
    ];
    if (EXPORT_V2 && opts.showPageNumbers) {
      firstChildren.push(new Paragraph({
        alignment: AlignmentType.RIGHT,
        children: [new TextRun({ children: [PageNumber.CURRENT, ' / ', PageNumber.TOTAL_PAGES], font: fontName, size: 18, color: "666666" })]
      }));
    }
    footers.first = new Footer({ children: firstChildren });
  } else if (EXPORT_V2 && opts.showPageNumbers) {
    footers.first = pageNumberFooter(fontName);
  }

  if (opts.showPageNumbers) {
    if (EXPORT_V2) {
      footers.default = pageNumberFooter(fontName);
    } else {
    footers.default = new Footer({
      children: [
        new Paragraph({
          children: [
            new TextRun({ text: "Page numbers will appear here", font: fontName, size: 18, color: "666666" })
          ],
          alignment: AlignmentType.RIGHT
        })
      ]
    });
    }
  }

  const sectionProps: any = {
    children: children,
    properties: EXPORT_V2 ? { titlePage: true, page: WORD_PAGE } : {
      titlePage: true,
    },
    footers: footers
  };

  const doc = new Document(EXPORT_V2
    ? { styles: wordDocumentStyles(fontName, templateFontSize(opts)), numbering: { config: numberingConfig }, sections: [sectionProps] }
    : { sections: [sectionProps] });
  const blob = await Packer.toBlob(doc);
  await saveBlob(blob, `custom_doc_${Date.now()}.docx`);
}

export async function downloadFile(
  content: string,
  filename: string,
  mimeType: string = 'text/plain',
  downloadType: string = 'chat'
): Promise<void> {
  const isNative = Capacitor.isNativePlatform();

  if (isNative) {
    try {
      const platform = Capacitor.getPlatform();

      const result = await Filesystem.writeFile({
        path: filename,
        data: content,
        directory: Directory.Cache,
        encoding: 'utf8',
        recursive: true,
      });

      const canShareResult = await Share.canShare();
      if (canShareResult.value) {
        await Share.share({
          title: filename,
          dialogTitle: platform === 'android' ? 'Save to Downloads' : 'Save file',
          files: [result.uri],
        });
      }

    } catch (error) {
      console.error('Error downloading file on native platform:', error);
      throw error;
    }
  } else {
    const dataBlob = new Blob([content], { type: mimeType });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(dataBlob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
  }
}