/* Partners Unlimited — public membership Apply form (TEST / staging).
   Submits to the apply-membership Edge Function with the publishable key only.
   Never logs emails, file contents, or other personal data. */
(function () {
  'use strict';

  var form = document.getElementById('membership-apply-form');
  if (!form) return;

  var SUPABASE_URL = 'https://vcugotjdsurpbntuxgcf.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_uG8N8yNJLHLz3PhzbGNJQg_HT_It5r8';
  var FN_URL = SUPABASE_URL + '/functions/v1/apply-membership';
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var TIMEOUT_MS = 30000;
  var MAX_FILE = 10 * 1024 * 1024;
  var ALLOWED_MIME = {
    'image/jpeg': true,
    'image/png': true,
    'image/webp': true,
    'image/gif': true,
    'application/pdf': true
  };

  var $ = function (id) { return document.getElementById(id); };
  var submitBtn = $('apply-submit');
  var statusBox = $('apply-status');
  var successBox = $('apply-success');
  var successExtra = $('apply-success-extra');

  function fillCountrySelect() {
    var sel = $('apply-country');
    if (!sel || !window.PU_APPLY_COUNTRIES) return;
    var data = window.PU_APPLY_COUNTRIES;
    var byCont = {};
    data.list.forEach(function (c) {
      if (!byCont[c.continent]) byCont[c.continent] = [];
      byCont[c.continent].push(c.name);
    });
    data.continents.forEach(function (cont) {
      var names = byCont[cont] || [];
      if (!names.length) return;
      var group = document.createElement('optgroup');
      group.label = cont;
      names.forEach(function (name) {
        var opt = document.createElement('option');
        opt.value = name;
        opt.textContent = name;
        group.appendChild(opt);
      });
      sel.appendChild(group);
    });
  }
  fillCountrySelect();

  function showStatus(msg) {
    if (!statusBox) return;
    statusBox.hidden = !msg;
    statusBox.textContent = msg || '';
  }

  function fieldError(id, msg) {
    var input = $(id);
    var err = $(id + '-error');
    if (input) input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (err) {
      err.hidden = !msg;
      err.textContent = msg || '';
    }
    return !msg;
  }

  function val(id) {
    var el = $(id);
    return el ? String(el.value || '').trim() : '';
  }

  function checked(id) {
    var el = $(id);
    return !!(el && el.checked);
  }

  function validateFiles(input, errId) {
    if (!input || !input.files || !input.files.length) return fieldError(errId, '');
    if (input.files.length > 5) {
      return fieldError(errId, 'You can upload up to 5 files.');
    }
    for (var i = 0; i < input.files.length; i++) {
      var f = input.files[i];
      if (f.size > MAX_FILE) {
        return fieldError(errId, 'Each file must be 10 MB or smaller.');
      }
      if (f.type && !ALLOWED_MIME[f.type]) {
        return fieldError(errId, 'Please upload JPEG, PNG, WebP, GIF or PDF files only.');
      }
    }
    return fieldError(errId, '');
  }

  function validate() {
    var ok = true;
    var first = null;
    function need(id, message, extraBad) {
      var bad = extraBad;
      if (bad == null) bad = !val(id);
      if (!fieldError(id, bad ? message : '')) {
        ok = false;
        if (!first && $(id)) first = $(id);
      }
    }

    need('apply-company', 'Registered Company Name is required.');
    need('apply-country', 'Please choose a Country/Territory.');
    need('apply-registered-address', 'Registered Business Address is required.');
    need('apply-registration-number', 'Company Registration Number is required.');

    var website = val('apply-website');
    var websiteBad = false;
    if (website && /^(javascript|data|vbscript|file):/i.test(website)) websiteBad = true;
    need('apply-website', 'Please enter a valid website, or leave it blank.', websiteBad);

    need('apply-coord-name', 'Full Name is required.');
    need('apply-coord-title', 'Job Title is required.');
    need('apply-coord-mobile', 'Mobile / WhatsApp is required.');
    need('apply-coord-email', 'Please enter a valid business email.', !EMAIL_RE.test(val('apply-coord-email')));

    need('apply-ref1-company', 'Company Name is required.');
    need('apply-ref1-country', 'Country is required.');
    need('apply-ref1-contact', 'Contact Person is required.');
    need('apply-ref1-email', 'Please enter a valid business email.', !EMAIL_RE.test(val('apply-ref1-email')));

    need('apply-ref2-company', 'Company Name is required.');
    need('apply-ref2-country', 'Country is required.');
    need('apply-ref2-contact', 'Contact Person is required.');
    need('apply-ref2-email', 'Please enter a valid business email.', !EMAIL_RE.test(val('apply-ref2-email')));

    need('apply-owner1-name', 'Business Owner 1 name is required.');
    need('apply-owner1-contact', 'Contact number and Email are required.');

    var rep1email = val('apply-rep1-email');
    need('apply-rep1-email', 'Please enter a valid email, or leave it blank.', !!(rep1email && !EMAIL_RE.test(rep1email)));
    var rep2email = val('apply-rep2-email');
    need('apply-rep2-email', 'Please enter a valid email, or leave it blank.', !!(rep2email && !EMAIL_RE.test(rep2email)));

    need('apply-agree-terms', 'Please confirm that you have read and agree to the Terms & Conditions.', !checked('apply-agree-terms'));
    need('apply-agree-declaration', 'Please confirm the applicant declaration.', !checked('apply-agree-declaration'));

    if (!validateFiles($('apply-logo'), 'apply-logo')) {
      ok = false;
      if (!first) first = $('apply-logo');
    }
    if (!validateFiles($('apply-licenses-files'), 'apply-licenses-files')) {
      ok = false;
      if (!first) first = $('apply-licenses-files');
    }

    if (first) {
      if (first.scrollIntoView) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (first.focus) first.focus();
    }
    return ok;
  }

  form.querySelectorAll('input, select, textarea').forEach(function (el) {
    el.addEventListener('input', function () {
      if (el.getAttribute('aria-invalid') === 'true') {
        var err = $(el.id + '-error');
        el.setAttribute('aria-invalid', 'false');
        if (err) { err.hidden = true; err.textContent = ''; }
      }
    });
    el.addEventListener('change', function () {
      if (el.getAttribute('aria-invalid') === 'true') {
        var err = $(el.id + '-error');
        el.setAttribute('aria-invalid', 'false');
        if (err) { err.hidden = true; err.textContent = ''; }
      }
    });
  });

  function selectedValues(name) {
    var out = [];
    form.querySelectorAll('input[name="' + name + '"]:checked').forEach(function (box) {
      if (box.value) out.push(box.value);
    });
    return out;
  }

  function optionalPerson(prefix) {
    var name = val(prefix + '-name');
    var title = val(prefix + '-title');
    var mobile = val(prefix + '-mobile');
    var email = val(prefix + '-email');
    if (!name && !title && !mobile && !email) return null;
    return { name: name || null, title: title || null, mobile: mobile || null, email: email || null };
  }

  function buildPayload() {
    var owner2Name = val('apply-owner2-name');
    var owner2Contact = val('apply-owner2-contact');
    return {
      company_name: val('apply-company'),
      country: val('apply-country'),
      registered_address: val('apply-registered-address'),
      office_address: val('apply-office-address') || null,
      registration_number: val('apply-registration-number'),
      website: val('apply-website') || null,
      services: selectedValues('apply-services'),
      services_other: val('apply-services-other') || null,
      licenses: selectedValues('apply-licenses'),
      licenses_other: val('apply-licenses-other') || null,
      company_background: val('apply-background') || null,
      year_established: val('apply-year') || null,
      employee_count: val('apply-employees') || null,
      branch_offices: val('apply-branches') || null,
      other_networks: val('apply-other-networks') || null,
      reference1: {
        company_name: val('apply-ref1-company'),
        country: val('apply-ref1-country'),
        contact_person: val('apply-ref1-contact'),
        email: val('apply-ref1-email')
      },
      reference2: {
        company_name: val('apply-ref2-company'),
        country: val('apply-ref2-country'),
        contact_person: val('apply-ref2-contact'),
        email: val('apply-ref2-email')
      },
      owner1: {
        name: val('apply-owner1-name'),
        contact: val('apply-owner1-contact')
      },
      owner2: (owner2Name || owner2Contact)
        ? { name: owner2Name || null, contact: owner2Contact || null }
        : null,
      coordinator: {
        full_name: val('apply-coord-name'),
        job_title: val('apply-coord-title'),
        mobile: val('apply-coord-mobile'),
        email: val('apply-coord-email')
      },
      rep1: optionalPerson('apply-rep1'),
      rep2: optionalPerson('apply-rep2'),
      agree_terms: checked('apply-agree-terms'),
      agree_declaration: checked('apply-agree-declaration')
    };
  }

  function fnFetch(body, timeoutMs) {
    var ctrl = 'AbortController' in window ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, timeoutMs || TIMEOUT_MS);
    return fetch(FN_URL, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: 'Bearer ' + SUPABASE_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (res) {
      clearTimeout(timer);
      return res.json().catch(function () { return {}; }).then(function (data) {
        data._status = res.status;
        data._ok = res.ok;
        return data;
      });
    }).catch(function (err) {
      clearTimeout(timer);
      throw err;
    });
  }

  function extFromFile(file) {
    if (file.type === 'image/jpeg') return 'jpg';
    if (file.type === 'image/png') return 'png';
    if (file.type === 'image/webp') return 'webp';
    if (file.type === 'image/gif') return 'gif';
    if (file.type === 'application/pdf') return 'pdf';
    var n = (file.name || '').toLowerCase();
    var m = n.match(/\.([a-z0-9]+)$/);
    return m ? m[1] : '';
  }

  function mimeOf(file) {
    if (file.type && ALLOWED_MIME[file.type]) return file.type;
    var ext = extFromFile(file);
    if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
    if (ext === 'png') return 'image/png';
    if (ext === 'webp') return 'image/webp';
    if (ext === 'gif') return 'image/gif';
    if (ext === 'pdf') return 'application/pdf';
    return file.type || '';
  }

  function uploadOne(memberId, token, kind, file) {
    var mime = mimeOf(file);
    return fnFetch({
      action: 'sign',
      member_id: memberId,
      upload_token: token,
      kind: kind,
      mime: mime,
      filename: file.name
    }).then(function (signed) {
      if (!signed.ok || !signed.signedUrl) {
        throw new Error(signed.message || 'sign failed');
      }
      return fetch(signed.signedUrl, {
        method: 'PUT',
        headers: { 'Content-Type': mime },
        body: file
      }).then(function (res) {
        if (!res.ok) throw new Error('put failed');
        return fnFetch({
          action: 'commit',
          member_id: memberId,
          upload_token: token,
          kind: kind,
          path: signed.path,
          original_name: file.name,
          mime: mime,
          size: file.size
        });
      }).then(function (committed) {
        if (!committed.ok) throw new Error(committed.message || 'commit failed');
        return committed;
      });
    });
  }

  function uploadAll(memberId, token) {
    var jobs = [];
    var logo = $('apply-logo');
    var licenses = $('apply-licenses-files');
    function add(kind, list) {
      if (!list) return;
      for (var i = 0; i < list.length; i++) jobs.push({ kind: kind, file: list[i] });
    }
    add('logo', logo && logo.files);
    add('licenses', licenses && licenses.files);
    if (!jobs.length) return Promise.resolve({ failed: 0, total: 0 });

    var failed = 0;
    var chain = Promise.resolve();
    jobs.forEach(function (job) {
      chain = chain.then(function () {
        return uploadOne(memberId, token, job.kind, job.file).catch(function () {
          failed += 1;
        });
      });
    });
    return chain.then(function () { return { failed: failed, total: jobs.length }; });
  }

  function busy(on) {
    if (!submitBtn) return;
    submitBtn.disabled = on;
    submitBtn.innerHTML = on
      ? '<span class="apply-spin" aria-hidden="true"></span> Submitting\u2026'
      : 'Submit application';
  }

  function showSuccess(fileNote) {
    form.hidden = true;
    if (successExtra) {
      successExtra.hidden = !fileNote;
      successExtra.textContent = fileNote || '';
    }
    if (successBox) {
      successBox.hidden = false;
      if (successBox.focus) successBox.focus();
      if (successBox.scrollIntoView) successBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    showStatus('');
    if (!validate()) return;

    var hp = val('apply-hp-website');
    busy(true);

    fnFetch({
      action: 'submit',
      payload: buildPayload(),
      honeypot: hp
    }).then(function (res) {
      if (hp || res.ignored) {
        showSuccess('');
        return;
      }
      if (!res.ok) {
        showStatus(res.message || 'Sorry, we could not save your application. Please check your details and try again.');
        busy(false);
        return;
      }
      var memberId = res.member_id;
      var token = res.upload_token;
      var hasFiles = (($('apply-logo') && $('apply-logo').files && $('apply-logo').files.length) ||
        ($('apply-licenses-files') && $('apply-licenses-files').files && $('apply-licenses-files').files.length));
      if (!hasFiles || !token) {
        showSuccess('');
        return;
      }
      return uploadAll(memberId, token).then(function (result) {
        if (result.failed) {
          showSuccess('Your application was received, but we could not save ' +
            (result.failed === 1 ? 'one file' : result.failed + ' files') +
            '. Please email the remaining file(s) to info@partnersunlimited.net, mentioning your company name and country. The application itself is already with the team — you do not have a member login yet.');
        } else {
          showSuccess('');
        }
      });
    }).catch(function () {
      showStatus('Sorry, we could not reach the application service. Please check your connection and try again in a minute, or email info@partnersunlimited.net.');
      busy(false);
    });
  });
})();
