// Shows a readable panel if the React app fails to start.
// Kept as a file (not inline) so the Content Security Policy can forbid inline scripts.
(function () {
  let booted = false;
  let capturedError = '';
  function showFailure(message) {
    if (booted) return;
    const panel = document.getElementById('avigen-startup-error');
    const details = document.getElementById('avigen-startup-detail');
    if (!panel || !details) return;
    details.textContent =
      message ||
      'No React content was mounted. Check the console for the actual build or module error.';
    panel.style.display = 'block';
  }
  const reload = document.getElementById('avigen-startup-reload');
  if (reload)
    reload.addEventListener('click', function () {
      location.reload();
    });
  window.addEventListener('avigen:boot', function () {
    booted = true;
  });
  window.addEventListener('error', function (event) {
    if (booted) return;
    capturedError = event.message || (event.error && event.error.message) || 'Module loading error';
    showFailure(capturedError);
  });
  window.addEventListener('unhandledrejection', function (event) {
    if (booted) return;
    capturedError = String(
      (event.reason && event.reason.message) || event.reason || 'Uncaught promise rejection',
    );
    showFailure(capturedError);
  });
  setTimeout(function () {
    const root = document.getElementById('root');
    if (!booted && root && !root.hasChildNodes()) showFailure(capturedError);
    // Generous delay: a cold Vite dev server can take several seconds to compile.
  }, 15000);
})();
