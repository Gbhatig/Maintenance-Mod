import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { apiErrorResponse } from '@/lib/api-error';
import { actorName, requireRole } from '@/lib/request-user';
import { findCallerSite, getCallerSites } from '@/lib/caller-sites';
import { resolveSiteType } from '@/lib/site-helpers';

const ALLOWED_STATUSES = ['ACTIVE', 'INACTIVE', 'MAINTENANCE', 'DECOMMISSIONED'] as const;

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const vehicle = await prisma.vehicle.findUnique({
      where: { id: params.id },
      include: {
        site: { select: { id: true, name: true, code: true } },
        _count: {
          select: {
            installations: { where: { status: 'IN_SERVICE' } },
            hourLogs: true,
            statusLogs: true,
          },
        },
        statusLogs: {
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
      },
    });

    if (!vehicle || vehicle.isDeleted) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Vehicle not found' } },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, data: vehicle });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const denied = requireRole(request, ['Admin', 'Manager', 'Supervisor', 'Maintenance']);
  if (denied) return denied;

  try {
    const { id } = params;
    const body = await request.json();

    const existing = await prisma.vehicle.findUnique({
      where: { id },
      include: { site: { select: { id: true, name: true, code: true } } },
    });

    if (!existing || existing.isDeleted) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Vehicle not found' } },
        { status: 404 }
      );
    }

    const updateData: any = {};

    if (body.vehicle_number !== undefined) {
      const trimmedNumber =
        typeof body.vehicle_number === 'string' ? body.vehicle_number.trim() : '';
      if (!trimmedNumber) {
        return NextResponse.json(
          { error: { code: 'BAD_REQUEST', message: 'Vehicle number is required' } },
          { status: 400 }
        );
      }
      updateData.vehicleNumber = trimmedNumber.toUpperCase();
    }

    if (body.name !== undefined) {
      updateData.name = typeof body.name === 'string' ? body.name.trim() || null : null;
    }

    if (body.model !== undefined) {
      updateData.model = typeof body.model === 'string' ? body.model.trim() || null : null;
    }

    if (body.type !== undefined) {
      updateData.type = String(body.type || 'HEAVY_EQUIPMENT').trim() || 'HEAVY_EQUIPMENT';
    }

    if (body.meter_unit !== undefined) {
      updateData.meterUnit = body.meter_unit === 'KM' ? 'KM' : 'HOURS';
    }

    if (body.site_id !== undefined) {
      updateData.siteId = body.site_id && body.site_id !== 'ALL' ? String(body.site_id) : null;
    }

    if (body.current_meter_reading !== undefined) {
      if (
        body.current_meter_reading === null ||
        body.current_meter_reading === ''
      ) {
        return NextResponse.json(
          { error: { code: 'BAD_REQUEST', message: 'Meter reading is required' } },
          { status: 400 }
        );
      }
      const parsedMeter = Number(body.current_meter_reading);
      if (!Number.isFinite(parsedMeter) || parsedMeter < 0) {
        return NextResponse.json(
          { error: { code: 'BAD_REQUEST', message: 'Meter reading must be a valid non-negative number' } },
          { status: 400 }
        );
      }
      updateData.currentMeterReading = parsedMeter;
    }

    let statusChanged = false;
    let nextStatus = existing.status;

    if (body.status !== undefined) {
      const normalizedStatus = String(body.status).trim().toUpperCase();
      if (!ALLOWED_STATUSES.includes(normalizedStatus as any)) {
        return NextResponse.json(
          {
            error: {
              code: 'BAD_REQUEST',
              message: `Invalid vehicle status "${body.status}". Allowed: ${ALLOWED_STATUSES.join(', ')}`,
            },
          },
          { status: 400 }
        );
      }

      if (normalizedStatus !== existing.status) {
        // Only HQ has authority to change vehicle Active / Non-Active status.
        const caller = await getCallerSites(request, prisma);
        if (caller.kind === 'user') {
          const hqSite = findCallerSite(caller.sites, ['HQ']);
          if (!hqSite) {
            return NextResponse.json(
              {
                error: {
                  code: 'FORBIDDEN',
                  message: 'Only Headquarters (HQ) can make a vehicle Active or Non-Active.',
                },
              },
              { status: 403 }
            );
          }
        } else if (caller.kind === 'unknown') {
          const clientSiteId = body.caller_site_id || body.active_site_id;
          if (clientSiteId && clientSiteId !== 'ALL') {
            const callerSite = await prisma.site.findUnique({
              where: { id: String(clientSiteId) },
              select: { id: true, isGlobal: true, siteType: true, name: true },
            });
            if (callerSite && resolveSiteType(callerSite) !== 'HQ') {
              return NextResponse.json(
                {
                  error: {
                    code: 'FORBIDDEN',
                    message: `Only Headquarters (HQ) can make a vehicle Active or Non-Active (${callerSite.name} cannot change vehicle status).`,
                  },
                },
                { status: 403 }
              );
            }
          }
        }

        statusChanged = true;
        nextStatus = normalizedStatus;
        updateData.status = normalizedStatus;
      }
    }

    const actor = actorName(request, body.changed_by);
    const reasonText =
      typeof body.status_reason === 'string' && body.status_reason.trim()
        ? body.status_reason.trim()
        : statusChanged
        ? nextStatus === 'ACTIVE'
          ? 'Marked Active by HQ'
          : 'Marked Non-Active by HQ'
        : null;

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.vehicle.update({
        where: { id },
        data: updateData,
        include: {
          site: { select: { id: true, name: true, code: true } },
          _count: {
            select: {
              installations: { where: { status: 'IN_SERVICE' } },
              hourLogs: true,
              statusLogs: true,
            },
          },
        },
      });

      if (statusChanged && (tx as any).vehicleStatusLog?.create) {
        await (tx as any).vehicleStatusLog.create({
          data: {
            vehicleId: existing.id,
            previousStatus: existing.status,
            newStatus: nextStatus,
            reason: reasonText,
            changedBy: actor,
            siteId: saved.siteId || existing.siteId || null,
          },
        });
      }

      return saved;
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error: any) {
    if (error.code === 'P2002') {
      return NextResponse.json(
        { error: { code: 'CONFLICT', message: 'Vehicle number already exists' } },
        { status: 409 }
      );
    }
    return apiErrorResponse(error);
  }
}

export const dynamic = 'force-dynamic';
