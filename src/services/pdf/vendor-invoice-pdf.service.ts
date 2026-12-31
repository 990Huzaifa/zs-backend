import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import PDFDocument from 'pdfkit';
import * as QRCode from 'qrcode';
import { Repository } from 'typeorm';
import { buildCode128PngBuffer } from '../../common/utils/barcode.util';
import { formatVendorInvoiceLineDescription } from '../../common/utils/ledger-description.util';
import {
  BusinessInfoSettingValue,
  SystemSetting,
  SystemSettingKey,
} from '../../database/entities/system-setting.entity';
import { VendorInvoiceStatus } from '../../database/entities/vendor/vendor-invoice.entity';
import { VendorInvoicesService } from '../vendor-invoices.service';

type InvoiceIconKind = 'user' | 'doc' | 'calendar' | 'coins' | 'box' | 'truck';

const ICON_VIEW = 24;

const MUTED = '#64748b';
const BORDER = '#d7dee8';
const BLUE = '#cfe9f8';
const LIME = '#d7ef86';
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 28;
const DISPLAY_TZ = 'Asia/Karachi';
const TABLE_HEAD_H = 20;
const TABLE_COL_H = 16;
const TABLE_FOOT_H = 16;
const TABLE_AFTER_GAP = 10;
const LAST_CLOSE_H = 68;
const CONTENT_BOTTOM = PAGE_H - MARGIN - 22;

const DEFAULT_BUSINESS_INFO: BusinessInfoSettingValue = {
  logoUrl:
    'https://zsparktech-bucket.s3.eu-north-1.amazonaws.com/assets/logo.png',
  ntn: null,
  companyName: 'ZS Logistics Services',
  tagLine: 'THE LOGISTIC SOLUTION',
  govtRegNo: null,
  primaryAddress: 'Head Office: Office 101, DHA Phase 7 Ext, Karachi, Pakistan',
  secondaryAddress: null,
  ptcl: null,
  phone: '+92 21 3499 0000',
  whatsapp: null,
  email: 'info@zslogistics.com',
};

type PrintBranding = {
  logoUrl: string;
  name: string;
  tagLine: string;
  addressLine: string;
  govtRegNo: string;
  phone: string;
  email: string;
};

type InvoiceDetail = Awaited<ReturnType<VendorInvoicesService['findOne']>>;

type PrintRow = {
  date: string;
  type: string;
  vehicle: string;
  description: string;
  credit: number;
};

export type VendorInvoicePdfResult = {
  buffer: Buffer;
  filename: string;
};

@Injectable()
export class VendorInvoicePdfService {
  private readonly logger = new Logger(VendorInvoicePdfService.name);

  constructor(
    private readonly vendorInvoicesService: VendorInvoicesService,
    @InjectRepository(SystemSetting)
    private readonly settingRepo: Repository<SystemSetting>,
    private readonly configService: ConfigService,
  ) {}

  async generateById(id: string): Promise<VendorInvoicePdfResult> {
    const invoice = await this.vendorInvoicesService.findOne(id);
    return this.renderPdf(invoice);
  }

  private async renderPdf(
    invoice: InvoiceDetail,
  ): Promise<VendorInvoicePdfResult> {
    const invoiceNo = invoice.invoiceNumber || invoice.id;
    try {
      const branding = await this.resolveBranding();
      const logoBuf = await this.fetchImageBuffer(branding.logoUrl);
      const barcodePng = await buildCode128PngBuffer(invoiceNo, {
        scale: 2,
        height: 10,
      });
      const qrPng = await this.buildInvoiceQrPng(invoice.id);
      const rows = this.toPrintRows(invoice);
      const total =
        Number(invoice.totalAmount) ||
        rows.reduce((sum, row) => sum + row.credit, 0);

      const buffer = await new Promise<Buffer>((resolve, reject) => {
        const doc = new PDFDocument({
          size: 'A4',
          margin: 0,
          autoFirstPage: false,
          info: {
            Title: `Vendor Invoice ${invoiceNo}`,
            Author: branding.name,
          },
        });
        const chunks: Buffer[] = [];
        doc.on('data', (chunk: Buffer) => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);

        const pages = this.paginate(doc, invoice, rows);
        pages.forEach((page, pageIndex) => {
          doc.addPage({ size: 'A4', margin: 0 });
          this.drawPage(doc, {
            invoice,
            branding,
            logoBuf,
            barcodePng,
            qrPng,
            rows: page.rows,
            pageIndex,
            pageCount: pages.length,
            startIndex: page.startIndex,
            total,
          });
        });

        doc.end();
      });

      return {
        buffer,
        filename: `vendor-invoice-${invoiceNo}.pdf`,
      };
    } catch (err) {
      this.logger.error(
        `Failed to generate vendor invoice PDF for ${invoiceNo}`,
        err instanceof Error ? err.stack : String(err),
      );
      throw new InternalServerErrorException(
        'Failed to generate vendor invoice PDF',
      );
    }
  }

  private toPrintRows(invoice: InvoiceDetail): PrintRow[] {
    return (invoice.items ?? []).map((item) => {
      const tx = item.transaction;
      const credit = Number(tx?.creditAmount ?? tx?.debitAmount ?? 0) || 0;
      const description =
        formatVendorInvoiceLineDescription(tx?.description) ||
        tx?.description?.trim() ||
        '—';
      return {
        date: this.fmtDate(tx?.transactionDate),
        type: (tx?.referenceType || '—').replace(/_/g, ' '),
        vehicle: tx?.vehicleRegNo?.trim() || '—',
        description,
        credit,
      };
    });
  }

  private tableStartY(invoice: InvoiceDetail): number {
    let y = MARGIN + 64;
    y += 30;
    y += 38 + 8;
    y += 34 + 8;
    if (invoice.description?.trim()) y += 32 + 8;
    return y;
  }

  private rowHeight(
    doc: PDFKit.PDFDocument,
    row: PrintRow,
    descWidth: number,
  ): number {
    doc.font('Helvetica').fontSize(7.5);
    return Math.max(
      22,
      doc.heightOfString(row.description || '—', { width: descWidth }) + 10,
    );
  }

  private paginate(
    doc: PDFKit.PDFDocument,
    invoice: InvoiceDetail,
    rows: PrintRow[],
  ): Array<{ rows: PrintRow[]; startIndex: number }> {
    if (!rows.length) return [{ rows: [], startIndex: 0 }];

    const contentW = PAGE_W - MARGIN * 2;
    const descWidth = this.colWidths(contentW)[4] - 8;
    const heights = rows.map((row) => this.rowHeight(doc, row, descWidth));
    const tableChrome =
      TABLE_HEAD_H + TABLE_COL_H + TABLE_FOOT_H + TABLE_AFTER_GAP;
    const usable = CONTENT_BOTTOM - this.tableStartY(invoice) - tableChrome;
    const indexes = this.paginateByHeight(
      heights,
      usable,
      usable - LAST_CLOSE_H,
    );

    let startIndex = 0;
    return indexes.map((page) => {
      const pageRows = page.map((i) => rows[i]);
      const result = { rows: pageRows, startIndex };
      startIndex += pageRows.length;
      return result;
    });
  }

  private paginateByHeight(
    heights: number[],
    nonLastBudget: number,
    lastBudget: number,
  ): number[][] {
    if (!heights.length) return [[]];
    const pages: number[][] = [];
    let index = 0;
    const heightOf = (from: number, to: number) =>
      heights.slice(from, to).reduce((sum, height) => sum + height, 0);

    while (index < heights.length) {
      if (heightOf(index, heights.length) <= lastBudget) {
        pages.push(heights.map((_, i) => i).slice(index));
        break;
      }

      let end = index;
      let used = 0;
      while (end < heights.length && used + heights[end] <= nonLastBudget) {
        used += heights[end];
        end += 1;
      }
      if (end === index) end = index + 1;

      if (end === heights.length) {
        let lastStart = heights.length;
        let lastUsed = 0;
        while (
          lastStart > index + 1 &&
          lastUsed + heights[lastStart - 1] <= lastBudget
        ) {
          lastStart -= 1;
          lastUsed += heights[lastStart];
        }
        if (lastStart === heights.length) lastStart = heights.length - 1;
        if (lastStart <= index) lastStart = index + 1;
        pages.push(heights.map((_, i) => i).slice(index, lastStart));
        index = lastStart;
        continue;
      }

      pages.push(heights.map((_, i) => i).slice(index, end));
      index = end;
    }

    return pages;
  }

  private drawPage(
    doc: PDFKit.PDFDocument,
    opts: {
      invoice: InvoiceDetail;
      branding: PrintBranding;
      logoBuf: Buffer | null;
      barcodePng: Buffer;
      qrPng: Buffer | null;
      rows: PrintRow[];
      pageIndex: number;
      pageCount: number;
      startIndex: number;
      total: number;
    },
  ) {
    const contentW = PAGE_W - MARGIN * 2;
    this.drawWatermark(
      doc,
      this.statusWatermarkLabel(opts.invoice.status),
      opts.invoice.status,
      opts.logoBuf,
    );

    let y = this.drawHeader(doc, opts);
    y = this.drawTitle(doc, y, contentW);
    y = this.drawParty(doc, opts.invoice, y, contentW);
    y = this.drawMeta(doc, opts.invoice, opts.total, y, contentW);
    y = this.drawDescription(doc, opts.invoice, y, contentW);
    y = this.drawTable(doc, opts, y, contentW);
    if (opts.pageIndex === opts.pageCount - 1) {
      this.drawLastPageClose(doc, opts.total, opts.qrPng, y, contentW);
    }
    this.drawFooter(doc, opts, contentW);
    void y;
  }

  private drawHeader(
    doc: PDFKit.PDFDocument,
    opts: {
      invoice: InvoiceDetail;
      branding: PrintBranding;
      logoBuf: Buffer | null;
      barcodePng: Buffer;
    },
  ): number {
    const top = MARGIN;
    if (opts.logoBuf) {
      try {
        doc.image(opts.logoBuf, MARGIN, top, { fit: [52, 52] });
      } catch {
        /* ignore bad logo */
      }
    }

    const barcodeW = 118;
    const barcodeX = PAGE_W - MARGIN - barcodeW;
    doc.image(opts.barcodePng, barcodeX, top, {
      width: barcodeW,
      height: 32,
    });
    doc
      .fillColor('#111111')
      .font('Helvetica-Bold')
      .fontSize(9)
      .text(opts.invoice.invoiceNumber || opts.invoice.id, barcodeX, top + 34, {
        width: barcodeW,
        align: 'right',
      });
    doc
      .fillColor(MUTED)
      .font('Helvetica')
      .fontSize(8)
      .text('Office Copy', barcodeX, top + 46, {
        width: barcodeW,
        align: 'right',
      });

    const centerX = MARGIN + 60;
    const centerW = barcodeX - centerX - 8;
    doc
      .fillColor('#111111')
      .font('Helvetica-Bold')
      .fontSize(14)
      .text(opts.branding.name.toUpperCase(), centerX, top, {
        width: centerW,
        align: 'center',
      });
    doc
      .fillColor(MUTED)
      .font('Helvetica')
      .fontSize(7)
      .text(opts.branding.tagLine.toUpperCase(), centerX, top + 18, {
        width: centerW,
        align: 'center',
      });
    doc
      .fillColor('#334155')
      .fontSize(8)
      .text(opts.branding.addressLine, centerX, top + 30, {
        width: centerW,
        align: 'center',
      });
    const contact = [
      opts.branding.govtRegNo ? `Govt Reg No: ${opts.branding.govtRegNo}` : '',
      opts.branding.phone ? `Phone: ${opts.branding.phone}` : '',
      opts.branding.email ? `Email: ${opts.branding.email}` : '',
    ]
      .filter(Boolean)
      .join('  |  ');
    if (contact) {
      doc.text(contact, centerX, top + 42, {
        width: centerW,
        align: 'center',
      });
    }
    return top + 64;
  }

  private drawTitle(
    doc: PDFKit.PDFDocument,
    y: number,
    contentW: number,
  ): number {
    const midY = y + 10;
    doc
      .moveTo(MARGIN, midY)
      .lineTo(MARGIN + contentW, midY)
      .strokeColor('#111111')
      .lineWidth(1)
      .stroke();
    const pillW = 150;
    const pillH = 20;
    const pillX = MARGIN + (contentW - pillW) / 2;
    doc.roundedRect(pillX, y, pillW, pillH, 10).fill('#111111');
    doc
      .fillColor('#ffffff')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text('VENDOR INVOICE', pillX, y + 5, { width: pillW, align: 'center' });
    return y + 30;
  }

  private drawParty(
    doc: PDFKit.PDFDocument,
    invoice: InvoiceDetail,
    y: number,
    contentW: number,
  ): number {
    const gap = 8;
    const leftW = contentW * 0.58;
    const rightW = contentW - leftW - gap;
    const h = 38;
    const vendorName =
      invoice.vendor?.vendorName?.trim() ||
      invoice.vendor?.ownerName?.trim() ||
      '—';

    doc.roundedRect(MARGIN, y, leftW, h, 8).fill(BLUE);
    doc.roundedRect(MARGIN + leftW + gap, y, rightW, h, 8).fill(LIME);
    this.drawIconBadge(doc, 'user', MARGIN + 10, y + 8);
    this.drawIconBadge(
      doc,
      'doc',
      MARGIN + leftW + gap + 10,
      y + 8,
      22,
      '#1f2937',
    );

    doc
      .fillColor(MUTED)
      .font('Helvetica-Bold')
      .fontSize(7)
      .text('VENDOR', MARGIN + 36, y + 8, { width: leftW - 46 });
    doc
      .fillColor('#111111')
      .fontSize(11)
      .text(vendorName, MARGIN + 36, y + 19, { width: leftW - 46 });

    doc
      .fillColor(MUTED)
      .fontSize(7)
      .text('INVOICE NO.', MARGIN + leftW + gap + 36, y + 8, {
        width: rightW - 46,
      });
    doc
      .fillColor('#111111')
      .fontSize(11)
      .text(
        invoice.invoiceNumber || invoice.id,
        MARGIN + leftW + gap + 36,
        y + 19,
        {
          width: rightW - 46,
        },
      );
    return y + h + 8;
  }

  private drawMeta(
    doc: PDFKit.PDFDocument,
    invoice: InvoiceDetail,
    total: number,
    y: number,
    contentW: number,
  ): number {
    const gap = 6;
    const w = (contentW - gap * 3) / 4;
    const h = 34;
    const cards: Array<{
      label: string;
      value: string;
      icon: Exclude<InvoiceIconKind, 'truck'>;
    }> = [
      {
        label: 'INVOICE DATE',
        value: this.fmtDate(invoice.invoiceDate),
        icon: 'calendar',
      },
      { label: 'TOTAL', value: this.money(total), icon: 'coins' },
      {
        label: 'RECORDS',
        value: String(invoice.items?.length ?? 0),
        icon: 'box',
      },
      {
        label: 'CREATED',
        value: this.fmtDateTime(invoice.createdAt),
        icon: 'calendar',
      },
    ];
    cards.forEach((card, i) => {
      const x = MARGIN + i * (w + gap);
      doc
        .roundedRect(x, y, w, h, 8)
        .lineWidth(0.8)
        .strokeColor(BORDER)
        .stroke();
      this.drawIconBadge(doc, card.icon, x + 8, y + 8, 16);
      doc
        .fillColor(MUTED)
        .font('Helvetica-Bold')
        .fontSize(6.5)
        .text(card.label, x + 28, y + 7, { width: w - 34 });
      doc
        .fillColor('#111111')
        .fontSize(8)
        .text(card.value, x + 28, y + 17, { width: w - 34 });
    });
    return y + h + 8;
  }

  private drawDescription(
    doc: PDFKit.PDFDocument,
    invoice: InvoiceDetail,
    y: number,
    contentW: number,
  ): number {
    const text = invoice.description?.trim();
    if (!text) return y;
    const h = 32;
    doc
      .roundedRect(MARGIN, y, contentW, h, 8)
      .lineWidth(0.8)
      .strokeColor(BORDER)
      .stroke();
    this.drawIconBadge(doc, 'doc', MARGIN + 8, y + 8, 16);
    doc
      .fillColor(MUTED)
      .font('Helvetica-Bold')
      .fontSize(6.5)
      .text('DESCRIPTION', MARGIN + 30, y + 6, { width: contentW - 40 });
    doc
      .fillColor('#111111')
      .font('Helvetica-Bold')
      .fontSize(9)
      .text(text, MARGIN + 30, y + 16, { width: contentW - 40 });
    return y + h + 8;
  }

  private drawTable(
    doc: PDFKit.PDFDocument,
    opts: {
      rows: PrintRow[];
      pageIndex: number;
      pageCount: number;
      startIndex: number;
    },
    y: number,
    contentW: number,
  ): number {
    const headH = TABLE_HEAD_H;
    doc.roundedRect(MARGIN, y, contentW, headH, 8).fill('#111111');
    doc.rect(MARGIN, y + 10, contentW, 10).fill('#111111');
    this.drawTruckIcon(doc, MARGIN + 10, y + 4, 12);
    doc
      .fillColor('#ffffff')
      .font('Helvetica-Bold')
      .fontSize(9)
      .text('LINKED PURCHASES', MARGIN + 26, y + 6, { width: contentW - 38 });

    const cols = this.colWidths(contentW);
    let rowY = y + headH;
    doc.rect(MARGIN, rowY, contentW, TABLE_COL_H).fill('#e8eef6');
    this.drawTableRow(
      doc,
      rowY,
      cols,
      ['#', 'DATE', 'TYPE', 'VEHICLE', 'DESCRIPTION', 'CREDIT (PKR)'],
      true,
    );
    rowY += TABLE_COL_H;

    const rows = opts.rows.length
      ? opts.rows
      : [
          {
            date: '',
            type: '',
            vehicle: '',
            description: 'No linked purchases',
            credit: 0,
          },
        ];

    rows.forEach((row, i) => {
      const descH = this.rowHeight(doc, row, cols[4] - 8);
      this.drawTableRow(
        doc,
        rowY,
        cols,
        opts.rows.length
          ? [
              String(opts.startIndex + i + 1),
              row.date,
              row.type,
              row.vehicle,
              row.description,
              this.money(row.credit),
            ]
          : ['', '', '', '', row.description, ''],
        false,
        descH,
      );
      rowY += descH;
    });

    const footH = TABLE_FOOT_H;
    doc.rect(MARGIN, rowY, contentW, footH).fill('#f8fafc');
    doc
      .fillColor(MUTED)
      .font('Helvetica-Oblique')
      .fontSize(7.5)
      .text(
        opts.pageIndex < opts.pageCount - 1
          ? 'Remaining purchases continued on next page…'
          : '',
        MARGIN + 8,
        rowY + 4,
        { width: contentW - 90 },
      );
    doc
      .font('Helvetica-Bold')
      .text(
        `Page ${opts.pageIndex + 1} of ${opts.pageCount}`,
        MARGIN,
        rowY + 4,
        {
          width: contentW - 8,
          align: 'right',
        },
      );
    rowY += footH;
    doc
      .roundedRect(MARGIN, y, contentW, rowY - y, 8)
      .lineWidth(0.8)
      .strokeColor(BORDER)
      .stroke();
    return rowY + TABLE_AFTER_GAP;
  }

  private drawTableRow(
    doc: PDFKit.PDFDocument,
    y: number,
    cols: number[],
    values: string[],
    header: boolean,
    rowH = 16,
  ) {
    let x = MARGIN;
    values.forEach((value, i) => {
      const align = i === 0 ? 'center' : i === 5 ? 'right' : 'left';
      doc
        .fillColor(header ? '#334155' : '#111111')
        .font(header || i === 5 ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(header ? 7 : 7.5)
        .text(value, x + 4, y + 4, {
          width: cols[i] - 8,
          align,
          height: rowH - 6,
        });
      x += cols[i];
    });
  }

  private colWidths(contentW: number): number[] {
    const num = 24;
    const date = 62;
    const type = 96;
    const vehicle = 58;
    const credit = 70;
    const desc = contentW - num - date - type - vehicle - credit;
    return [num, date, type, vehicle, desc, credit];
  }

  private drawLastPageClose(
    doc: PDFKit.PDFDocument,
    total: number,
    qrPng: Buffer | null,
    y: number,
    contentW: number,
  ): number {
    const qrSize = 64;
    const boxH = 68;
    doc
      .roundedRect(MARGIN, y, qrSize + 8, boxH, 8)
      .lineWidth(0.8)
      .strokeColor(BORDER)
      .stroke();
    if (qrPng) {
      try {
        doc.image(qrPng, MARGIN + 4, y + 2, {
          width: qrSize,
          height: qrSize,
        });
      } catch {
        /* QR is optional */
      }
    }

    const totalX = MARGIN + qrSize + 16;
    const totalW = contentW - qrSize - 16;
    doc.roundedRect(totalX, y, totalW, boxH, 8).fill(LIME);
    doc
      .fillColor('#334155')
      .font('Helvetica-Bold')
      .fontSize(8)
      .text('INVOICE TOTAL', totalX + 12, y + 16, {
        width: totalW - 24,
        align: 'right',
      });
    doc
      .fillColor('#111111')
      .fontSize(16)
      .text(`PKR ${this.money(total)}`, totalX + 12, y + 32, {
        width: totalW - 24,
        align: 'right',
      });
    return y + boxH;
  }

  private statusWatermarkLabel(status?: VendorInvoiceStatus | string | null) {
    if (status === VendorInvoiceStatus.PENDING || status === 'PENDING') {
      return 'DRAFT';
    }
    return String(status || VendorInvoiceStatus.PENDING).toUpperCase();
  }

  private statusWatermarkColor(
    status?: VendorInvoiceStatus | string | null,
  ): string {
    if (status === VendorInvoiceStatus.PAID || status === 'PAID') {
      return '#1d4ed8';
    }
    if (status === VendorInvoiceStatus.APPROVED || status === 'APPROVED') {
      return '#059669';
    }
    if (status === VendorInvoiceStatus.CANCELLED || status === 'CANCELLED') {
      return '#dc2626';
    }
    return '#b45309';
  }

  /**
   * Centered logo + status text watermarks, matching bilty print/PDF.
   */
  private drawWatermark(
    doc: PDFKit.PDFDocument,
    label: string,
    status: VendorInvoiceStatus | string | null | undefined,
    logoBuf: Buffer | null,
  ) {
    if (logoBuf) {
      const boxW = PAGE_W - MARGIN * 2;
      const boxH = PAGE_H - MARGIN * 2;
      const fitW = Math.min(boxW * 0.72, 420);
      const fitH = boxH * 0.52;
      const x = MARGIN + (boxW - fitW) / 2;
      const y = MARGIN + (boxH - fitH) / 2;
      doc.save();
      doc.opacity(0.06);
      try {
        doc.image(logoBuf, x, y, {
          fit: [fitW, fitH],
          align: 'center',
          valign: 'center',
        });
      } catch {
        /* watermark is optional */
      }
      doc.restore();
    }

    doc.save();
    doc.opacity(0.12);
    doc
      .fillColor(this.statusWatermarkColor(status))
      .font('Helvetica-Bold')
      .fontSize(64)
      .rotate(-28, { origin: [PAGE_W / 2, PAGE_H / 2] })
      .text(label.toUpperCase(), 40, PAGE_H / 2 - 20, {
        width: PAGE_W - 80,
        align: 'center',
        lineBreak: false,
      });
    doc.restore();
  }

  private drawFooter(
    doc: PDFKit.PDFDocument,
    opts: {
      branding: PrintBranding;
      pageIndex: number;
      pageCount: number;
    },
    contentW: number,
  ) {
    const y = PAGE_H - MARGIN - 8;
    doc
      .moveTo(MARGIN, y - 8)
      .lineTo(MARGIN + contentW, y - 8)
      .strokeColor('#111111')
      .lineWidth(0.8)
      .stroke();
    doc
      .fillColor('#334155')
      .font('Helvetica')
      .fontSize(7.5)
      .text(
        `This is a system generated document. Thanks for choosing ${opts.branding.name.toUpperCase()}.`,
        MARGIN,
        y,
        { width: contentW - 70 },
      );
    doc.text(`Page ${opts.pageIndex + 1} of ${opts.pageCount}`, MARGIN, y, {
      width: contentW,
      align: 'right',
    });
  }

  /** Black circle with the same white glyph used on vendor invoice print. */
  private drawIconBadge(
    doc: PDFKit.PDFDocument,
    kind: Exclude<InvoiceIconKind, 'truck'>,
    x: number,
    y: number,
    size = 22,
    bg = '#111111',
  ) {
    doc.save();
    doc.circle(x + size / 2, y + size / 2, size / 2).fill(bg);
    const glyph = size * (16 / 28);
    this.drawStrokeIcon(
      doc,
      kind,
      x + (size - glyph) / 2,
      y + (size - glyph) / 2,
      glyph,
      '#ffffff',
    );
    doc.restore();
  }

  private drawStrokeIcon(
    doc: PDFKit.PDFDocument,
    kind: Exclude<InvoiceIconKind, 'truck'>,
    x: number,
    y: number,
    size: number,
    color: string,
  ) {
    const scale = size / ICON_VIEW;
    doc.save();
    doc.translate(x, y).scale(scale);
    doc
      .strokeColor(color)
      .fillColor(color)
      .lineWidth(2)
      .lineCap('round')
      .lineJoin('round');

    if (kind === 'user') {
      doc.path('M20 21a8 8 0 0 0-16 0').stroke();
      doc.circle(12, 8, 4).stroke();
    } else if (kind === 'doc') {
      doc
        .path('M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z')
        .stroke();
      doc.path('M14 2v6h6').stroke();
      doc.path('M8 13h8').stroke();
      doc.path('M8 17h6').stroke();
    } else if (kind === 'calendar') {
      doc.roundedRect(3, 4, 18, 18, 2).stroke();
      doc.path('M16 2v4').stroke();
      doc.path('M8 2v4').stroke();
      doc.path('M3 10h18').stroke();
    } else if (kind === 'coins') {
      doc.ellipse(12, 6, 7, 3).stroke();
      doc.path('M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6').stroke();
      doc.path('M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6').stroke();
    } else {
      doc
        .path(
          'M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z',
        )
        .stroke();
      doc.path('M3.3 7 12 12l8.7-5').stroke();
      doc.path('M12 22V12').stroke();
    }

    doc.restore();
  }

  private drawTruckIcon(
    doc: PDFKit.PDFDocument,
    x: number,
    y: number,
    size: number,
  ) {
    const scale = size / ICON_VIEW;
    doc.save();
    doc.translate(x, y).scale(scale);
    doc.fillColor('#ffffff');
    doc.path('M3 7h11v8H3z').fill('#ffffff');
    doc.path('M14 10h4l3 3v2h-7z').fill('#ffffff');
    doc.circle(7, 17, 2).fill('#ffffff');
    doc.circle(17, 17, 2).fill('#ffffff');
    doc.restore();
  }

  private money(n: number): string {
    return n.toLocaleString('en-PK', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  private fmtDate(iso?: string | Date | null): string {
    if (!iso) return '—';
    const d =
      iso instanceof Date
        ? iso
        : new Date(`${String(iso).slice(0, 10)}T00:00:00`);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-US', {
      timeZone: DISPLAY_TZ,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  private fmtDateTime(iso?: string | Date | null): string {
    if (!iso) return '—';
    const d = iso instanceof Date ? iso : new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-US', {
      timeZone: DISPLAY_TZ,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  private async resolveBranding(): Promise<PrintBranding> {
    const setting = await this.settingRepo.findOne({
      where: { key: SystemSettingKey.BUSINESS_INFO },
    });
    const value: BusinessInfoSettingValue = {
      ...DEFAULT_BUSINESS_INFO,
      ...((setting?.value as BusinessInfoSettingValue | undefined) ?? {}),
    };
    return {
      logoUrl:
        (value.logoUrl ?? '').trim() || DEFAULT_BUSINESS_INFO.logoUrl || '',
      name:
        (value.companyName ?? '').trim() ||
        DEFAULT_BUSINESS_INFO.companyName ||
        'ZS Logistics Services',
      tagLine:
        (value.tagLine ?? '').trim() ||
        DEFAULT_BUSINESS_INFO.tagLine ||
        'THE LOGISTIC SOLUTION',
      addressLine:
        (value.primaryAddress ?? '').trim() ||
        DEFAULT_BUSINESS_INFO.primaryAddress ||
        '',
      govtRegNo: (value.govtRegNo ?? '').trim(),
      phone: (value.phone ?? '').trim() || DEFAULT_BUSINESS_INFO.phone || '',
      email: (value.email ?? '').trim() || DEFAULT_BUSINESS_INFO.email || '',
    };
  }

  private vendorInvoicePageUrl(id: string): string {
    const frontendBase = (
      this.configService.get<string>('FRONTEND_URL') ||
      this.configService.get<string>('APP_URL') ||
      'http://localhost:5173'
    ).replace(/\/$/, '');
    return `${frontendBase}/vendors/invoices/${encodeURIComponent(id)}`;
  }

  private async buildInvoiceQrPng(id: string): Promise<Buffer | null> {
    if (!id) return null;
    try {
      return await QRCode.toBuffer(this.vendorInvoicePageUrl(id), {
        type: 'png',
        width: 160,
        margin: 1,
        errorCorrectionLevel: 'M',
        color: { dark: '#111111', light: '#FFFFFF' },
      });
    } catch (err) {
      this.logger.warn(`Could not build vendor invoice QR: ${String(err)}`);
      return null;
    }
  }

  private async fetchImageBuffer(url: string): Promise<Buffer | null> {
    if (!url) return null;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8_000);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) return null;
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      this.logger.warn(`Could not fetch vendor invoice logo: ${String(err)}`);
      return null;
    }
  }
}
