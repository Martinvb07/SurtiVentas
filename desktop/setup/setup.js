const input = document.getElementById('url');
const status = document.getElementById('status');

function show(message, ok) {
  status.textContent = message;
  status.className = ok ? 'ok' : 'err';
}

window.setup.get().then(({ serverUrl }) => { input.value = serverUrl; });

document.getElementById('test').addEventListener('click', async () => {
  show('Probando…', true);
  const r = await window.setup.test(input.value);
  show(r.message, r.ok);
});

document.getElementById('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const r = await window.setup.save(input.value);
  if (!r.ok) show(r.message, false);
});
