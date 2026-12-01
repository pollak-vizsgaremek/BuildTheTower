import { useCallback, useEffect, useMemo, useState } from "react";
import { WorkspaceContext } from "./WorkspaceContext";
import { accountApi } from "../lib/api";

export default function WorkspaceProvider({ children }) {
  const [data, setData] = useState(null);
  const reload = useCallback(async (signal) => {
    try {
      setData(await accountApi("/workspace", { signal }));
    } catch (error) {
      // Pages show their own load errors; the shell falls back to defaults.
      if (error.name !== "AbortError") setData(null);
    }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    reload(controller.signal);
    return () => controller.abort();
  }, [reload]);
  const value = useMemo(() => {
    const role = data?.role || "owner";
    return {
      ...data,
      workspace: data?.workspace || null,
      role,
      isGuest: !!data?.isGuest,
      canEdit: role !== "viewer",
      canManage: role === "owner" || role === "admin",
      reload,
    };
  }, [data, reload]);
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}
