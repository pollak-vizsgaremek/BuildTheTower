import { Router } from "express";
import { pdfPrinter as printer } from "../utils/pdf.js";
import { requireAuth } from "../middleware/requireAuth.js";
import {
  getDashboard,
  saveDashboardRecord,
  completeTask,
  importDashboardSamples,
} from "../service/dashboard.service.js";

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);
dashboardRouter.get("/", async (req, res) =>
  res.json(await getDashboard(req.ownerId, req.query.date)),
);
dashboardRouter.post("/samples", async (req, res) =>
  res.status(201).json(await importDashboardSamples(req.ownerId)),
);
dashboardRouter.post("/entries", async (req, res) =>
  res
    .status(201)
    .json({ entry: await saveDashboardRecord(req.ownerId, "entry", req.body) }),
);
dashboardRouter.post("/tasks", async (req, res) =>
  res
    .status(201)
    .json({ task: await saveDashboardRecord(req.ownerId, "task", req.body) }),
);
dashboardRouter.put("/tasks/:id", async (req, res) =>
  res.json({
    task: await saveDashboardRecord(
      req.ownerId,
      "task",
      req.body,
      req.params.id,
    ),
  }),
);
dashboardRouter.patch("/tasks/:id", async (req, res) =>
  res.json({
    task: await completeTask(req.ownerId, req.params.id, req.body?.completed),
  }),
);
dashboardRouter.put("/attendance", async (req, res) =>
  res.json({
    attendance: await saveDashboardRecord(req.ownerId, "attendance", req.body),
  }),
);
dashboardRouter.put("/monthly", async (req, res) =>
  res.json({
    monthly: await saveDashboardRecord(req.ownerId, "monthly", req.body),
  }),
);
dashboardRouter.get("/export.pdf", async (req, res, next) => {
  const data = await getDashboard(req.ownerId, req.query.date);
  const doc = printer.createPdfKitDocument({
    info: { title: `BuildTheTower – Napi építési napló – ${data.date}` },
    defaultStyle: {
      font: "Roboto",
      fontSize: 10,
      lineHeight: 1.3,
      color: "#172034",
    },
    content: [
      {
        text: "BuildTheTower | Építési napló",
        fontSize: 22,
        bold: true,
        color: "#aa3d08",
      },
      { text: `${data.date} • ${req.user.username}`, margin: [0, 10, 0, 4] },
      { text: "Belső helyszíni összesítő", margin: [0, 0, 0, 18] },
      ...(data.entries.length
        ? data.entries.flatMap((entry) => [
            {
              text: `${entry.time} – ${entry.title}${entry.isDemo ? " [MINTAADAT]" : ""}`,
              bold: true,
              margin: [0, 12, 0, 4],
            },
            {
              text:
                data.projects.find((project) => project.id === entry.projectId)
                  ?.name || "Minden helyszín",
              color: "#626b80",
              margin: [0, 0, 0, 4],
            },
            { text: entry.description },
          ])
        : [{ text: "Ezen a napon nincs rögzített bejegyzés." }]),
    ],
    footer: (page, pages) => ({
      text: `${page} / ${pages}`,
      alignment: "right",
      margin: [40, 10, 40, 0],
      fontSize: 9,
    }),
  });
  res.type("pdf").attachment(`epitesi-naplo-${data.date}.pdf`);
  doc.on("error", (error) => {
    if (res.headersSent) res.destroy(error);
    else next(error);
  });
  doc.pipe(res);
  doc.end();
});
