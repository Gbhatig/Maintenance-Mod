
/** Never send password hashes (or other login secrets) to the browser. */
export function withoutSecrets<T>(value: T): T {
  if (Array.isArray(value)) return value.map((v) => withoutSecrets(v)) as unknown as T;
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const out: any = {};
    for (const [k, v] of Object.entries(value as any)) {
      if (k === 'passwordHash' || k === 'password_hash') continue;
      out[k] = withoutSecrets(v);
    }
    return out;
  }
  return value;
}
