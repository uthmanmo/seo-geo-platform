"use client";

import { useRef, useState, type SubmitEvent } from "react";
import type { createSchemaPreviewService } from "../lib/schema-preview-service";
import { Button } from "./ui/button";
import { CopyButton } from "./ui/copy-button";
import { FIELD_CLASS, Input } from "./ui/input";

type Result = Awaited<ReturnType<ReturnType<typeof createSchemaPreviewService>>>;
type Preset = "Article" | "Organization" | "BreadcrumbList";
const keys = [
  "title",
  "intro",
  "preset",
  "article",
  "organization",
  "breadcrumbs",
  "page",
  "headline",
  "author",
  "authorType",
  "person",
  "published",
  "modified",
  "orgName",
  "orgUrl",
  "crumb",
  "crumbLabel",
  "crumbUrl",
  "add",
  "remove",
  "confirm",
  "generate",
  "busy",
  "invalid",
  "unavailable",
  "preview",
  "copy",
  "copied",
  "google",
  "googleGuide",
  "confirmError",
] as const;
export const schemaPreviewLabelKeys = keys;
const fieldStyle =
  "h-11 rounded-prism-input border border-prism-border bg-prism-bg px-3 text-base text-prism-fg";

/** Staged UI only. The caller supplies labels and a tenant-authorized preview action. */
export function SchemaPreviewForm({
  labels,
  direction,
  preview,
}: {
  labels: Record<(typeof keys)[number], string>;
  direction: "ltr" | "rtl";
  preview: (input: {
    page: string;
    confirmedVisibleContent: boolean;
    facts: unknown;
  }) => Promise<Result>;
}) {
  const [preset, setPreset] = useState<Preset>("Article");
  const [itemCount, setItemCount] = useState(2);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const epoch = useRef(0);
  const active = useRef(false);
  const clear = () => {
    epoch.current++;
    setResult(null);
  };
  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (active.current) return;
    active.current = true;
    const rev = ++epoch.current;
    setResult(null);
    setBusy(true);
    const data = new FormData(e.currentTarget);
    const str = (key: string) => {
      const value = data.get(key);
      return typeof value === "string" ? value : "";
    };
    const facts =
      preset === "Article"
        ? {
            kind: preset,
            headline: str("headline"),
            author: { type: str("authorType"), name: str("author") },
            datePublished: str("published") || undefined,
            dateModified: str("modified") || undefined,
          }
        : preset === "Organization"
          ? { kind: preset, name: str("orgName"), url: str("orgUrl") }
          : {
              kind: preset,
              items: Array.from({ length: itemCount }, (_, i) => ({
                label: str(`label${String(i)}`),
                url: str(`url${String(i)}`),
              })),
            };
    try {
      const next = await preview({
        page: str("page"),
        confirmedVisibleContent: data.get("confirmed") === "on",
        facts,
      });
      if (rev === epoch.current) setResult(next);
    } catch {
      if (rev === epoch.current) setResult({ status: "unavailable" });
    } finally {
      active.current = false;
      setBusy(false);
    }
  }
  const help =
    result?.status === "invalid_facts"
      ? labels.invalid
      : result?.status === "confirmation_required"
        ? labels.confirmError
        : result && result.status !== "ready"
          ? labels.unavailable
          : null;
  return (
    <section
      dir={direction}
      className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-6 text-prism-fg"
    >
      <header>
        <h1 className="text-3xl font-semibold">{labels.title}</h1>
        <p className="mt-2 text-prism-muted">{labels.intro}</p>
      </header>
      <form
        className="flex flex-col gap-4 rounded-prism-card border border-prism-border bg-prism-bg p-4 sm:p-6"
        onSubmit={(e) => {
          void submit(e);
        }}
        onChange={(event) => {
          clear();
          if (!(event.target instanceof HTMLInputElement && event.target.name === "confirmed"))
            setConfirmed(false);
        }}
      >
        <label className={FIELD_CLASS}>
          {labels.preset}
          <select
            className={fieldStyle}
            value={preset}
            onChange={(e) => {
              const value = e.target.value;
              if (value === "Article" || value === "Organization" || value === "BreadcrumbList")
                setPreset(value);
            }}
          >
            <option value="Article">{labels.article}</option>
            <option value="Organization">{labels.organization}</option>
            <option value="BreadcrumbList">{labels.breadcrumbs}</option>
          </select>
        </label>
        <label className={FIELD_CLASS}>
          {labels.page}
          <Input name="page" dir="ltr" type="url" maxLength={2048} required />
        </label>
        {preset === "Article" ? (
          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
            <label className={`${FIELD_CLASS} sm:col-span-2`}>
              {labels.headline}
              <Input name="headline" dir="auto" maxLength={320} required />
            </label>
            <label className={FIELD_CLASS}>
              {labels.author}
              <Input name="author" dir="auto" maxLength={320} required />
            </label>
            <label className={FIELD_CLASS}>
              {labels.authorType}
              <select className={fieldStyle} name="authorType">
                <option value="Person">{labels.person}</option>
                <option value="Organization">{labels.organization}</option>
              </select>
            </label>
            <label className={`${FIELD_CLASS} min-w-0`}>
              {labels.published}
              <Input name="published" type="date" dir="ltr" />
            </label>
            <label className={`${FIELD_CLASS} min-w-0`}>
              {labels.modified}
              <Input name="modified" type="date" dir="ltr" />
            </label>
          </div>
        ) : preset === "Organization" ? (
          <>
            <label className={FIELD_CLASS}>
              {labels.orgName}
              <Input name="orgName" dir="auto" maxLength={320} required />
            </label>
            <label className={FIELD_CLASS}>
              {labels.orgUrl}
              <Input name="orgUrl" dir="ltr" type="url" maxLength={2048} required />
            </label>
          </>
        ) : (
          <>
            {Array.from({ length: itemCount }, (_, i) => (
              <fieldset
                key={i}
                className="grid min-w-0 gap-3 rounded-prism-input border border-prism-border p-3 sm:grid-cols-2"
              >
                <legend className="px-1 text-sm font-medium">
                  {labels.crumb} {i + 1}
                </legend>
                <label className={`${FIELD_CLASS} min-w-0`}>
                  {labels.crumbLabel}
                  <Input name={`label${String(i)}`} dir="auto" maxLength={320} required />
                </label>
                <label className={`${FIELD_CLASS} min-w-0`}>
                  {labels.crumbUrl}
                  <Input name={`url${String(i)}`} dir="ltr" type="url" maxLength={2048} required />
                </label>
              </fieldset>
            ))}
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                disabled={itemCount === 20}
                onClick={() => {
                  clear();
                  setConfirmed(false);
                  setItemCount((n) => Math.min(20, n + 1));
                }}
              >
                {labels.add}
              </Button>
              <Button
                variant="ghost"
                disabled={itemCount === 2}
                onClick={() => {
                  clear();
                  setConfirmed(false);
                  setItemCount((n) => Math.max(2, n - 1));
                }}
              >
                {labels.remove}
              </Button>
            </div>
          </>
        )}
        <label className="flex items-start gap-2 text-sm">
          <input
            name="confirmed"
            type="checkbox"
            className="mt-1 h-4 w-4 shrink-0"
            checked={confirmed}
            onChange={(event) => {
              setConfirmed(event.currentTarget.checked);
            }}
            required
          />
          {labels.confirm}
        </label>
        <Button type="submit" size="lg" className="self-start" disabled={busy}>
          {busy ? labels.busy : labels.generate}
        </Button>
        {help ? (
          <p role="alert" className="text-sm text-prism-danger">
            {help}
          </p>
        ) : null}
      </form>
      {result?.status === "ready" ? (
        <section
          className="min-w-0 rounded-prism-card border border-prism-border bg-prism-bg p-4 sm:p-6"
          aria-label={labels.preview}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">{labels.preview}</h2>
            <CopyButton
              key={result.previewText}
              text={result.previewText}
              label={labels.copy}
              copiedLabel={labels.copied}
            />
          </div>
          <pre
            dir="ltr"
            className="my-3 max-h-80 overflow-auto whitespace-pre-wrap break-all rounded-prism-input bg-prism-track p-3 text-sm"
          >
            <code>{result.previewText}</code>
          </pre>
          <p className="text-sm text-prism-muted">{labels.google}</p>
          <a href={result.google.url} className="text-sm underline">
            {labels.googleGuide}
          </a>
        </section>
      ) : null}
    </section>
  );
}
