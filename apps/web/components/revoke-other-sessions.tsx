"use client";

import { useRef } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "./ui/button";

function ConfirmButtons({
  label,
  cancel,
  close,
}: {
  label: string;
  cancel: string;
  close: () => void;
}) {
  const { pending } = useFormStatus();
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" type="button" onClick={close} autoFocus disabled={pending}>
        {cancel}
      </Button>
      <Button
        variant="danger"
        type="submit"
        name="confirm"
        value="yes"
        disabled={pending}
        className="h-auto min-h-9 whitespace-normal py-1.5"
      >
        {label}
      </Button>
    </div>
  );
}

type Submission = Promise<void>;

export function RevokeOtherSessions({
  action,
  label,
  warning,
  cancel,
}: {
  action: (form: FormData) => Submission;
  label: string;
  warning: string;
  cancel: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button
        variant="secondary"
        className="h-auto min-h-9 self-start whitespace-normal py-1.5"
        onClick={() => dialog.current?.showModal()}
      >
        {label}
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby="revoke-other-title"
        aria-describedby="revoke-other-warning"
        className="m-auto box-border overflow-y-auto rounded-prism-card border border-prism-border bg-prism-bg p-5 text-prism-fg backdrop:bg-black/45"
        style={{
          inlineSize: "min(26rem, calc(100dvw - 2rem))",
          maxBlockSize: "calc(100dvh - 2rem)",
        }}
      >
        <form action={action} className="flex flex-col gap-4">
          <h3 id="revoke-other-title" className="font-semibold">
            {label}
          </h3>
          <p id="revoke-other-warning">{warning}</p>
          <ConfirmButtons label={label} cancel={cancel} close={() => dialog.current?.close()} />
        </form>
      </dialog>
    </>
  );
}
