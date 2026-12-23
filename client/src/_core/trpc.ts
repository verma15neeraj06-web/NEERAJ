import { createTRPCReact } from "@trpc/react-query";
import { httpBatchLink } from "@trpc/client";
import superjson from "superjson";
import { TRPC_MAX_BATCH_SIZE } from "@shared/constants";
import type { AppRouter } from "../../../server/routers";

// Typed tRPC client. `AppRouter` is a TYPE-ONLY import from the server, so the
// whole API is end-to-end typed without shipping server code to the browser.
export const trpc = createTRPCReact<AppRouter>();

const SESSION_STORAGE_KEY = "gcc_session_token";

function readStoredToken(): string | null {
  try {
    return typeof sessionStorage !== "undefined" ? sessionStorage.getItem(SESSION_STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

export function makeTrpcClient() {
  return trpc.createClient({
    // maxItems must not exceed the server's maxBatchSize, or a page that fires
    // more queries at once than that would get every one of them rejected.
    links: [
      httpBatchLink({
        url: "/trpc",
        transformer: superjson,
        maxItems: TRPC_MAX_BATCH_SIZE,
        fetch: async (url, options) => {
          const headers = new Headers(options?.headers);
          const tok = readStoredToken();
          if (tok && !headers.has("authorization")) {
            headers.set("authorization", `Bearer ${tok}`);
          }
          const res = await fetch(url, {
            ...options,
            credentials: "include",
            headers,
          });
          try {
            if (res.headers.get("x-session-clear") === "1") {
              sessionStorage.removeItem(SESSION_STORAGE_KEY);
            } else {
              const issued = res.headers.get("x-session-token");
              if (issued) {
                sessionStorage.setItem(SESSION_STORAGE_KEY, issued);
              }
            }
          } catch {
            // sessionStorage unavailable
          }
          return res;
        },
      }),
    ],
  });
}
