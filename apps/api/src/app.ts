import "./lib/env.js";
import express from "express";
import authRoutes from "./routes/auth.js";
import cohortRoutes from "./routes/cohorts.js";
import teamRoutes from "./routes/teams.js";
import studentRoutes from "./routes/students.js";
import businessRoutes from "./routes/businesses.js";
import productRoutes from "./routes/products.js";
import teacherRoutes from "./routes/teacher.js";
import saleRoutes from "./routes/sales.js";
import expenseRoutes from "./routes/expenses.js";
import reversalRequestRoutes from "./routes/reversal-requests.js";
import adminRoutes from "./routes/admin.js";
import institutionStudentRoutes from "./routes/institution-students.js";
import programRoutes from "./routes/programs.js";
import businessPlanRoutes from "./routes/business-plans.js";
import ideaRoutes from "./routes/ideas.js";
import consentRoutes from "./routes/consent.js";
import superAdminRoutes from "./routes/super-admin.js";
import { failure } from "./lib/api-response.js";
import { HttpError } from "./lib/errors.js";
import { createCorsMiddleware } from "./lib/cors.js";
import { env } from "./lib/env.js";

const app = express();

app.use(createCorsMiddleware({
  nodeEnv: env.NODE_ENV,
  frontendOrigin: env.FRONTEND_ORIGIN,
}));
app.use(express.json());
app.use((req, res, next) => {
  res.setHeader("Referrer-Policy", "no-referrer");
  if (
    req.path === "/api/auth/activate-teacher/preview" ||
    req.path === "/api/auth/activate-teacher"
  ) {
    res.setHeader("Cache-Control", "no-store");
  }
  next();
});

// Health check
app.get("/health", (_req, res) => {
  res.status(200).json({
    success: true,
    data: {
      message: "Biznovia API is running",
      timestamp: new Date().toISOString(),
    },
  });
});

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/cohorts", cohortRoutes);
app.use("/api/teams", teamRoutes);
app.use("/api/students", studentRoutes);
app.use("/api/businesses", businessRoutes);
app.use("/api/products", productRoutes);
app.use("/api/teacher", teacherRoutes);
app.use("/api/sales", saleRoutes);
app.use("/api/expenses", expenseRoutes);
app.use("/api/reversal-requests", reversalRequestRoutes);
app.use("/api/admin", institutionStudentRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/programs", programRoutes);
app.use("/api/business-plans", businessPlanRoutes);
app.use("/api/ideas", ideaRoutes);
app.use("/api/consent", consentRoutes);
app.use("/api/super-admin", superAdminRoutes);

// 404 handler
app.use((_req, res) => {
  failure(res, "Not found", 404);
});

// Error handler — converts HttpError into the standard response format
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof HttpError) {
    return failure(res, err.message, err.status);
  }
  console.error("Unhandled error:", err);
  return failure(res, "Internal server error", 500);
});

export default app;
