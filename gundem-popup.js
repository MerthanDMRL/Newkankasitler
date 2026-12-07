/* Newkankasitle – club gossip modal. No API/D1/EA request. */
(() => {
  const modal = document.getElementById('gundemModal');
  const closeButtons = modal?.querySelectorAll('[data-gundem-close]');
  const reopen = document.getElementById('gundemReopen');
  const action = document.getElementById('gundemSocial');
  const storageKey = 'nk-gundem-ilk11-2026-12-07';
  let previousFocus = null;
  let didOpen = false;
  if (!modal || !reopen) return;

  function alreadySeen() {
    try { return sessionStorage.getItem(storageKey) === 'closed'; }
    catch { return false; }
  }
  function markSeen() {
    try { sessionStorage.setItem(storageKey, 'closed'); }
    catch { /* privacy-mode still allows closing */ }
  }
  function openModal() {
    if (!modal.hidden) return;
    previousFocus = document.activeElement;
    didOpen = true;
    modal.hidden = false;
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('gundem-lock');
    const close = modal.querySelector('.gundem-close');
    if (close) close.focus({preventScroll:true});
  }
  function closeModal() {
    if (modal.hidden) return;
    modal.hidden = true;
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('gundem-lock');
    markSeen();
    if (previousFocus && previousFocus.isConnected && previousFocus !== document.body) previousFocus.focus({preventScroll:true});
    else reopen.focus({preventScroll:true});
  }
  closeButtons.forEach(button => button.addEventListener('click', closeModal));
  reopen.addEventListener('click', openModal);
  action?.addEventListener('click', closeModal);
  modal.addEventListener('click', event => {
    if (event.target === modal) closeModal();
  });
  document.addEventListener('keydown', event => {
    if (modal.hidden) return;
    if (event.key === 'Escape') { event.preventDefault(); closeModal(); }
    if (event.key !== 'Tab') return;
    const focusables = [...modal.querySelectorAll('a[href],button:not([disabled])')];
    if (!focusables.length) return;
    const first = focusables[0], last = focusables[focusables.length-1];
    if (event.shiftKey && document.activeElement === first) {event.preventDefault();last.focus();}
    else if (!event.shiftKey && document.activeElement === last) {event.preventDefault();first.focus();}
  });
  // First visit to a tab opens the story automatically; refresh after dismissal does not.
  if (!alreadySeen()) {
    // Load before showing to avoid a brief empty featured-image area.
    const featured = modal.querySelector('img');
    if (featured && !featured.complete) {
      featured.addEventListener('load', () => { if (!didOpen && !alreadySeen()) openModal(); }, {once:true});
      featured.addEventListener('error', () => { if (!didOpen && !alreadySeen()) openModal(); }, {once:true});
    } else openModal();
  }
})();
