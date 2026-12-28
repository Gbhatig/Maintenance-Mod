import { NextRequest, NextResponse } from 'next/server';
import { authEnforced } from '@/lib/auth';
import { effectivePermissions, loadAccount } from '@/lib/access';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  if (!authEnforced()) return NextResponse.json({ data: null });
  const user = await loadAccount(request);
  if (!user) {
    return NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Please sign in again.' } }, { status: 401 });
  }
  return NextResponse.json({
    data: {
      name: user.employee?.name || user.username,
      username: user.username,
      email: user.employee?.email || '',
      empCode: user.employeeCode,
      department: user.department,
      role: user.roleTemplate.name,
      roleTemplateCode: user.roleTemplate.code,
      employeeUserId: user.id,
      mustChangePassword: user.mustResetPassword,
      permissionGrants: effectivePermissions(user),
    },
  });
}
