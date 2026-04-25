import "dotenv/config";
import express from "express";
import cors from "cors";
import config from "./config.js";
import jobsRouter from "./routes/jobs.js";
import leadsRouter from "./routes/leads.js";
import exportRouter from "./routes/export.js";
import analyticsRouter from "./routes/analytics.js";
import savedSearchesRouter from "./routes/savedSearches.js";

const app = express();

app.use(cors());
app.use(express.json());

app.use("/api/jobs", jobsRouter);
app.use("/api/leads", leadsRouter);
app.use("/api/export", exportRouter);
app.use("/api/analytics", analyticsRouter);
app.use("/api/saved-searches", savedSearchesRouter);

app.get("/api/health", (_, res) => res.json({ ok: true }));

app.listen(config.port, () => {
  console.log(`[Server] Running on http://localhost:${config.port}`);
});
