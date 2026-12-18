import http from "node:http";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { connectDatabase } from "./config/db.js";
import { env } from "./config/env.js";
import { attachSocketServer } from "./realtime/socket.js";
import adminAmenitiesRoutes from "./routes/admin.amenities.routes.js";
import adminAttractionsRoutes from "./routes/admin.attractions.routes.js";
import adminAuthRoutes from "./routes/admin.auth.routes.js";
import adminAvailabilityRoutes from "./routes/admin.availability.routes.js";
import adminBookingsRoutes from "./routes/admin.bookings.routes.js";
import adminDashboardRoutes from "./routes/admin.dashboard.routes.js";
import adminEnquiriesRoutes from "./routes/admin.enquiries.routes.js";
import adminGoogleReviewsRoutes from "./routes/admin.google-reviews.routes.js";
import adminMediaRoutes from "./routes/admin.media.routes.js";
import adminRoomsRoutes from "./routes/admin.rooms.routes.js";
import adminSettingsRoutes from "./routes/admin.settings.routes.js";
import publicRoutes from "./routes/public.routes.js";
import { errorMiddleware } from "./utils/errors.js";

export function createApp() {
  const app = express();

  if (env.trustProxy) {
    app.set("trust proxy", 1);
  }

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: "1mb" }));

  const adminCors = cors({
    origin: (origin, callback) => {
      if (!origin) {
        // Server-to-server or curl without browser origin; mutating routes still check origin
        callback(null, true);
        return;
      }
      const normalized = origin.replace(/\/+$/, "");
      if (env.allowedAdminOrigins.includes(normalized)) {
        callback(null, true);
      } else {
        callback(new Error("Origin not allowed for admin API"));
      }
    },
    credentials: true,
    allowedHeaders: ["Content-Type", "Accept", "X-CSRF-Token"],
  });

  const publicCors = cors({
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      const normalized = origin.replace(/\/+$/, "");
      if (
        env.allowedPublicOrigins.includes(normalized) ||
        env.allowedAdminOrigins.includes(normalized)
      ) {
        callback(null, true);
      } else {
        callback(new Error("Origin not allowed for public API"));
      }
    },
    credentials: false,
  });

  app.use("/api/admin", adminCors);
  app.use("/api/public", publicCors);
  app.use("/health", publicCors);

  app.use("/", publicRoutes);
  app.use("/api/admin/auth", adminAuthRoutes);
  app.use("/api/admin/dashboard", adminDashboardRoutes);
  app.use("/api/admin/bookings", adminBookingsRoutes);
  app.use("/api/admin/availability", adminAvailabilityRoutes);
  app.use("/api/admin/enquiries", adminEnquiriesRoutes);
  app.use("/api/admin/rooms", adminRoomsRoutes);
  app.use("/api/admin/amenities", adminAmenitiesRoutes);
  app.use("/api/admin/attractions", adminAttractionsRoutes);
  app.use("/api/admin/settings", adminSettingsRoutes);
  app.use("/api/admin/google-reviews", adminGoogleReviewsRoutes);
  app.use("/api/admin/media", adminMediaRoutes);

  app.use(errorMiddleware);
  return app;
}

async function start() {
  await connectDatabase();

  const app = createApp();
  const httpServer = http.createServer(app);
  attachSocketServer(httpServer);

  httpServer.listen(env.port, () => {
    console.log(
      `[backend] Hotel Ramodhya API + Socket.IO listening on http://localhost:${env.port}`
    );
  });
}

if (process.env.SKIP_SERVER_LISTEN !== "true") {
  start().catch((err) => {
    console.error("[backend] Failed to start server:", err);
    process.exit(1);
  });
}
