import { fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { translate } from "@seo-geo/i18n";
import axe from "axe-core";
import { expect, it, vi } from "vitest";
import { SchemaPreviewForm, schemaPreviewLabelKeys } from "./schema-preview-form";

function labels(lang: "ar" | "en") {
  return Object.fromEntries(
    schemaPreviewLabelKeys.map((k) => [k, translate(lang, `schema.${k}`)]),
  ) as Parameters<typeof SchemaPreviewForm>[0]["labels"];
}
const output = {
  status: "ready",
  ruleVersion: "fixture-v1",
  previewText: '{"name":"</script> نص"}',
  validation: "preset_validated",
  google: {
    status: "eligibility_not_assessed",
    url: "https://developers.google.com/search/docs/appearance/structured-data/organization",
  },
  duplicateEvidence: "unavailable",
} as const;

type Preview = Parameters<typeof SchemaPreviewForm>[0]["preview"];
it.each(["ar", "en"] as const)(
  "%s form has accessible controls and renders directional text, not markup",
  async (lang) => {
    const copy = labels(lang);
    const preview = vi.fn<Preview>().mockResolvedValue(output);
    const direction = lang === "ar" ? "rtl" : "ltr";
    const { container } = render(
      <SchemaPreviewForm labels={copy} direction={direction} preview={preview} />,
    );
    fireEvent.change(screen.getByLabelText(copy.preset), { target: { value: "Organization" } });
    fireEvent.change(screen.getByLabelText(copy.page), {
      target: { value: "https://example.test/" },
    });
    fireEvent.change(screen.getByLabelText(copy.orgName), { target: { value: "شركة الاختبار" } });
    fireEvent.change(screen.getByLabelText(copy.orgUrl), {
      target: { value: "https://example.test/" },
    });
    fireEvent.click(screen.getByLabelText(copy.confirm));
    fireEvent.click(screen.getByRole("button", { name: copy.generate }));
    expect(preview).toHaveBeenCalledWith({
      page: "https://example.test/",
      confirmedVisibleContent: true,
      facts: { kind: "Organization", name: "شركة الاختبار", url: "https://example.test/" },
    });
    const region = await screen.findByRole("region", { name: copy.preview });
    expect(screen.getByRole("heading", { level: 1 }).closest("section")).toHaveAttribute(
      "dir",
      direction,
    );
    expect(within(region).getByText(output.previewText).closest("pre")).toHaveAttribute(
      "dir",
      "ltr",
    );
    expect(region.querySelector("script")).toBeNull();
    expect(within(region).getByRole("button", { name: copy.copy })).toBeEnabled();
    const report = await axe.run(container);
    expect(
      report.violations.filter(({ impact }) => impact === "serious" || impact === "critical"),
    ).toEqual([]);
  },
);

it("supports ordered breadcrumb fields and clears obsolete preview after editing", async () => {
  const copy = labels("en");
  const preview = vi.fn<Preview>().mockResolvedValue(output);
  render(<SchemaPreviewForm labels={copy} direction="ltr" preview={preview} />);
  fireEvent.change(screen.getByLabelText(copy.preset), { target: { value: "BreadcrumbList" } });
  expect(screen.getAllByRole("group")).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: copy.add }));
  expect(screen.getAllByRole("group")).toHaveLength(3);
  fireEvent.click(screen.getByRole("button", { name: copy.remove }));
  fireEvent.change(screen.getByLabelText(copy.page), {
    target: { value: "https://example.test/child" },
  });
  screen.getAllByRole("group").forEach((group, i) => {
    fireEvent.change(within(group).getByLabelText(copy.crumbLabel), {
      target: { value: i === 0 ? "Root" : "Child" },
    });
    fireEvent.change(within(group).getByLabelText(copy.crumbUrl), {
      target: { value: i === 0 ? "https://example.test/" : "https://example.test/child" },
    });
  });
  fireEvent.click(screen.getByLabelText(copy.confirm));
  fireEvent.click(screen.getByRole("button", { name: copy.generate }));
  await screen.findByRole("region", { name: copy.preview });
  fireEvent.change(screen.getByLabelText(copy.page), {
    target: { value: "https://example.test/new" },
  });
  expect(screen.getByLabelText(copy.confirm)).not.toBeChecked();
  await waitFor(() => {
    expect(screen.queryByRole("region", { name: copy.preview })).toBeNull();
  });
});
