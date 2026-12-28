/* Member portal home — profile, membership, owner edits, change password. */
(function () {
  'use strict';
  if (!document.body || document.body.getAttribute('data-pu-page') !== 'member-home') return;
  if (!window.PUAuth) return;

  var client = PUAuth.createClient();
  var RPC = PUAuth.CONFIG.rpc;
  var membership = null;
  var company = null;

  function $(id) { return document.getElementById(id); }

  function showAlert(elOrId, message, kind) {
    var el = typeof elOrId === 'string' ? $(elOrId) : elOrId;
    if (!el) return;
    el.hidden = !message;
    el.textContent = message || '';
    el.className = 'portal-alert' + (kind ? ' is-' + kind : '');
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return '—';
      return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    } catch (e) { return '—'; }
  }

  var MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function fmtDateOnly(iso) {
    if (!iso) return '—';
    var s = String(iso).slice(0, 10);
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return fmtDate(iso);
    return String(Number(m[3])) + ' ' + MONTHS_SHORT[Number(m[2]) - 1] + ' ' + m[1];
  }

  function termLabel(years) {
    if (years == null || years === '') return '';
    var n = Number(years);
    if (!n) return '';
    return n === 1 ? '1 year' : (n + ' years');
  }

  function formatDaysLeft(days) {
    if (days == null) return 'No expiry set';
    var n = Number(days);
    if (isNaN(n)) return '—';
    if (n === 0) return 'Expires today';
    if (n === 1) return '1 day left';
    if (n > 0) return n + ' days left';
    var ago = -n;
    if (ago === 1) return 'Expired (1 day ago)';
    return 'Expired (' + ago + ' days ago)';
  }

  function setText(id, value) {
    var el = $(id);
    if (el) el.textContent = value == null || value === '' ? '—' : String(value);
  }

  function firstRow(data) {
    if (!data) return null;
    if (Array.isArray(data)) return data[0] || null;
    return data;
  }

  function portsToText(ports) {
    if (Array.isArray(ports)) return ports.filter(Boolean).join(', ');
    return ports || '';
  }

  function textToPorts(text) {
    return String(text || '').split(',').map(function (p) { return p.trim(); }).filter(Boolean);
  }

  function val(id) { return ($(id) && $(id).value) || ''; }


  var BOOKLET_FIELDS = [
    'address',
    'principal_name', 'principal_email', 'principal_phone',
    'network_name', 'network_email', 'network_phone'
  ];

  var FIELD_LABELS = {
    company_name: 'Company name',
    contact_person: 'Contact person',
    website: 'Website',
    continent: 'Continent',
    region: 'Region',
    country: 'Country',
    city: 'City',
    ports: 'Ports',
    description: 'Description',
    email: 'Email',
    emails: 'Emails',
    address: 'Office address',
    principal_name: 'Principal name',
    principal_email: 'Principal email',
    principal_phone: 'Principal phone',
    network_name: 'Network name',
    network_email: 'Network email',
    network_phone: 'Network phone'
  };

  function fieldLabel(k) {
    return FIELD_LABELS[k] || String(k || '').replace(/_/g, ' ');
  }

  function bookletInputId(key, prefix) {
    return prefix + key.replace(/_/g, '-');
  }

  function normalizeBookletValue(key, value) {
    var s = String(value == null ? '' : value).trim();
    if (key === 'principal_email' || key === 'network_email') s = s.toLowerCase();
    return s;
  }

  function validateBookletFields(values) {
    var emailRe = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
    var phoneRe = /^[+0-9() /.,A-Za-z-]+$/;
    var limits = {
      address: 500,
      principal_name: 200,
      network_name: 200,
      principal_phone: 100,
      network_phone: 100,
      principal_email: 254,
      network_email: 254
    };
    for (var i = 0; i < BOOKLET_FIELDS.length; i++) {
      var key = BOOKLET_FIELDS[i];
      var s = normalizeBookletValue(key, values[key]);
      if (!s) continue;
      if (s.length > (limits[key] || 300)) {
        return { ok: false, error: fieldLabel(key) + ' is too long.' };
      }
      if ((key === 'principal_email' || key === 'network_email') && !emailRe.test(s)) {
        return { ok: false, error: fieldLabel(key) + ' is not a valid email address.' };
      }
      if ((key === 'principal_phone' || key === 'network_phone') && !phoneRe.test(s)) {
        return { ok: false, error: fieldLabel(key) + ' can only use +, digits, spaces, dashes, parentheses, slashes, periods, and letters.' };
      }
    }
    return { ok: true, error: null };
  }


  function fillProfile(row, mem) {
    var companyName = (row && row.company_name) || (mem && mem.company_name) || '';
    if (companyName) {
      $('member-title').textContent = companyName;
      $('member-welcome').textContent = (mem && mem.my_role)
        ? ('Signed in as ' + mem.my_role)
        : 'Your membership overview';
    }
    setText('mp-company', companyName);
    setText('mp-contact', row && row.contact_person);
    var emailEl = $('mp-email');
    if (emailEl) {
      var emailRows = window.MemberEmails
        ? MemberEmails.rowsFromMember(row || {})
        : ((row && row.email) ? [{ label: 'main', email: row.email }] : []);
      emailEl.textContent = emailRows.length
        ? (window.MemberEmails ? MemberEmails.formatList(emailRows) : emailRows[0].email)
        : '—';
    }
    setText('mp-location', row ? [row.city, row.country, row.continent].filter(Boolean).join(', ') : '');
    setText('mp-ports', row ? portsToText(row.ports) : '');
    var web = $('mp-website');
    if (web) {
      web.textContent = '';
      var rawWeb = row && row.website ? String(row.website).trim() : '';
      if (rawWeb) {
        var safeHref = null;
        if (!/\s/.test(rawWeb)) {
          var candidate = /^https?:\/\//i.test(rawWeb)
            ? rawWeb
            : (/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}(?::\d{1,5})?(?:[/?#].*)?$/i.test(rawWeb) ? ('https://' + rawWeb) : '');
          if (candidate) {
            try {
              var parsed = new URL(candidate);
              if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.hostname && !parsed.username && !parsed.password) {
                safeHref = parsed.href;
              }
            } catch (e) { safeHref = null; }
          }
        }
        if (safeHref) {
          var a = document.createElement('a');
          a.href = safeHref;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.textContent = rawWeb;
          web.appendChild(a);
        } else {
          web.textContent = rawWeb;
        }
      } else {
        web.textContent = '—';
      }
    }
    setText('mp-description', row && row.description);
    BOOKLET_FIELDS.forEach(function (key) {
      setText('mp-' + key.replace(/_/g, '-'), row && row[key]);
    });

    setText('mp-role', mem && mem.my_role);
    var st = $('mp-status');
    if (st) {
      st.textContent = '';
      var status = (mem && mem.member_status) || (row && row.status);
      if (status) {
        var badge = document.createElement('span');
        badge.className = 'member-badge is-' + status;
        badge.textContent = status;
        st.appendChild(badge);
      } else {
        st.textContent = '—';
      }
    }
    var listed = mem && typeof mem.listed_in_directory === 'boolean'
      ? (mem.listed_in_directory ? 'Yes, in the public directory' : 'Not listed')
      : '—';
    setText('mp-listed', listed);
    setText('mp-tier', (mem && mem.membership_tier) || (row && row.membership_tier));
    var renewal = (row && row.renewal_date) || (mem && mem.renewal_date);
    setText('mp-renewal', renewal ? fmtDateOnly(renewal) : 'No expiry set');
    var term = (row && row.membership_term_years) || (mem && mem.membership_term_years);
    setText('mp-term', termLabel(term) || '—');
    var days = null;
    if (row && row.days_until_renewal != null && row.days_until_renewal !== '') {
      days = row.days_until_renewal;
    } else if (mem && mem.days_until_renewal != null && mem.days_until_renewal !== '') {
      days = mem.days_until_renewal;
    }
    setText('mp-days', renewal ? formatDaysLeft(days) : 'No expiry set');
    setupCredentials(row, mem, renewal, days);
  }

  function escapeXml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function truncateText(str, max) {
    var s = String(str || '').trim();
    return s.length > max ? (s.slice(0, max - 1).trim() + '\u2026') : s;
  }

  function buildMemberBadgeSvg(info) {
    var companyLine = escapeXml(truncateText(info.companyName, 36));
    var subLine = escapeXml(truncateText(info.subLine, 44));
    var validLine = escapeXml(info.validLabel);
    return [
      '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="124" viewBox="0 0 360 124" role="img" aria-label="Partners Unlimited Verified Network Member">',
      '<defs>',
      '<linearGradient id="puBg" x1="0%" y1="0%" x2="100%" y2="100%">',
      '<stop offset="0%" stop-color="#0f0a24"/>',
      '<stop offset="55%" stop-color="#2e1065"/>',
      '<stop offset="100%" stop-color="#1e1b4b"/>',
      '</linearGradient>',
      '<linearGradient id="puStroke" x1="0%" y1="0%" x2="100%" y2="0%">',
      '<stop offset="0%" stop-color="#a78bfa"/>',
      '<stop offset="100%" stop-color="#60a5fa"/>',
      '</linearGradient>',
      '</defs>',
      '<rect x="1.5" y="1.5" width="357" height="121" rx="14" fill="url(#puBg)" stroke="url(#puStroke)" stroke-width="2"/>',
      '<rect x="16" y="20" width="54" height="54" rx="12" fill="rgba(139,92,246,0.22)" stroke="rgba(196,181,253,0.45)" stroke-width="1.2"/>',
      '<path d="M43 29l15 5.5v11c0 10.2-6.4 18.8-15 22-8.6-3.2-15-11.8-15-22v-11L43 29z" fill="rgba(124,58,237,0.38)" stroke="#ddd6fe" stroke-width="1.8" stroke-linejoin="round"/>',
      '<path d="M36.5 47.5l4.2 4.2 9-9" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>',
      '<text x="84" y="34" fill="#c4b5fd" font-family="Inter, -apple-system, BlinkMacSystemFont, Segoe UI, Arial, sans-serif" font-size="10" font-weight="700" letter-spacing="1.8">PARTNERS UNLIMITED</text>',
      '<text x="84" y="53" fill="#ffffff" font-family="Inter, -apple-system, BlinkMacSystemFont, Segoe UI, Arial, sans-serif" font-size="15.5" font-weight="800">VERIFIED MEMBER</text>',
      '<text x="84" y="72" fill="#e2e8f0" font-family="Inter, -apple-system, BlinkMacSystemFont, Segoe UI, Arial, sans-serif" font-size="12" font-weight="600">' + companyLine + '</text>',
      '<line x1="16" y1="89" x2="344" y2="89" stroke="rgba(196,181,253,0.22)" stroke-width="1"/>',
      '<text x="16" y="108" fill="#cbd5e1" font-family="Inter, -apple-system, BlinkMacSystemFont, Segoe UI, Arial, sans-serif" font-size="10.5" font-weight="500">' + subLine + '</text>',
      '<text x="344" y="108" text-anchor="end" fill="#ddd6fe" font-family="Inter, -apple-system, BlinkMacSystemFont, Segoe UI, Arial, sans-serif" font-size="10.5" font-weight="700">' + validLine + '</text>',
      '</svg>'
    ].join('');
  }

  function credentialInfo(row, mem, renewal) {
    var companyName = ((row && row.company_name) || (mem && mem.company_name) || 'Member Company').trim();
    var loc = row ? [row.city, row.country].filter(Boolean).join(', ') : '';
    var tier = ((mem && mem.membership_tier) || (row && row.membership_tier) || '').trim();
    var idNum = (row && row.id) || (mem && mem.member_id) || '';
    var refCode = idNum ? ('PU-' + String(idNum).padStart(4, '0')) : 'PU-ACTIVE';
    var validText = renewal ? fmtDateOnly(renewal) : 'Active Standing';
    var validLabel = renewal ? ('VALID TO ' + fmtDateOnly(renewal).toUpperCase()) : 'ACTIVE STANDING';
    return {
      companyName: companyName,
      location: loc || 'Global Network Partner',
      subLine: loc ? (refCode + ' \u00b7 ' + loc) : (refCode + ' \u00b7 Global Logistics Network'),
      tier: tier,
      refCode: refCode,
      validText: validText,
      validLabel: validLabel
    };
  }

  var activeCredInfo = null;
  var credBound = false;

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function credSlug(name) {
    return String(name || 'member').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'member';
  }

  function downloadBadgeSvg() {
    if (!activeCredInfo) return;
    var svg = buildMemberBadgeSvg(activeCredInfo);
    downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), 'partners-unlimited-badge-' + credSlug(activeCredInfo.companyName) + '.svg');
  }

  function downloadBadgePng() {
    if (!activeCredInfo) return;
    var svg = buildMemberBadgeSvg(activeCredInfo);
    var scale = 2;
    var w = 360 * scale;
    var h = 124 * scale;
    var canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    var ctx = canvas.getContext('2d');
    var img = new Image();
    var svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    var url = URL.createObjectURL(svgBlob);
    img.onload = function () {
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      if (canvas.toBlob) {
        canvas.toBlob(function (pngBlob) {
          if (pngBlob) downloadBlob(pngBlob, 'partners-unlimited-badge-' + credSlug(activeCredInfo.companyName) + '.png');
        }, 'image/png');
      }
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      downloadBadgeSvg();
    };
    img.src = url;
  }

  function openCertificateWindow() {
    if (!activeCredInfo) return;
    var info = activeCredInfo;
    var issued = fmtDateOnly(new Date().toISOString().slice(0, 10));
    var tierHtml = info.tier
      ? '<div class="meta-box"><span class="meta-k">Membership Tier</span><span class="meta-v">' + escapeXml(info.tier) + '</span></div>'
      : '';
    var html = [
      '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
      '<title>Certificate of Membership — ' + escapeXml(info.companyName) + '</title>',
      '<style>',
      '*{box-sizing:border-box}body{margin:0;background:#f1f5f9;font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;color:#0f172a;padding:28px 16px;-webkit-print-color-adjust:exact;print-color-adjust:exact}',
      '.toolbar{max-width:880px;margin:0 auto 16px;display:flex;justify-content:space-between;align-items:center;gap:12px}',
      '.btn{background:#7c3aed;color:#fff;border:0;border-radius:10px;padding:10px 18px;font-weight:600;font-size:14px;cursor:pointer}.btn:hover{background:#6d28d9}',
      '.sheet{max-width:880px;margin:0 auto;background:#fff;border-radius:18px;padding:22px;box-shadow:0 20px 50px -20px rgba(15,23,42,.2)}',
      '.frame{border:2px solid #7c3aed;border-radius:12px;padding:44px 48px;position:relative;background:radial-gradient(80% 50% at 50% 0%,rgba(124,58,237,.07),transparent 70%)}',
      '.inner-line{border:1px solid rgba(124,58,237,.22);border-radius:8px;padding:36px 32px;text-align:center}',
      '.eyebrow{display:inline-block;font-size:11px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:#6d28d9;background:#f3eefe;border:1px solid rgba(124,58,237,.22);padding:5px 14px;border-radius:999px;margin-bottom:18px}',
      'h1{margin:0 0 8px;font-size:30px;font-weight:800;letter-spacing:-.02em;color:#0b1220}',
      '.sub{margin:0 0 28px;font-size:14px;color:#64748b}',
      '.certify{font-size:13px;text-transform:uppercase;letter-spacing:.14em;color:#64748b;margin:0 0 12px;font-weight:600}',
      '.company{font-size:28px;font-weight:800;color:#4c1d95;margin:0 0 6px;letter-spacing:-.02em}',
      '.loc{font-size:15px;font-weight:600;color:#334155;margin:0 0 24px}',
      '.statement{max-width:560px;margin:0 auto 30px;font-size:14.5px;line-height:1.65;color:#475569}',
      '.meta{display:flex;flex-wrap:wrap;justify-content:center;gap:16px;margin-bottom:30px}',
      '.meta-box{min-width:155px;padding:12px 16px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0;text-align:center}',
      '.meta-k{display:block;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#64748b;margin-bottom:4px}',
      '.meta-v{display:block;font-size:14px;font-weight:700;color:#0b1220}',
      '.footer{display:flex;justify-content:space-between;align-items:flex-end;gap:20px;padding-top:20px;border-top:1px solid #e2e8f0;text-align:left;font-size:12px;color:#64748b}',
      '.issuer strong{display:block;color:#0b1220;font-size:13px;margin-bottom:2px}',
      '@media (max-width:640px){body{padding:14px 10px}.toolbar{flex-direction:column;align-items:stretch;text-align:center}.btn{width:100%;min-height:46px}.sheet{padding:10px;border-radius:14px}.frame{padding:18px 12px}.inner-line{padding:22px 14px}h1{font-size:23px}.company{font-size:21px;overflow-wrap:anywhere}.meta-box{flex:1 1 100%;min-width:0}.footer{flex-direction:column;align-items:flex-start}.footer>div:last-child{text-align:left!important}}',
      '@media print{body{background:#fff;padding:0}.toolbar{display:none}.sheet{box-shadow:none;padding:0;max-width:none}}',
      '</style></head><body>',
      '<div class="toolbar"><span style="font-size:13px;color:#475569;">Use <strong>Print / Save as PDF</strong> to save an official copy.</span><button class="btn" onclick="window.print()">Print / Save as PDF</button></div>',
      '<div class="sheet"><div class="frame"><div class="inner-line">',
      '<span class="eyebrow">Partners Unlimited Logistics Network</span>',
      '<h1>Certificate of Membership</h1>',
      '<p class="sub">Global Alliance of Vetted Independent Freight Forwarders</p>',
      '<p class="certify">This is to certify that</p>',
      '<p class="company">' + escapeXml(info.companyName) + '</p>',
      '<p class="loc">' + escapeXml(info.location) + '</p>',
      '<p class="statement">is an <strong>Active Verified Member</strong> in good standing of the Partners Unlimited Network, committed to the Network Code of Ethics, Annual Peer Quality Evaluation, and the Compulsory Financial Protection Program.</p>',
      '<div class="meta">',
      '<div class="meta-box"><span class="meta-k">Member Reference</span><span class="meta-v">' + escapeXml(info.refCode) + '</span></div>',
      tierHtml,
      '<div class="meta-box"><span class="meta-k">Valid Through</span><span class="meta-v">' + escapeXml(info.validText) + '</span></div>',
      '<div class="meta-box"><span class="meta-k">Certificate Date</span><span class="meta-v">' + escapeXml(issued) + '</span></div>',
      '</div>',
      '<div class="footer"><div class="issuer"><strong>Partners Unlimited (HK) Pte Ltd</strong>Room 1702, 17/F Easey Commercial Building, 253-261 Hennessy Road, Wan Chai, Hong Kong</div><div style="text-align:right;"><strong style="color:#4c1d95;display:block;">Network Secretariat</strong>partnersunlimited.net</div></div>',
      '</div></div></div></body></html>'
    ].join('');
    var w = window.open('', '_blank');
    if (!w) {
      showAlert('member-alert', 'Please allow pop-ups for this site to open and print your certificate.', 'info');
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
  }

  function setupCredentials(row, mem, renewal, days) {
    var card = $('credentials-card');
    var preview = $('badge-preview');
    if (!card || !preview) return;
    var status = String((mem && mem.member_status) || (row && row.status) || '').toLowerCase();
    var isExpired = days != null && Number(days) < 0;
    if (status !== 'active' || isExpired) {
      card.hidden = true;
      activeCredInfo = null;
      return;
    }
    activeCredInfo = credentialInfo(row, mem, renewal);
    preview.innerHTML = buildMemberBadgeSvg(activeCredInfo);
    card.hidden = false;
    if (!credBound) {
      credBound = true;
      if ($('btn-badge-png')) $('btn-badge-png').addEventListener('click', downloadBadgePng);
      if ($('btn-badge-svg')) $('btn-badge-svg').addEventListener('click', downloadBadgeSvg);
      if ($('btn-cert-print')) $('btn-cert-print').addEventListener('click', openCertificateWindow);
    }
  }

  function fillEditForm(row) {
    if (!row) return;
    $('e-company').value = row.company_name || '';
    $('e-contact').value = row.contact_person || '';
    if (window.MemberEmails) {
      MemberEmails.bind($('e-emails'));
      MemberEmails.renderList($('e-emails'), MemberEmails.rowsFromMember(row), { blankIfEmpty: true });
    }
    $('e-website').value = row.website || '';
    $('e-continent').value = row.continent || '';
    $('e-region').value = row.region || '';
    $('e-country').value = row.country || '';
    $('e-city').value = row.city || '';
    $('e-ports').value = portsToText(row.ports);
    $('e-description').value = row.description || '';
    BOOKLET_FIELDS.forEach(function (key) {
      var el = $(bookletInputId(key, 'e-'));
      if (el) el.value = row[key] || '';
    });
  }

  function collectChanges() {
    if (!company) return {};
    var fields = {
      company_name: val('e-company').trim(),
      contact_person: val('e-contact').trim(),
      website: val('e-website').trim(),
      continent: val('e-continent'),
      region: val('e-region').trim(),
      country: val('e-country').trim(),
      city: val('e-city').trim(),
      description: val('e-description').trim()
    };
    var changes = {};
    Object.keys(fields).forEach(function (k) {
      var oldVal = company[k] == null ? '' : String(company[k]);
      if (fields[k] !== oldVal) changes[k] = fields[k];
    });
    var booklet = {};
    BOOKLET_FIELDS.forEach(function (key) {
      var el = $(bookletInputId(key, 'e-'));
      booklet[key] = el ? normalizeBookletValue(key, el.value) : '';
    });
    var bookletCheck = validateBookletFields(booklet);
    if (!bookletCheck.ok) {
      changes.__bookletError = bookletCheck.error;
      return changes;
    }
    BOOKLET_FIELDS.forEach(function (key) {
      var oldVal = normalizeBookletValue(key, company[key]);
      if (booklet[key] !== oldVal) changes[key] = booklet[key];
    });
    var newPorts = textToPorts(val('e-ports'));
    var oldPorts = Array.isArray(company.ports) ? company.ports.filter(Boolean) : [];
    if (newPorts.join('\u0001') !== oldPorts.join('\u0001')) changes.ports = newPorts;
    if (window.MemberEmails) {
      var collected = MemberEmails.validate(MemberEmails.collectFrom($('e-emails')));
      if (!collected.ok) {
        changes.__emailsError = collected.error;
        return changes;
      }
      var currentEmails = MemberEmails.rowsFromMember(company);
      if (!MemberEmails.listsEqual(currentEmails, collected.emails)) {
        changes.emails = collected.emails;
      }
    }
    return changes;
  }

  function requestStatusClass(status) {
    if (status === 'approved') return 'is-active';
    if (status === 'pending') return 'is-pending';
    return 'is-removed';
  }

  function formatChangeVal(v) {
    if (window.MemberEmails && typeof MemberEmails.formatChangeVal === 'function') {
      return MemberEmails.formatChangeVal(v);
    }
    if (v == null || v === '') return '—';
    if (Array.isArray(v)) return v.join(', ') || '—';
    return String(v);
  }

  function renderRequests(rows) {
    var list = $('requests-list');
    var empty = $('requests-empty');
    list.innerHTML = '';
    if (!rows || !rows.length) {
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    rows.forEach(function (r) {
      var card = document.createElement('article');
      card.className = 'edit-request';
      var head = document.createElement('div');
      head.className = 'edit-request-head';
      var badge = document.createElement('span');
      badge.className = 'member-badge ' + requestStatusClass(r.status);
      badge.textContent = r.status || '—';
      var when = document.createElement('span');
      when.className = 'muted';
      when.textContent = 'Submitted ' + fmtDate(r.created_at);
      head.appendChild(badge);
      head.appendChild(when);
      card.appendChild(head);

      var dl = document.createElement('dl');
      dl.className = 'member-dl';
      var proposed = r.proposed || {};
      Object.keys(proposed).forEach(function (k) {
        var row = document.createElement('div');
        var dt = document.createElement('dt');
        dt.textContent = fieldLabel(k);
        var dd = document.createElement('dd');
        dd.textContent = formatChangeVal(proposed[k]);
        row.appendChild(dt);
        row.appendChild(dd);
        dl.appendChild(row);
      });
      card.appendChild(dl);

      if (r.status === 'rejected' && r.reject_reason) {
        var reason = document.createElement('p');
        reason.className = 'member-note';
        reason.textContent = 'Reason: ' + r.reject_reason;
        card.appendChild(reason);
      }

      if (r.status === 'pending') {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-outline';
        btn.textContent = 'Cancel request';
        btn.addEventListener('click', function () { cancelEdit(r.id, btn); });
        card.appendChild(btn);
      }
      list.appendChild(card);
    });
  }

  async function loadRequests() {
    var res = await client.rpc(RPC.myEditRequests);
    if (res.error) {
      showAlert('edit-alert', PUAuth.friendlyAuthError(res.error, 'Could not load edit requests.'), 'error');
      return;
    }
    renderRequests(Array.isArray(res.data) ? res.data : []);
  }

  async function cancelEdit(id, btn) {
    if (btn) { btn.disabled = true; btn.textContent = 'Cancelling…'; }
    var res = await client.rpc(RPC.ownerCancelEdit, { p_request_id: Number(id) });
    if (res.error) {
      showAlert('edit-alert', PUAuth.friendlyAuthError(res.error, 'Could not cancel this request.'), 'error');
      if (btn) { btn.disabled = false; btn.textContent = 'Cancel request'; }
      return;
    }
    showAlert('edit-alert', 'Request cancelled.', 'ok');
    await loadRequests();
  }

  async function submitEdit(ev) {
    ev.preventDefault();
    showAlert('edit-alert', '', null);
    var changes = collectChanges();
    if (changes.__bookletError) {
      showAlert('edit-alert', changes.__bookletError, 'error');
      return;
    }
    delete changes.__bookletError;
    if (changes.__emailsError) {
      showAlert('edit-alert', changes.__emailsError, 'error');
      return;
    }
    delete changes.__emailsError;
    if (!Object.keys(changes).length) {
      showAlert('edit-alert', 'No changes to submit.', 'info');
      return;
    }
    if (changes.email && changes.emails) {
      delete changes.email;
    }
    var btn = $('edit-submit');
    btn.disabled = true;
    btn.textContent = 'Submitting…';
    var res = await client.rpc(RPC.ownerSubmitEdit, { p_changes: changes });
    btn.disabled = false;
    btn.textContent = 'Submit for approval';
    if (res.error) {
      showAlert('edit-alert', PUAuth.friendlyAuthError(res.error, 'Could not submit this request.'), 'error');
      return;
    }
    showAlert('edit-alert', 'Request submitted. An admin will review it.', 'ok');
    await loadRequests();
  }

  async function changePassword(ev) {
    ev.preventDefault();
    showAlert('pw-alert', '', null);
    var pw = $('pw-new').value || '';
    var confirm = $('pw-confirm').value || '';
    if (pw.length < 8) {
      showAlert('pw-alert', 'Use at least 8 characters for your password.', 'error');
      return;
    }
    if (pw !== confirm) {
      showAlert('pw-alert', 'The two passwords do not match.', 'error');
      return;
    }
    var btn = $('pw-submit');
    btn.disabled = true;
    btn.textContent = 'Updating…';
    var res = await client.auth.updateUser({ password: pw });
    btn.disabled = false;
    btn.textContent = 'Update password';
    $('pw-new').value = '';
    $('pw-confirm').value = '';
    if (res.error) {
      showAlert('pw-alert', PUAuth.friendlyAuthError(res.error, 'Could not update your password.'), 'error');
      return;
    }
    showAlert('pw-alert', 'Password updated.', 'ok');
  }

  async function boot() {
    $('member-signout-btn').addEventListener('click', function () { PUAuth.signOut(client); });

    var session = await PUAuth.getSession(client);
    if (!session) {
      location.replace(PUAuth.urlFor('signIn'));
      return;
    }

    $('member-gate').hidden = true;
    $('member-content').hidden = false;
    if (PUAuth.applyMemberChrome) await PUAuth.applyMemberChrome(client);

    var memRes = await client.rpc(RPC.myMembership);
    if (memRes.error) {
      showAlert('member-alert', PUAuth.friendlyAuthError(memRes.error, 'Could not load your membership.'), 'error');
      return;
    }
    membership = firstRow(memRes.data);
    if (!membership) {
      showAlert('member-alert', 'Signed in, but this login is not linked to a company yet. An admin can connect it.', 'info');
      $('member-welcome').textContent = 'No company linked';
      return;
    }

    if (membership.my_role === 'owner') {
      $('nav-staff').hidden = false;
      $('edit-card').hidden = false;
      $('requests-card').hidden = false;
    }

    var coRes = await client.rpc(RPC.myCompany);
    if (coRes.error) {
      showAlert('member-alert', PUAuth.friendlyAuthError(coRes.error, 'Could not load your company profile.'), 'error');
      fillProfile(null, membership);
      return;
    }
    company = firstRow(coRes.data);
    fillProfile(company, membership);
    if (membership.my_role === 'owner' && company) {
      if (window.MemberEmails) MemberEmails.bind($('e-emails'));
      fillEditForm(company);
      $('edit-form').addEventListener('submit', submitEdit);
      await loadRequests();
    }

    $('pw-form').addEventListener('submit', changePassword);
  }

  boot();
})();
