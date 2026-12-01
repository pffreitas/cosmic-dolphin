"use client";

import { useState } from "react";
import { createClient } from "@/utils/supabase/client";
import { Button } from "@/components/ui/button";

/** Local QA auth driver. Other tabs receive real Supabase auth broadcasts. */
export default function FictionalSessionDriver() {
  const [status, setStatus] = useState("Ready");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (process.env.NODE_ENV !== "development" || url !== "http://127.0.0.1:3039") return <p>Not found</p>;
  const signIn = async (key: "a" | "b") => {
    const { error } = await createClient().auth.signInWithPassword({ email: `${key}@example.invalid`, password: "fictional-password" });
    setStatus(error ? error.message : `Fictional account ${key.toUpperCase()} active`);
  };
  return <main className="p-6"><h1>Fictional local session driver</h1><p>Loopback QA only. Business routes use the task-owned database.</p>
    <Button onClick={() => void signIn("a")}>Use fictional account A</Button>
    <Button onClick={() => void signIn("b")}>Use fictional account B</Button>
    <p role="status">{status}</p>
  </main>;
}
