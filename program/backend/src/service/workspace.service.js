import { createHash, randomBytes } from "node:crypto";
import {
  Workspace,
  WorkspaceInvite,
  WorkspaceMember,
} from "../model/Workspace.model.js";
import { User } from "../model/User.model.js";
import { sequelize } from "../utils/database.js";
import { AuthError } from "../utils/validation.js";

const ROLES = ["admin", "member", "viewer"];
const INVITE_DAYS = 7;
const hash = (code) => createHash("sha256").update(code).digest("hex");
const normalizeCode = (value) =>
  String(value || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");

export async function resolveWorkspace(userId) {
  const membership = await WorkspaceMember.findOne({
    where: { userId },
    include: [{ model: Workspace, as: "workspace", attributes: ["ownerId"] }],
  });
  if (membership?.workspace)
    return { ownerId: membership.workspace.ownerId, role: membership.role };
  return { ownerId: userId, role: "owner" };
}

async function ownWorkspace(ownerId, transaction) {
  const [workspace] = await Workspace.findOrCreate({
    where: { ownerId },
    defaults: { name: "Saját munkaterület" },
    transaction,
  });
  return workspace;
}
const canManage = (role) => role === "owner" || role === "admin";
function requireManager(role) {
  if (!canManage(role))
    throw new AuthError(
      "Ehhez a művelethez tulajdonosi vagy adminisztrátori jogosultság kell.",
      403,
    );
}
const person = (user) => ({
  userId: user.id,
  username: user.username,
  fullName: user.fullName,
  email: user.email,
});

export async function workspaceData(user, ownerId, role) {
  const workspace = await ownWorkspace(ownerId);
  const [owner, members, invites] = await Promise.all([
    User.findByPk(ownerId),
    WorkspaceMember.findAll({
      where: { workspaceId: workspace.id },
      include: [{ model: User, as: "user" }],
      order: [["createdAt", "ASC"]],
    }),
    canManage(role)
      ? WorkspaceInvite.findAll({
          where: { workspaceId: workspace.id },
          order: [["createdAt", "DESC"]],
        })
      : [],
  ]);
  const now = new Date();
  return {
    workspace: { id: workspace.id, name: workspace.name },
    role,
    isGuest: ownerId !== user.id,
    members: [
      { ...person(owner), role: "owner" },
      ...members
        .filter((item) => item.user)
        .map((item) => ({ ...person(item.user), role: item.role })),
    ],
    invites: invites
      .filter((item) => item.expiresAt > now)
      .map((item) => ({
        id: item.id,
        role: item.role,
        expiresAt: item.expiresAt,
        createdAt: item.createdAt,
      })),
  };
}

export async function renameWorkspace(ownerId, role, body) {
  requireManager(role);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 120)
    throw new AuthError("Ellenőrizd a megadott adatokat.", 400, {
      name: "A név 1–120 karakter lehet.",
    });
  const workspace = await ownWorkspace(ownerId);
  await workspace.update({ name });
  return { id: workspace.id, name };
}

export async function createInvite(user, ownerId, role, body) {
  requireManager(role);
  const inviteRole = body?.role;
  if (!ROLES.includes(inviteRole))
    throw new AuthError("Válassz érvényes szerepkört.", 400, {
      role: "Válassz érvényes szerepkört.",
    });
  if (inviteRole === "admin" && role !== "owner")
    throw new AuthError("Adminisztrátort csak a tulajdonos hívhat meg.", 403);
  const workspace = await ownWorkspace(ownerId);
  // 12 random characters from an unambiguous alphabet, shown once as XXXX-XXXX-XXXX.
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const raw = [...randomBytes(12)].map((b) => alphabet[b % alphabet.length]).join("");
  const invite = await WorkspaceInvite.create({
    workspaceId: workspace.id,
    codeHash: hash(raw),
    role: inviteRole,
    expiresAt: new Date(Date.now() + INVITE_DAYS * 86400000),
    createdBy: user.id,
  });
  return {
    id: invite.id,
    role: invite.role,
    expiresAt: invite.expiresAt,
    code: raw.match(/.{4}/g).join("-"),
  };
}

export async function revokeInvite(ownerId, role, id) {
  requireManager(role);
  const workspace = await ownWorkspace(ownerId);
  const count = await WorkspaceInvite.destroy({
    where: { id, workspaceId: workspace.id },
  });
  if (!count) throw new AuthError("A meghívó nem található.", 404);
}

export async function joinWorkspace(user, body) {
  const code = normalizeCode(body?.code);
  if (code.length !== 12)
    throw new AuthError("Ellenőrizd a meghívókódot.", 400, {
      code: "A kód 12 karakterből áll (XXXX-XXXX-XXXX).",
    });
  return sequelize.transaction(async (transaction) => {
    const invite = await WorkspaceInvite.findOne({
      where: { codeHash: hash(code) },
      include: [],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!invite || invite.expiresAt <= new Date())
      throw new AuthError("A meghívókód érvénytelen vagy lejárt.", 404);
    const workspace = await Workspace.findByPk(invite.workspaceId, { transaction });
    if (!workspace || workspace.ownerId === user.id)
      throw new AuthError("A saját munkaterületedhez nem kell csatlakoznod.", 409);
    if (await WorkspaceMember.findOne({ where: { userId: user.id }, transaction }))
      throw new AuthError(
        "Már egy másik munkaterület tagja vagy. Előbb lépj ki belőle.",
        409,
      );
    const own = await Workspace.findOne({ where: { ownerId: user.id }, transaction });
    if (own && (await WorkspaceMember.count({ where: { workspaceId: own.id }, transaction })))
      throw new AuthError(
        "A saját munkaterületednek vannak tagjai, így nem csatlakozhatsz máshoz.",
        409,
      );
    await WorkspaceMember.create(
      { workspaceId: workspace.id, userId: user.id, role: invite.role },
      { transaction },
    );
    // Codes are single-use.
    await invite.destroy({ transaction });
    return { name: workspace.name, role: invite.role };
  });
}

export async function leaveWorkspace(user) {
  const count = await WorkspaceMember.destroy({ where: { userId: user.id } });
  if (!count) throw new AuthError("Nem vagy más munkaterület tagja.", 409);
}

async function findMember(ownerId, userId) {
  const workspace = await ownWorkspace(ownerId);
  const member = await WorkspaceMember.findOne({
    where: { workspaceId: workspace.id, userId },
  });
  if (!member) throw new AuthError("A tag nem található.", 404);
  return member;
}
export async function updateMember(user, ownerId, role, userId, body) {
  requireManager(role);
  if (!ROLES.includes(body?.role))
    throw new AuthError("Válassz érvényes szerepkört.");
  const member = await findMember(ownerId, userId);
  if (role !== "owner" && (member.role === "admin" || body.role === "admin"))
    throw new AuthError("Adminisztrátori szerepet csak a tulajdonos módosíthat.", 403);
  if (member.userId === user.id)
    throw new AuthError("A saját szerepkörödet nem módosíthatod.", 409);
  await member.update({ role: body.role });
}
export async function removeMember(user, ownerId, role, userId) {
  requireManager(role);
  const member = await findMember(ownerId, userId);
  if (role !== "owner" && member.role === "admin")
    throw new AuthError("Adminisztrátort csak a tulajdonos távolíthat el.", 403);
  if (member.userId === user.id)
    throw new AuthError("Saját magad a Kilépés gombbal távolíthatod el.", 409);
  await member.destroy();
}
