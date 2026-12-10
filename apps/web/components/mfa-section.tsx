"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { postAuth } from "../lib/auth-client";
import { Button } from "./ui/button";
import { Notice } from "./ui/card";
import { FIELD_CLASS, Input } from "./ui/input";

export interface MfaLabels {
  title: string;
  enable: string;
  enabled: string;
  disable: string;
  scanQr: string;
  manualKey: string;
  confirmCode: string;
  recovery: string;
  recoveryDownload: string;
  recoveryRegenerate: string;
  recoveryRegenerateConfirm: string;
  cancel: string;
  errorInvalid: string;
  errorLocked: string;
  errorGeneric: string;
}

type Stage =
  | { name: "loading" }
  | { name: "off" }
  | { name: "enroll"; secret: string; otpauthUri: string }
  | { name: "codes"; codes: string[]; fresh: boolean }
  | { name: "on" };

/** The settings security section: enroll, show recovery codes once, regenerate, disable. */
export function MfaSection({ labels }: { labels: MfaLabels }) {
  const [stage, setStage] = useState<Stage>({ name: "loading" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void postAuth("mfa-status", {}).then((r) => {
      if (!live) return;
      if (r.status === 200) setStage(r.enabled === true ? { name: "on" } : { name: "off" });
      else setError(labels.errorGeneric);
    });
    return () => {
      live = false;
    };
  }, [labels.errorGeneric]);

  useEffect(() => {
    if (stage.name !== "enroll") return;
    let live = true;
    void QRCode.toDataURL(stage.otpauthUri, { margin: 1, width: 192 }).then((url) => {
      if (live) setQr(url);
    });
    return () => {
      live = false;
    };
  }, [stage]);

  const fail = (r: { status: number; code?: string }): void => {
    if (r.status === 429 || r.code === "auth.mfa_locked") setError(labels.errorLocked);
    else if (r.code === "auth.mfa_invalid") setError(labels.errorInvalid);
    else setError(labels.errorGeneric);
  };

  const startEnroll = async (): Promise<void> => {
    setBusy(true);
    const r = await postAuth("mfa-enroll-start", {});
    setBusy(false);
    if (r.status === 200 && r.secret !== undefined && r.otpauthUri !== undefined) {
      setError(null);
      setQr(null);
      setStage({ name: "enroll", secret: r.secret, otpauthUri: r.otpauthUri });
    } else fail(r);
  };

  const confirmEnroll = async (form: FormData): Promise<void> => {
    setBusy(true);
    const r = await postAuth("mfa-enroll-confirm", { code: form.get("code") });
    setBusy(false);
    if (r.status === 200 && r.recoveryCodes !== undefined) {
      setError(null);
      setStage({ name: "codes", codes: r.recoveryCodes, fresh: true });
    } else fail(r);
  };

  const withCode =
    (action: "mfa-disable" | "mfa-recovery-regenerate") =>
    async (form: FormData): Promise<void> => {
      setBusy(true);
      const r = await postAuth(action, { code: form.get("code") });
      setBusy(false);
      if (r.status === 200) {
        setError(null);
        if (action === "mfa-disable") setStage({ name: "off" });
        else if (r.recoveryCodes !== undefined)
          setStage({ name: "codes", codes: r.recoveryCodes, fresh: false });
      } else fail(r);
    };

  const download = (codes: string[]): void => {
    const blob = new Blob([codes.join("\n") + "\n"], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "rasad-recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  if (stage.name === "loading") return null;
  return (
    <div className="flex flex-col gap-4">
      {error === null ? null : <Notice tone="error">{error}</Notice>}
      {stage.name === "off" ? (
        <Button type="button" onClick={() => void startEnroll()} disabled={busy}>
          {labels.enable}
        </Button>
      ) : null}
      {stage.name === "enroll" ? (
        <>
          <p className="text-sm text-prism-muted">{labels.scanQr}</p>
          {qr === null ? null : (
            // The QR encodes the otpauth URI of the pending enrollment.
            <img src={qr} alt="" width={192} height={192} className="rounded-md" />
          )}
          <p className="text-sm text-prism-muted">
            {labels.manualKey} <code dir="ltr">{stage.secret}</code>
          </p>
          <form className="flex flex-col gap-4" action={(form) => void confirmEnroll(form)}>
            <label className={FIELD_CLASS}>
              {labels.confirmCode}
              <Input name="code" autoComplete="one-time-code" inputMode="numeric" required />
            </label>
            <div className="flex gap-2">
              <Button type="submit" disabled={busy}>
                {labels.enable}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setStage({ name: "off" });
                }}
              >
                {labels.cancel}
              </Button>
            </div>
          </form>
        </>
      ) : null}
      {stage.name === "codes" ? (
        <>
          <p className="text-sm text-prism-muted">{labels.recovery}</p>
          <ul dir="ltr" className="grid grid-cols-2 gap-1 text-sm">
            {stage.codes.map((c) => (
              <li key={c}>
                <code>{c}</code>
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                download(stage.codes);
              }}
            >
              {labels.recoveryDownload}
            </Button>
            <Button
              type="button"
              onClick={() => {
                setStage({ name: "on" });
              }}
            >
              {labels.enabled}
            </Button>
          </div>
        </>
      ) : null}
      {stage.name === "on" ? (
        <>
          <p className="text-sm text-prism-muted">{labels.enabled}</p>
          <form
            className="flex flex-col gap-4"
            action={(form) => void withCode("mfa-recovery-regenerate")(form)}
          >
            <label className={FIELD_CLASS}>
              {labels.recoveryRegenerateConfirm}
              <Input name="code" autoComplete="one-time-code" inputMode="numeric" required />
            </label>
            <div>
              <Button type="submit" variant="ghost" disabled={busy}>
                {labels.recoveryRegenerate}
              </Button>
            </div>
          </form>
          <form
            className="flex flex-col gap-4"
            action={(form) => void withCode("mfa-disable")(form)}
          >
            <label className={FIELD_CLASS}>
              {labels.confirmCode}
              <Input name="code" autoComplete="one-time-code" inputMode="numeric" required />
            </label>
            <div>
              <Button type="submit" variant="danger" disabled={busy}>
                {labels.disable}
              </Button>
            </div>
          </form>
        </>
      ) : null}
    </div>
  );
}
