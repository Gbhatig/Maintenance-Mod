import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { apiErrorResponse } from '@/lib/api-error';
import { getRequestUser, requireRole } from '@/lib/request-user';
import { recordAuditLog } from '@/lib/audit-log';
import {
  buildMailtoUrl,
  buildPoEmailDraft,
  extractVendorEmail,
  isValidEmailAddress,
} from '@/lib/po-email';

async function loadPoWithVendor(id: string) {
  const po = await prisma.purchaseOrder.findUnique({
    where: { id },
    include: {
      vendor: true,
      site: true,
      items: true,
    },
  });
  if (!po || po.isDeleted) return null;
  return po;
}

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const po = await loadPoWithVendor(params.id);
    if (!po) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Purchase Order not found' } },
        { status: 404 }
      );
    }

    const vendorMasterEmail = extractVendorEmail(po.vendor?.email);
    const draft = buildPoEmailDraft(po, vendorMasterEmail);

    return NextResponse.json({
      data: {
        po_id: po.id,
        po_number: po.poNumber,
        vendor_id: po.vendorId,
        vendor_name: draft.vendor_name,
        vendor_code: draft.vendor_code,
        vendor_master_email: vendorMasterEmail,
        to: draft.to,
        subject: draft.subject,
        text: draft.text,
        mailto_url: draft.mailto_url,
      },
    });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager', 'Storekeeper']);
    if (denied) return denied;

    const po = await loadPoWithVendor(params.id);
    if (!po) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Purchase Order not found' } },
        { status: 404 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const requestedTo = typeof body?.to === 'string' ? extractVendorEmail(body.to) : '';
    const vendorMasterEmail = extractVendorEmail(po.vendor?.email);
    const to = requestedTo || vendorMasterEmail;

    if (!isValidEmailAddress(to)) {
      return NextResponse.json(
        {
          error: {
            code: 'MISSING_VENDOR_EMAIL',
            message:
              'No valid email address found for this vendor in Vendor Master. Update the vendor email or enter a recipient email.',
          },
        },
        { status: 400 }
      );
    }

    const draft = buildPoEmailDraft(po, to);
    const subject = typeof body?.subject === 'string' && body.subject.trim() ? body.subject.trim() : draft.subject;
    const text = typeof body?.body === 'string' && body.body.trim() ? body.body : draft.text;
    const mailtoUrl = buildMailtoUrl({ to, subject, body: text });

    let mode: 'SENT' | 'MAILTO' = 'MAILTO';

    const resendApiKey = process.env.RESEND_API_KEY;
    const emailFrom = process.env.EMAIL_FROM || 'procurement@devprabha.local';
    const webhookUrl = process.env.EMAIL_WEBHOOK_URL;

    if (resendApiKey) {
      const resendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [to],
          subject,
          text,
          html: draft.html,
        }),
      });
      if (!resendRes.ok) {
        const errText = await resendRes.text().catch(() => '');
        return NextResponse.json(
          {
            error: {
              code: 'EMAIL_DELIVERY_FAILED',
              message: `Email provider error (${resendRes.status})${errText ? `: ${errText}` : ''}`,
            },
          },
          { status: 502 }
        );
      }
      mode = 'SENT';
    } else if (webhookUrl) {
      const hookRes = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to,
          subject,
          text,
          html: draft.html,
          po_id: po.id,
          po_number: po.poNumber,
          vendor_id: po.vendorId,
        }),
      });
      if (!hookRes.ok) {
        return NextResponse.json(
          { error: { code: 'EMAIL_DELIVERY_FAILED', message: `Email webhook returned ${hookRes.status}` } },
          { status: 502 }
        );
      }
      mode = 'SENT';
    }

    const actor = getRequestUser(request);
    if (actor?.id) {
      await recordAuditLog(prisma, {
        entityName: 'PURCHASE_ORDER',
        entityId: po.id,
        action: mode === 'SENT' ? 'PO_EMAIL_SENT' : 'PO_EMAIL_DRAFTED',
        actorId: actor.id,
        diff: {
          poNumber: po.poNumber,
          vendorId: po.vendorId,
          vendorName: draft.vendor_name,
          to,
          subject,
          mode,
          siteIds: po.siteId ? [po.siteId] : [],
        },
      });
    }

    return NextResponse.json({
      success: true,
      data: {
        mode,
        to,
        subject,
        text,
        mailto_url: mailtoUrl,
      },
      message:
        mode === 'SENT'
          ? `Purchase Order ${po.poNumber} emailed to ${to}`
          : `Email draft ready for ${to}`,
    });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

export const dynamic = 'force-dynamic';
