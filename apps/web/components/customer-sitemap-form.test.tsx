import { fireEvent, render, screen } from "@testing-library/react";
import { translate } from "@seo-geo/i18n";
import axe from "axe-core";
import { expect, it, vi } from "vitest";
import { CustomerSitemapForm, sitemapLabels } from "./customer-sitemap-form";
import type { SitemapFormActions } from "./customer-sitemap-form.types";
const url = "https://example.test/";
const reviewed = {
  status: "ready_for_review",
  review: "fixture-revision",
  preview: {
    total: 1,
    excluded: {
      invalid_url: 0,
      non_indexable: 0,
      unconfirmed_canonical: 0,
      review_required: 0,
      duplicate: 0,
    },
    items: [{ url, source: "unverified_import", lastmod: null }],
  },
} as const;
function copy(lang: "ar" | "en") {
  return Object.fromEntries(
    sitemapLabels.map((key) => [key, translate(lang, `sitemapTool.${key}`)]),
  ) as Parameters<typeof CustomerSitemapForm>[0]["labels"];
}
it.each(["ar", "en"] as const)(
  "%s: isolates preview affordances and clears confirmation when the URL list changes",
  async (lang) => {
    const labels = copy(lang);
    const preview = vi
      .fn<SitemapFormActions["preview"]>()
      .mockResolvedValue({
        ...reviewed,
        preview: { ...reviewed.preview, items: [...reviewed.preview.items] },
      });
    const download = vi
      .fn<SitemapFormActions["download"]>()
      .mockResolvedValue({ status: "confirmation_required" });
    const dir = lang === "ar" ? "rtl" : "ltr";
    const { container } = render(
      <CustomerSitemapForm labels={labels} dir={dir} actions={{ preview, download }} />,
    );
    expect(screen.getByRole("heading", { level: 1 }).closest("section")).toHaveAttribute(
      "dir",
      dir,
    );
    expect(screen.queryByRole("button", { name: labels.download })).toBeNull();
    fireEvent.change(screen.getByLabelText(labels.urls), { target: { value: url } });
    fireEvent.click(screen.getByLabelText(labels.reviewed));
    fireEvent.click(screen.getByRole("button", { name: labels.preview }));
    const btn = await screen.findByRole("button", { name: labels.download });
    expect(preview).toHaveBeenCalledWith({ urls: [url], reviewed: true });
    expect(download).not.toHaveBeenCalled();
    const report = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(
      report.violations.filter(({ impact }) => impact === "serious" || impact === "critical"),
    ).toEqual([]);
    if (lang === "en") {
      fireEvent.click(btn);
      await screen.findByRole("alert");
      expect(download).toHaveBeenCalledWith({ urls: [url], reviewed: true }, reviewed.review);
    } else {
      fireEvent.change(screen.getByLabelText(labels.urls), { target: { value: `${url}other` } });
    }
    expect(screen.queryByRole("button", { name: labels.download })).toBeNull();
    expect(screen.getByLabelText(labels.reviewed)).not.toBeChecked();
  },
);
