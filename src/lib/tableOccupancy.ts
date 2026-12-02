import { OrderStatus, Prisma, TableStatus } from "@prisma/client";

export const LIVE_TABLE_ORDER_STATUSES: OrderStatus[] = [
  OrderStatus.PENDING,
  OrderStatus.ACCEPTED,
  OrderStatus.PREPARING,
  OrderStatus.READY,
  OrderStatus.SERVED,
];

export interface OccupancyOrderInput {
  id: number;
  sessionId?: number | null;
  guestCount?: number | null;
  session?: { guestCount?: number | null } | null;
}

export interface TableOccupancyMetrics {
  capacity: number;
  occupiedSeats: number;
  availableSeats: number;
  isFull: boolean;
  isShared: boolean;
  isReserved: boolean;
  effectiveStatus: TableStatus;
  partySeatsByKey: Map<string, number>;
}

/**
 * Compute real-time seat occupancy and effective status for a dining table.
 * Orders belonging to the same session share one seated party so re-orders do not double-count seats.
 */
export function computeTableOccupancy(
  capacity: number | null | undefined,
  storedStatus: TableStatus | string | null | undefined,
  activeOrders: OccupancyOrderInput[]
): TableOccupancyMetrics {
  const cap = Math.max(1, capacity || 4);
  const partySeatsByKey = new Map<string, number>();

  for (const ord of activeOrders) {
    const key = ord.sessionId ? `session_${ord.sessionId}` : `order_${ord.id}`;
    const orderGuests = Math.max(1, ord.guestCount || 1);
    const sessionGuests = ord.session?.guestCount ? Math.max(1, ord.session.guestCount) : 0;
    const prev = partySeatsByKey.get(key) ?? 0;
    partySeatsByKey.set(key, Math.max(prev, orderGuests, sessionGuests));
  }

  const occupiedSeats = Array.from(partySeatsByKey.values()).reduce((sum, seats) => sum + seats, 0);
  const availableSeats = Math.max(0, cap - occupiedSeats);
  const isReserved = storedStatus === TableStatus.RESERVED && occupiedSeats === 0;
  const isFull = !isReserved && availableSeats === 0;
  const isShared = !isReserved && occupiedSeats > 0 && availableSeats > 0;
  const effectiveStatus: TableStatus = isReserved
    ? TableStatus.RESERVED
    : isFull
      ? TableStatus.OCCUPIED
      : TableStatus.AVAILABLE;

  return {
    capacity: cap,
    occupiedSeats,
    availableSeats,
    isFull,
    isShared,
    isReserved,
    effectiveStatus,
    partySeatsByKey,
  };
}

interface OccupancyDbClient {
  hotelTable: Prisma.TransactionClient["hotelTable"];
  order: Prisma.TransactionClient["order"];
}

/**
 * Recompute live occupancy for a table and synchronize its persisted TableStatus.
 */
export async function syncTableStatus(
  db: OccupancyDbClient,
  tableId: number
): Promise<TableOccupancyMetrics | null> {
  const table = await db.hotelTable.findUnique({
    where: { id: tableId },
    select: { id: true, capacity: true, status: true },
  });

  if (!table) return null;

  const activeOrders = await db.order.findMany({
    where: {
      tableId,
      status: { in: LIVE_TABLE_ORDER_STATUSES },
    },
    select: {
      id: true,
      sessionId: true,
      guestCount: true,
      session: { select: { guestCount: true } },
    },
  });

  const metrics = computeTableOccupancy(table.capacity, table.status, activeOrders);

  if (table.status !== metrics.effectiveStatus) {
    await db.hotelTable.update({
      where: { id: tableId },
      data: { status: metrics.effectiveStatus },
    });
  }

  return metrics;
}
