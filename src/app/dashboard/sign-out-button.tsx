"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Logout01Icon } from "@hugeicons/core-free-icons";

import { Icon } from "@/components/ui/icon";
import { authClient } from "@/lib/auth-client";

export function SignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    await authClient.signOut();
    router.push("/sign-in");
    router.refresh();
  }

  return (
    <button type="button" className="btn btn-clay" onClick={signOut} disabled={pending} aria-busy={pending || undefined}>
      <Icon icon={Logout01Icon} aria-hidden="true" />
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}
