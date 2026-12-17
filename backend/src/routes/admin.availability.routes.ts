import { Router } from "express";
import { requireAdminAuth } from "../middleware/auth.js";
import { Booking } from "../models/Booking.js";
import { RoomType } from "../models/RoomType.js";
import {
  calculateAvailabilityForRooms,
  computeStayAvailability,
} from "../services/availability.service.js";
import { getTariffsForRoomsMap } from "../services/tariff.service.js";
import {
  addDays,
  calculateNights,
  getHotelTodayIso,
  validateStayDates,
} from "../utils/dates.js";
import { asyncHandler } from "../utils/errors.js";
import { serializeAdminRoom } from "../utils/serializers.js";

const router = Router();

router.use(requireAdminAuth);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    res.setHeader("Cache-Control", "no-store, private");
    const today = getHotelTodayIso();
    const checkIn = String(req.query.checkIn || today).trim();
    const checkOut = String(req.query.checkOut || addDays(checkIn, 2)).trim();

    validateStayDates(checkIn, checkOut);
    const nights = calculateNights(checkIn, checkOut);

    const rooms = await RoomType.find({}).sort({ sortOrder: 1, createdAt: 1 });
    const [summaries, tariffsMap] = await Promise.all([
      calculateAvailabilityForRooms(rooms, checkIn, checkOut),
      getTariffsForRoomsMap(
        rooms.map((r) => r._id),
        { activeOnly: true, checkIn, checkOut }
      ),
    ]);

    // 7-day matrix starting from checkIn
    const matrixStart = checkIn;
    const matrixEnd = addDays(matrixStart, 7);
    const matrixDays = Array.from({ length: 7 }, (_, i) =>
      addDays(matrixStart, i)
    );
    const matrixBookings = await Booking.find({
      roomTypeId: { $in: rooms.map((r) => r._id) },
      status: "confirmed",
      checkIn: { $lt: matrixEnd },
      checkOut: { $gt: matrixStart },
    }).select("_id roomTypeId checkIn checkOut quantity status");

    const sevenDayGrid = rooms.map((room) => {
      const stay = computeStayAvailability(
        room,
        matrixStart,
        matrixEnd,
        matrixBookings
      );
      return {
        roomTypeId: room._id.toString(),
        name: room.name,
        isPublished: room.isPublished,
        totalRooms: room.inventoryCount,
        nights: stay.nightBreakdown,
      };
    });

    res.json({
      today,
      checkIn,
      checkOut,
      nights,
      rooms: summaries.map((s) => ({
        room: serializeAdminRoom(
          s.roomType,
          undefined,
          tariffsMap.get(s.roomType._id.toString()) || [],
          nights
        ),
        totalRooms: s.totalRooms,
        maxBooked: s.maxBooked,
        available: s.available,
        status: s.status,
        limitingNight: s.limitingNight,
        nightBreakdown: s.nightBreakdown,
      })),
      matrixDays,
      sevenDayGrid,
    });
  })
);

export default router;
