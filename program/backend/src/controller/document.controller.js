import express, { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import {
  createDocument,
  createFolder,
  deleteDocument,
  deleteFolder,
  documentData,
  documentFile,
  documentRevisions,
  importDocumentSamples,
  renameFolder,
  replaceDocumentFile,
  updateDocument,
} from "../service/document.service.js";
import { MAX_DOCUMENT_BYTES } from "../utils/documentValidation.js";
import { AuthError } from "../utils/validation.js";

export const documentRouter = Router();
documentRouter.use(requireAuth);

const rawBody = express.raw({
  type: "application/octet-stream",
  limit: MAX_DOCUMENT_BYTES,
});
function uploadBody(req, res, next) {
  rawBody(req, res, (error) => {
    if (error?.type === "entity.too.large")
      return next(new AuthError("A fájl legfeljebb 15 MB lehet.", 413));
    next(error);
  });
}
function readMeta(req) {
  try {
    return JSON.parse(decodeURIComponent(req.get("X-Document-Meta") || ""));
  } catch {
    throw new AuthError("Hiányzó vagy hibás dokumentumadatok.");
  }
}
// RFC 5987 encoding keeps Hungarian file names intact in every browser.
function disposition(type, fileName) {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "");
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

documentRouter.get("/", async (req, res) =>
  res.json(await documentData(req.ownerId)),
);
documentRouter.post("/", uploadBody, async (req, res) =>
  res
    .status(201)
    .json({ record: await createDocument(req.ownerId, readMeta(req), req.body) }),
);
documentRouter.post("/samples", async (req, res) =>
  res.status(201).json(await importDocumentSamples(req.ownerId)),
);
documentRouter.post("/folders", async (req, res) =>
  res.status(201).json({ folder: await createFolder(req.ownerId, req.body) }),
);
documentRouter.put("/folders/:id", async (req, res) =>
  res.json({ folder: await renameFolder(req.ownerId, req.params.id, req.body) }),
);
documentRouter.delete("/folders/:id", async (req, res) => {
  await deleteFolder(req.ownerId, req.params.id);
  res.status(204).end();
});
documentRouter.put("/:id/file", uploadBody, async (req, res) => {
  const meta = readMeta(req);
  res.json({
    record: await replaceDocumentFile(
      req.ownerId,
      req.params.id,
      meta.fileName,
      meta.version,
      req.body,
    ),
  });
});
documentRouter.get("/:id/revisions", async (req, res) =>
  res.json({ revisions: await documentRevisions(req.ownerId, req.params.id) }),
);
documentRouter.put("/:id", async (req, res) =>
  res.json({ record: await updateDocument(req.ownerId, req.params.id, req.body) }),
);
documentRouter.delete("/:id", async (req, res) => {
  await deleteDocument(req.ownerId, req.params.id);
  res.status(204).end();
});
documentRouter.get("/:id/file", async (req, res) => {
  const file = await documentFile(req.ownerId, req.params.id, req.query.revision);
  res
    .set({
      "Content-Type": file.contentType,
      "Content-Disposition": disposition(
        req.query.inline === "1" ? "inline" : "attachment",
        file.fileName,
      ),
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    })
    .send(file.data);
});
