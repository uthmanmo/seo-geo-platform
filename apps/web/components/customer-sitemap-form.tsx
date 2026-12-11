"use client";
import { useRef, useState, type SubmitEvent } from "react";
import { Button } from "./ui/button";
import { FIELD_CLASS } from "./ui/input";
import type { SitemapFormActions, SitemapReview } from "./customer-sitemap-form.types";

export const sitemapLabels = [
  "title",
  "intro",
  "urls",
  "reviewed",
  "preview",
  "result",
  "included",
  "excluded",
  "download",
  "busy",
  "error",
  "empty",
  "overLimit",
  "manual",
  "guide",
] as const;

/** Unmounted form; actions must independently authorize the workspace, site and active session. */
export function CustomerSitemapForm({
  labels,
  dir,
  actions,
}: {
  labels: Record<(typeof sitemapLabels)[number], string>;
  dir: "ltr" | "rtl";
  actions: SitemapFormActions;
}) {
  const [text, setText] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const [result, setResult] = useState<SitemapReview | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const revision = useRef(0);
  const active = useRef(false);
  const clear = () => {
    revision.current++;
    setResult(null);
    setMessage("");
  };
  function selected() {
    return {
      urls: text
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean),
      reviewed,
    };
  }
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current || !reviewed) return;
    const input = selected();
    clear();
    if (!input.urls.length) {
      setMessage(labels.empty);
      return;
    }
    if (input.urls.length > 1000) {
      setMessage(labels.overLimit);
      return;
    }
    const id = revision.current;
    active.current = true;
    setBusy(true);
    try {
      const next = await actions.preview(input);
      if (id !== revision.current) return;
      if (next.status === "ready_for_review") setResult(next);
      else
        setMessage(
          next.status === "over_limit"
            ? labels.overLimit
            : next.status === "no_eligible_urls"
              ? labels.empty
              : labels.error,
        );
    } catch {
      if (id === revision.current) setMessage(labels.error);
    } finally {
      active.current = false;
      setBusy(false);
    }
  }
  async function download() {
    if (!result || active.current || !reviewed) return;
    const id = revision.current;
    active.current = true;
    setBusy(true);
    setMessage("");
    try {
      const next = await actions.download(selected(), result.review);
      if (id !== revision.current) return;
      if (next.status !== "download_ready") {
        clear();
        setReviewed(false);
        setMessage(labels.error);
        return;
      }
      const object = URL.createObjectURL(
        new Blob([next.xml], { type: "application/xml; charset=utf-8" }),
      );
      try {
        const anchor = document.createElement("a");
        anchor.href = object;
        anchor.download = "sitemap.xml";
        anchor.click();
      } finally {
        setTimeout(() => {
          URL.revokeObjectURL(object);
        }, 1000);
      }
    } catch {
      if (id === revision.current) setMessage(labels.error);
    } finally {
      active.current = false;
      setBusy(false);
    }
  }
  const omitted = result ? Object.values(result.preview.excluded).reduce((a, b) => a + b, 0) : 0;
  return (
    <section
      dir={dir}
      className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-5 text-prism-fg"
    >
      <header>
        <h1 className="text-3xl font-semibold">{labels.title}</h1>
        <p className="text-prism-muted">{labels.intro}</p>
      </header>
      <form
        className="flex min-w-0 flex-col gap-4 rounded-prism-card border border-prism-border p-4 sm:p-6"
        onSubmit={(e) => {
          void submit(e);
        }}
      >
        <label className={FIELD_CLASS}>
          {labels.urls}
          <textarea
            required
            dir="ltr"
            rows={7}
            maxLength={200000}
            value={text}
            className="box-border w-full rounded-prism-input border border-prism-border bg-prism-bg p-3 text-base text-prism-fg"
            onChange={(e) => {
              clear();
              setReviewed(false);
              setText(e.currentTarget.value);
            }}
          />
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4 shrink-0"
            required
            checked={reviewed}
            onChange={(e) => {
              clear();
              setReviewed(e.currentTarget.checked);
            }}
          />
          {labels.reviewed}
        </label>
        <Button type="submit" disabled={busy} size="lg" className="self-start">
          {busy ? labels.busy : labels.preview}
        </Button>
      </form>
      {message ? (
        <p role="alert" className="text-sm text-prism-danger">
          {message}
        </p>
      ) : null}
      {result ? (
        <section
          aria-label={labels.result}
          className="min-w-0 rounded-prism-card border border-prism-border p-4 sm:p-6"
        >
          <h2 className="text-lg font-semibold">{labels.result}</h2>
          <p className="text-sm text-prism-muted">
            {labels.included} <bdi>{result.preview.total}</bdi> · {labels.excluded}{" "}
            <bdi>{omitted}</bdi>
          </p>
          <ul className="max-h-56 overflow-auto break-all ps-5 text-sm">
            {result.preview.items.map(({ url }) => (
              <li key={url} dir="ltr">
                {url}
              </li>
            ))}
          </ul>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => {
              void download();
            }}
          >
            {labels.download}
          </Button>
        </section>
      ) : null}
      <footer className="text-sm text-prism-muted">
        <p>{labels.manual}</p>
        <a
          className="underline"
          href="https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap"
        >
          {labels.guide}
        </a>
      </footer>
    </section>
  );
}
