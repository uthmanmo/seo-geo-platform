import type { createSchemaPreviewService } from "../lib/schema-preview-service";
type Result = Awaited<ReturnType<ReturnType<typeof createSchemaPreviewService>>>;
export type SchemaFormPreview = (input: {
  page: string;
  confirmedVisibleContent: boolean;
  facts: unknown;
}) => Promise<Result>;
