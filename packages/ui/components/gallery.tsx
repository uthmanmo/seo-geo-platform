import {
  Alert,
  AppDialog,
  AppMenu,
  AppTabs,
  AppTooltip,
  Avatar,
  Badge,
  Banner,
  Breadcrumb,
  Button,
  Card,
  CheckboxField,
  Chip,
  CodeBlock,
  DataTable,
  Drawer,
  EmptyState,
  ErrorState,
  IconButton,
  Pagination,
  PasswordInput,
  ProgressBar,
  RadioFields,
  ScoreRing,
  SelectField,
  Skeleton,
  StatCard,
  Stepper,
  TextAreaField,
  TextInput,
  ToastRegion,
  Toggle,
} from "./kit";

/** All P0 component states in one tree for axe and review. Strings here are gallery fixtures. */
export function ComponentGallery({
  lang = "en",
  dir = "ltr",
}: {
  lang?: "en" | "ar";
  dir?: "ltr" | "rtl";
}) {
  return (
    <div lang={lang} dir={dir}>
      <Button variant="primary">Save</Button>
      <Button isDisabled>Disabled</Button>
      <Button isPending>Wait</Button>
      <Button variant="danger">Delete</Button>
      <IconButton label="Close">×</IconButton>
      <TextInput label="Email" />
      <TextInput label="Site" error="Enter a public site." />
      <PasswordInput label="Password" />
      <TextAreaField label="Notes" />
      <CheckboxField label="Accept terms" />
      <RadioFields label="Audience" options={["Own", "Clients"]} />
      <Toggle label="Reduce motion" />
      <SelectField label="Market" options={["SA", "AE"]} />
      <AppDialog title="Confirm">
        <p>Archive this site.</p>
      </AppDialog>
      <Drawer title="Details" />
      <AppMenu label="More" items={["Edit", "Archive"]} />
      <AppTooltip label="Help" tip="What this metric means." />
      <AppTabs
        tabs={[
          { id: "one", label: "Today", body: "Today body" },
          { id: "two", label: "Sites", body: "Sites body" },
        ]}
      />
      <Alert tone="info">Checking the site.</Alert>
      <Alert tone="danger">The check failed.</Alert>
      <Banner>Maintenance tonight.</Banner>
      <ToastRegion message="Saved." />
      <Badge>New</Badge>
      <Chip>SEO</Chip>
      <Card title="Site">example.com</Card>
      <StatCard label="Pages" value="12" />
      <ScoreRing label="Score" value={40} />
      <ProgressBar label="Setup" value={50} />
      <Skeleton />
      <EmptyState title="No sites yet" action="Add a site" />
      <ErrorState title="Could not load" />
      <Avatar name="Samira" />
      <Breadcrumb items={["Home", "Sites"]} />
      <Pagination page={1} pages={3} />
      <Stepper steps={["Account", "Workspace"]} current={0} />
      <DataTable caption="Sites" rows={[{ name: "example.com", value: "12" }]} />
      <CodeBlock code="lang=ar" />
    </div>
  );
}
