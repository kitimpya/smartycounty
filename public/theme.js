// Runs before the page is drawn, so the saved theme never flashes.
try { if (localStorage.getItem('sc.theme') === 'light') document.documentElement.dataset.theme = 'light'; } catch (e) { /* storage is off */ }
