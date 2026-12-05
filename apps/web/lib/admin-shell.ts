export const ADMIN_SECTIONS = [
  { id: "users", path: "/admin/users", labelKey: "admin.users.title" },
  { id: "workspaces", path: "/admin/workspaces", labelKey: "admin.workspaces.title" },
  { id: "flags", path: "/admin/flags", labelKey: "admin.flags.title" },
  { id: "jobs", path: "/admin/jobs", labelKey: "admin.jobs.title" },
  { id: "audit", path: "/admin/audit", labelKey: "admin.audit.title" },
] as const;
