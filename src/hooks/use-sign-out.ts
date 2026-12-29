"use client";

import { useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";

export function useSignOut() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function signOut() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error("signout_failed");
      window.location.replace("/login");
    } catch { setError("Could not sign out. Please try again."); }
    finally { lock.current = false; setBusy(false); }
  }
  return { signOut, busy, error };
}
