'use strict';

(() => {
  const app = document.querySelector('#app');
  const data = { eventName: '', eventLocation: '', eventDate: '', multiDay: false, eventEndDate: '', fullName: '', organisation: '', country: '', iban: '', bic: '', nonEU: false, bankDetails: '', notes: '', expenses: [], attachments: [] };
  const questions = [
    { key: 'eventName', title: 'Which event did you attend?', label: 'Event name', placeholder: 'Enter the name of your event', hint: 'Start with the event you are requesting reimbursement for.', group: 0, max: 140 },
    { key: 'eventLocation', title: 'Where was the event?', label: 'Event location', placeholder: 'City, Country', hint: 'Add the city and country as they should appear on your form.', group: 0, max: 140 },
    { key: 'eventDate', title: 'When was the event?', label: 'Event date', type: 'date', hint: 'Enter the event date. For a multi-day event, add the start and end dates.', group: 0 },
    { key: 'fullName', title: 'What is your full name?', label: 'Full name', placeholder: 'Your name as it appears on your bank account', autocomplete: 'name', hint: 'This will identify you on the reimbursement form.', group: 1, max: 100 },
    { key: 'organisation', title: 'Which organisation do you represent?', label: 'Organisation', placeholder: 'Organisation or individual member', hint: 'Enter your member organisation, or “Individual Member” if applicable.', autocomplete: 'organization', group: 1, max: 140 },
    { key: 'country', title: 'Which country are you from?', label: 'Country', placeholder: 'Country', hint: 'Enter the country you represent.', autocomplete: 'country-name', group: 1, max: 80 },
    { key: 'iban', title: 'Where should we send your refund?', label: 'IBAN number', placeholder: 'Enter your IBAN', hint: 'Enter the IBAN of the account that should receive your reimbursement.', group: 2 },
    { key: 'bic', title: 'What is your bank’s BIC or SWIFT?', label: 'BIC / SWIFT number', placeholder: '8 or 11 characters', hint: 'You can usually find this code in your banking app or on a bank statement.', group: 2, max: 11 },
    { key: 'bankDetails', title: 'Is your bank outside the EU?', label: 'Bank name and full address', hint: 'The template asks for the bank’s name and address for non-EU accounts.', group: 2 },
    { key: 'expenses', title: 'What are you claiming back?', hint: 'Add each cost separately, using the date and description on your receipt. You can include up to 15 expenses.', group: 3 },
    { key: 'attachments', title: 'Add your supporting documents.', hint: 'Include receipts, invoices, tickets and boarding passes. Images and every page of your PDFs will be included as annexes.', group: 4 },
    { key: 'notes', title: 'Anything else we should know?', label: 'Other relevant information (optional)', hint: 'Add any context that will help the finance team review your request.', group: 4 },
    { key: 'review', title: 'Everything look right?', hint: 'Check your details, expenses and annexes. You can edit anything before generating your PDF.', group: 5 }
  ];
  const groups = ['Your event', 'About you', 'Bank details', 'Expenses', 'Documents & notes', 'Review & download'];
  const documentChecks = { boarding: false, tickets: false, exchange: false, without: false };
  let step = -1;
  let editing = null;
  let busy = false;
  let uploadBusy = false;
  let pdfUrl = '';
  let pdfName = '';
  let complete = false;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = cents => new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' }).format(cents / 100);
  const date = value => value ? new Date(value + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const error = message => { const el = document.querySelector('#error'); if (el) { el.textContent = message; if (message) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } };
  const total = () => data.expenses.reduce((sum, e) => sum + window.ExpenseMath.euroCents(e), 0);
  const field = (key, label, value = '', options = {}) => `<div class="field"><label for="${key}">${label}</label><input id="${key}" name="${key}" type="${options.type || 'text'}" value="${esc(value)}" ${options.required === false ? '' : 'required'} ${options.max ? `maxlength="${options.max}"` : ''} ${options.placeholder ? `placeholder="${esc(options.placeholder)}"` : ''} ${options.autocomplete ? `autocomplete="${options.autocomplete}"` : ''} ${options.extra || ''}>${options.help ? `<small>${options.help}</small>` : ''}</div>`;
  const textArea = (key, label, value, max) => `<div class="field"><label for="${key}">${label}</label><textarea id="${key}" name="${key}" maxlength="${max}">${esc(value)}</textarea><small>Up to ${max} characters.</small></div>`;

  function landing() {
    app.innerHTML = `<section class="landing"><div class="hero"><div><p class="eyebrow">LYMEC reimbursements</p><h1>Prepare your reimbursement.</h1><p class="intro">Turn your event expenses and receipts into one ready-to-send PDF.</p></div><div class="hero-visual" aria-hidden="true"><div class="paper"><div class="paper-brand">LYMEC / EXPENSES</div><h3>Event reimbursement</h3><div class="paper-line"></div><div class="paper-line short"></div><div class="paper-line"></div><div class="paper-row"><span>Travel</span><span>Included</span></div><div class="paper-row"><span>Supporting receipts</span><span>Attached</span></div><div class="paper-row paper-total"><span>Ready to send</span><span>✓</span></div></div><div class="receipt-tag"><span>✓</span> Form + receipts. One PDF.</div></div></div><div class="start-card"><div class="card-icon" aria-hidden="true">▤</div><div><h2>Event reimbursement</h2><p>Claim your eligible costs from a LYMEC event.</p></div><button class="primary" id="start">Start reimbursement</button></div><div class="features"><div class="feature"><strong>A question at a time</strong>A guided form based on the LYMEC expense sheet.</div><div class="feature"><strong>All your expenses together</strong>Add up to 15 items and their supporting documents.</div><div class="feature"><strong>Ready for the finance team</strong>Download one PDF with the form and every annex.</div></div><div class="privacy"><span aria-hidden="true">◈</span><span>Your details and files stay in this browser tab. Nothing is uploaded. Keep this tab open until you download your PDF.</span></div></section>`;
    document.querySelector('#start').onclick = () => go(0);
  }

  function go(next) {
    step = next;
    editing = null;
    render();
    window.scrollTo({ top: 0 });
    const heading = document.querySelector('h1');
    if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
  }

  function render() {
    if (step < 0) return landing();
    const q = questions[step];
    app.innerHTML = `<div class="workspace"><aside class="sidebar" aria-label="Form progress"><p class="sidebar-title">Your reimbursement</p><ol class="steps">${groups.map((g, i) => `<li class="${i === q.group ? 'active' : i < q.group ? 'done' : ''}" ${i === q.group ? 'aria-current="step"' : ''}><span class="step-dot">${i < q.group ? '✓' : i + 1}</span>${g}</li>`).join('')}</ol><p class="sidebar-help">Take it at your own pace.<br>Your answers stay here as you move between steps.</p><a class="text-button" href="RRTemplateEx.pdf" target="_blank" rel="noopener noreferrer">View the example form</a></aside><section class="form-panel"><div class="mobile-stage">${esc(groups[q.group])}</div><div class="progress-label"><span>Event reimbursement</span><span>Step ${step + 1} of ${questions.length}</span></div><div class="progress" role="progressbar" aria-label="Form progress" aria-valuenow="${step + 1}" aria-valuemin="0" aria-valuemax="${questions.length}"><span style="width:${(step + 1) / questions.length * 100}%"></span></div><h1>${q.title}</h1><p class="hint">${q.hint}</p><form id="step-form"><div id="step-content">${content(q)}</div><div id="error" class="error" role="alert"></div><nav class="navigation" aria-label="Form navigation"><button class="secondary" type="button" id="back">${step ? 'Back' : 'Home'}</button><button class="primary" id="continue" type="submit">${q.key === 'review' ? 'Generate my PDF' : 'Continue'}</button></nav></form></section></div>`;
    document.querySelector('#back').onclick = () => { saveCurrent(); go(step - 1); };
    document.querySelector('#step-form').onsubmit = async e => { e.preventDefault(); if (busy || uploadBusy) return; if (saveCurrent(true)) { if (q.key === 'review') await generate(); else go(step + 1); } };
    bind(q);
  }

  function content(q) {
    switch (q.key) {
      case 'eventName': return `${window.LYMEC_EVENTS.length ? `<div class="field"><label for="event-choice">Select an event</label><select id="event-choice"><option value="">Enter an event manually</option>${window.LYMEC_EVENTS.map(e => `<option value="${esc(e.id)}">${esc(e.name)}</option>`).join('')}</select></div>` : ''}${field(q.key, q.label, data[q.key], q)}`;
      case 'eventDate': return `<label class="check"><input type="checkbox" id="multiDay" ${data.multiDay ? 'checked' : ''}>This is a multi-day event</label>${field(q.key, data.multiDay ? 'Start date' : q.label, data.eventDate, q)}<div id="end-date-field" ${data.multiDay ? '' : 'hidden'}>${field('eventEndDate', 'End date', data.eventEndDate, { type: 'date', required: data.multiDay, extra: `${data.multiDay ? '' : 'disabled'} min="${esc(data.eventDate)}"` })}</div>`;
      case 'bankDetails': return `<label class="check"><input type="checkbox" id="nonEU" ${data.nonEU ? 'checked' : ''}>My bank is outside the European Union</label><div id="bank-extra" ${data.nonEU ? '' : 'hidden'}>${textArea(q.key, q.label, data[q.key], 400)}</div>`;
      case 'expenses': return expensesContent();
      case 'attachments': return attachmentsContent();
      case 'notes': return textArea(q.key, q.label, data.notes, 1500);
      case 'review': return reviewContent();
      default: return field(q.key, q.label, data[q.key], q);
    }
  }

  function saveCurrent(validate = false) {
    const q = questions[step];
    if (!q) return true;
    if (['expenses', 'attachments', 'review'].includes(q.key)) {
      if (validate && q.key === 'expenses' && editing !== null) { error('Save this expense, or cancel the edit, before continuing.'); return false; }
      if (validate && q.key === 'expenses' && !data.expenses.length) { error('Add at least one expense to continue.'); return false; }
      if (validate && q.key === 'attachments' && !data.attachments.length && !document.querySelector('#no-documents')?.checked) { error('Add supporting documents, or confirm that you will continue without them.'); return false; }
      if (validate && q.key === 'attachments' && data.expenses.some(e => e.currency !== 'EUR') && !document.querySelector('#exchange-confirm')?.checked) { error('Confirm that you have included the exchange-rate evidence for your non-EUR expenses.'); return false; }
      if (validate && q.key === 'review' && !document.querySelector('#confirm')?.checked) { error('Please confirm that you have reviewed your reimbursement.'); return false; }
      return true;
    }
    const input = document.getElementById(q.key);
    if (q.key === 'bankDetails') data.nonEU = document.querySelector('#nonEU').checked;
    if (input) data[q.key] = input.value.trim();
    if (q.key === 'eventDate') { data.multiDay = document.querySelector('#multiDay').checked; data.eventEndDate = document.querySelector('#eventEndDate').value; }
    if (q.key === 'bic') data.bic = data.bic.toUpperCase();
    if (!validate) return true;
    if (!['notes', 'bankDetails'].includes(q.key) && !data[q.key]) { error('Please enter an answer to continue.'); return false; }
    if (q.key === 'eventDate' && data.multiDay && (!data.eventEndDate || data.eventEndDate < data.eventDate)) { error('Enter an end date on or after the start date.'); return false; }
    if (q.key === 'bic' && !/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(data.bic)) { error('Enter a valid BIC / SWIFT code: 8 or 11 characters, beginning with 6 letters.'); return false; }
    if (q.key === 'bankDetails' && data.nonEU && !data.bankDetails) { error('Enter your bank’s name and full address for a non-EU account.'); return false; }
    return true;
  }

  function bind(q) {
    document.querySelector('#event-choice')?.addEventListener('change', e => {
      const event = window.LYMEC_EVENTS.find(item => item.id === e.target.value);
      if (event) { data.eventName = event.name; data.eventLocation = event.location; data.eventDate = event.date; data.multiDay = Boolean(event.endDate); data.eventEndDate = event.endDate || ''; document.querySelector('#eventName').value = event.name; }
    });
    if (q.key === 'eventDate') {
      const start = document.querySelector('#eventDate');
      const end = document.querySelector('#eventEndDate');
      document.querySelector('#multiDay').onchange = e => {
        document.querySelector('#end-date-field').hidden = !e.target.checked;
        document.querySelector('label[for="eventDate"]').textContent = e.target.checked ? 'Start date' : 'Event date';
        end.disabled = !e.target.checked;
        end.required = e.target.checked;
      };
      start.oninput = () => { end.min = start.value; };
    }
    document.querySelector('#nonEU')?.addEventListener('change', e => { document.querySelector('#bank-extra').hidden = !e.target.checked; });
    if (q.key === 'expenses') bindExpenses();
    if (q.key === 'attachments') bindAttachments();
    if (q.key === 'review') document.querySelectorAll('[data-step]').forEach(button => button.onclick = () => go(Number(button.dataset.step)));
  }

  function expensesContent() {
    return `<div id="expenses-list">${data.expenses.map((e, i) => `<article class="expense-card"><div class="expense-top"><div><div class="expense-number">Expense ${i + 1}</div><h3>${esc(e.description)}</h3><div class="expense-meta">${date(e.date)}${e.currency !== 'EUR' ? ` · ${esc(e.amount)} ${esc(e.currency)} × ${esc(e.rate)}` : ''}</div></div><div class="amount">${money(window.ExpenseMath.euroCents(e))}</div></div><div class="card-actions"><button type="button" class="text-button" data-edit="${i}">Edit<span class="visually-hidden"> expense ${i + 1}</span></button><button type="button" class="text-button" data-remove="${i}">Remove<span class="visually-hidden"> expense ${i + 1}</span></button></div></article>`).join('')}</div>${data.expenses.length ? `<div class="total"><span>Total reimbursement</span><strong>${money(total())}</strong></div>` : '<div class="notice">Start with your first expense. You can edit or remove items before downloading.</div>'}<button type="button" id="add-expense" class="secondary" ${data.expenses.length >= 15 ? 'disabled' : ''}>+ Add expense <span>(${data.expenses.length}/15)</span></button><div id="expense-editor"></div>`;
  }

  function bindExpenses() {
    document.querySelector('#add-expense').onclick = () => openExpense(-1);
    document.querySelectorAll('[data-edit]').forEach(button => button.onclick = () => openExpense(Number(button.dataset.edit)));
    document.querySelectorAll('[data-remove]').forEach(button => button.onclick = () => {
      const removed = data.expenses.splice(Number(button.dataset.remove), 1)[0];
      data.attachments.forEach(a => { if (a.expenseId === removed.id) a.expenseId = ''; });
      editing = null; render();
    });
  }

  function openExpense(index) {
    if (index < 0 && data.expenses.length >= 15) return;
    editing = index;
    const e = index < 0 ? { date: data.eventDate, description: '', amount: '', currency: 'EUR', rate: '' } : data.expenses[index];
    const editor = document.querySelector('#expense-editor');
    editor.innerHTML = `<section class="expense-editor" aria-label="Expense editor"><h2>${index < 0 ? 'New expense' : `Edit expense ${index + 1}`}</h2>${field('cost-date', 'Date', e.date, {type:'date'})}${field('cost-description', 'Description of costs', e.description, {max:240,placeholder:'e.g. Return train ticket to the event'})}<div class="two-col">${field('cost-amount', 'Amount paid', e.amount, {placeholder:'0.00',extra:'inputmode="decimal"'})}${field('cost-currency', 'Currency code', e.currency, {max:3,placeholder:'EUR',extra:'autocapitalize="characters" list="currencies"',help:'Three-letter code, e.g. EUR, GBP or SEK.'})}</div><datalist id="currencies">${['EUR','GBP','CHF','SEK','NOK','DKK','PLN','CZK','HUF','RON','BGN','USD','UAH','RSD','TRY'].map(c => `<option value="${c}"></option>`).join('')}</datalist><div id="conversion" ${e.currency === 'EUR' ? 'hidden' : ''}>${field('cost-rate','Exchange rate: EUR for 1 unit of your currency',e.rate,{required:false,placeholder:'e.g. 1.17',extra:'inputmode="decimal"',help:'Up to 6 decimal places. EUR amount = amount paid × this rate.'})}<p class="notice">Use <a href="https://commission.europa.eu/funding-tenders/procedures-guidelines-tenders/information-contractors-and-beneficiaries/exchange-rate-inforeuro_en" target="_blank" rel="noopener noreferrer">InforEuro</a> as requested by the template. If it shows units per EUR, use the inverse rate. Attach a screenshot of the rate in the documents step.</p></div><p id="converted" class="amount" aria-live="polite"></p><div id="expense-error" class="error" role="alert"></div><div class="download-actions"><button type="button" id="save-expense" class="primary">Save expense</button><button type="button" id="cancel-expense" class="secondary">Cancel</button></div></section>`;
    // The main Continue button must validate only the current question, not this nested editor.
    editor.querySelectorAll('input').forEach(input => input.required = false);
    document.querySelector('#add-expense').hidden = true;
    document.querySelector('#cancel-expense').onclick = () => { editing = null; render(); };
    document.querySelector('#save-expense').onclick = () => {
      const entry = readExpense();
      try {
        if (!entry.date || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) throw new Error('Enter the expense date.');
        if (!entry.description) throw new Error('Enter a description for this expense.');
        if (!/^[A-Z]{3}$/.test(entry.currency)) throw new Error('Enter a three-letter currency code.');
        window.ExpenseMath.euroCents(entry);
        if (index < 0) { if (data.expenses.length >= 15) throw new Error('You can add up to 15 expenses.'); data.expenses.push({ ...entry, id: crypto.randomUUID() }); }
        else data.expenses[index] = { ...entry, id: data.expenses[index].id };
        editing = null; render();
      } catch (err) { document.querySelector('#expense-error').textContent = err.message; }
    };
    const update = () => {
      const entry = readExpense();
      document.querySelector('#conversion').hidden = entry.currency === 'EUR';
      try { document.querySelector('#converted').textContent = `Reimbursement: ${money(window.ExpenseMath.euroCents(entry))}`; } catch { document.querySelector('#converted').textContent = ''; }
    };
    editor.querySelectorAll('input').forEach(input => input.addEventListener('input', update));
    update();
    document.querySelector('#cost-date').focus();
  }

  function readExpense() {
    return { date: document.querySelector('#cost-date').value, description: document.querySelector('#cost-description').value.trim(), amount: document.querySelector('#cost-amount').value.trim().replace(',', '.'), currency: document.querySelector('#cost-currency').value.trim().toUpperCase(), rate: document.querySelector('#cost-rate').value.trim().replace(',', '.') };
  }

  function attachmentsContent() {
    return `<div class="dropzone" id="dropzone"><div class="upload-icon" aria-hidden="true">⊕</div><h2>Drop your documents here</h2><label class="secondary" for="files" tabindex="0" id="file-label">Choose files</label><input id="files" class="visually-hidden" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" multiple><p>PDF, JPG, PNG or WebP · 15 MB per file<br>Up to 40 files, 60 MB total and 200 PDF pages.</p></div><p class="annex-count" id="upload-status" role="status">${data.attachments.length} document${data.attachments.length === 1 ? '' : 's'} added · ${(data.attachments.reduce((s,a) => s + a.file.size, 0) / 1024 / 1024).toFixed(1)} MB</p>${data.attachments.map((a, i) => `<article class="attachment"><div class="file-icon" aria-hidden="true">${a.type === 'pdf' ? 'PDF' : 'IMG'}</div><div><div class="attachment-name">${i + 1}. ${esc(a.file.name)}</div><div class="attachment-meta">${(a.file.size / 1024 / 1024).toFixed(2)} MB · ${a.pages} page${a.pages === 1 ? '' : 's'}</div><div class="field"><label for="link-${i}">Supports</label><select id="link-${i}" data-link="${i}"><option value="">General / exchange-rate evidence</option><option value="travel-tickets" ${a.category === 'travel-tickets' ? 'selected' : ''}>Travel tickets</option>${data.expenses.map((e,j) => `<option value="${e.id}" ${a.expenseId === e.id ? 'selected' : ''}>Expense ${j + 1}: ${esc(e.description)}</option>`).join('')}</select></div><div class="card-actions"><a href="${a.url}" target="_blank" rel="noopener noreferrer" class="text-button">Preview<span class="visually-hidden"> ${esc(a.file.name)}</span></a><button type="button" class="text-button" data-up="${i}" ${i === 0 ? 'disabled' : ''}>Move up</button><button type="button" class="text-button" data-down="${i}" ${i === data.attachments.length - 1 ? 'disabled' : ''}>Move down</button><button type="button" class="text-button" data-delete="${i}">Remove<span class="visually-hidden"> ${esc(a.file.name)}</span></button></div></div></article>`).join('')}${documentChecklist()}`;
  }

  function documentChecklist() {
    const checkbox = (id, key, label) => `<label class="check"><input type="checkbox" id="${id}" data-document-check="${key}" ${documentChecks[key] ? 'checked' : ''}>${label}</label>`;
    return `${!data.attachments.length ? checkbox('no-documents', 'without', 'Continue without supporting documents. I understand the finance team may need these before approving my claim.') : ''}
      ${data.expenses.some(e => e.currency !== 'EUR') ? checkbox('exchange-confirm', 'exchange', 'I have included InforEuro exchange-rate evidence for my non-EUR expenses.') : ''}
      <h2 class="summary-label">Document checklist</h2>
      <p class="hint">Tick the documents you have attached, where applicable.</p>
      ${checkbox('boarding-confirm', 'boarding', 'I have attached my boarding passes.')}
      ${checkbox('tickets-confirm', 'tickets', 'I have attached my other travel tickets.')}`;
  }

  function bindAttachments() {
    document.querySelectorAll('[data-document-check]').forEach(input => input.onchange = () => { documentChecks[input.dataset.documentCheck] = input.checked; });
    document.querySelector('#files').onchange = e => addFiles([...e.target.files]);
    document.querySelector('#file-label').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); document.querySelector('#files').click(); } };
    const drop = document.querySelector('#dropzone');
    drop.ondragover = e => { e.preventDefault(); drop.classList.add('drag'); };
    drop.ondragleave = () => drop.classList.remove('drag');
    drop.ondrop = e => { e.preventDefault(); drop.classList.remove('drag'); addFiles([...e.dataTransfer.files]); };
    document.querySelectorAll('[data-link]').forEach(select => select.onchange = () => {
      const attachment = data.attachments[Number(select.dataset.link)];
      attachment.category = select.value === 'travel-tickets' ? 'travel-tickets' : 'general';
      attachment.expenseId = select.value === 'travel-tickets' ? '' : select.value;
    });
    document.querySelectorAll('[data-delete]').forEach(button => button.onclick = () => { const [a] = data.attachments.splice(Number(button.dataset.delete), 1); URL.revokeObjectURL(a.url); render(); });
    for (const [attr, delta] of [['up',-1], ['down',1]]) document.querySelectorAll(`[data-${attr}]`).forEach(button => button.onclick = () => { const i = Number(button.dataset[attr]); [data.attachments[i], data.attachments[i + delta]] = [data.attachments[i + delta], data.attachments[i]]; render(); });
  }

  async function addFiles(files) {
    if (uploadBusy || !files.length) return;
    uploadBusy = true;
    document.querySelector('#continue').disabled = true;
    document.querySelector('#back').disabled = true;
    document.querySelector('#files').disabled = true;
    // Keep the list stable while asynchronous PDF and image validation is running.
    document.querySelectorAll('[data-delete],[data-up],[data-down]').forEach(b => b.disabled = true);
    const failures = [];
    for (const file of files) {
      document.querySelector('#upload-status').textContent = `Checking ${file.name}…`;
      try {
        if (data.attachments.length >= 40) throw new Error('The limit is 40 files.');
        if (file.size > 15 * 1024 * 1024) throw new Error('This file exceeds 15 MB.');
        if (data.attachments.reduce((s,a) => s + a.file.size, file.size) > 60 * 1024 * 1024) throw new Error('The total file limit is 60 MB.');
        const attachment = await window.ExpensePDF.inspectFile(file);
        if (data.attachments.reduce((s,a) => s + (a.type === 'pdf' ? a.pages : 0), attachment.type === 'pdf' ? attachment.pages : 0) > 200) throw new Error('The total PDF page limit is 200.');
        data.attachments.push({ ...attachment, file, expenseId: '', url: URL.createObjectURL(file) });
      } catch (err) { failures.push(`${file.name}: ${err.message}`); }
    }
    uploadBusy = false; render();
    error(failures.join(' '));
  }

  function reviewContent() {
    const rows = keys => keys.map(key => { const i = questions.findIndex(q => q.key === key); const q = questions[i]; const value = key === 'eventDate' ? date(data.eventDate) + (data.multiDay ? ' – ' + date(data.eventEndDate) : '') : key === 'bankDetails' ? data.nonEU ? data.bankDetails : 'EU bank — not required' : data[key] || 'None'; return `<div class="review-row"><span class="review-label">${esc(q.label?.replace(' (optional)', ''))}</span><span class="review-value">${esc(value)}</span><button type="button" class="text-button" data-step="${i}" aria-label="Edit ${esc(q.label)}">Edit</button></div>`; }).join('');
    return `<section class="review-section"><div class="section-title"><h2>Event & claimant</h2></div>${rows(['eventName','eventLocation','eventDate','fullName','organisation','country'])}</section><section class="review-section"><div class="section-title"><h2>Payment details</h2></div>${rows(['iban','bic','bankDetails'])}</section><section class="review-section"><div class="section-title"><h2>Expenses (${data.expenses.length}/15)</h2><button type="button" class="text-button" data-step="9">Edit expenses</button></div>${data.expenses.map((e,i) => `<div class="review-expense"><span><strong>${i + 1}. ${esc(e.description)}</strong><br><span class="expense-meta">${date(e.date)}${e.currency !== 'EUR' ? ` · ${esc(e.amount)} ${esc(e.currency)} × ${esc(e.rate)}` : ''}</span></span><strong class="amount">${money(window.ExpenseMath.euroCents(e))}</strong></div>`).join('')}<div class="total"><span>Total reimbursement</span><strong>${money(total())}</strong></div></section><section class="review-section"><div class="section-title"><h2>Annexes (${data.attachments.length})</h2><button type="button" class="text-button" data-step="10">Edit documents</button></div>${data.attachments.length ? data.attachments.map((a,i) => `<div class="review-expense"><span class="break">${i + 1}. ${esc(a.file.name)}<br><span class="expense-meta">${esc(attachmentLabel(a))}</span></span><span>${a.pages} page${a.pages === 1 ? '' : 's'}</span></div>`).join('') : '<p class="notice">No supporting documents. The finance team may ask you for receipts before approving your claim.</p>'}${rows(['notes'])}</section><label class="check"><input type="checkbox" id="confirm">I have checked my details and confirm these expenses relate to the event above.</label><p class="privacy">Your PDF is generated in this browser. Downloading it does not submit your request.</p>`;
  }

  function attachmentLabel(a) {
    if (a.category === 'travel-tickets') return 'Travel tickets';
    const index = data.expenses.findIndex(e => e.id === a.expenseId);
    return index < 0 ? 'General / exchange-rate evidence' : `Expense ${index + 1}: ${data.expenses[index].description}`;
  }

  async function generate() {
    busy = true;
    const button = document.querySelector('#continue');
    button.disabled = true; button.textContent = 'Preparing your PDF…';
    document.querySelector('#back').disabled = true;
    document.querySelectorAll('[data-step]').forEach(b => b.disabled = true);
    error('');
    try {
      if (!data.expenses.length || data.expenses.length > 15) throw new Error('A reimbursement must have between 1 and 15 expenses.');
      const bytes = await window.ExpensePDF.create(data, message => { button.textContent = message; });
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      pdfUrl = URL.createObjectURL(new Blob([bytes], {type:'application/pdf'}));
      pdfName = `LYMEC-reimbursement-${data.fullName.normalize('NFKD').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'') || 'claim'}-${data.eventDate}.pdf`;
      complete = true;
      success();
      triggerDownload();
    } catch (err) { render(); error(`Your PDF could not be generated. ${err.message} Your answers and files are still here.`); }
    finally { busy = false; }
  }

  function triggerDownload() {
    const a = document.createElement('a'); a.href = pdfUrl; a.download = pdfName; a.click();
  }

  function success() {
    app.innerHTML = `<section class="landing" style="max-width:780px"><div class="success-icon" aria-hidden="true">✓</div><h1>Your document<br>is ready.</h1><p class="hint">Your PDF includes the completed form, ${data.expenses.length} expense${data.expenses.length === 1 ? '' : 's'} and ${data.attachments.length} supporting document${data.attachments.length === 1 ? '' : 's'}.</p><div class="download-actions"><a class="primary" href="${pdfUrl}" download="${esc(pdfName)}">Download PDF</a><a class="secondary" href="${pdfUrl}" target="_blank" rel="noopener noreferrer">Preview PDF</a><button class="secondary" id="edit-claim">Edit reimbursement</button></div><div class="notice"><strong>Next: send your request</strong><br>Email the downloaded PDF to <a href="mailto:finances@lymec.eu">finances@lymec.eu</a> and <a href="mailto:even@lymec.eu">even@lymec.eu</a>, as instructed in the template. Downloading does not send an email.<br><br>Payments may take up to 30 days after submission of a correct form. Please keep your original receipts.</div><p class="privacy">Your details and receipts will be cleared when you close or reload this tab. Save your PDF first.</p></section>`;
    document.querySelector('#edit-claim').onclick = () => { complete = false; go(12); };
    window.scrollTo({top:0});
    const heading = document.querySelector('h1'); heading.tabIndex = -1; heading.focus({preventScroll:true});
  }

  document.querySelector('.brand').onclick = e => { e.preventDefault(); if (busy || uploadBusy) return; if (step >= 0) saveCurrent(); go(-1); if (data.fullName || data.eventName) { document.querySelector('#start').textContent = 'Continue reimbursement'; document.querySelector('#start').onclick = () => go(0); } };
  window.addEventListener('beforeunload', e => { if (!complete && (data.eventName || data.expenses.length || data.attachments.length)) { e.preventDefault(); e.returnValue = ''; } });
  render();
})();
