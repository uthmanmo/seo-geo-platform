# Staged Schema preview form

This component is not mounted or linked. Its caller must provide a scoped preview action; it has no transport of its own. The form supports the three approved presets, requires visible-content confirmation and invalidates the current preview and confirmation on edits. JSON-LD renders as text in a left-to-right code block and copies only on explicit user action. The form publishes and stores nothing.

Local fixtures exercise both reading directions, submitted fields, breadcrumb ordering, text-only output and accessible controls. A local Chromium harness rendered the actual component with Prism tokens at 390 and 1024 pixels with fictional inputs. No page overflow was observed. Arabic catalog entries are queued for native review. Mounting or releasing remains a separate step; do not expose the preview action without trusted request/session binding and the workspace/site check.
