import "./config/env.js";
import express from "express";
import healthRouter from "./routes/health.js";
import billsRouter from "./routes/bills.js";
import dashboardRouter from "./routes/dashboard.js";
import customersRouter from "./routes/customers.js";
import paymentsRouter from "./routes/payments.js";
import cashClosingRouter from "./routes/cashClosing.js";
import auditLogsRouter from "./routes/auditLogs.js";
import alertsRouter from "./routes/alerts.js";
import productsRouter from "./routes/products.js";
import demoRouter from "./routes/demo.js";
import authRouter from "./routes/auth.js";
import pinRouter from "./routes/pin.js";
import { requestContext } from "./middleware/requestContext.js";
import { notFound, errorHandler } from "./middleware/errorHandler.js";

const app = express();

const configuredOrigins = (process.env.CORS_ORIGIN ?? "").split(",").map((origin) => origin.trim()).filter(Boolean);
app.use((request, response, next) => {
  const origin = request.get("Origin");
  const originAllowed = !origin || configuredOrigins.length === 0 || configuredOrigins.includes("*") || configuredOrigins.includes(origin);
  if (!originAllowed) return response.status(403).json({ error: "Origin is not allowed by CORS." });
  if (origin && configuredOrigins.includes("*")) response.setHeader("Access-Control-Allow-Origin", "*");
  else if (origin && configuredOrigins.includes(origin)) {
    response.setHeader("Access-Control-Allow-Origin", origin);
    response.setHeader("Vary", "Origin");
  }
  if (request.method === "OPTIONS") {
    response.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    response.setHeader("Access-Control-Allow-Headers", "Content-Type, x-user-role, x-user-id, x-owner-pin-token");
    return response.status(204).end();
  }
  next();
});

app.use(express.json({ limit: "1mb" }));
app.use(requestContext);

app.use("/api/health", healthRouter);
app.use("/api/auth", authRouter);
app.use("/api/pin", pinRouter);
app.use("/api/bills", billsRouter);
app.use("/api/dashboard", dashboardRouter);
app.use("/api/customers", customersRouter);
app.use("/api/payments", paymentsRouter);
app.use("/api/cash-closing", cashClosingRouter);
app.use("/api/audit-logs", auditLogsRouter);
app.use("/api/alerts", alertsRouter);
app.use("/api/products", productsRouter);
app.use("/api/demo", demoRouter);

app.use(notFound);
app.use(errorHandler);

const port = Number(process.env.PORT || 5000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT must be an integer from 1 to 65535.");
app.listen(port, () => {
  console.log(`Construction POS backend listening on port ${port}`);
});

export default app;
