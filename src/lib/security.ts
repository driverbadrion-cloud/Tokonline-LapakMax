const PASSWORD_SALT = 'tokoonline_salt_v1:';

export async function hashPassword(plain: string): Promise<string> {
  const data = new TextEncoder().encode(`${PASSWORD_SALT}${plain}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
