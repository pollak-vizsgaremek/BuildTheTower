export async function request(path, options = {}) {
  const { responseType, ...fetchOptions } = options;
  let response;
  try {
    response = await fetch(`/api/v1${path}`, {
      ...fetchOptions,
      credentials: "include",
      headers: { "Content-Type": "application/json", ...options.headers },
      signal: options.signal || AbortSignal.timeout(15000),
    });
  } catch (cause) {
    if (cause.name === "AbortError") throw cause;
    throw new Error(
      "A szerver nem érhető el. Ellenőrizd a kapcsolatot, majd próbáld újra.",
    );
  }
  const data =
    response.ok && responseType === "blob"
      ? await response.blob()
      : response.status === 204
        ? null
        : await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(
      data?.message || "A kérés sikertelen. Próbáld újra később.",
    );
    error.status = response.status;
    error.fields = data?.fields || {};
    throw error;
  }
  return data;
}

export const api = (path, options) => request(`/auth${path}`, options);
export const projectsApi = (path = "", options) =>
  request(`/projects${path}`, options);
export const dashboardApi = (path = "", options) =>
  request(`/dashboard${path}`, options);
export const workforceApi = (path = "", options) =>
  request(`/workforce${path}`, options);
export const documentsApi = (path = "", options) =>
  request(`/documents${path}`, options);

export function saveBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export const safetyApi = (path = "", options) =>
  request(`/safety${path}`, options);
export const accountApi = (path = "", options) =>
  request(`/account${path}`, options);
