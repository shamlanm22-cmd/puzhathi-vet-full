/* OP ticket, prescription and report sheets. The same sheet is used for
   printing and for the PDF, so names in Indian languages come out correctly. */
'use strict';
const Sheets = {
  /* What the QR code opens. Staff still have to log in to see the history. */
  link(pid) {
    const base = App.clinic.appUrl || (/^https?:/.test(location.protocol) ? location.origin + location.pathname : '');
    return base ? `${base.replace(/#.*$/, '')}#/patient/${pid}` : pid;
  },
  qr(text) { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createDataURL(4, 0); },
  head(title) {
    const c = App.clinic;
    return html`<header class="sh-head keep"><img class="sh-logo" src="${c.logo || LOGO}" alt=""><div class="sh-clinic">${c.nameMl && html`<h1 data-raw>${c.nameMl}</h1>`}<h1 class="${c.nameMl ? 'en' : ''}" data-raw>${c.name || 'Veterinary Clinic'}</h1>
      <p>${c.address}</p><p>${[c.phone && 'Phone: ' + c.phone, c.email, c.regNo && 'Clinic Reg. No: ' + c.regNo].filter(Boolean).join(' · ')}</p></div><div class="sh-title">${title}</div></header>`;
  },
  rows: r => html`<dl class="sh-dl keep">${r.filter(Boolean).map(([k, v]) => html`<div><dt>${k}</dt><dd>${v || '–'}</dd></div>`)}</dl>`,
  who(v) {
    const s = v.snap;
    return Sheets.rows([['OP Number', v.opNo], ['Date and Time', fmtDT(v.at)], ['Patient ID', v.patientId], ['Animal Name', s.name], ['Species / Breed', [s.species, s.breed].filter(Boolean).join(' / ')],
      ['Age / Sex', [s.age, s.sex].filter(Boolean).join(' / ')], ['Weight', s.weight ? s.weight + ' kg' : ''], ['Owner Name', s.owner], ['Contact Number', s.mobile], ['Owner Address', s.address]]);
  },
  vitals: e => [['Temperature', e.temp && e.temp + ' °C'], ['Pulse', e.pulse && e.pulse + ' /min'], ['Respiration', e.resp && e.resp + ' /min'], ['General condition', e.general],
    ['Mucous membrane', e.mucous], ['Capillary refill', e.crt], ['Hydration', e.hydration], ['Body condition', e.bcs], ['Findings', e.findings]].filter(x => x[1]),
  ticket(v, nextDate) {
    const done = Sheets.vitals(v.exam || {}), blank = ['Temperature (°C)', 'Pulse Rate', 'Respiratory Rate', 'General Condition', 'Mucous Membrane', 'Hydration'];
    return html`${Sheets.head('OP TICKET')}
      <section class="sh-top keep"><div class="sh-token"><small>Token</small><b>${v.token}</b></div>
        <div class="sh-op"><small>OP Number</small><b>${v.opNo}</b>${v.emergency && html`<strong class="sh-em">EMERGENCY</strong>`}</div>
        <figure><img src="${Sheets.qr(Sheets.link(v.patientId))}" alt="QR code"><figcaption>Scan for treatment history<br>(clinic login needed)</figcaption></figure></section>
      ${Sheets.who(v)}
      ${v.snap.allergies && html`<p class="sh-alert keep"><b>Allergies:</b> ${v.snap.allergies}</p>`}
      <h3 class="keep">Chief Complaint</h3><p class="sh-box keep">${v.complaint}</p>
      <h3 class="keep">Examination Details</h3>
      ${done.length ? Sheets.rows(done) : html`<div class="sh-blank keep">${blank.map(b => html`<div>${b}<i></i></div>`)}</div><div class="sh-lines keep"><i></i><i></i><i></i><i></i></div>`}
      <div class="sh-foot keep"><div><small>Veterinary Doctor</small><b>${v.doctorName || '–'}</b>${v.doctorReg && html`<span>Reg. No: ${v.doctorReg}</span>`}</div>
        <div><small>Next Visit Date</small><b>${fmtDate(nextDate || v.followUp) || '____ / ____ / ________'}</b></div><div class="sh-sign"><i></i><small>Doctor's Signature</small></div></div>
      <p class="sh-note keep">Please bring this ticket at your next visit.</p>`;
  },
  prescription(v) {
    const d = v.dx || {};
    return html`${Sheets.head('PRESCRIPTION')}
      <div class="sh-doc keep"><b>${v.doctorName}</b><span>Registration No: ${v.doctorReg || '–'}</span></div>
      ${Sheets.who(v)}
      ${v.snap.allergies && html`<p class="sh-alert keep"><b>Allergies:</b> ${v.snap.allergies}</p>`}
      <h3 class="keep">Diagnosis</h3><p class="sh-box keep">${[...new Set([d.final || d.primary || d.provisional, d.secondary].filter(Boolean))].join('; ') || '–'}</p>
      <h3 class="sh-rx keep">Rx</h3>
      ${(v.rx || []).length ? html`<table class="sh-table"><thead><tr><th>#</th><th>Medicine</th><th>Dosage</th><th>Route</th><th>Frequency</th><th>Duration</th><th>Qty</th></tr></thead><tbody>
        ${v.rx.map((m, i) => html`<tr><td>${i + 1}</td><td><b>${m.name}</b>${m.instructions && html`<br><span>${m.instructions}</span>`}${m.start && html`<br><span>Start: ${fmtDate(m.start)}</span>`}</td><td>${m.dosage}</td><td>${m.route}</td><td>${m.frequency}</td><td>${m.duration}</td><td>${m.quantity}</td></tr>`)}</tbody></table>` : html`<p class="sh-box keep">No medicines prescribed.</p>`}
      ${v.advice && html`<h3 class="keep">Special Instructions</h3><p class="sh-box keep">${v.advice}</p>`}
      ${v.diet && html`<h3 class="keep">Dietary Advice</h3><p class="sh-box keep">${v.diet}</p>`}
      <div class="sh-foot keep"><div><small>Follow-up Date</small><b>${fmtDate(v.followUp) || 'If needed'}</b></div><div class="sh-sign"><i></i><b>${v.doctorName}</b><small>Doctor's Signature</small></div></div>`;
  },

  async imagesReady(el) { await document.fonts?.ready; await Promise.all($$('img', el).map(i => i.decode().catch(() => { }))); },
  async print(content, name, land) {
    const r = $('#print-root'), title = document.title;
    setHTML(r, html`<article class="sheet ${land ? 'land' : ''}">${content}</article>${land && html`<style>@page{size:A4 landscape}</style>`}`);
    await Sheets.imagesReady(r);
    document.title = name; window.print(); document.title = title;
  },
  /* Draws the sheet page by page, never cutting through a row */
  async pdf(content, name, land) {
    toast('Preparing the PDF…', 'warn');
    const el = document.createElement('article'); el.className = 'sheet offpage' + (land ? ' land' : ''); setHTML(el, content); document.body.append(el);
    try {
      await Sheets.imagesReady(el);
      // Malayalam and other Indian scripts: note where every word sits, hide it, and draw it as one piece later
      const box = el.getBoundingClientRect(), IND = /[\u0900-\u0DFF]/, tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [], ink = [];
      while (tw.nextNode()) if (IND.test(tw.currentNode.data)) nodes.push(tw.currentNode);
      const spans = nodes.flatMap(n => { const out = []; n.replaceWith(...n.data.split(/(\s+)/).filter(Boolean).map(w => { if (!IND.test(w)) return w; const s = document.createElement('span'); s.className = 'w'; s.textContent = w; s.append(document.createElement('i')); out.push(s); return s; })); return out; });
      spans.forEach(s => { const r = s.getBoundingClientRect(), c = getComputedStyle(s); ink.push({ t: s.textContent, x: r.left - box.left, w: r.width, y: s.lastChild.getBoundingClientRect().bottom - box.top, font: `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`, color: c.color }); });
      spans.forEach(s => { s.style.color = 'transparent'; });
      const [W, H] = land ? [1123, 794] : [794, 1123], M = 38, room = H - 2 * M - 16, top = el.getBoundingClientRect().top;
      const total = el.scrollHeight, cuts = $$('tr,.keep', el).map(x => x.getBoundingClientRect().bottom - top).sort((a, b) => a - b);
      const heads = $$('h3,thead', el).map(x => { const b = x.getBoundingClientRect(); return [b.top - top, b.bottom - top]; });
      const pages = []; let y = 0;
      while (y < total - 2) {
        let end = y + room;
        if (end >= total) end = total;
        else {
          const ok = cuts.filter(c => c > y + 40 && c <= end && !heads.some(h => Math.abs(h[1] - c) < 6));
          if (ok.length) end = ok.at(-1);
        }
        pages.push([y, end - y]); y = end;
      }
      const pdf = new jspdf.jsPDF({ unit: 'px', format: [W, H], orientation: land ? 'l' : 'p', hotfixes: ['px_scaling'], compress: true });
      pdf.setProperties({ title: name });
      for (let i = 0; i < pages.length; i++) {
        const [py, ph] = pages[i];
        const c = await html2canvas(el, { scale: 2, y: py, height: ph, width: W, windowWidth: 1200, backgroundColor: '#ffffff', logging: false });
        const g = c.getContext('2d'); g.setTransform(2, 0, 0, 2, 0, 0); g.textBaseline = 'alphabetic';
        ink.forEach(k => { if (k.y > py && k.y <= py + ph) { g.font = k.font; g.fillStyle = k.color; g.fillText(k.t, k.x, k.y - py, k.w + 1); } });
        if (i) pdf.addPage([W, H], land ? 'l' : 'p');
        pdf.addImage(c.toDataURL('image/jpeg', .9), 'JPEG', 0, M, W, ph);
        pdf.setFontSize(9).setTextColor(100).text(`Page ${i + 1} of ${pages.length}`, W - 40, H - 22, { align: 'right' });
      }
      saveBlob(pdf.output('blob'), name + '.pdf');
      toast('PDF downloaded.');
    } catch (e) { console.error(e); toast('The PDF could not be made. Please use Print and choose "Save as PDF".', 'bad'); }
    finally { el.remove(); }
  }
};
const LOGO = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0f6cab"/><g fill="#fff"><ellipse cx="17" cy="29" rx="5" ry="6.500"/><ellipse cx="26.500" cy="18.500" rx="5" ry="7"/><ellipse cx="37.500" cy="18.500" rx="5" ry="7"/><ellipse cx="47" cy="29" rx="5" ry="6.500"/><path d="M32 29c-8 0-15 8.500-15 15.500 0 4.500 3.500 6.500 7 6.500 3 0 5-1.500 8-1.500s5 1.500 8 1.500c3.500 0 7-2 7-6.500C47 37.500 40 29 32 29z"/></g><path d="M30 35h4v4h4v4h-4v4h-4v-4h-4v-4h4z" fill="#0f6cab"/></svg>');

/* Shared buttons for a visit: ticket and prescription */
const PrintActions = {
  async visit(op) { const v = await Store.get('visits', op); if (!v) throw new Error('OP record not found.'); return v; },
  async printTicket(op) { Sheets.print(Sheets.ticket(await this.visit(op)), op + ' OP ticket'); },
  async pdfTicket(op) { await Sheets.pdf(Sheets.ticket(await this.visit(op)), op + ' OP ticket'); },
  async printRx(op) { Sheets.print(Sheets.prescription(await this.visit(op)), op + ' prescription'); },
  async pdfRx(op) { await Sheets.pdf(Sheets.prescription(await this.visit(op)), op + ' prescription'); }
};
