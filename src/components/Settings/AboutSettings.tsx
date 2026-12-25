import { open as openExternal } from '@tauri-apps/plugin-shell';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  checkForUpdatesNow,
  downloadAndVerifyUpdate,
  getBuildInfo,
  revealInFinder,
  type UpdateCheckResult,
} from '@/lib/api';
import { errorText } from '@/lib/errors';
import { formatVersionLabel } from '@/lib/version';
import { useBrandingStore } from '@/stores/brandingStore';
import { useLogStore } from '@/stores/logStore';
import { SettingsPanel } from './SettingsPanel';

const SITE_BASE =
  (import.meta.env.VITE_SITE_URL as string | undefined)?.trim().replace(/\/+$/, '') || 'https://getemailops.com';
const REPO_SLUG =
  (import.meta.env.VITE_GITHUB_REPO as string | undefined)?.trim().replace(/^\/+|\/+$/g, '') || 'emailops/emailops';
const USE_STATIC_HTML = SITE_BASE !== 'https://getemailops.com';

const LINKS = [
  { key: 'website', url: `${SITE_BASE}/` },
  { key: 'sourceCode', url: `https://github.com/${REPO_SLUG}` },
  { key: 'sponsor', url: 'https://github.com/sponsors/emailops' },
  { key: 'privacyPolicy', url: USE_STATIC_HTML ? `${SITE_BASE}/privacy.html` : `${SITE_BASE}/privacy/` },
  { key: 'termsOfService', url: USE_STATIC_HTML ? `${SITE_BASE}/terms.html` : `${SITE_BASE}/terms/` },
] as const;

export function AboutSettings() {
  const { t } = useTranslation(['settings', 'sidebar']);
  const { addLog } = useLogStore();
  const appName = useBrandingStore((s) => s.appName);
  const [version, setVersion] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [verifiedPath, setVerifiedPath] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getBuildInfo()
      .then((info) => {
        if (!cancelled) setVersion(formatVersionLabel(info));
      })
      .catch((e) => {
        addLog('error', 'system', `Failed to read the build version: ${errorText(e)}`);
      });
    return () => {
      cancelled = true;
    };
  }, [addLog]);

  const openLink = (url: string) => {
    void openExternal(url).catch((e) => {
      addLog('error', 'system', `Failed to open ${url}: ${errorText(e)}`);
    });
  };

  const handleCheckUpdates = async () => {
    if (checking) return;
    setChecking(true);
    setUpdateError(null);
    setVerifiedPath(null);
    try {
      const res = await checkForUpdatesNow();
      setUpdateResult(res);
    } catch (e) {
      const msg = errorText(e);
      setUpdateError(t('settings:about.updateCheckFailed', { error: msg }));
    } finally {
      setChecking(false);
    }
  };

  const handleDownloadVerified = async () => {
    if (!updateResult?.installerUrl || !updateResult.installerSha256 || downloading) return;
    setDownloading(true);
    setUpdateError(null);
    try {
      const dl = await downloadAndVerifyUpdate(updateResult.installerUrl, updateResult.installerSha256);
      setVerifiedPath(dl.savedPath);
      addLog('success', 'system', `Verified update installer downloaded: ${dl.sha256}`);
    } catch (e) {
      setUpdateError(errorText(e));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <SettingsPanel>
      <section>
        <h3 className="text-base font-semibold text-gray-900">{appName || t('sidebar:appName')}</h3>
        {version && <p className="text-xs text-gray-500 mt-0.5">{version}</p>}
        <p className="text-sm text-gray-700 mt-3">{t('settings:about.tagline')}</p>
      </section>

      <section className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-testid="check-updates-btn"
            disabled={checking || downloading}
            onClick={() => void handleCheckUpdates()}
            className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-gray-300 bg-white text-gray-800 hover:bg-gray-100 disabled:opacity-50 transition-colors"
          >
            {checking ? t('settings:about.checkingUpdates') : t('settings:about.checkUpdates')}
          </button>

          {updateResult && !updateResult.available && (
            <span className="text-xs text-emerald-700 font-medium">
              {t('settings:about.upToDate', { version: updateResult.currentVersion })}
            </span>
          )}
          {updateResult?.available && updateResult.latestVersion && (
            <span className="text-xs text-primary-700 font-semibold">
              {t('settings:about.updateAvailable', { version: updateResult.latestVersion })}
            </span>
          )}
        </div>

        {updateResult?.releaseNotes && (
          <p className="text-xs text-gray-600 whitespace-pre-line">{updateResult.releaseNotes}</p>
        )}

        {updateResult?.available && (
          <div className="flex flex-wrap items-center gap-2">
            {updateResult.installerUrl && updateResult.installerSha256 && (
              <button
                type="button"
                data-testid="download-verified-update-btn"
                disabled={downloading}
                onClick={() => void handleDownloadVerified()}
                className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-primary-600 text-white hover:bg-primary-700 disabled:opacity-50 transition-colors"
              >
                {downloading ? t('settings:about.downloading') : t('settings:about.downloadInstaller')}
              </button>
            )}
            {updateResult.url && (
              <button
                type="button"
                onClick={() => openLink(updateResult.url!)}
                className="px-3 py-1.5 text-xs text-primary-700 hover:underline"
              >
                {t('settings:about.openReleasePage')}
              </button>
            )}
          </div>
        )}

        {verifiedPath && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800 flex flex-wrap items-center justify-between gap-2">
            <span className="truncate">{t('settings:about.verifiedSaved', { path: verifiedPath })}</span>
            <button
              type="button"
              onClick={() => void revealInFinder(verifiedPath)}
              className="px-2.5 py-1 rounded bg-emerald-700 text-white font-medium hover:bg-emerald-800"
            >
              {t('settings:about.openDownloads')}
            </button>
          </div>
        )}

        {updateError && <p className="text-xs text-red-600">{updateError}</p>}
      </section>

      <section className="flex flex-col items-start gap-2">
        {LINKS.map((link) => (
          <button
            key={link.key}
            type="button"
            onClick={() => openLink(link.url)}
            className="text-sm text-primary-600 hover:text-primary-700 hover:underline"
          >
            {t(`settings:about.${link.key}` as const)}
          </button>
        ))}
      </section>
    </SettingsPanel>
  );
}
