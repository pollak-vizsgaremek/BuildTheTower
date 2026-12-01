import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { requireUser } from "../middleware/requireAuth.js";
import { publicUser } from "../model/User.model.js";
import { encrypt, passwordCompare } from "../utils/passwordEncrypt.js";
import { AuthError } from "../utils/validation.js";
import {
  createInvite,
  joinWorkspace,
  leaveWorkspace,
  removeMember,
  renameWorkspace,
  revokeInvite,
  updateMember,
  workspaceData,
} from "../service/workspace.service.js";

export const accountRouter = Router();
accountRouter.use(requireUser);
const sensitiveLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Túl sok próbálkozás. Próbáld újra 15 perc múlva." },
});

accountRouter.put("/profile", async (req, res) => {
  const fullName =
    typeof req.body?.fullName === "string" ? req.body.fullName.trim() : "";
  if (fullName.length > 255)
    throw new AuthError("Ellenőrizd a megadott adatokat.", 400, {
      fullName: "Legfeljebb 255 karakter lehet.",
    });
  await req.user.update({ fullName: fullName || null });
  res.json({ user: publicUser(req.user) });
});

accountRouter.put("/password", sensitiveLimit, async (req, res) => {
  const body = req.body ?? {};
  const fields = {};
  const next = typeof body.newPassword === "string" ? body.newPassword : "";
  if (req.user.password) {
    const current =
      typeof body.currentPassword === "string" ? body.currentPassword : "";
    if (!current || !(await passwordCompare(current, req.user.password)))
      fields.currentPassword = "A jelenlegi jelszó hibás.";
  }
  if (next.length < 8 || Buffer.byteLength(next, "utf8") > 72)
    fields.newPassword = "8 karakter és 72 bájt közötti jelszó szükséges.";
  if (body.passwordConfirmation !== next)
    fields.passwordConfirmation = "A két jelszó nem egyezik.";
  if (Object.keys(fields).length)
    throw new AuthError("Ellenőrizd a megadott adatokat.", 400, fields);
  await req.user.update({ password: await encrypt(next) });
  res.status(204).end();
});

accountRouter.get("/workspace", async (req, res) =>
  res.json(await workspaceData(req.user, req.ownerId, req.workspaceRole)),
);
accountRouter.put("/workspace", async (req, res) =>
  res.json({
    workspace: await renameWorkspace(req.ownerId, req.workspaceRole, req.body),
  }),
);
accountRouter.post("/workspace/invites", async (req, res) =>
  res.status(201).json({
    invite: await createInvite(req.user, req.ownerId, req.workspaceRole, req.body),
  }),
);
accountRouter.delete("/workspace/invites/:id", async (req, res) => {
  await revokeInvite(req.ownerId, req.workspaceRole, req.params.id);
  res.status(204).end();
});
accountRouter.post("/workspace/join", sensitiveLimit, async (req, res) =>
  res.json({ joined: await joinWorkspace(req.user, req.body) }),
);
accountRouter.post("/workspace/leave", async (req, res) => {
  await leaveWorkspace(req.user);
  res.status(204).end();
});
accountRouter.patch("/workspace/members/:userId", async (req, res) => {
  await updateMember(
    req.user,
    req.ownerId,
    req.workspaceRole,
    req.params.userId,
    req.body,
  );
  res.status(204).end();
});
accountRouter.delete("/workspace/members/:userId", async (req, res) => {
  await removeMember(req.user, req.ownerId, req.workspaceRole, req.params.userId);
  res.status(204).end();
});
