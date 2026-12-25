// Localized privacy policy pages. Uses VITE_SITE_URL (e.g. a Cloudflare Pages
// https://<project>.pages.dev deployment) when provided at build time; otherwise
// defaults to the canonical getemailops.com paths.
import type { Language } from '../i18n/resources';

const CUSTOM_SITE = (import.meta.env.VITE_SITE_URL as string | undefined)?.trim().replace(/\/+$/, '');

const PRIVACY_POLICY_URLS: Record<Language, string> = {
  en: 'https://getemailops.com/en/privacy/',
  es: 'https://getemailops.com/privacy/',
  fr: 'https://getemailops.com/fr/privacy/',
  de: 'https://getemailops.com/de/privacy/',
};

export function privacyPolicyUrl(language: Language): string {
  if (CUSTOM_SITE && CUSTOM_SITE.startsWith('https://')) {
    return `${CUSTOM_SITE}/privacy.html`;
  }
  return PRIVACY_POLICY_URLS[language];
}
