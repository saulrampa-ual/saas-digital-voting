/**
 * IMP-89 (tutor meeting 04/12/2026): PDF receipt of a vote, made in the voter's browser from what is already on screen.
 * It carries the title of the process, the receipt code and a QR to the receipt check (code after «#», so it never
 * reaches a server). No name, email, date or option: the receipt proves that the vote is in the ballot box, not who
 * cast it or what it says (RNF-11). It is not emailed: voter-access, which knows the email, never learns the receipt.
 * jsPDF and qrcode are loaded only when the voter asks for the PDF.
 */
export interface ReceiptPdfTexts {
  heading: string;
  recorded: string;
  codeLabel: string;
  qrLabel: string;
  proves: string;
  keep: string;
}

export interface ReceiptPdfData {
  processTitle: string;
  receiptCode: string;
  /** Absolute URL of the receipt check with the code after «#». */
  checkUrl: string;
  texts: ReceiptPdfTexts;
}

/** `origin/recibo/<processId>#<code>`. */
export function receiptCheckUrl(origin: string, processId: number, receiptCode: string): string {
  return `${origin}/recibo/${processId}#${receiptCode}`;
}

/** The 64-character code in 4 lines of 16, in groups of 4, so it can be read and compared by eye. */
export function codeLines(receiptCode: string): string[] {
  const groups = receiptCode.match(/.{1,4}/g) ?? [];
  const lines: string[] = [];
  for (let i = 0; i < groups.length; i += 4) lines.push(groups.slice(i, i + 4).join(' '));
  return lines;
}

/**
 * Shield of the VeriVoto logo (same path as `BrandLogoComponent`, viewBox 48×56), drawn as vector lines: white outline
 * and accent check mark, about 9.5 mm high.
 */
function shield(doc: import('jspdf').jsPDF, x: number, y: number): void {
  const k = 0.17;
  doc.setLineCap('round');
  doc.setLineJoin('round');
  doc.setLineWidth(3.5 * k);
  doc.setDrawColor(255, 255, 255);
  doc.lines([[19, 7], [0, 17], [0, 13, -9, 22, -19, 26], [-10, -4, -19, -13, -19, -26], [0, -17]],
    x + 24 * k, y + 3 * k, [k, k], 'S', true);
  doc.line(x + 16 * k, y + 15 * k, x + 32 * k, y + 15 * k);
  doc.setDrawColor(95, 211, 161);
  doc.lines([[7, 7], [12, -15]], x + 15 * k, y + 31 * k, [k, k], 'S', false);
}

export async function receiptPdf(data: ReceiptPdfData): Promise<Blob> {
  const [{ jsPDF }, QRCode] = await Promise.all([import('jspdf'), import('qrcode')]);
  const qr = await QRCode.toDataURL(data.checkUrl, { errorCorrectionLevel: 'M', margin: 1, width: 512 });
  const doc = new jsPDF({ unit: 'mm', format: 'a5' });
  const width = doc.internal.pageSize.getWidth();
  const margin = 14;
  const text = width - 2 * margin;
  let y = 20;

  doc.setFillColor(22, 50, 92);
  doc.rect(0, 0, width, 14, 'F');
  shield(doc, margin, 2.2);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  const name = margin + 9;
  doc.text('Veri', name, 9.4);
  doc.setTextColor(95, 211, 161);
  doc.text('Voto', name + doc.getTextWidth('Veri'), 9.4);

  doc.setTextColor(20, 30, 45);
  doc.setFontSize(15);
  doc.text(data.texts.heading, margin, (y += 6));
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  const title = doc.splitTextToSize(data.processTitle, text) as string[];
  doc.text(title, margin, (y += 8));
  y += 5 * title.length;
  doc.text(doc.splitTextToSize(data.texts.recorded, text) as string[], margin, (y += 2));

  y += 10;
  doc.setFontSize(9);
  doc.setTextColor(90, 100, 115);
  doc.text(data.texts.codeLabel, margin, y);
  doc.setFont('courier', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(20, 30, 45);
  for (const line of codeLines(data.receiptCode)) doc.text(line, margin, (y += 6));

  y += 8;
  const size = 50;
  doc.addImage(qr, 'PNG', (width - size) / 2, y, size, size);
  y += size + 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(90, 100, 115);
  doc.text(doc.splitTextToSize(data.texts.qrLabel, text) as string[], width / 2, y, { align: 'center' });

  y += 12;
  doc.setTextColor(20, 30, 45);
  doc.setFontSize(10);
  const proves = doc.splitTextToSize(data.texts.proves, text) as string[];
  doc.text(proves, margin, y);
  y += 5 * proves.length + 2;
  doc.setTextColor(90, 100, 115);
  doc.text(doc.splitTextToSize(data.texts.keep, text) as string[], margin, y);
  return doc.output('blob');
}
