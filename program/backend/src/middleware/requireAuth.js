import { User } from "../model/User.model.js";
import { SESSION_COOKIE, verifyAccessToken } from "../utils/jwt.js";
import { resolveWorkspace } from "../service/workspace.service.js";

// Authenticates the user and resolves whose data the request works on:
// req.ownerId is the active workspace owner's id, req.workspaceRole the role in it.
export async function requireUser(req, res, next) {
  let subject;
  try {
    subject = verifyAccessToken(req.cookies[SESSION_COOKIE]).sub;
  } catch {
    return res
      .status(401)
      .json({ message: "A munkamenet lejárt. Jelentkezz be újra." });
  }
  const user = await User.findByPk(subject, {
    attributes: ["id", "username", "email", "role", "fullName", "password"],
  });
  if (!user)
    return res
      .status(401)
      .json({ message: "A felhasználói fiók nem található." });
  req.user = user;
  const scope = await resolveWorkspace(user.id);
  req.ownerId = scope.ownerId;
  req.workspaceRole = scope.role;
  res.set("Cache-Control", "no-store");
  next();
}

// Business APIs: viewers may only read.
export async function requireAuth(req, res, next) {
  await requireUser(req, res, (error) => {
    if (error) return next(error);
    if (
      req.workspaceRole === "viewer" &&
      !["GET", "HEAD", "OPTIONS"].includes(req.method)
    )
      return res.status(403).json({
        message:
          "Megtekintő jogosultsággal nem módosíthatsz adatot ebben a munkaterületben.",
      });
    next();
  });
}
