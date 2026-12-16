export interface PoEmailVendorLike {
  id?: string;
  code?: string | null;
  name?: string | null;
  email?: string | null;
  contactPerson?: string | null;
  contact_person?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  gstin?: string | null;
}

export type NumericLike = number | string | { toString(): string } | null | undefined;

export interface PoEmailLineLike {
  itemCode?: string | null;
  itemName?: string | null;
  unit?: string | null;
  orderedQuantity?: NumericLike;
  unitPrice?: NumericLike;
  discountPercent?: NumericLike;
  gstRate?: NumericLike;
  lineTotal?: NumericLike;
}

export interface PoEmailSource {
  id: string;
  poNumber?: string | null;
  po_number?: string | null;
  issueDate?: Date | string | null;
  issue_date?: Date | string | null;
  expectedDeliveryDate?: Date | string | null;
  expected_delivery_date?: Date | string | null;
  linkedIndentNo?: string | null;
  linked_indent_no?: string | null;
  paymentTerms?: string | null;
  payment_terms?: string | null;
  deliveryTerms?: string | null;
  delivery_terms?: string | null;
  notes?: string | null;
  itemValue?: NumericLike;
  item_value?: NumericLike;
  discount?: NumericLike;
  taxValue?: NumericLike;
  tax_value?: NumericLike;
  poTotal?: NumericLike;
  po_total?: NumericLike;
  vendor?: PoEmailVendorLike | null;
  site?: { name?: string | null; address?: string | null; city?: string | null; state?: string | null } | null;
  items?: PoEmailLineLike[];
}

export interface PoEmailDraft {
  to: string;
  vendor_name: string;
  vendor_code: string;
  subject: string;
  text: string;
  html: string;
  mailto_url: string;
}

function formatDateShort(raw?: Date | string | null): string {
  if (!raw) return '-';
  const d = raw instanceof Date ? raw : new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function toNum(value: NumericLike): number {
  if (value === null || value === undefined || value === '') return 0;
  const n = typeof value === 'number' ? value : Number(String(value));
  return Number.isFinite(n) ? n : 0;
}

function formatInr(value: NumericLike): string {
  const n = toNum(value);
  return `INR ${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Pick the primary email address from a Vendor Master email field (handles comma/semicolon lists).
 */
export function extractVendorEmail(raw?: string | null): string {
  if (!raw) return '';
  const parts = String(raw)
    .split(/[;,\s]+/)
    .map((p) => p.trim().replace(/^mailto:/i, ''))
    .filter((p) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p));
  return parts[0] || String(raw).trim();
}

export function isValidEmailAddress(email?: string | null): boolean {
  if (!email) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function buildMailtoUrl(params: { to: string; subject: string; body: string }): string {
  const to = encodeURIComponent(params.to.trim());
  const subject = encodeURIComponent(params.subject);
  const body = encodeURIComponent(params.body);
  return `mailto:${to}?subject=${subject}&body=${body}`;
}

export function buildPoEmailDraft(po: PoEmailSource, overrideTo?: string | null): PoEmailDraft {
  const poNumber = po.poNumber || po.po_number || po.id;
  const issueDate = formatDateShort(po.issueDate ?? po.issue_date);
  const expectedDelivery = formatDateShort(po.expectedDeliveryDate ?? po.expected_delivery_date);
  const refNo = po.linkedIndentNo || po.linked_indent_no || '-';
  const vendorName = po.vendor?.name || 'Vendor';
  const vendorCode = po.vendor?.code || '';
  const contactPerson = po.vendor?.contactPerson || po.vendor?.contact_person || vendorName;
  const vendorEmail = extractVendorEmail(overrideTo ?? po.vendor?.email);

  const deliverySite = po.site?.name || 'Central Store';
  const deliveryAddr = [po.site?.address, po.site?.city, po.site?.state].filter(Boolean).join(', ');
  const freight = po.deliveryTerms || po.delivery_terms || 'Ex Works';
  const paymentTerms = po.paymentTerms || po.payment_terms || '-';
  const itemValue = toNum(po.itemValue ?? po.item_value);
  const discount = toNum(po.discount);
  const taxable = Math.max(0, itemValue - discount);
  const taxValue = toNum(po.taxValue ?? po.tax_value);
  const poTotal = toNum(po.poTotal ?? po.po_total ?? taxable + taxValue);
  const items = po.items || [];

  const lineRowsText = items.map((line, idx) => {
    const qty = toNum(line.orderedQuantity);
    const price = toNum(line.unitPrice);
    const discPct = toNum(line.discountPercent);
    const gross = qty * price;
    const net = gross - (gross * discPct) / 100;
    const unit = line.unit || 'Pcs';
    return `${idx + 1}. ${line.itemName || ''} [${line.itemCode || ''}] — Qty: ${qty} ${unit} @ ${formatInr(price)}/${unit}${discPct > 0 ? ` (Disc ${discPct}%)` : ''} = ${formatInr(net)}`;
  });

  const subject = `Purchase Order ${poNumber} - Devprabha Construction Pvt. Ltd.`;

  const text = [
    `Dear ${contactPerson},`,
    '',
    `Please find below the Purchase Order ${poNumber} issued by Devprabha Construction Pvt. Ltd.`,
    '',
    `Purchase Order No. : ${poNumber}`,
    `Purchase Order Date: ${issueDate}`,
    `Reference / Indent : ${refNo}`,
    `Expected Delivery  : ${expectedDelivery}`,
    `Ship To            : ${deliverySite}${deliveryAddr ? ` (${deliveryAddr})` : ''}`,
    '',
    'Order Line Items:',
    ...(lineRowsText.length > 0 ? lineRowsText : ['(No line items)']),
    '',
    `Taxable Value : ${formatInr(taxable)}`,
    `Total GST     : ${formatInr(taxValue)}`,
    `Grand Total   : ${formatInr(poTotal)}`,
    '',
    `Freight Terms : ${freight}`,
    `Payment Terms : ${paymentTerms}`,
    ...(po.notes ? [`Remarks       : ${po.notes}`] : []),
    '',
    'Kindly confirm receipt and dispatch schedule.',
    '',
    'Regards,',
    'Devprabha Construction Pvt. Ltd.',
  ].join('\n');

  const htmlRows = items
    .map((line, idx) => {
      const qty = toNum(line.orderedQuantity);
      const price = toNum(line.unitPrice);
      const discPct = toNum(line.discountPercent);
      const gross = qty * price;
      const net = gross - (gross * discPct) / 100;
      const unit = line.unit || 'Pcs';
      return `<tr>
        <td style="padding:6px;border:1px solid #cbd5e1;text-align:center;">${idx + 1}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;">${escapeHtml(String(line.itemName || ''))}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;font-family:monospace;">${escapeHtml(String(line.itemCode || ''))}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;text-align:right;">${qty} ${escapeHtml(unit)}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;text-align:right;">${formatInr(price)}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;text-align:center;">${discPct > 0 ? `${discPct}%` : '-'}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;text-align:right;font-weight:bold;">${formatInr(net)}</td>
      </tr>`;
    })
    .join('');

  const html = `
    <div style="font-family:Arial,sans-serif;font-size:13px;color:#0f172a;max-width:720px;">
      <h2 style="color:#9B1C1C;margin-bottom:4px;">DEVPRABHA CONSTRUCTION PVT. LTD.</h2>
      <p style="margin-top:0;color:#475569;font-size:12px;">Purchase Order: <strong>${escapeHtml(poNumber)}</strong> · Date: ${escapeHtml(issueDate)}</p>
      <p>Dear ${escapeHtml(contactPerson)},</p>
      <p>Please find the details of Purchase Order <strong>${escapeHtml(poNumber)}</strong> below:</p>
      <p style="font-size:12px;color:#334155;">
        <strong>Ship To:</strong> ${escapeHtml(deliverySite)}${deliveryAddr ? ` (${escapeHtml(deliveryAddr)})` : ''}<br/>
        <strong>Expected Delivery:</strong> ${escapeHtml(expectedDelivery)} · <strong>Freight:</strong> ${escapeHtml(freight)} · <strong>Payment Terms:</strong> ${escapeHtml(paymentTerms)}
      </p>
      <table style="width:100%;border-collapse:collapse;font-size:12px;margin:12px 0;">
        <thead>
          <tr style="background:#f8fafc;">
            <th style="padding:6px;border:1px solid #cbd5e1;">#</th>
            <th style="padding:6px;border:1px solid #cbd5e1;text-align:left;">Description</th>
            <th style="padding:6px;border:1px solid #cbd5e1;">Code</th>
            <th style="padding:6px;border:1px solid #cbd5e1;text-align:right;">Qty</th>
            <th style="padding:6px;border:1px solid #cbd5e1;text-align:right;">Rate</th>
            <th style="padding:6px;border:1px solid #cbd5e1;">Disc</th>
            <th style="padding:6px;border:1px solid #cbd5e1;text-align:right;">Amount</th>
          </tr>
        </thead>
        <tbody>${htmlRows}</tbody>
      </table>
      <p style="text-align:right;font-size:13px;">
        Taxable: ${formatInr(taxable)} &nbsp;|&nbsp; Tax: ${formatInr(taxValue)} &nbsp;|&nbsp; <strong>Grand Total: ${formatInr(poTotal)}</strong>
      </p>
      <p style="font-size:12px;color:#475569;">Regards,<br/>Devprabha Construction Pvt. Ltd.</p>
    </div>
  `.trim();

  return {
    to: vendorEmail,
    vendor_name: vendorName,
    vendor_code: vendorCode,
    subject,
    text,
    html,
    mailto_url: buildMailtoUrl({ to: vendorEmail, subject, body: text }),
  };
}
