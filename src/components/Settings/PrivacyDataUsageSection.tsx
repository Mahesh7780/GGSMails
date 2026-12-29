import { open as openExternal } from '@tauri-apps/plugin-shell';
import { useTranslation } from 'react-i18next';
import { FALLBACK_LANGUAGE, isSupportedLanguage } from '@/i18n/resources';
import { errorText } from '@/lib/errors';
import { privacyPolicyUrl } from '@/lib/privacyPolicy';
import { useLogStore } from '@/stores/logStore';

const GOOGLE_SCOPES = [
  {
    scope: 'https://www.googleapis.com/auth/gmail.modify',
    purpose:
      'Read Gmail messages and metadata, sync read/unread, star, archive, labels, and Trash actions, and manage drafts.',
  },
  {
    scope: 'https://www.googleapis.com/auth/gmail.send',
    purpose: 'Send emails, replies, reply-all messages, and forwards composed by you inside GGSMails.',
  },
  {
    scope: 'https://www.googleapis.com/auth/calendar.events',
    purpose: 'Display, create, update, and delete Google Calendar events and handle meeting RSVPs.',
  },
  {
    scope: 'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
    purpose: 'List your subscribed Google Calendars (names and colors) so you can toggle visibility.',
  },
  {
    scope: 'https://www.googleapis.com/auth/userinfo.email',
    purpose: 'Declared for account identification (read alongside Gmail profile address).',
  },
  {
    scope: 'https://www.googleapis.com/auth/userinfo.profile',
    purpose: 'Declared for account display name identification.',
  },
];

export function PrivacyDataUsageSection() {
  const { i18n } = useTranslation(['settings']);
  const addLog = useLogStore((s) => s.addLog);

  const handleOpenPolicy = () => {
    const language = isSupportedLanguage(i18n.language) ? i18n.language : FALLBACK_LANGUAGE;
    void openExternal(privacyPolicyUrl(language)).catch((e) => {
      addLog('error', 'system', `Failed to open privacy policy: ${errorText(e)}`);
    });
  };

  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-gray-700 mb-1">Privacy &amp; Data Usage</h3>
        <p className="text-xs text-gray-500">
          How GGSMails accesses, processes, stores, protects, and deletes your Google user data.
        </p>
      </div>

      {/* Exact Google Limited Use disclosure */}
      <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-blue-900 mb-1.5">
          Google API Limited Use Disclosure
        </h4>
        <p className="text-xs text-blue-950 leading-relaxed">
          The use of information received from Google Workspace APIs will adhere to the Google API Services User Data
          Policy, including the Limited Use requirements.
        </p>
      </div>

      <div className="rounded-lg border border-gray-200 bg-white divide-y divide-gray-200 text-xs text-gray-700">
        <div className="p-4 space-y-2">
          <h4 className="font-semibold text-gray-900">Google Data Accessed &amp; Purpose</h4>
          <ul className="space-y-1.5 list-disc pl-4">
            {GOOGLE_SCOPES.map((item) => (
              <li key={item.scope}>
                <code className="text-[11px] bg-gray-100 px-1 py-0.5 rounded">{item.scope}</code> — {item.purpose}
              </li>
            ))}
          </ul>
        </div>

        <div className="p-4 space-y-1.5">
          <h4 className="font-semibold text-gray-900">How Email Information Is Processed</h4>
          <p className="leading-relaxed">
            GGSMails is a local-first desktop application. Your PC connects directly to Google&apos;s official HTTPS
            APIs (OAuth 2.0 + PKCE S256). Emails, threads, sender/recipient headers, labels, and attachments are synced
            locally so you can read, search, organize recruitment emails, reply, and send messages. There is no central
            GGSMails server or shared user database.
          </p>
        </div>

        <div className="p-4 space-y-1.5">
          <h4 className="font-semibold text-gray-900">Local Storage &amp; OAuth Credential Protection</h4>
          <p className="leading-relaxed">
            Email records, candidate profiles, and attachments are stored inside your local SQLite database at{' '}
            <code className="text-[11px] bg-gray-100 px-1 py-0.5 rounded">%APPDATA%\com.emailops.app</code> (or your
            chosen local data folder), isolated per account. In release builds, OAuth access and refresh tokens are
            encrypted in your operating system credential store (Windows Credential Manager / DPAPI), zeroized from
            memory on drop, and never logged or shown in the interface. You can also enable an optional Argon2-hashed
            app-lock password above.
          </p>
        </div>

        <div className="p-4 space-y-1.5">
          <h4 className="font-semibold text-gray-900">Third-Party Data Sharing &amp; AI Processing</h4>
          <p className="leading-relaxed">
            GGSMails never sells, rents, or uses Google user data for advertising, and never uses Gmail content to train
            generalized AI/ML models. Optional local AI processing (embedded GGUF models or local Ollama) runs entirely
            on your machine. Remote AI providers (such as OpenRouter with{' '}
            <code className="text-[11px]">data_collection: &quot;deny&quot;</code> or a custom OpenAI-compatible server)
            are off unless you explicitly opt in and configure your own API key.
          </p>
        </div>

        <div className="p-4 space-y-1.5">
          <h4 className="font-semibold text-gray-900">Retention, Disconnection &amp; Data Deletion</h4>
          <p className="leading-relaxed">
            Local data stays on your device until you remove it or clear your cache. Use{' '}
            <strong>Connected Accounts</strong> above to separately: (1) <strong>Disconnect &amp; Revoke Access</strong>{' '}
            (stops syncing, removes credentials, and revokes the Google grant where supported while preserving local
            mail), (2) <strong>Clear Cache</strong> (removes downloaded attachment files and sync cursors), or (3){' '}
            <strong>Delete Local Data</strong> (permanently erases that account&apos;s local emails, drafts, labels,
            attachments, and orphaned recruitment records without affecting other accounts). You can also revoke access
            anytime at <span className="font-mono text-[11px]">https://myaccount.google.com/permissions</span>.
          </p>
        </div>

        <div className="p-4 space-y-1.5">
          <h4 className="font-semibold text-gray-900">Developer Contact</h4>
          <p className="leading-relaxed">
            Publisher: <strong>Mahesh7780</strong> · Support &amp; Privacy Email:{' '}
            <a href="mailto:mahesh7780376316@gmail.com" className="text-primary-600 hover:underline">
              mahesh7780376316@gmail.com
            </a>{' '}
            ·{' '}
            <button type="button" onClick={handleOpenPolicy} className="text-primary-600 hover:underline">
              View Online Privacy Policy ↗
            </button>
          </p>
        </div>
      </div>
    </section>
  );
}
