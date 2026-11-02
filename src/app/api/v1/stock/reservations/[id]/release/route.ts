import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { releaseReservation } from '@/lib/reservation-service';
import { errorResponse } from '@/lib/route-helpers';
import { requireRole } from '@/lib/request-user';

/** POST /api/v1/stock/reservations/[id]/release — gives the unused reserved quantity back to available stock. */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager', 'Storekeeper']);
    if (denied) return denied;
    const released = await prisma.$transaction((tx) => releaseReservation(tx, params.id), {
      timeout: 15000,
      maxWait: 10000,
    });
    return NextResponse.json({
      success: true,
      data: { id: released.id, reservation_no: released.reservationNo, status: 'RELEASED' },
    });
  } catch (error: any) {
    return errorResponse(error, 'POST /api/v1/stock/reservations/[id]/release');
  }
}
