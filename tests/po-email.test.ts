import './helpers/alias';
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { db } from './helpers/prisma-mock';
import { buildPoEmailDraft, extractVendorEmail, isValidEmailAddress } from '../src/lib/po-email';
import { GET as getPoEmailDraft, POST as sendPoEmail } from '../src/app/api/v1/purchase-orders/[id]/send-email/route';

let origPo: any;

beforeEach(() => {
  const p: any = db.prisma;
  origPo = p.purchaseOrder;
});

afterEach(() => {
  const p: any = db.prisma;
  p.purchaseOrder = origPo;
  delete process.env.RESEND_API_KEY;
  delete process.env.EMAIL_WEBHOOK_URL;
});

test('extractVendorEmail and buildPoEmailDraft format PO details and mailto link from Vendor Master', () => {
  assert.equal(extractVendorEmail('sales@vendor.com, backup@vendor.com'), 'sales@vendor.com');
  assert.equal(isValidEmailAddress('sales@vendor.com'), true);
  assert.equal(isValidEmailAddress('not-an-email'), false);

  const draft = buildPoEmailDraft({
    id: 'po-1',
    poNumber: 'PO-2026-0006',
    issueDate: '2026-12-14',
    expectedDeliveryDate: '2026-12-20',
    paymentTerms: 'Net 30 Days',
    deliveryTerms: 'Door Delivery',
    itemValue: 1000,
    discount: 100,
    taxValue: 162,
    poTotal: 1062,
    vendor: {
      code: 'VND-0069',
      name: 'ABHIJIT MOTORS AND BODY PARTS',
      email: 'abhijit.motors@example.com',
      contactPerson: 'Abhijit',
    },
    site: { name: 'HQ', city: 'Dhanbad', state: 'Jharkhand' },
    items: [
      {
        itemCode: 'NOEM-0002',
        itemName: '1st & 2nd Axle 3rd Leaf',
        unit: 'Pcs',
        orderedQuantity: 10,
        unitPrice: 100,
        discountPercent: 10,
        gstRate: 18,
      },
    ],
  });

  assert.equal(draft.to, 'abhijit.motors@example.com');
  assert.match(draft.subject, /PO-2026-0006/);
  assert.match(draft.text, /Dear Abhijit,/);
  assert.match(draft.text, /NOEM-0002/);
  assert.match(draft.mailto_url, /^mailto:abhijit\.motors%40example\.com\?subject=/);
});

test('GET and POST /api/v1/purchase-orders/[id]/send-email fetch vendor email from Vendor Master', async () => {
  const poRecord = {
    id: 'po-1',
    poNumber: 'PO-2026-0006',
    vendorId: 'v-1',
    siteId: 's-1',
    isDeleted: false,
    issueDate: new Date('2026-12-14T00:00:00Z'),
    expectedDeliveryDate: null,
    linkedIndentNo: null,
    paymentTerms: 'Net 30 Days',
    deliveryTerms: 'Door Delivery',
    notes: null,
    itemValue: 100,
    discount: 10,
    taxValue: 16.2,
    poTotal: 106.2,
    vendor: {
      id: 'v-1',
      code: 'VND-0069',
      name: 'ABHIJIT MOTORS',
      email: 'vendor.master@example.com',
      contactPerson: 'Sales Desk',
    },
    site: { id: 's-1', name: 'HQ', address: null, city: 'Dhanbad', state: 'Jharkhand' },
    items: [
      {
        itemCode: 'NOEM-0002',
        itemName: 'Axle Leaf',
        unit: 'Pcs',
        orderedQuantity: 1,
        unitPrice: 100,
        discountPercent: 10,
        gstRate: 18,
      },
    ],
  };

  (db.prisma as any).purchaseOrder = {
    findUnique: async ({ where }: any) => (where.id === 'po-1' ? poRecord : null),
  };

  const getRes = await getPoEmailDraft(new NextRequest('http://localhost/api/v1/purchase-orders/po-1/send-email'), {
    params: { id: 'po-1' },
  });
  assert.equal(getRes.status, 200);
  const getJson = await getRes.json();
  assert.equal(getJson.data.vendor_master_email, 'vendor.master@example.com');
  assert.equal(getJson.data.to, 'vendor.master@example.com');

  const postRes = await sendPoEmail(
    new NextRequest('http://localhost/api/v1/purchase-orders/po-1/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-role': 'admin' },
      body: JSON.stringify({}),
    }),
    { params: { id: 'po-1' } }
  );
  assert.equal(postRes.status, 200);
  const postJson = await postRes.json();
  assert.equal(postJson.data.mode, 'MAILTO');
  assert.equal(postJson.data.to, 'vendor.master@example.com');
  assert.match(postJson.data.mailto_url, /^mailto:vendor\.master%40example\.com/);

  // Missing vendor email in Vendor Master returns 400
  poRecord.vendor.email = '';
  const missingRes = await sendPoEmail(
    new NextRequest('http://localhost/api/v1/purchase-orders/po-1/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-role': 'admin' },
      body: JSON.stringify({}),
    }),
    { params: { id: 'po-1' } }
  );
  assert.equal(missingRes.status, 400);
});
