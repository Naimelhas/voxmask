'use strict';
(function () {
  const q = new URLSearchParams(location.search);
  document.getElementById('title').textContent = q.get('title') || '';
  document.getElementById('body').textContent = q.get('body') || '';
  const box = document.getElementById('notice');
  if (q.get('state') === 'off') box.classList.add('off');
  requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('on')));
  const ms = Number(q.get('ms')) || 4000;
  setTimeout(() => box.classList.remove('on'), Math.max(0, ms - 400));
})();
