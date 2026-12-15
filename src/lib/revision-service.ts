export interface RecordRevisionInput {
  docType: string;
  docId: string;
  snapshot: unknown;
  changedBy: string;
  reason?: string | null;
}

/**
 * Append an immutable revision snapshot for an approved or amended document.
 */
export async function recordDocumentRevision(client: any, input: RecordRevisionInput) {
  const existing = await client.documentRevision.findMany({
    where: { docType: input.docType, docId: input.docId },
    orderBy: { revisionNo: 'desc' },
    take: 1,
    select: { revisionNo: true },
  });

  const nextRev = (existing[0]?.revisionNo ?? 0) + 1;

  return client.documentRevision.create({
    data: {
      docType: input.docType,
      docId: input.docId,
      revisionNo: nextRev,
      snapshotJson: JSON.stringify(input.snapshot),
      changedBy: input.changedBy,
      reason: input.reason ?? null,
    },
  });
}

export async function listDocumentRevisions(client: any, docType: string, docId: string) {
  return client.documentRevision.findMany({
    where: { docType, docId },
    orderBy: { revisionNo: 'desc' },
  });
}
