import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { OrderStatus, TableStatus } from "@prisma/client";
import os from "os";
import {
  computeTableOccupancy,
  LIVE_TABLE_ORDER_STATUSES,
  syncTableStatus,
} from "@/lib/tableOccupancy";

export const dynamic = "force-dynamic";

function getLocalIpAddress(): string {
  try {
    const nets = os.networkInterfaces();
    for (const name of Object.keys(nets)) {
      for (const net of nets[name] || []) {
        if (net.family === "IPv4" && !net.internal) {
          return net.address;
        }
      }
    }
  } catch {}
  return "127.0.0.1";
}

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const hotelSlug = searchParams.get("hotel") || "hotel-annapoorna";

    const hotel = await prisma.hotel.findUnique({
      where: { slug: hotelSlug },
      select: { id: true, slug: true, name: true, currency: true },
    });

    if (!hotel) {
      return NextResponse.json({ error: "Hotel not found" }, { status: 404 });
    }

    const tables = await prisma.hotelTable.findMany({
      where: { hotelId: hotel.id },
      include: {
        orders: {
          where: {
            status: { in: LIVE_TABLE_ORDER_STATUSES },
          },
          orderBy: { createdAt: "desc" },
          include: {
            items: true,
            session: { select: { guestCount: true } },
          },
        },
      },
      orderBy: { tableNumber: "asc" },
    });

    const staleStatusUpdates: Array<Promise<unknown>> = [];

    const enrichedTables = tables.map((tbl) => {
      const activeOrders = tbl.orders || [];
      const metrics = computeTableOccupancy(tbl.capacity, tbl.status, activeOrders);

      // Self-heal persisted TableStatus if an old order/bug left it out of sync
      if (tbl.status !== metrics.effectiveStatus) {
        staleStatusUpdates.push(
          prisma.hotelTable.update({
            where: { id: tbl.id },
            data: { status: metrics.effectiveStatus },
          })
        );
      }

      const primaryOrder = activeOrders[0] || null;

      return {
        id: tbl.id,
        tableNumber: tbl.tableNumber,
        capacity: metrics.capacity,
        occupiedSeats: metrics.occupiedSeats,
        availableSeats: metrics.availableSeats,
        isFull: metrics.isFull,
        isShared: metrics.isShared,
        isReserved: metrics.isReserved,
        activeOrdersCount: activeOrders.length,
        floor: tbl.floor || "Main Dining",
        qrCodeToken: tbl.qrCodeToken,
        status: metrics.effectiveStatus,
        activeOrder: primaryOrder
          ? {
              id: primaryOrder.id,
              orderNumber: primaryOrder.orderNumber,
              customerName: primaryOrder.customerName,
              customerPhone: primaryOrder.customerPhone,
              guestCount: primaryOrder.guestCount || 1,
              totalAmount: primaryOrder.totalAmount,
              status: primaryOrder.status,
              createdAt: primaryOrder.createdAt,
              itemsCount: primaryOrder.items.reduce((s, i) => s + i.quantity, 0),
            }
          : null,
        activeOrders: activeOrders.map((o) => ({
          id: o.id,
          orderNumber: o.orderNumber,
          customerName: o.customerName,
          customerPhone: o.customerPhone,
          guestCount: o.guestCount || 1,
          totalAmount: o.totalAmount,
          status: o.status,
          createdAt: o.createdAt,
          itemsCount: o.items.reduce((s, i) => s + i.quantity, 0),
          sessionId: o.sessionId,
          externalOrderId: o.externalOrderId,
        })),
      };
    });

    if (staleStatusUpdates.length > 0) {
      await Promise.allSettled(staleStatusUpdates);
    }

    const localIp = getLocalIpAddress();
    const port = process.env.PORT || "3000";
    const hostHeader = request.headers.get("host");
    const proto = request.headers.get("x-forwarded-proto") || "http";
    const networkBaseUrl = hostHeader && !hostHeader.includes("localhost") && !hostHeader.includes("127.0.0.1")
      ? `${proto}://${hostHeader}`
      : `http://${localIp}:${port}`;

    return NextResponse.json({
      tables: enrichedTables,
      hotel,
      serverIp: localIp,
      networkBaseUrl,
    });
  } catch (err: unknown) {
    console.error("Admin tables get error:", err);
    return NextResponse.json({ error: "Failed to load tables" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { tableId, action, status, capacity } = body;

    if (!tableId) {
      return NextResponse.json({ error: "tableId is required" }, { status: 400 });
    }

    const numTableId = Number(tableId);
    if (isNaN(numTableId)) {
      return NextResponse.json({ error: "Invalid tableId" }, { status: 400 });
    }

    if (capacity !== undefined || body.tableNumber !== undefined || body.floor !== undefined) {
      const result = await prisma.$transaction(async (tx) => {
        const existing = await tx.hotelTable.findUnique({
          where: { id: numTableId },
          include: {
            orders: {
              where: { status: { in: LIVE_TABLE_ORDER_STATUSES } },
              select: {
                id: true,
                sessionId: true,
                guestCount: true,
                session: { select: { guestCount: true } },
              },
            },
          },
        });

        if (!existing) {
          return { error: "Table not found", status: 404 as const };
        }

        const updateData: { capacity?: number; tableNumber?: string; floor?: string } = {};
        if (capacity !== undefined) {
          const nextCapacity = Math.max(1, parseInt(String(capacity), 10) || 1);
          const currentMetrics = computeTableOccupancy(
            existing.capacity,
            existing.status,
            existing.orders
          );
          if (nextCapacity < currentMetrics.occupiedSeats) {
            return {
              error: `Cannot reduce capacity to ${nextCapacity} while ${currentMetrics.occupiedSeats} seat(s) are occupied. Reset the table or complete active orders first.`,
              status: 400 as const,
            };
          }
          updateData.capacity = nextCapacity;
        }
        if (body.tableNumber) updateData.tableNumber = String(body.tableNumber).trim();
        if (body.floor !== undefined) updateData.floor = String(body.floor).trim();

        const updated = await tx.hotelTable.update({
          where: { id: numTableId },
          data: updateData,
        });

        const synced = await syncTableStatus(tx, numTableId);
        return {
          table: { ...updated, status: synced?.effectiveStatus ?? updated.status },
          status: 200 as const,
        };
      });

      if ("error" in result) {
        return NextResponse.json({ error: result.error }, { status: result.status });
      }
      return NextResponse.json({ table: result.table, success: true });
    }

    if (action === "RESET_TABLE") {
      const resetResult = await prisma.$transaction(async (tx) => {
        const table = await tx.hotelTable.findUnique({
          where: { id: numTableId },
          select: { id: true, hotelId: true, tableNumber: true },
        });

        if (!table) {
          return null;
        }

        const activeOrders = await tx.order.findMany({
          where: {
            tableId: numTableId,
            status: { in: LIVE_TABLE_ORDER_STATUSES },
          },
          include: { bill: true },
        });

        const clearedOrders: Array<{
          id: number;
          orderNumber: string;
          hotelId: number;
          status: OrderStatus;
        }> = [];

        for (const ord of activeOrders) {
          const isPaid = ord.bill?.paymentStatus === "PAID";
          const nextOrderStatus = isPaid ? OrderStatus.COMPLETED : OrderStatus.CANCELLED;

          await tx.order.update({
            where: { id: ord.id },
            data: {
              status: nextOrderStatus,
              statusHistory: {
                create: {
                  status: nextOrderStatus,
                  note: isPaid
                    ? "Completed via table reset by admin"
                    : "Cleared via table reset by admin",
                },
              },
            },
          });

          if (!isPaid) {
            await tx.orderItem.updateMany({
              where: { orderId: ord.id },
              data: { isCancelled: true },
            });
          }

          clearedOrders.push({
            id: ord.id,
            orderNumber: ord.orderNumber,
            hotelId: ord.hotelId,
            status: nextOrderStatus,
          });
        }

        // Close any active sessions tied to this table
        await tx.session.updateMany({
          where: { tableId: numTableId, isActive: true },
          data: { isActive: false, closedAt: new Date() },
        });

        const updated = await tx.hotelTable.update({
          where: { id: numTableId },
          data: { status: TableStatus.AVAILABLE },
        });

        return { table, updated, clearedOrders };
      });

      if (!resetResult) {
        return NextResponse.json({ error: "Table not found" }, { status: 404 });
      }

      if (resetResult.clearedOrders.length > 0) {
        const { notifyOrderStatusChange } = await import("@/lib/events");
        for (const ord of resetResult.clearedOrders) {
          notifyOrderStatusChange({
            orderId: ord.id,
            orderNumber: ord.orderNumber,
            hotelId: ord.hotelId,
            tableNumber: resetResult.table.tableNumber,
            status: ord.status,
            timestamp: new Date().toISOString(),
            note: `${resetResult.table.tableNumber} reset to Available by admin.`,
          });
        }
      }

      return NextResponse.json({
        table: resetResult.updated,
        clearedOrdersCount: resetResult.clearedOrders.length,
        success: true,
      });
    }

    if (status) {
      if (!Object.values(TableStatus).includes(status as TableStatus)) {
        return NextResponse.json({ error: "Invalid table status" }, { status: 400 });
      }
      const updated = await prisma.$transaction(async (tx) => {
        await tx.hotelTable.update({
          where: { id: numTableId },
          data: { status: status as TableStatus },
        });
        const synced = await syncTableStatus(tx, numTableId);
        return { id: numTableId, status: synced?.effectiveStatus ?? status };
      });
      return NextResponse.json({ table: updated, success: true });
    }

    return NextResponse.json({ error: "No valid action provided" }, { status: 400 });
  } catch (err: unknown) {
    console.error("Admin table patch error:", err);
    return NextResponse.json({ error: "Failed to update table" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { hotelSlug = "hotel-annapoorna", tableNumber, capacity = 4, floor = "Main Dining" } = body;

    const hotel = await prisma.hotel.findUnique({ where: { slug: hotelSlug } });
    if (!hotel) {
      return NextResponse.json({ error: "Hotel not found" }, { status: 404 });
    }

    const cleanNum = tableNumber.replace(/\D/g, "") || "01";
    const qrCodeToken = `tbl_${hotel.slug.replace(/-/g, "_")}_${cleanNum.padStart(2, "0")}`;

    const newTable = await prisma.hotelTable.create({
      data: {
        hotelId: hotel.id,
        tableNumber: tableNumber.startsWith("Table") ? tableNumber : `Table ${tableNumber}`,
        capacity: Number(capacity),
        floor,
        qrCodeToken,
      },
    });

    return NextResponse.json({ table: newTable, success: true });
  } catch (err: unknown) {
    console.error("Admin table post error:", err);
    return NextResponse.json({ error: "Failed to create table" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const tableId = searchParams.get("id");

    if (!tableId) {
      return NextResponse.json({ error: "Table ID is required" }, { status: 400 });
    }

    const numId = Number(tableId);

    // Check if table has active orders
    const activeOrders = await prisma.order.count({
      where: {
        tableId: numId,
        status: { in: ["PENDING", "ACCEPTED", "PREPARING", "READY", "SERVED"] },
      },
    });

    if (activeOrders > 0) {
      return NextResponse.json(
        { error: "Cannot delete table with active orders. Complete or cancel orders first." },
        { status: 400 }
      );
    }

    // Delete associated non-active orders or disassociate them before deleting table if needed,
    // or simply delete table (if relations allow cascade, or delete orders first)
    await prisma.order.deleteMany({
      where: { tableId: numId },
    });

    await prisma.hotelTable.delete({
      where: { id: numId },
    });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error("Admin table delete error:", err);
    return NextResponse.json({ error: "Failed to delete table" }, { status: 500 });
  }
}
