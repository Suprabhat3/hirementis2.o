import "server-only";

import { getAuth } from "@/lib/auth";

export function readSession(headers: Headers) {
  return getAuth().api.getSession({
    headers,
    query: { disableRefresh: true },
  });
}
