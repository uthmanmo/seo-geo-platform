import { useState, type ReactNode } from "react";
import {
  Button as AriaButton,
  CheckboxButton,
  CheckboxField as AriaCheckboxField,
  Dialog,
  DialogTrigger,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  Modal,
  ModalOverlay,
  Popover,
  RadioButton,
  RadioField,
  RadioGroup,
  Select,
  SelectValue,
  SwitchButton,
  SwitchField,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  TextArea,
  TextField,
  Menu,
  MenuItem,
  MenuTrigger,
  Tooltip,
  TooltipTrigger,
} from "react-aria-components";
import "./components.css";

export function Button({
  children,
  variant = "secondary",
  isDisabled,
  isPending,
}: {
  children: ReactNode;
  variant?: "primary" | "secondary" | "danger";
  isDisabled?: boolean;
  isPending?: boolean;
}) {
  return (
    <AriaButton
      className="ui-button"
      data-variant={variant}
      {...(isDisabled === true || isPending === true ? { isDisabled: true } : {})}
    >
      {isPending ? "…" : children}
    </AriaButton>
  );
}

export function IconButton({ label, children }: { label: string; children: ReactNode }) {
  return (
    <AriaButton className="ui-icon-button" aria-label={label}>
      {children}
    </AriaButton>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="ui-field">
      <span>{label}</span>
      {children}
      {hint ? <span className="ui-hint">{hint}</span> : null}
      {error ? (
        <span className="ui-error" role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}

export function TextInput({ label, error }: { label: string; error?: string }) {
  return (
    <TextField className="ui-field" isInvalid={error !== undefined}>
      <Label>{label}</Label>
      <Input className="ui-input" />
      {error ? (
        <span className="ui-error" role="alert">
          {error}
        </span>
      ) : null}
    </TextField>
  );
}

export function PasswordInput({ label }: { label: string }) {
  const [value, setValue] = useState("");
  const score = Math.min(4, Math.floor(value.length / 3));
  return (
    <TextField className="ui-field" value={value} onChange={setValue}>
      <Label>{label}</Label>
      <Input className="ui-input" type="password" />
      <div className="ui-meter" aria-hidden="true">
        <span style={{ inlineSize: `${String(score * 25)}%` }} />
      </div>
    </TextField>
  );
}

export function TextAreaField({ label }: { label: string }) {
  return (
    <TextField className="ui-field">
      <Label>{label}</Label>
      <TextArea className="ui-input" />
    </TextField>
  );
}

export function CheckboxField({ label }: { label: string }) {
  return (
    <AriaCheckboxField className="ui-field">
      <CheckboxButton className="ui-button">{label}</CheckboxButton>
    </AriaCheckboxField>
  );
}

export function RadioFields({ label, options }: { label: string; options: readonly string[] }) {
  return (
    <RadioGroup className="ui-field" aria-label={label}>
      <Label>{label}</Label>
      {options.map((option) => (
        <RadioField key={option} value={option}>
          <RadioButton className="ui-button">{option}</RadioButton>
        </RadioField>
      ))}
    </RadioGroup>
  );
}

export function Toggle({ label }: { label: string }) {
  return (
    <SwitchField>
      <SwitchButton className="ui-button">{label}</SwitchButton>
    </SwitchField>
  );
}

export function SelectField({ label, options }: { label: string; options: readonly string[] }) {
  return (
    <Select className="ui-field" placeholder={label}>
      <Label>{label}</Label>
      <AriaButton className="ui-select">
        <SelectValue />
      </AriaButton>
      <Popover className="ui-popover">
        <ListBox>
          {options.map((option) => (
            <ListBoxItem key={option} id={option} className="ui-menu-item">
              {option}
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </Select>
  );
}

export function ComboField({ label, options }: { label: string; options: readonly string[] }) {
  return <SelectField label={label} options={options} />;
}

export function AppDialog({ title, children }: { title: string; children: ReactNode }) {
  return (
    <DialogTrigger>
      <AriaButton className="ui-button">{title}</AriaButton>
      <ModalOverlay className="ui-overlay" isDismissable>
        <Modal className="ui-dialog">
          <Dialog>
            {({ close }) => (
              <>
                <h2>{title}</h2>
                {children}
                <AriaButton className="ui-button" onPress={close}>
                  OK
                </AriaButton>
              </>
            )}
          </Dialog>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  );
}

export function Drawer({ title }: { title: string }) {
  return (
    <DialogTrigger>
      <AriaButton className="ui-button">{title}</AriaButton>
      <ModalOverlay className="ui-overlay" isDismissable>
        <Modal className="ui-sheet">
          <Dialog>
            <h2>{title}</h2>
          </Dialog>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  );
}

export function AppMenu({ label, items }: { label: string; items: readonly string[] }) {
  return (
    <MenuTrigger>
      <AriaButton className="ui-button">{label}</AriaButton>
      <Popover className="ui-popover">
        <Menu>
          {items.map((item) => (
            <MenuItem key={item} id={item} className="ui-menu-item">
              {item}
            </MenuItem>
          ))}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}

export function AppTooltip({ label, tip }: { label: string; tip: string }) {
  return (
    <TooltipTrigger delay={0}>
      <AriaButton className="ui-button">{label}</AriaButton>
      <Tooltip className="ui-popover">{tip}</Tooltip>
    </TooltipTrigger>
  );
}

export function AppTabs({
  tabs,
}: {
  tabs: readonly { id: string; label: string; body: string }[];
}) {
  return (
    <Tabs>
      <TabList className="ui-tabs" aria-label="Sections">
        {tabs.map((tab) => (
          <Tab key={tab.id} id={tab.id} className="ui-tab">
            {tab.label}
          </Tab>
        ))}
      </TabList>
      {tabs.map((tab) => (
        <TabPanel key={tab.id} id={tab.id}>
          {tab.body}
        </TabPanel>
      ))}
    </Tabs>
  );
}

export function Alert({
  tone,
  children,
}: {
  tone: "info" | "success" | "danger";
  children: ReactNode;
}) {
  return (
    <div className="ui-alert ui-card" role="status" data-tone={tone}>
      {children}
    </div>
  );
}

export function Banner({ children }: { children: ReactNode }) {
  return (
    <div className="ui-card" role="status">
      {children}
    </div>
  );
}

export function ToastRegion({ message }: { message: string }) {
  return (
    <div className="ui-toast-region" role="status">
      <div className="ui-card">{message}</div>
    </div>
  );
}

export function Badge({ children }: { children: ReactNode }) {
  return <span className="ui-badge">{children}</span>;
}

export function Chip({ children }: { children: ReactNode }) {
  return <span className="ui-chip">{children}</span>;
}

export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="ui-card">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

export function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <section className="ui-stat">
      <p className="ui-hint">{label}</p>
      <p>{value}</p>
    </section>
  );
}

export function ScoreRing({ label, value }: { label: string; value: number }) {
  return (
    <svg
      className="ui-score"
      viewBox="0 0 40 40"
      role="img"
      aria-label={`${label} ${String(value)}`}
    >
      <circle cx="20" cy="20" r="16" fill="none" stroke="var(--surface-2)" strokeWidth="4" />
      <circle
        cx="20"
        cy="20"
        r="16"
        fill="none"
        stroke="var(--violet-600)"
        strokeWidth="4"
        pathLength={100}
        strokeDasharray={`${String(value)} 100`}
      />
      <text x="20" y="22" textAnchor="middle" fontSize="8">
        {value}
      </text>
    </svg>
  );
}

export function ProgressBar({ label, value }: { label: string; value: number }) {
  return (
    <div
      className="ui-meter"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
    >
      <span style={{ inlineSize: `${String(value)}%` }} />
    </div>
  );
}

export function Skeleton() {
  return <div className="ui-skeleton" aria-hidden="true" />;
}

export function EmptyState({ title, action }: { title: string; action: string }) {
  return (
    <div className="ui-card">
      <h3>{title}</h3>
      <AriaButton className="ui-button ui-button-primary">{action}</AriaButton>
    </div>
  );
}

export function ErrorState({ title }: { title: string }) {
  return (
    <div className="ui-card" role="alert">
      <h3>{title}</h3>
    </div>
  );
}

export function Avatar({ name }: { name: string }) {
  const initial = name.slice(0, 1);
  return (
    <span className="ui-badge" aria-label={name}>
      {initial}
    </span>
  );
}

export function Breadcrumb({ items }: { items: readonly string[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ol>
    </nav>
  );
}

export function Pagination({ page, pages }: { page: number; pages: number }) {
  return (
    <nav aria-label="Pagination">
      <span>
        {page} / {pages}
      </span>
    </nav>
  );
}

export function Stepper({ steps, current }: { steps: readonly string[]; current: number }) {
  return (
    <ol aria-label="Steps">
      {steps.map((step, index) => (
        <li key={step} aria-current={index === current ? "step" : undefined}>
          {step}
        </li>
      ))}
    </ol>
  );
}

export function DataTable({
  caption,
  rows,
}: {
  caption: string;
  rows: readonly { name: string; value: string }[];
}) {
  return (
    <table className="ui-table">
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">
            <button type="button" className="ui-page-button">
              Name
            </button>
          </th>
          <th scope="col">Value</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.name}>
            <td>{row.name}</td>
            <td>{row.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function CodeBlock({ code }: { code: string }) {
  return (
    <pre>
      <code>{code}</code>
    </pre>
  );
}
