"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { EyeIcon, EyeOffIcon, MailIcon } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Separator } from "@/components/ui/separator";

function PasswordField({ id, label, value, onChange, error, help, current = false }: {
  id: string; label: string; value: string; onChange: (value: string) => void;
  error?: string; help?: string; current?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return <div className="grid min-w-0 gap-2">
    <Label htmlFor={id}>{label}</Label>
    <InputGroup className="h-11">
      <InputGroupInput id={id} name={id} type={visible ? "text" : "password"} value={value}
        onChange={event => onChange(event.target.value)} autoComplete={current ? "current-password" : "new-password"}
        required minLength={current ? 1 : 8} maxLength={current ? undefined : 128}
        aria-invalid={!!error} aria-describedby={[help ? id + "-help" : "", error ? id + "-error" : ""].filter(Boolean).join(" ") || undefined} />
      <InputGroupAddon align="inline-end"><InputGroupButton type="button" size="icon-sm" className="size-10" aria-label={(visible ? "Hide " : "Show ") + label.toLowerCase()} aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? <EyeOffIcon aria-hidden="true" /> : <EyeIcon aria-hidden="true" />}</InputGroupButton></InputGroupAddon>
    </InputGroup>
    {help && <p id={id + "-help"} className="text-xs leading-5 text-muted-foreground">{help}</p>}
    {error && <p id={id + "-error"} role="alert" className="text-sm text-destructive">{error}</p>}
  </div>;
}

export function AccountSettings({ initialName, email }: { initialName: string; email: string }) {
  const router = useRouter();
  const { refetch } = authClient.useSession();
  const [name, setName] = useState(initialName);
  const [savedName, setSavedName] = useState(initialName);
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState("");
  const [nameSuccess, setNameSuccess] = useState("");
  const nameLock = useRef(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordErrors, setPasswordErrors] = useState<{ current?: string; next?: string; confirm?: string; form?: string }>({});
  const [passwordSuccess, setPasswordSuccess] = useState("");
  const passwordLock = useRef(false);
  const initials = savedName.trim().split(/\s+/u).slice(0, 2).map(part => Array.from(part)[0]).join("").toLocaleUpperCase() || "U";

  useEffect(() => {
    if (changingPassword) return;
    const id = passwordErrors.current ? "current-password" : passwordErrors.next ? "new-password" : passwordErrors.confirm ? "confirm-password" : null;
    if (id) document.getElementById(id)?.focus();
  }, [changingPassword, passwordErrors]);

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (nameLock.current || !trimmed || trimmed.length > 120 || trimmed === savedName) return;
    nameLock.current = true;
    setSavingName(true); setNameError(""); setNameSuccess("");
    try {
      const result = await authClient.updateUser({ name: trimmed });
      if (result.error) {
        setNameError(result.error.status === 401 ? "Your session expired. Log in and try again." : result.error.status === 429 ? "Too many attempts. Wait a moment and try again." : "Could not save your name. Please try again.");
        return;
      }
      setName(trimmed); setSavedName(trimmed); setNameSuccess("Your name has been updated.");
      void refetch();
      router.refresh();
    } catch { setNameError("Could not connect. Check your connection and try again."); }
    finally { nameLock.current = false; setSavingName(false); }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (passwordLock.current) return;
    setPasswordErrors({}); setPasswordSuccess("");
    if (next !== confirm) {
      setPasswordErrors({ confirm: "Passwords do not match." });
      return;
    }
    if (next === current) {
      setPasswordErrors({ next: "Choose a password different from your current one." });
      return;
    }
    passwordLock.current = true; setChangingPassword(true);
    try {
      const result = await authClient.changePassword({ currentPassword: current, newPassword: next, revokeOtherSessions: true });
      if (result.error) {
        if (result.error.code === "INVALID_PASSWORD") {
          setPasswordErrors({ current: "Your current password is incorrect." });
        } else setPasswordErrors({ form: result.error.status === 401 ? "Your session expired. Log in and try again." : result.error.status === 429 ? "Too many attempts. Wait a moment and try again." : result.error.code === "CREDENTIAL_ACCOUNT_NOT_FOUND" ? "This account uses social sign-in and has no password to change." : "Could not change your password. Please try again." });
        return;
      }
      setCurrent(""); setNext(""); setConfirm("");
      setPasswordSuccess("Password changed. Other sessions have been signed out. You’re still signed in here.");
      void refetch();
    } catch { setPasswordErrors({ form: "Could not connect. Check your connection and try again." }); }
    finally { passwordLock.current = false; setChangingPassword(false); }
  }
  function editPassword(setter: (value: string) => void, value: string) {
    setter(value); setPasswordErrors({}); setPasswordSuccess("");
  }

  return <div className="min-w-0">
    <section aria-labelledby="personal-heading" className="grid min-w-0 gap-6 py-8 lg:grid-cols-3 lg:gap-12">
      <div><h2 id="personal-heading" className="font-semibold">Personal information</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">The name shown on your KnockMail account.</p></div>
      <form onSubmit={saveName} aria-label="Personal information" aria-busy={savingName} className="min-w-0 lg:col-span-2">
        <fieldset disabled={savingName} className="grid min-w-0 gap-6">
          <legend className="sr-only">Personal information</legend>
          <div className="flex min-w-0 items-center gap-4"><Avatar size="lg" className="size-14 shrink-0" aria-hidden="true"><AvatarFallback className="text-lg">{initials}</AvatarFallback></Avatar><div className="min-w-0"><p className="break-words text-sm font-medium">{savedName}</p><p className="mt-1 break-all text-xs text-muted-foreground">{email}</p></div></div>
          <div className="grid gap-2"><Label htmlFor="account-name">Name</Label><Input id="account-name" name="name" value={name} onChange={event => { setName(event.target.value); setNameError(""); setNameSuccess(""); }} autoComplete="name" required maxLength={120} className="h-11" aria-invalid={!!nameError} aria-describedby={nameError ? "name-error" : "name-help"} /><p id="name-help" className="text-xs text-muted-foreground">Use 1–120 characters.</p></div>
          <div className="grid min-w-0 gap-2"><Label htmlFor="account-email">Email address</Label><InputGroup className="h-11"><InputGroupInput id="account-email" type="email" value={email} readOnly aria-describedby="email-help" /><InputGroupAddon align="inline-end"><MailIcon aria-hidden="true" /></InputGroupAddon></InputGroup><p id="email-help" className="text-xs leading-5 text-muted-foreground">Your sign-in email. Email changes aren’t available yet.</p></div>
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><Button type="button" variant="outline" className="min-h-11" disabled={name === savedName} onClick={() => { setName(savedName); setNameError(""); setNameSuccess(""); }}>Cancel</Button><Button type="submit" className="min-h-11" disabled={!name.trim() || name.trim() === savedName}>{savingName ? "Saving…" : "Save changes"}</Button></div>
        </fieldset>
        <p id="name-error" role="alert" className="mt-3 text-sm text-destructive">{nameError}</p><p role="status" className="mt-2 text-sm leading-6">{nameSuccess}</p>
      </form>
    </section>
    <Separator />
    <section aria-labelledby="password-heading" className="grid min-w-0 gap-6 py-8 lg:grid-cols-3 lg:gap-12">
      <div><h2 id="password-heading" className="font-semibold">Password & security</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">Update the password you use to sign in.</p></div>
      <form onSubmit={changePassword} aria-label="Change password" aria-busy={changingPassword} className="min-w-0 lg:col-span-2">
        <fieldset disabled={changingPassword} className="grid min-w-0 gap-5"><legend className="sr-only">Change password</legend>
          <PasswordField id="current-password" label="Current password" current value={current} onChange={value => editPassword(setCurrent, value)} error={passwordErrors.current} />
          <PasswordField id="new-password" label="New password" value={next} onChange={value => editPassword(setNext, value)} error={passwordErrors.next} help="Use 8–128 characters. Choose a password you don’t use elsewhere." />
          <PasswordField id="confirm-password" label="Confirm new password" value={confirm} onChange={value => editPassword(setConfirm, value)} error={passwordErrors.confirm} />
          <p className="text-xs leading-5 text-muted-foreground">Changing your password signs out your other sessions. This browser stays signed in.</p>
          <div className="flex justify-end"><Button type="submit" className="min-h-11 w-full sm:w-auto">{changingPassword ? "Changing password…" : "Change password"}</Button></div>
        </fieldset>
        <p role="alert" className="mt-3 text-sm text-destructive">{passwordErrors.form}</p><p role="status" className="mt-2 text-sm leading-6">{passwordSuccess}</p>
      </form>
    </section>
  </div>;
}
