export interface AdminLink {
  href: string;
  label: string;
}

export function AdminNav({ label, items }: { label: string; items: readonly AdminLink[] }) {
  return (
    <nav aria-label={label}>
      <ul>
        {items.map((item) => (
          <li key={item.href}>
            <a href={item.href}>{item.label}</a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
