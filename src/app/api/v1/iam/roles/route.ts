import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { ensureRoleTemplates } from '@/lib/employee-provisioning-service';
import { ERP_MODULES, PERMISSION_CAPABILITIES } from '@/lib/iam-constants';

export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const roles = await ensureRoleTemplates(prisma);
    return NextResponse.json({
      data: roles.map((r: any) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        description: r.description,
        baselineGrants: (() => {
          try {
            return JSON.parse(r.baselineGrants);
          } catch {
            return {};
          }
        })(),
      })),
      modules: ERP_MODULES,
      capabilities: PERMISSION_CAPABILITIES,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}
