import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;

    const txn = await prisma.inventoryTransaction.findUnique({
      where: { id },
      include: { item: true },
    });

    if (!txn) {
      return NextResponse.json({ error: { message: 'Transaction not found' } }, { status: 404 });
    }

    if (txn.status === 'APPROVED') {
      return NextResponse.json({ error: { message: 'Transaction is already approved' } }, { status: 400 });
    }

    // 1. Pre-validation for OUTWARD transactions: verify available stock
    const stage = txn.item?.itemType === 'MANUFACTURED' ? 'FG' : 'RM';
    let existingOutwardStock: any = null;

    if (txn.direction === 'OUTWARD' && txn.itemId && txn.srcWarehouseId) {
      existingOutwardStock = await prisma.liveInventory.findUnique({
        where: {
          itemId_warehouseId_stage: {
            itemId: txn.itemId,
            warehouseId: txn.srcWarehouseId,
            stage,
          },
        },
      });

      const currentAvailable = existingOutwardStock?.currentStock || 0;
      if (!existingOutwardStock || currentAvailable < txn.qty) {
        return NextResponse.json(
          {
            error: {
              code: 'INSUFFICIENT_STOCK',
              message: `Cannot approve dispatch: Insufficient stock in source warehouse. (Available: ${currentAvailable} ${txn.item?.unit || 'units'}, Requested: ${txn.qty})`,
            },
          },
          { status: 400 }
        );
      }
    }

    // 2. Synchronize Live Inventory
    if (txn.itemId) {
      if (txn.direction === 'INWARD' && txn.destWarehouseId) {
        // Increment stock in destination warehouse
        await prisma.liveInventory.upsert({
          where: {
            itemId_warehouseId_stage: {
              itemId: txn.itemId,
              warehouseId: txn.destWarehouseId,
              stage,
            },
          },
          update: {
            currentStock: { increment: txn.qty },
            onHand: { increment: txn.qty },
          },
          create: {
            itemId: txn.itemId,
            warehouseId: txn.destWarehouseId,
            stage,
            currentStock: txn.qty,
            onHand: txn.qty,
            booked: 0,
            subconQty: 0,
            reorderLevel: 50,
            maxLevel: 1000,
          },
        });
      } else if (txn.direction === 'OUTWARD' && txn.srcWarehouseId && existingOutwardStock) {
        // Decrement stock in source warehouse safely
        await prisma.liveInventory.update({
          where: { id: existingOutwardStock.id },
          data: {
            currentStock: Math.max(0, existingOutwardStock.currentStock - txn.qty),
            onHand: Math.max(0, existingOutwardStock.onHand - txn.qty),
          },
        });
      }
    }

    // 3. Mark transaction as APPROVED
    const updatedTxn = await prisma.inventoryTransaction.update({
      where: { id },
      data: { status: 'APPROVED' },
    });

    // 4. If transaction was linked to a Purchase Order, ensure PO status is synchronized to RECEIVED
    if (txn.direction === 'INWARD' && txn.poId) {
      try {
        const po = await prisma.purchaseOrder.findUnique({
          where: { id: txn.poId },
          include: { items: true },
        });

        if (po && !po.isDeleted) {
          if (txn.itemId) {
            const matchLine = po.items.find(
              (i) => i.itemId === txn.itemId || i.id === txn.itemId
            );
            if (matchLine) {
              await prisma.purchaseOrderItem.update({
                where: { id: matchLine.id },
                data: {
                  receivedQuantity: Math.max(matchLine.receivedQuantity, matchLine.orderedQuantity),
                },
              });
            }
          }

          await prisma.purchaseOrder.update({
            where: { id: txn.poId },
            data: {
              status: 'RECEIVED',
              updatedBy: txn.inspectedBy || 'SAM',
            },
          });
        }
      } catch (poErr) {
        console.error(`Failed to update linked PO ${txn.poId} on transaction approval:`, poErr);
      }
    }

    return NextResponse.json({
      success: true,
      data: updatedTxn,
      message: `Transaction ${txn.grnNo} approved and Live Inventory stock updated successfully!`,
    });
  } catch (error: any) {
    console.error('Error approving transaction:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}
