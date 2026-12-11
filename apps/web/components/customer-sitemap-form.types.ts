import type { createCustomerSitemapService } from "../lib/customer-sitemap-service";
type Service = ReturnType<typeof createCustomerSitemapService>;
export interface SitemapFormInput {
  urls: string[];
  reviewed: boolean;
}
export interface SitemapFormActions {
  preview: (input: SitemapFormInput) => ReturnType<Service["preview"]>;
  download: (input: SitemapFormInput, review: string) => ReturnType<Service["download"]>;
}
export type SitemapReview = Extract<
  Awaited<ReturnType<Service["preview"]>>,
  { status: "ready_for_review" }
>;
