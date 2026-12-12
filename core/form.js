// Form helpers. Markup per field: <div class="field"><label for=x>..</label><input id=x name=x><div class="hint"></div><div class="error" id="x-err"></div></div>
// rules: { name: [(value, values) => 'message' | '', ...] }  Validate on blur and on submit; keep the user's input.
export const rules = {
  required: (msg) => (v) => (String(v ?? '').trim() ? '' : msg),
  max: (n, msg) => (v) => (String(v ?? '').length <= n ? '' : msg),
  amount: (msg) => (v) => (v === '' || /^-?\d+([.,]\d{1,2})?$/.test(String(v).trim().replace(/\s/g, '')) ? '' : msg),
};

export function check(values, spec) {
  const errors = {};
  for (const [name, list] of Object.entries(spec)) {
    for (const fn of list) { const m = fn(values[name], values); if (m) { errors[name] = m; break; } }
  }
  return errors;
}

function show(form, name, message) {
  const input = form.elements[name]; if (!input) return;
  const wrap = input.closest('.field'); const err = wrap?.querySelector('.error');
  if (!wrap || !err) return;
  wrap.dataset.invalid = message ? 'true' : 'false';
  err.textContent = message || '';
  if (message) { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', err.id); }
  else { input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby'); }
}

export function bind(form, spec, onValid) {
  const values = () => Object.fromEntries(new FormData(form));
  form.noValidate = true;
  form.addEventListener('focusout', (e) => { // validate when leaving a field, not while typing
    const n = e.target.name; if (!n || !spec[n]) return;
    show(form, n, check(values(), { [n]: spec[n] })[n]);
  });
  form.addEventListener('input', (e) => { // clear the error as soon as the value is valid
    const n = e.target.name; if (!n || !spec[n]) return;
    const wrap = e.target.closest('.field');
    if (wrap?.dataset.invalid === 'true' && !check(values(), { [n]: spec[n] })[n]) show(form, n, '');
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = values(); const errs = check(v, spec);
    for (const n of Object.keys(spec)) show(form, n, errs[n]);
    const first = Object.keys(errs)[0];
    if (first) { form.elements[first].focus(); return; }
    onValid(v);
  });
}
