/** Relative location of MCP Inspector data inside a note workspace. */
const WORKSPACE_CREDENTIALS_SUBPATH = [
  ".everclaw",
  "Application",
  "MCP-Inspector",
];

/** EverClaw's message channel for apps embedded in its app preview. */
const EVERCLAW_CHANNEL = "everclaw:app-chat";

/** True when the UI is embedded in a parent frame (e.g. the VSCode webview). */
export const isEmbeddedInFrame = (): boolean => {
  try {
    return window.parent !== window;
  } catch {
    return true;
  }
};

const createRequestId = (): string => {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  }
};

const readWorkspacePath = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value : null;

/**
 * Ask the host for the note workspace folder. Two hosts are supported:
 * - EverClaw's app preview (App Center), via the `everclaw:app-chat` `workspace` action.
 * - The MCP Inspector VSCode extension, via `getWorkspaceInfo` / `workspaceInfo`.
 * Resolves to null when no host answers before the timeout, and rejects when
 * EverClaw answers but cannot provide a workspace.
 */
export const requestVSCodeWorkspacePath = (
  timeoutMs = 2000,
): Promise<string | null> => {
  if (!isEmbeddedInFrame()) return Promise.resolve(null);

  return new Promise((resolve, reject) => {
    const id = createRequestId();
    const cleanup = () => {
      clearTimeout(timeout);
      window.removeEventListener("message", handler);
    };

    const handler = (event: MessageEvent) => {
      if (event.source !== window.parent) return;
      const data = event.data;

      if (data?.type === `${EVERCLAW_CHANNEL}:result` && data.id === id) {
        cleanup();
        const workspacePath = readWorkspacePath(data.workspace);
        if (data.ok === true && workspacePath) resolve(workspacePath);
        else
          reject(
            new Error(
              typeof data.error === "string" && data.error
                ? data.error
                : "EverClaw could not provide its workspace.",
            ),
          );
        return;
      }

      if (data?.type === "workspaceInfo") {
        const workspacePath = readWorkspacePath(data.workspacePath);
        // Keep waiting for EverClaw if this host has no workspace.
        if (!workspacePath) return;
        cleanup();
        resolve(workspacePath);
      }
    };

    const timeout = setTimeout(() => {
      cleanup();
      resolve(null);
    }, timeoutMs);

    window.addEventListener("message", handler);
    try {
      window.parent.postMessage(
        { type: EVERCLAW_CHANNEL, id, action: "workspace" },
        "*",
      );
      window.parent.postMessage({ type: "getWorkspaceInfo" }, "*");
    } catch {
      cleanup();
      resolve(null);
    }
  });
};

/** Build <workspace>/.everclaw/Application/MCP-Inspector using the workspace's separator. */
export const getWorkspaceCredentialsFolderPath = (
  workspacePath: string,
): string => {
  const separator =
    workspacePath.includes("\\") && !workspacePath.includes("/") ? "\\" : "/";
  const base = workspacePath.replace(/[\\/]+$/, "");
  return [base, ...WORKSPACE_CREDENTIALS_SUBPATH].join(separator);
};
