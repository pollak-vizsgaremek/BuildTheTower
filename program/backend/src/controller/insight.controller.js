import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { notifications, search } from "../service/insight.service.js";

// Auth is per route: a router-level middleware would also run for unknown /api/v1 paths.
export const insightRouter = Router();
insightRouter.get("/notifications", requireAuth, async (req, res) =>
  res.json(await notifications(req.ownerId)),
);
insightRouter.get("/search", requireAuth, async (req, res) =>
  res.json(await search(req.ownerId, req.query.q)),
);
