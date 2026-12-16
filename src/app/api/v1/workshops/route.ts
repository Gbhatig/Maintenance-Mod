import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/request-user';
import fs from 'fs/promises';
import path from 'path';

const WORKSHOPS_FILE = path.join(process.cwd(), 'data', 'workshops.json');

const INITIAL_WORKSHOPS = [
  {
    id: 'ws-001',
    name: 'Main Mechanical & Fabrication Workshop',
    code: 'WS-MECH-01',
    site_id: '42e80d8c-9e05-48fb-84f9-50f60e426bb9',
    site_name: 'Dev Prabha Construction pvt ltd',
    warehouse_id: '',
    warehouse_name: 'DevDhanbad',
    description: 'Central heavy fabrication and maintenance workshop',
    created_at: new Date().toISOString(),
  },
  {
    id: 'ws-002',
    name: 'Electrical & Automation Workshop',
    code: 'WS-ELEC-02',
    site_id: '42e80d8c-9e05-48fb-84f9-50f60e426bb9',
    site_name: 'Dev Prabha Construction pvt ltd',
    warehouse_id: '',
    warehouse_name: 'DevDhanbad',
    description: 'Electrical repair, motor winding & PLC panels workshop',
    created_at: new Date().toISOString(),
  },
  {
    id: 'ws-003',
    name: 'Automotive & Heavy Equipment Workshop',
    code: 'WS-HE-03',
    site_id: '42e80d8c-9e05-48fb-84f9-50f60e426bb9',
    site_name: 'Dev Prabha Construction pvt ltd',
    warehouse_id: '',
    warehouse_name: 'DevDhanbad',
    description: 'Dumpers, excavators and diesel engine overhaul shop',
    created_at: new Date().toISOString(),
  },
  {
    id: 'ws-004',
    name: 'Structural Steel & Fitting Workshop',
    code: 'WS-STRUCT-04',
    site_id: '',
    site_name: 'Precitech',
    warehouse_id: '',
    warehouse_name: 'Precitech Warehouse',
    description: 'Cutting, welding and fitting structural beams',
    created_at: new Date().toISOString(),
  },
];

async function getWorkshops() {
  try {
    const content = await fs.readFile(WORKSHOPS_FILE, 'utf-8');
    const data = JSON.parse(content);
    if (Array.isArray(data)) return data;
  } catch (err) {
    // If file doesn't exist, create it with initial workshops
    try {
      await fs.mkdir(path.dirname(WORKSHOPS_FILE), { recursive: true });
      await fs.writeFile(WORKSHOPS_FILE, JSON.stringify(INITIAL_WORKSHOPS, null, 2), 'utf-8');
      return INITIAL_WORKSHOPS;
    } catch (writeErr) {
      console.error('Error writing initial workshops file:', writeErr);
      return INITIAL_WORKSHOPS;
    }
  }
  return INITIAL_WORKSHOPS;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get('site_id');
    const warehouseId = searchParams.get('warehouse_id');
    const q = searchParams.get('q');

    let workshops = await getWorkshops();

    if (siteId && siteId !== 'ALL') {
      workshops = workshops.filter((w: any) => !w.site_id || w.site_id === siteId);
    }
    if (warehouseId && warehouseId !== 'ALL') {
      workshops = workshops.filter((w: any) => !w.warehouse_id || w.warehouse_id === warehouseId);
    }
    if (q && q.trim()) {
      const qLower = q.toLowerCase().trim();
      workshops = workshops.filter(
        (w: any) =>
          w.name.toLowerCase().includes(qLower) ||
          (w.code && w.code.toLowerCase().includes(qLower)) ||
          (w.site_name && w.site_name.toLowerCase().includes(qLower)) ||
          (w.warehouse_name && w.warehouse_name.toLowerCase().includes(qLower))
      );
    }

    return NextResponse.json({ data: workshops, count: workshops.length });
  } catch (error: any) {
    console.error('Error in GET /api/v1/workshops:', error);
    return NextResponse.json(
      { error: { message: error.message || 'Failed to fetch workshops' } },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager']);
    if (denied) return denied;
    const body = await request.json();
    const { name, code, site_id, site_name, warehouse_id, warehouse_name, description } = body;

    if (!name || !name.trim()) {
      return NextResponse.json(
        { error: { message: 'Workshop name is required' } },
        { status: 400 }
      );
    }

    const workshops = await getWorkshops();

    const newWorkshop = {
      id: `ws-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      name: name.trim(),
      code: code ? code.trim() : `WS-${(workshops.length + 1).toString().padStart(3, '0')}`,
      site_id: site_id || null,
      site_name: site_name || null,
      warehouse_id: warehouse_id || null,
      warehouse_name: warehouse_name || null,
      description: description ? description.trim() : null,
      created_at: new Date().toISOString(),
    };

    workshops.unshift(newWorkshop);

    await fs.mkdir(path.dirname(WORKSHOPS_FILE), { recursive: true });
    await fs.writeFile(WORKSHOPS_FILE, JSON.stringify(workshops, null, 2), 'utf-8');

    return NextResponse.json({
      data: newWorkshop,
      message: 'Workshop created successfully',
      success: true,
    });
  } catch (error: any) {
    console.error('Error in POST /api/v1/workshops:', error);
    return NextResponse.json(
      { error: { message: error.message || 'Failed to create workshop' } },
      { status: 500 }
    );
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';
