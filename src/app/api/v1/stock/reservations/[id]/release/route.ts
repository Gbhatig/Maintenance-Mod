import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { releaseReservation } from '@/lib/reservation-service';
import { errorResponse } from '@/lib/route-helpers';

/** POST /api/v1/stock/reservations/[id]/release — gives the unused reserved quantity back to available stock. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorize(request);
  if (denied) return denied;
  const { id } = await params;
  try {
    const released = await prisma.$transaction((tx) => releaseReservation(tx, id), {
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
