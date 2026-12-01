import { createContext, useContext } from "react";
export const WorkspaceContext = createContext({
  workspace: null,
  role: "owner",
  isGuest: false,
  canEdit: true,
  canManage: true,
  reload: () => {},
});
export const useWorkspace = () => useContext(WorkspaceContext);
export const roleLabels = {
  owner: "Tulajdonos",
  admin: "Adminisztrátor",
  member: "Munkatárs",
  viewer: "Megtekintő",
};
