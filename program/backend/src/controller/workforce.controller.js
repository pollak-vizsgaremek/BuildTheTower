import { Router } from "express";
import ExcelJS from "exceljs";
import { requireAuth } from "../middleware/requireAuth.js";
import {
  workforceData,
  saveWorkforce,
  savePresence,
  archiveStaff,
  importWorkforceSamples,
  publishAttendance,
  deleteStaff,
  deletePartner,
} from "../service/workforce.service.js";
import { pdfPrinter } from "../utils/pdf.js";
import { AuthError } from "../utils/validation.js";

export const workforceRouter = Router();
workforceRouter.use(requireAuth);
workforceRouter.get("/", async (req, res) =>
  res.json(await workforceData(req.ownerId, req.query.date)),
);
workforceRouter.post("/samples", async (req, res) =>
  res.status(201).json(await importWorkforceSamples(req.ownerId)),
);
for (const kind of ["staff", "partner"]) {
  const path = kind === "staff" ? "/staff" : "/partners";
  workforceRouter.post(path, async (req, res) =>
    res
      .status(201)
      .json({ record: await saveWorkforce(req.ownerId, kind, null, req.body) }),
  );
  workforceRouter.put(`${path}/:id`, async (req, res) =>
    res.json({
      record: await saveWorkforce(req.ownerId, kind, req.params.id, req.body),
    }),
  );
}
workforceRouter.delete("/staff/:id", async (req, res) => {
  await deleteStaff(req.ownerId, req.params.id);
  res.status(204).end();
});
workforceRouter.delete("/partners/:id", async (req, res) => {
  await deletePartner(req.ownerId, req.params.id);
  res.status(204).end();
});
workforceRouter.patch("/staff/:id", async (req, res) =>
  res.json({
    record: await archiveStaff(req.ownerId, req.params.id, req.body?.archived),
  }),
);
workforceRouter.put("/staff/:id/presence", async (req, res) =>
  res.json({
    presence: await savePresence(req.ownerId, req.params.id, req.body),
  }),
);
workforceRouter.post("/publish-attendance", async (req, res) =>
  res.json({
    attendance: await publishAttendance(req.ownerId, req.body?.date),
  }),
);
workforceRouter.get("/export/:format", async (req, res, next) => {
  if (!["pdf", "xlsx"].includes(req.params.format))
    throw new AuthError("Válassz PDF vagy Excel formátumot.");
  const data = await workforceData(req.ownerId, req.query.date);
  const header = [
    "Munkatárs / csapat",
    "Típus",
    "Cég",
    "Projekt / zóna",
    "Státusz",
    "Érkezés",
    "Távozás",
    "Jelen (fő)",
    "Mintaadat",
  ];
  // Keep archived people with a recorded day in historical exports.
  const rows = data.staff
    .filter(
      (staff) =>
        !staff.archived ||
        data.presence.some((item) => item.staffId === staff.id),
    )
    .map((staff) => {
      const presence = data.presence.find((item) => item.staffId === staff.id);
      return [
        staff.name,
        staff.kind === "own" ? "Saját állomány" : "Alvállalkozó",
        data.partners.find((item) => item.id === staff.partnerId)?.name || "",
        [
          data.projects.find((item) => item.id === staff.projectId)?.name,
          staff.zone,
        ]
          .filter(Boolean)
          .join(" · "),
        { onsite: "Terepen", offsite: "Távol", leave: "Szabadságon" }[
          presence?.status
        ] || "Nincs jelentés",
        presence?.arrival || "",
        presence?.departure || "",
        presence ? presence.headcount : "",
        staff.isDemo || presence?.isDemo ? "Igen" : "Nem",
      ];
    });
  if (req.params.format === "xlsx") {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "BuildTheTower";
    const sheet = workbook.addWorksheet("Jelenléti ív", {
      views: [{ state: "frozen", ySplit: 3 }],
    });
    sheet.addRow([`Jelenléti ív – ${data.date}`]);
    sheet.addRow([
      "Kézzel rögzített napi adatok; csapatok összevont létszámmal.",
    ]);
    sheet.addRow(header);
    for (const row of rows) sheet.addRow(row);
    [30, 20, 26, 42, 18, 12, 12, 14, 12].forEach((width, index) => {
      sheet.getColumn(index + 1).width = width;
    });
    sheet.getRow(3).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(3).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFAA3D08" },
    };
    sheet.autoFilter = { from: "A3", to: `I${Math.max(3, rows.length + 3)}` };
    const bytes = await workbook.xlsx.writeBuffer();
    return res
      .type("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
      .attachment(`jelenleti-iv-${data.date}.xlsx`)
      .send(Buffer.from(bytes));
  }
  const doc = pdfPrinter.createPdfKitDocument({
    pageOrientation: "landscape",
    pageMargins: [24, 30, 24, 30],
    defaultStyle: { font: "Roboto", fontSize: 8 },
    content: [
      {
        text: "BuildTheTower | Jelenléti ív",
        fontSize: 20,
        bold: true,
        color: "#aa3d08",
      },
      { text: `${data.date} · ${req.user.username}`, margin: [0, 8, 0, 6] },
      {
        text: "Kézzel rögzített napi adatok. A csapatok létszáma összevontan szerepel.",
        margin: [0, 0, 0, 12],
      },
      {
        table: {
          headerRows: 1,
          widths: ["*", 60, 80, "*", 55, 36, 36, 35, 40],
          body: [
            header.map((text) => ({ text, bold: true, fillColor: "#edf1fb" })),
            ...rows,
          ],
        },
        layout: "lightHorizontalLines",
      },
    ],
    footer: (page, pages) => ({
      text: `${page} / ${pages}`,
      alignment: "right",
      margin: [24, 10, 24, 0],
      fontSize: 8,
    }),
  });
  res.type("pdf").attachment(`jelenleti-iv-${data.date}.pdf`);
  doc.on("error", (error) => {
    if (res.headersSent) res.destroy(error);
    else next(error);
  });
  doc.pipe(res);
  doc.end();
});
