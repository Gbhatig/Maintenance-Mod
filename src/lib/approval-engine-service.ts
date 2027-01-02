export class ApprovalError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = 'ApprovalError';
    this.code = code;
    this.status = status;
  }
}

export interface EvaluateApprovalInput {
  docType: string;
  docId: string;
  docNo?: string | null;
  siteId?: string | null;
  amount?: number;
  requester: string;
  approver: string;
  approverRole?: string | null;
  step?: 'FIRST' | 'FINAL';
  action: 'APPROVED' | 'REJECTED' | 'OVERRIDDEN';
  remarks?: string | null;
}

/**
 * Evaluate configured ApprovalRule for the document, enforce separation of duties
 * (no self-approval unless rule explicitly allows it), and record an immutable
 * ApprovalHistory entry.
 */
export async function processApproval(tx: any, input: EvaluateApprovalInput) {
  const amount = Number(input.amount ?? 0);
  const rules = await tx.approvalRule.findMany({
    where: {
      docType: input.docType,
      isActive: true,
      isDeleted: false,
    },
    orderBy: { minAmount: 'desc' },
  });

  const matchingRule =
    rules.find(
      (r: any) =>
        (!r.siteId || r.siteId === input.siteId) &&
        amount >= Number(r.minAmount || 0) &&
        (r.maxAmount === null || r.maxAmount === undefined || amount <= Number(r.maxAmount))
    ) ?? null;

  const allowSelfApproval = matchingRule ? Boolean(matchingRule.allowSelfApproval) : false;

  if (
    input.action !== 'REJECTED' &&
    !allowSelfApproval &&
    input.requester &&
    input.approver &&
    input.requester.trim().toLowerCase() === input.approver.trim().toLowerCase()
  ) {
    throw new ApprovalError(
      'SELF_APPROVAL_BLOCKED',
      `Separation of duties violation: ${input.approver} cannot approve their own ${input.docType}`,
      403
    );
  }

  if (matchingRule && input.approverRole && input.action !== 'REJECTED') {
    const requiredRole =
      input.step === 'FIRST' ? matchingRule.firstApproverRole : matchingRule.finalApproverRole;
    if (
      requiredRole &&
      requiredRole !== 'ANY' &&
      input.approverRole.trim().toLowerCase() !== requiredRole.trim().toLowerCase() &&
      input.approverRole.trim().toLowerCase() !== 'admin' &&
      input.approverRole.trim().toLowerCase() !== 'plant_admin' &&
      input.approverRole.trim().toLowerCase() !== 'super_admin' &&
      input.approverRole.trim().toLowerCase() !== 'system administrator'
    ) {
      throw new ApprovalError(
        'ROLE_NOT_AUTHORIZED',
        `Role '${input.approverRole}' is not authorized for ${input.step || 'FINAL'} approval (requires '${requiredRole}')`,
        403
      );
    }
  }

  const history = await tx.approvalHistory.create({
    data: {
      docType: input.docType,
      docId: input.docId,
      docNo: input.docNo ?? null,
      step: input.step ?? 'FINAL',
      action: input.action,
      actor: input.approver,
      actorRole: input.approverRole ?? null,
      remarks: input.remarks ?? null,
    },
  });

  return { rule: matchingRule, history };
}
