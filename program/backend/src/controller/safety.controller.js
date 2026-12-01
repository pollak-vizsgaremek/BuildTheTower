import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import {
  deleteSafety,
  importSafetySamples,
  safetyData,
  saveSafety,
} from "../service/safety.service.js";

export const safetyRouter = Router();
safetyRouter.use(requireAuth);
safetyRouter.get("/", async (req, res) => res.json(await safetyData(req.ownerId)));
safetyRouter.post("/samples", async (req, res) =>
  res.status(201).json(await importSafetySamples(req.ownerId)),
);
safetyRouter.post("/", async (req, res) =>
  res.status(201).json({ record: await saveSafety(req.ownerId, null, req.body) }),
);
safetyRouter.put("/:id", async (req, res) =>
  res.json({ record: await saveSafety(req.ownerId, req.params.id, req.body) }),
);
safetyRouter.delete("/:id", async (req, res) => {
  await deleteSafety(req.ownerId, req.params.id);
  res.status(204).end();
});
