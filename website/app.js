document.addEventListener('DOMContentLoaded', () => {
  const copyButtons = document.querySelectorAll('[data-copy-target]');
  for (const btn of copyButtons) {
    btn.addEventListener('click', async () => {
      const targetId = btn.getAttribute('data-copy-target');
      const target = targetId ? document.getElementById(targetId) : null;
      if (!target) return;
      const text = (target.textContent || '').trim();
      try {
        await navigator.clipboard.writeText(text);
        const orig = btn.textContent;
        btn.textContent = 'Copied!';
        setTimeout(() => {
          btn.textContent = orig;
        }, 1800);
      } catch {
        btn.textContent = 'Select & Copy';
      }
    });
  }

  // If previewed directly from the local filesystem (file://), offer the built
  // release installer directly from ../release/GGSMails_0.7.0_x64-setup.exe so
  // clicking Download works locally before publishing the GitHub Release.
  if (window.location.protocol === 'file:') {
    const primaryBtn = document.getElementById('primary-download-btn');
    const localHint = document.getElementById('local-download-hint');
    if (primaryBtn && primaryBtn instanceof HTMLAnchorElement) {
      primaryBtn.href = '../release/GGSMails_0.7.0_x64-setup.exe';
      primaryBtn.setAttribute('download', 'GGSMails_0.7.0_x64-setup.exe');
    }
    if (localHint) {
      localHint.style.display = 'block';
    }
  }
});
