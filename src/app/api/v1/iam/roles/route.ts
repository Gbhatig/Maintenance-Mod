import { apiErrorResponse } from '@/lib/api-error';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { ensureRoleTemplates } from '@/lib/employee-provisioning-service';
import { ERP_MODULES, PERMISSION_CAPABILITIES } from '@/lib/iam-constants';

export async function GET() {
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
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';
