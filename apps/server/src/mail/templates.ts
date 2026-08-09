/**
 * Transactional email bodies, rendered from this association's branding.
 *
 * Emails are the one surface that leaves the app, so nothing here may name a
 * particular association: every identity string comes from the branding
 * catalog (`settings/branding.ts`). `MailService.sendBranded()` resolves the
 * catalog once and hands it to these builders.
 *
 * Values are interpolated into HTML, so anything that originates with a user
 * (a display name, a role) goes through `esc()`. Branding is admin-configured
 * and validated on write, but it is escaped too — the cost is nil and it keeps
 * the rule "everything interpolated is escaped" easy to check.
 */

export type BrandingValues = Record<string, string>;

export interface EmailContent {
  subject: string;
  html: string;
}

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const esc = (value: string): string =>
  String(value ?? '').replace(/[&<>"']/g, (ch) => ESCAPES[ch]);

/** Short name, with the full name as a fallback so a header is never blank. */
export function brandName(brand: BrandingValues): string {
  return brand['brand.name']?.trim() || brand['brand.fullName']?.trim() || '';
}

/**
 * Absolute URL for an image referenced in an email. The catalog stores logos
 * as either a site-relative path or an absolute URL; a mail client has no
 * origin to resolve the former against, so it has to be joined to the site URL.
 */
function absoluteUrl(brand: BrandingValues, value: string): string {
  const raw = value?.trim() ?? '';
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  const site = (brand['brand.siteUrl'] ?? '').trim().replace(/\/$/, '');
  return site ? `${site}${raw.startsWith('/') ? '' : '/'}${raw}` : '';
}

/**
 * Shared chrome: the association's logo and name above the message, and a
 * footer identifying who sent it. Kept to table-free inline CSS, which is the
 * safe subset across mail clients.
 */
function layout(brand: BrandingValues, bodyHtml: string): string {
  const name = brandName(brand);
  const logo = absoluteUrl(brand, brand['brand.logoUrl'] ?? '');
  const site = (brand['brand.siteUrl'] ?? '').trim().replace(/\/$/, '');
  const primary = /^#[0-9a-fA-F]{6}$/.test(brand['brand.color.primary'] ?? '')
    ? brand['brand.color.primary']
    : '#6E1423';

  const header = [
    logo
      ? `<img src="${esc(logo)}" alt="" width="48" height="48" style="display:block;border:0;border-radius:8px" />`
      : '',
    name
      ? `<div style="font:600 18px/1.3 -apple-system,Segoe UI,Roboto,sans-serif;color:${esc(primary)};margin-top:10px">${esc(name)}</div>`
      : '',
  ]
    .filter(Boolean)
    .join('');

  const footer = [
    name ? `Sent by ${esc(name)}.` : '',
    site
      ? `<a href="${esc(site)}" style="color:${esc(primary)}">${esc(site.replace(/^https?:\/\//, ''))}</a>`
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  return `<div style="max-width:560px;margin:0 auto;padding:24px;font:400 15px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;color:#22303C">
  ${header ? `<div style="margin-bottom:24px">${header}</div>` : ''}
  ${bodyHtml}
  ${footer ? `<hr style="border:0;border-top:1px solid #E5E7EB;margin:28px 0 14px" /><div style="font-size:13px;color:#6B7280">${footer}</div>` : ''}
</div>`;
}

function button(label: string, url: string, brand: BrandingValues): string {
  const primary = /^#[0-9a-fA-F]{6}$/.test(brand['brand.color.primary'] ?? '')
    ? brand['brand.color.primary']
    : '#6E1423';
  return `<p style="margin:24px 0"><a href="${esc(url)}" style="background:${esc(primary)};color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;display:inline-block;font-weight:600">${esc(label)}</a></p>
  <p style="font-size:13px;color:#6B7280">If the button doesn't work, paste this into your browser:<br /><span style="word-break:break-all">${esc(url)}</span></p>`;
}

export function passwordResetEmail(
  brand: BrandingValues,
  { userName, resetUrl }: { userName?: string | null; resetUrl: string },
): EmailContent {
  const name = brandName(brand);
  const greeting = userName ? `Hello ${esc(userName)},` : 'Hello,';

  return {
    subject: name ? `Reset your ${name} password` : 'Reset your password',
    html: layout(
      brand,
      `<p>${greeting}</p>
  <p>We received a request to reset your${name ? ` ${esc(name)}` : ''} password. The link below is valid for 1 hour.</p>
  ${button('Reset your password', resetUrl, brand)}
  <p>If you didn't request this, you can safely ignore this email.</p>`,
    ),
  };
}

export function accountInviteEmail(
  brand: BrandingValues,
  {
    userName,
    role,
    inviteUrl,
  }: { userName: string; role: string; inviteUrl: string },
): EmailContent {
  const name = brandName(brand);
  const portal = name ? `the ${esc(name)} portal` : 'the members portal';

  return {
    subject: name
      ? `You have been invited to the ${name} portal`
      : 'You have been invited to the members portal',
    html: layout(
      brand,
      `<p>Hello ${esc(userName)},</p>
  <p>An administrator created a <strong>${esc(role)}</strong> account for you on ${portal}.</p>
  <p>Set your password using the link below (valid for 7 days).</p>
  ${button('Set your password', inviteUrl, brand)}
  <p>If you weren't expecting this, you can ignore this email.</p>`,
    ),
  };
}
