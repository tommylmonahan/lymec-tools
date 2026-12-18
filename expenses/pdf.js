'use strict';

// Monetary arithmetic uses integers, including exchange-rate multiplication.
window.ExpenseMath = {
  euroCents(expense) {
    const amount = String(expense.amount);
    if (!/^\d{1,8}(\.\d{1,2})?$/.test(amount)) throw new Error('Enter an amount above zero, with up to 2 decimal places and 8 whole digits.');
    const [whole, fraction = ''] = amount.split('.');
    const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
    if (cents <= 0n) throw new Error('The expense amount must be above zero.');
    if (expense.currency === 'EUR') return Number(cents);
    const rate = String(expense.rate);
    if (!/^\d{1,4}(\.\d{1,6})?$/.test(rate)) throw new Error('Enter an exchange rate above zero, with up to 6 decimal places and 4 whole digits.');
    const [units, decimals = ''] = rate.split('.');
    const rateUnits = BigInt(units) * 1000000n + BigInt(decimals.padEnd(6, '0'));
    if (rateUnits <= 0n) throw new Error('The exchange rate must be above zero.');
    const result = Number((cents * rateUnits + 500000n) / 1000000n);
    if (result === 0) throw new Error('This converts to less than EUR 0.01. Please check the amount and rate.');
    return result;
  }
};

window.ExpensePDF = (() => {
  const A4 = [595.28, 841.89];
  const margin = 42;
  const contentWidth = A4[0] - margin * 2;
  const color = hex => PDFLib.rgb(parseInt(hex.slice(0,2),16)/255, parseInt(hex.slice(2,4),16)/255, parseInt(hex.slice(4,6),16)/255);
  const ink = () => color('292333');
  const purple = () => color('512570');
  const muted = () => color('6b6375');
  const light = () => color('eee8f5');
  let fontBytes;
  let logoBytes;

  async function asset(path) {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`Could not load ${path}. Please reload the page and try again.`);
    return response.arrayBuffer();
  }

  async function imageAsPng(file) {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 40000000) throw new Error('Image is empty or larger than 40 megapixels.');
      // Respect EXIF orientation via the browser decoder and keep PDF memory manageable.
      const scale = Math.min(1, 2600 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d');
      context.fillStyle = '#ffffff'; context.fillRect(0,0,canvas.width,canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('This image could not be converted.');
      canvas.width = 1; canvas.height = 1;
      return blob.arrayBuffer();
    } finally { URL.revokeObjectURL(url); }
  }

  async function loadPdf(file) {
    if (!window.PDFLib) throw new Error('The local PDF library is missing.');
    let pdf;
    try { pdf = await PDFLib.PDFDocument.load(await file.arrayBuffer()); }
    catch { throw new Error('This PDF is unreadable or password-protected. Please export an unlocked PDF and try again.'); }
    if (pdf.isEncrypted) throw new Error('Password-protected PDFs cannot be included. Please export an unlocked copy.');
    if (!pdf.getPageCount()) throw new Error('This PDF contains no pages.');
    return pdf;
  }

  async function inspectFile(file) {
    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const isPdf = String.fromCharCode(...header.slice(0,5)) === '%PDF-';
    if (isPdf) {
      const pdf = await loadPdf(file);
      return { type:'pdf', pages:pdf.getPageCount() };
    }
    const png = header[0] === 137 && header[1] === 80 && header[2] === 78 && header[3] === 71;
    const jpg = header[0] === 255 && header[1] === 216 && header[2] === 255;
    const webp = String.fromCharCode(...header.slice(0,4)) === 'RIFF' && String.fromCharCode(...header.slice(8,12)) === 'WEBP';
    if (!(png || jpg || webp)) throw new Error('Please use a PDF, JPG, PNG or WebP file.');
    try { await imageAsPng(file); }
    catch { throw new Error('This image is unreadable or larger than 40 megapixels. Please choose another copy.'); }
    return { type:'image', pages:1 };
  }

  async function create(data, progress = () => {}) {
    if (!window.PDFLib || !window.fontkit) throw new Error('The PDF libraries could not be loaded. Please reload the page and try again.');
    if (!data.expenses.length || data.expenses.length > 15) throw new Error('Include between 1 and 15 expenses.');
    progress('Preparing the form…');
    [fontBytes, logoBytes] = await Promise.all([fontBytes || asset('vendor/NotoSans-Regular.ttf'), logoBytes || asset('../assets/lymec-logo.webp').then(bytes => imageAsPng(new File([bytes], 'lymec-logo.webp', {type:'image/webp'})))]);
    const pdf = await PDFLib.PDFDocument.create();
    pdf.registerFontkit(fontkit);
    const font = await pdf.embedFont(fontBytes, {subset:true});
    const logo = await pdf.embedPng(logoBytes);
    const supported = new Set(font.getCharacterSet());
    // Fail explicitly instead of silently turning an unsupported name into missing glyphs.
    const check = value => {
      for (const c of String(value)) if (!['\n','\r','\t'].includes(c) && !supported.has(c.codePointAt(0))) throw new Error(`The PDF font cannot display “${c}”. Please replace this character in your answers or filenames.`);
    };
    const userText = [data.eventName, data.eventLocation, data.fullName, data.organisation, data.country, data.iban, data.bic, data.nonEU ? data.bankDetails : '', data.notes, ...data.expenses.map(e => e.description), ...data.attachments.map(a => a.file.name)];
    userText.forEach(check);
    pdf.setTitle(`Refund Request - ${data.fullName} - ${data.eventName}`);
    pdf.setAuthor(data.fullName);
    pdf.setCreator('LYMEC Expenses');
    pdf.setSubject('Event reimbursement with supporting annexes');
    pdf.setLanguage('en');

    let page;
    let y;
    const generatedPages = [];
    const text = (value, x, top, size = 10, c = ink()) => page.drawText(String(value), {x, y:top-size, size, font, color:c});
    const line = top => page.drawLine({start:{x:margin,y:top},end:{x:A4[0]-margin,y:top},thickness:.5,color:light()});
    const newPage = () => {
      page = pdf.addPage(A4); generatedPages.push(page);
      const scale = Math.min(105 / logo.width, 43 / logo.height);
      page.drawImage(logo,{x:margin,y:A4[1]-margin-43,width:logo.width*scale,height:logo.height*scale});
      text('EUROPEAN LIBERAL YOUTH', 295, A4[1]-margin-9, 9, purple());
      line(A4[1]-100); y = A4[1]-121;
      return page;
    };
    const ensure = height => { if (y - height < 55) newPage(); };
    function wrap(value, width, size = 10) {
      const lines = [];
      for (const paragraph of String(value).replace(/\r/g,'').split('\n')) {
        let current = '';
        for (const word of paragraph.trim().split(/\s+/)) {
          const candidate = current ? `${current} ${word}` : word;
          if (font.widthOfTextAtSize(candidate,size) <= width) { current = candidate; continue; }
          if (current) { lines.push(current); current = ''; }
          for (const char of word) {
            if (current && font.widthOfTextAtSize(current + char,size) > width) { lines.push(current); current = ''; }
            current += char;
          }
        }
        lines.push(current);
      }
      return lines;
    }
    const paragraph = (value, size = 10, width = contentWidth, x = margin, c = ink()) => {
      for (const row of wrap(value,width,size)) { ensure(size*1.6); text(row,x,y,size,c); y -= size*1.6; }
    };
    const heading = (title, keep = 80) => { ensure(keep); y -= 10; text(title,margin,y,14,purple()); y -= 28; };
    function detail(label, value) {
      const rows = wrap(value || '—',contentWidth-156,10);
      ensure(rows.length*15+17);
      text(label,margin,y,9,muted());
      rows.forEach((row,i) => text(row,margin+156,y-i*15,10));
      y -= rows.length*15+12; line(y+5);
    }
    const euro = cents => (cents/100).toLocaleString('en-IE',{minimumFractionDigits:2,maximumFractionDigits:2});
    const date = value => value.split('-').reverse().join('/');
    const expenseLabel = attachment => {
      if (attachment.category === 'travel-tickets') return 'Travel tickets';
      const i = data.expenses.findIndex(e => e.id === attachment.expenseId);
      return i < 0 ? 'General / exchange-rate evidence' : `Expense ${i+1}: ${data.expenses[i].description}`;
    };

    newPage();
    paragraph('Refund Request',22,contentWidth,margin,purple());
    y -= 8;
    heading('Instructions');
    const instructions = [
      'Fill out the Form Digitally',
      'Add all the receipts, invoices, tickets, and boarding passes that you are claiming a refund form to this document (merge as one pdf.)',
      'For a refund paid in a currency other than Euros, use the currency converter InforEuro, and add a screenshot as proof in the attachment.',
      'Payments may take up to 30 days after submission of a correct reimbursement form.',
      'Please keep the original receipts in case of questions.',
      'Send back the Form to finances@lymec.eu and even@lymec.eu'
    ];
    for (const instruction of instructions) {
      ensure(wrap(instruction,contentWidth-14,10).length*16+6);
      text('•',margin,y,10,purple());
      paragraph(instruction,10,contentWidth-14,margin+14);
      y -= 6;
    }
    y -= 4;
    paragraph('For NON-SEPA payments: all bank transaction fees will be subtracted from the claimed amount. To avoid bank fees, we recommend online payment platforms. If you wish to pay through Paypal or Stripe, contact even@lymec.eu This is especially relevant for non-EU bank account holders.',9,contentWidth,margin,muted());
    heading('Event details');
    detail('Event name and location',`${data.eventName}\n${data.eventLocation}`);
    detail(data.multiDay ? 'Dates' : 'Date',data.multiDay ? `${date(data.eventDate)} – ${date(data.eventEndDate)}` : date(data.eventDate));
    heading('Claimant & payment details');
    detail('Full name',data.fullName);
    detail('Organisation',data.organisation);
    detail('Country',data.country);
    detail('IBAN number',data.iban);
    detail('BIC / SWIFT number',data.bic);
    if (data.nonEU) detail('(NON-EU) Bank name/address',data.bankDetails);
    heading('Expenses');
    const columns = [margin,margin+25,margin+90,margin+285,margin+380];
    const widths = [25,65,195,95,contentWidth-380];
    const tableHeader = () => {
      ensure(50);
      page.drawRectangle({x:margin,y:y-33,width:contentWidth,height:33,color:light()});
      ['Item','Date','Description of costs','Amount EUR','Other currency'].forEach((label,i) => wrap(label,widths[i]-6,8).forEach((row,j) => text(row,columns[i]+4,y-8-j*10,8,purple())));
      y -= 41;
    };
    tableHeader();
    let total = 0;
    data.expenses.forEach((e,i) => {
      const cents = window.ExpenseMath.euroCents(e); total += cents;
      const other = e.currency === 'EUR' ? '—' : `${e.amount} ${e.currency}\n× ${e.rate} EUR`;
      const cells = [String(i+1),date(e.date),e.description,euro(cents),other].map((v,j) => wrap(v,widths[j]-8,9));
      const height = Math.max(...cells.map(c => c.length))*13+16;
      if (y-height < 55) { newPage(); heading('Expenses (continued)'); tableHeader(); }
      cells.forEach((rows,j) => rows.forEach((row,k) => text(row,columns[j]+4,y-k*13,9)));
      y -= height; line(y+8);
    });
    ensure(45); y -= 8;
    text('TOTAL EUR',margin,y,12,purple());
    const amount = euro(total); text(amount,A4[0]-margin-font.widthOfTextAtSize(amount,14),y,14,purple()); y -= 36;
    if (data.expenses.some(e => e.currency !== 'EUR')) { paragraph('Non-EUR amounts use the EUR-per-unit rates entered by the claimant. Each converted expense is rounded to the nearest cent.',8,contentWidth,margin,muted()); y -= 8; }
    heading('Other relevant information');
    paragraph(data.notes || 'None.');
    heading('To be filled by the Treasurer / Secretary General',220);
    for (const label of ['Amount paid in EUR', 'Approved by']) {
      text(label,margin,y-14,10,muted());
      page.drawRectangle({x:margin+156,y:y-58,width:contentWidth-156,height:58,borderWidth:.7,borderColor:color('c9c0d2')});
      y -= 78;
    }

    if (data.attachments.length) {
      newPage();
      heading('Annexes');
      paragraph(`${data.attachments.length} supporting document${data.attachments.length === 1 ? '' : 's'}, in the order selected by the claimant.`,10,contentWidth,margin,muted());
      y -= 14;
      data.attachments.forEach((a,i) => {
        const title = wrap(`${i+1}. ${a.file.name}`,contentWidth-95,10);
        const description = wrap(expenseLabel(a),contentWidth-20,9);
        ensure((title.length+description.length)*16+24);
        title.forEach(row => { text(row,margin,y,10,purple()); y -= 16; });
        description.forEach(row => { text(row,margin+12,y,9,muted()); y -= 15; });
        text(`${a.pages} page${a.pages === 1 ? '' : 's'}`,A4[0]-margin-55,y+15,9,muted());
        y -= 16;
      });
      for (let i=0;i<data.attachments.length;i++) {
        const a = data.attachments[i];
        progress(`Adding document ${i+1} of ${data.attachments.length}…`);
        try {
          newPage(); heading(`Annex ${i+1}`);
          paragraph(a.file.name,15,contentWidth,margin,purple()); y -= 14;
          paragraph(expenseLabel(a)); y -= 8;
          paragraph(`${a.pages} supporting page${a.pages === 1 ? '' : 's'} follow${a.pages === 1 ? 's' : ''}.`,9,contentWidth,margin,muted());
          if (a.type === 'pdf') {
            const source = await loadPdf(a.file);
            // Flatten interactive fields so completed values survive page copying.
            const form = source.getForm();
            if (form.getFields().length) form.flatten({updateFieldAppearances:false});
            const copies = await pdf.copyPages(source,source.getPageIndices());
            copies.forEach(p => pdf.addPage(p));
          } else {
            const image = await pdf.embedPng(await imageAsPng(a.file));
            const imagePage = pdf.addPage(A4);
            const scale = Math.min(contentWidth/image.width,(A4[1]-margin*2)/image.height);
            const width = image.width*scale, height = image.height*scale;
            imagePage.drawImage(image,{x:(A4[0]-width)/2,y:(A4[1]-height)/2,width,height});
          }
        } catch (err) { throw new Error(`Annex ${i+1} (${a.file.name}) could not be included: ${err.message}`); }
      }
    }
    const allPages = pdf.getPages();
    generatedPages.forEach(p => {
      const number = allPages.indexOf(p)+1;
      const footer = `LYMEC · Refund Request   |   Page ${number} of ${allPages.length}`;
      p.drawText(footer,{x:margin,y:29,size:8,font,color:muted()});
    });
    progress('Finishing your PDF…');
    return pdf.save();
  }

  return { create, inspectFile };
})();
