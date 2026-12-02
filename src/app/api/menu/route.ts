import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { computeTableOccupancy, LIVE_TABLE_ORDER_STATUSES, OccupancyOrderInput } from "@/lib/tableOccupancy";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const hotelSlug = searchParams.get("hotel") || "hotel-annapoorna";
    const tableToken = searchParams.get("table");

    // Fetch hotel
    const hotel = await prisma.hotel.findUnique({
      where: { slug: hotelSlug },
      include: {
        tables: true,
      },
    });

    if (!hotel) {
      return NextResponse.json(
        { error: "Restaurant not found or unavailable." },
        { status: 404 }
      );
    }

    // Identify table
    let table = null;
    if (tableToken) {
      table = await prisma.hotelTable.findFirst({
        where: {
          hotelId: hotel.id,
          qrCodeToken: tableToken,
        },
      });
    }

    // Fallback if no table token provided or test mode: pick Table 08 or first table
    if (!table) {
      table =
        (await prisma.hotelTable.findFirst({
          where: { hotelId: hotel.id, tableNumber: "Table 08" },
        })) ||
        (await prisma.hotelTable.findFirst({
          where: { hotelId: hotel.id },
        }));
    }

    // Fetch categories with active products
    const categories = await prisma.category.findMany({
      where: {
        hotelId: hotel.id,
        isActive: true,
      },
      orderBy: {
        sortOrder: "asc",
      },
      include: {
        products: {
          where: {
            isAvailable: true,
          },
          orderBy: [{ isPopular: "desc" }, { rating: "desc" }],
        },
      },
    });

    // Also fetch all popular products for the "Popular" section
    const popularProducts = await prisma.product.findMany({
      where: {
        hotelId: hotel.id,
        isPopular: true,
        isAvailable: true,
      },
      take: 8,
    });

    // Fetch active announcements for homepage slideshow
    const announcements = await prisma.announcement.findMany({
      where: {
        hotelId: hotel.id,
        isActive: true,
      },
      orderBy: [
        { sortOrder: "asc" },
        { createdAt: "desc" },
      ],
    });

    // Query active orders to compute seat occupancy per table
    const activeOrders = await prisma.order.findMany({
      where: {
        hotelId: hotel.id,
        tableId: { not: null },
        status: { in: LIVE_TABLE_ORDER_STATUSES },
      },
      select: {
        id: true,
        tableId: true,
        sessionId: true,
        guestCount: true,
        session: { select: { guestCount: true } },
      },
    });

    const tableOrdersMap = new Map<number, OccupancyOrderInput[]>();
    for (const ord of activeOrders) {
      if (!ord.tableId) continue;
      const list = tableOrdersMap.get(ord.tableId) || [];
      list.push(ord);
      tableOrdersMap.set(ord.tableId, list);
    }

    const currentTableMetrics = table
      ? computeTableOccupancy(table.capacity, table.status, tableOrdersMap.get(table.id) || [])
      : null;

    return NextResponse.json({
      hotel: {
        id: hotel.id,
        name: hotel.name,
        slug: hotel.slug,
        tagline: hotel.tagline,
        description: hotel.description,
        address: hotel.address,
        phone: hotel.phone,
        logoUrl: hotel.logoUrl,
        coverImage: hotel.coverImage,
        currency: hotel.currency,
        taxRate: hotel.taxRate,
        primaryColor: hotel.primaryColor,
        accentColor: hotel.accentColor,
      },
      table: table && currentTableMetrics
        ? {
            id: table.id,
            hotelId: table.hotelId,
            tableNumber: table.tableNumber,
            qrCodeToken: table.qrCodeToken,
            capacity: currentTableMetrics.capacity,
            floor: table.floor,
            status: currentTableMetrics.effectiveStatus,
            occupiedSeats: currentTableMetrics.occupiedSeats,
            availableSeats: currentTableMetrics.availableSeats,
            activeOrdersCount: (tableOrdersMap.get(table.id) || []).length,
          }
        : null,
      availableTables: hotel.tables.map((t) => {
        const ordersForTable = tableOrdersMap.get(t.id) || [];
        const metrics = computeTableOccupancy(t.capacity, t.status, ordersForTable);
        return {
          id: t.id,
          tableNumber: t.tableNumber,
          qrCodeToken: t.qrCodeToken,
          capacity: metrics.capacity,
          occupiedSeats: metrics.occupiedSeats,
          availableSeats: metrics.availableSeats,
          activeOrdersCount: ordersForTable.length,
          status: metrics.effectiveStatus,
        };
      }),
      categories,
      popularProducts,
      announcements,
    });
  } catch (error) {
    console.error("API /api/menu error:", error);
    return NextResponse.json(
      { error: "Failed to load restaurant menu." },
      { status: 500 }
    );
  }
}
