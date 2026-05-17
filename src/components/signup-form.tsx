"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { API } from "@/lib/config";

export function SignupForm(): React.JSX.Element {
  const router = useRouter();
  const invite = useMemo(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.search).get("invite") || "";
  }, []);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setDone("");
    if (!invite) return setError("Missing invite token.");
    if (password.length < 8) return setError("Minimum 8 characters.");
    if (password !== confirmPassword) return setError("Passwords do not match.");
    setLoading(true);
    try {
      const res = await fetch(API.inviteComplete, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteToken: invite, password }),
      });
      const data = await res.json();
      if (!res.ok) return setError(data?.error || "Cannot complete invite");
      setDone("Password saved. Redirecting to login...");
      setTimeout(() => router.push("/login"), 1200);
    } catch {
      setError("Cannot reach backend");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Set Password</CardTitle>
        <CardDescription>Use your invite link to activate account</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="password">New password</FieldLabel>
              <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
              <FieldDescription>Minimum 8 characters.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="confirm-password">Confirm password</FieldLabel>
              <Input id="confirm-password" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
            </Field>
            <Field>
              <Button type="submit" disabled={loading}>{loading ? "Saving..." : "Save password"}</Button>
            </Field>
            {error && <p className="text-sm text-red-500">{error}</p>}
            {done && <p className="text-sm text-emerald-500">{done}</p>}
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
