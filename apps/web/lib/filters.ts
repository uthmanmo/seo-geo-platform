function params(search: string): URLSearchParams {
  const value = search.startsWith("?") ? search.slice(1) : search;
  return new URLSearchParams(value);
}

export function withFilter(search: string, key: string, value: string): string {
  const next = params(search);
  next.set(`f[${key}]`, value);
  const query = next.toString();
  return query.length === 0 ? "" : `?${query}`;
}

export function withoutFilter(search: string, key: string): string {
  const next = params(search);
  next.delete(`f[${key}]`);
  const query = next.toString();
  return query.length === 0 ? "" : `?${query}`;
}

export function readFilter(search: string, key: string): string | null {
  return params(search).get(`f[${key}]`);
}
