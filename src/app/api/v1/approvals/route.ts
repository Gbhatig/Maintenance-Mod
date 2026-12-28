import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

/** GET /api/v1/approvals?doc_type=...&doc_id=... */
export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const docType = searchParams.get('doc_type');
    const docId = searchParams.get('doc_id');

    const [rules, history] = await Promise.all([
      prisma.approvalRule.findMany({
        where: { isDeleted: false, ...(docType ? { docType } : {}) },
        orderBy: [{ docType: 'asc' }, { minAmount: 'asc' }],
      }),
      prisma.approvalHistory.findMany({
        where: { ...(docType ? { docType } : {}), ...(docId ? { docId } : {}) },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ]);

    return NextResponse.json({ data: { rules, history } });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

/** POST /api/v1/approvals — create an ApprovalRule */
export async function POST(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const {
      doc_type,
      site_id,
      min_amount = 0,
      max_amount,
      first_approver_role,
      final_approver_role,
      allow_self_approval = false,
    } = body || {};

    if (!doc_type || !first_approver_role || !final_approver_role) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'doc_type, first_approver_role, and final_approver_role are required' } },
        { status: 400 }
      );
    }

    const rule = await prisma.approvalRule.create({
      data: {
        docType: doc_type,
        siteId: site_id || null,
        minAmount: Number(min_amount || 0),
        maxAmount: max_amount !== undefined && max_amount !== null ? Number(max_amount) : null,
        firstApproverRole: first_approver_role,
        finalApproverRole: final_approver_role,
        allowSelfApproval: Boolean(allow_self_approval),
      },
    });

    return NextResponse.json({ success: true, data: rule }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}
