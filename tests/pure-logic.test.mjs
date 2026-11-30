import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const manifest = JSON.parse(fs.readFileSync(new URL('../manifest.webmanifest', import.meta.url), 'utf8'));

function extractScripts(sourceHtml) {
  const scripts = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(sourceHtml)) !== null) {
    const attrs = m[1] || '';
    const body = m[2] || '';
    if (!/\bsrc\s*=/.test(attrs) && body.trim()) {
      scripts.push({ attrs, body });
    }
  }
  return scripts;
}

function loadPureHelpersFromHtml() {
  const fnMatch = html.match(
    /function rhShouldShowRemainingLeave[\s\S]*?function rhApplyWorkRuleRowMutation[\s\S]*?\n\}/
  );
  assert.ok(fnMatch, 'Pure helper functions should exist in index.html');
  const ctx = {
    RH_STANDARD_AREAS: [
      { value: 'Area 1', code: 'A1', defaultLabel: 'Area 1', standbyOk: true, sickOk: true },
      { value: 'Area 2', code: 'A2', defaultLabel: 'Area 2', standbyOk: true, sickOk: true },
      { value: 'Area 3', code: 'A3', defaultLabel: 'Area 3', standbyOk: true, sickOk: true },
      { value: 'Area 4', code: 'A4', defaultLabel: 'Area 4', standbyOk: true, sickOk: true },
      { value: 'Area lainnya', code: 'AX', defaultLabel: 'Area Lain', standbyOk: true, sickOk: true },
      { value: 'Area Sekitar', code: 'SBY', defaultLabel: 'Area Sekitar', standbyOk: false, sickOk: false }
    ]
  };
  vm.createContext(ctx);
  vm.runInContext(fnMatch[0], ctx);
  return ctx;
}

test('inline script blocks in index.html parse cleanly', () => {
  const scripts = extractScripts(html);
  assert.ok(scripts.length >= 2, 'Expected multiple inline script blocks');
  scripts.forEach((s, idx) => {
    const isModule = /type\s*=\s*["']module["']/i.test(s.attrs);
    if (isModule) {
      const stripped = s.body
        .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
        .replace(/^\s*import\s+['"][^'"]+['"];?\s*$/gm, '');
      assert.doesNotThrow(() => new vm.Script(stripped, { filename: `inline-${idx}.mjs` }));
    } else {
      assert.doesNotThrow(() => new vm.Script(s.body, { filename: `inline-${idx}.js` }));
    }
  });
});

test('release markers, manifest, and service worker stay synchronized and standalone', () => {
  const metaReholz = html.match(/<meta name="reholz-release" content="([^"]+)">/);
  const metaApp = html.match(/<meta name="app-release" content="([^"]+)">/);
  const swExpected = sw.match(/RH_EXPECTED_HTML_RELEASE\s*=\s*'([^']+)'/);
  assert.ok(metaReholz && metaApp && swExpected);
  assert.equal(metaReholz[1], metaApp[1]);
  assert.equal(swExpected[1], metaReholz[1]);

  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.ok(!/ai\.studio|aistudio/i.test(html), 'No AI Studio coupling in index.html');
  assert.ok(!/REHOLZ WORKFORCE OVERVIEW/.test(html), 'Removed REHOLZ WORKFORCE OVERVIEW header');
  assert.ok(!/data:image\/svg\+xml/.test(html), 'Removed SVG data URI card patterns');
});

test('rhShouldShowRemainingLeave shows only when remaining leave is 0', () => {
  const { rhShouldShowRemainingLeave } = loadPureHelpersFromHtml();
  assert.equal(rhShouldShowRemainingLeave(0), true);
  assert.equal(rhShouldShowRemainingLeave('0'), true);
  assert.equal(rhShouldShowRemainingLeave(1), false);
  assert.equal(rhShouldShowRemainingLeave(12), false);
  assert.equal(rhShouldShowRemainingLeave(null), false);
  assert.equal(rhShouldShowRemainingLeave(undefined), false);
  assert.equal(rhShouldShowRemainingLeave(''), false);
  assert.equal(rhShouldShowRemainingLeave(NaN), false);
});

test('rhNormalizeDeactivateReason trims whitespace and enforces >= 3 chars', () => {
  const { rhNormalizeDeactivateReason } = loadPureHelpersFromHtml();
  assert.equal(rhNormalizeDeactivateReason('').ok, false);
  assert.equal(rhNormalizeDeactivateReason('  ab  ').ok, false);
  const valid = rhNormalizeDeactivateReason('  Mengundurkan   diri  per  akhir bulan ');
  assert.equal(valid.ok, true);
  assert.equal(valid.reason, 'Mengundurkan diri per akhir bulan');
});

test('rhApplyWorkRuleRowMutation handles area toggles and Izinkan Semua correctly', () => {
  const { rhApplyWorkRuleRowMutation } = loadPureHelpersFromHtml();
  const allAreas = ['Area 1', 'Area 2', 'Area 3', 'Area 4', 'Area lainnya', 'Area Sekitar'];
  const plain = (v) => JSON.parse(JSON.stringify(v));

  let rules = rhApplyWorkRuleRowMutation({}, '1001', 'Area 2', false, false, allAreas);
  assert.deepEqual(plain(rules['1001']), {
    mode: 'RESTRICTED',
    allowedAreas: ['Area 1', 'Area 3', 'Area 4', 'Area lainnya', 'Area Sekitar']
  });

  rules = rhApplyWorkRuleRowMutation(rules, '1001', 'Area 2', true, false, allAreas);
  assert.equal(rules['1001'], undefined);

  rules = rhApplyWorkRuleRowMutation(rules, '1001', '', false, true, allAreas);
  assert.deepEqual(plain(rules['1001']), { mode: 'RESTRICTED', allowedAreas: [] });

  rules = rhApplyWorkRuleRowMutation(rules, '1001', '', true, true, allAreas);
  assert.equal(rules['1001'], undefined);
});

test('rhNormalizeDeactivateReason validates date, category dropdown, and note payload', () => {
  const { rhNormalizeDeactivateReason } = loadPureHelpersFromHtml();
  assert.equal(rhNormalizeDeactivateReason({ date: '', category: 'PHK', note: 'Alasan cukup' }).ok, false);
  assert.equal(rhNormalizeDeactivateReason({ date: '2026-11-29', category: 'InvalidCat', note: 'Alasan cukup' }).ok, false);
  assert.equal(rhNormalizeDeactivateReason({ date: '2026-11-29', category: 'Mengundurkan diri', note: 'ok' }).ok, false);
  const res = rhNormalizeDeactivateReason({ date: '2026-11-29', category: 'Habis Kontrak', note: '  Kontrak   tidak  diperpanjang ' });
  assert.equal(res.ok, true);
  assert.equal(res.date, '2026-11-29');
  assert.equal(res.category, 'Habis Kontrak');
  assert.equal(res.note, 'Kontrak tidak diperpanjang');
  assert.match(res.reason, /Habis Kontrak.*2026-11-29.*Kontrak tidak diperpanjang/);
});

test('rhFormatPendingTrackingDisplay normalizes Area Sekitar and distinguishes Dinas Luar, Standby, and Piket', () => {
  const { rhFormatPendingTrackingDisplay } = loadPureHelpersFromHtml();
  const std = rhFormatPendingTrackingDisplay({
    kind: 'ABSENSI',
    kind_label: 'Presensi',
    detail: '[[RHATT=SDL]] Surabaya dan sekitarnya [[RHAREA=SBY]]',
    branch: 'Surabaya & sekitarnya'
  });
  assert.equal(std.kindLabel, 'Presensi · Standby');
  assert.equal(std.detail, 'Area Sekitar');
  assert.equal(std.branch, 'Area Sekitar');

  const pkt = rhFormatPendingTrackingDisplay({
    kind: 'ABSENSI',
    kind_label: 'Presensi',
    detail: '[[RHATT=PIKET]] Shift Piket Pagi'
  });
  assert.equal(pkt.kindLabel, 'Presensi · Piket');
  assert.equal(pkt.detail, 'Shift Piket Pagi');

  const dl = rhFormatPendingTrackingDisplay({
    kind: 'ABSENSI',
    kind_label: 'Presensi',
    detail: 'Dinas Luar · Surabaya dan sekitarnya',
    outside_location: true
  });
  assert.equal(dl.kindLabel, 'Presensi · Dinas Luar');
  assert.equal(dl.detail, 'Dinas Luar · Area Sekitar');
});

test('legacy placeholder markup, dummy names, and stale functions are completely removed', () => {
  assert.ok(!/id=["']desktopSidebar["']/.test(html), 'No #desktopSidebar in HTML');
  assert.ok(!/id=["']desktopTopbar["']/.test(html), 'No #desktopTopbar in HTML');
  assert.ok(!/Samsul Hariyadi/i.test(html), 'No Samsul Hariyadi dummy account');
  assert.ok(!/DIANA ANITA SARI/i.test(html), 'No DIANA ANITA SARI dummy account');
  assert.ok(!/NATHANIA DEVI K/i.test(html), 'No NATHANIA DEVI K dummy account');
  assert.ok(!/function\s+syncDesktopNav\b/.test(html), 'No syncDesktopNav function');
  assert.ok(!/function\s+showHrPlaceholder\b/.test(html), 'No showHrPlaceholder function');
});

test('Superadmin reimbursement access, desktop notif exports, and iPhone camera/PWA guards are present', () => {
  const hybridStart = html.indexOf('function rhIsHybridUser()');
  assert.ok(hybridStart >= 0, 'rhIsHybridUser function exists');
  const hybridSnippet = html.slice(hybridStart, hybridStart + 200);
  assert.match(hybridSnippet, /rhReimbursementCanSubmitUser/);
  const helperStart = html.indexOf('function rhReimbursementCanSubmitUser(');
  assert.ok(helperStart >= 0, 'rhReimbursementCanSubmitUser function exists');
  const helperSnippet = html.slice(helperStart, helperStart + 500);
  assert.match(helperSnippet, /'SUPERADMIN'/);
  assert.match(helperSnippet, /isSuperadmin/);
  assert.ok(html.includes('reimbursementRequestIsPending: reimbursementRequestIsPending,'));
  assert.ok(html.includes('localNotifs: localNotifs'));
  assert.ok(html.includes('<meta name="apple-mobile-web-app-status-bar-style" content="default">'));
  const camStart = html.indexOf('.cam-wrap video {');
  assert.ok(camStart >= 0, '.cam-wrap video CSS exists');
  const camSnippet = html.slice(camStart, camStart + 300);
  assert.match(camSnippet, /position:\s*absolute/);
  assert.match(camSnippet, /object-fit:\s*cover/);
  assert.ok(html.includes('id="rhDeactivateDate"'));
  assert.ok(html.includes('id="rhDeactivateCategory"'));
  assert.ok(html.includes('id="rhDeactivateReason"'));
  assert.ok(html.includes("if (p === 'reimbursement') p = 'reimbursementRequest';"));
  assert.ok(html.includes("else goPage('reimbursementRequest');"));
  assert.ok(html.includes("RH_LOG_ACTIVITY_DEDUPE"));
  assert.ok(html.includes("hr_get_reimbursement_balance") || html.includes("hr_get_my_reimbursement_balance"));
});

test('rhReimbursementCanSubmitUser allows HYBRID and non-Hybrid SUPERADMIN, blocks ADMIN', () => {
  const { rhReimbursementCanSubmitUser } = loadPureHelpersFromHtml();
  assert.equal(rhReimbursementCanSubmitUser({ role: 'KARYAWAN', job_code: 'HYBRID' }), true);
  assert.equal(rhReimbursementCanSubmitUser({ role: 'SUPERADMIN', job_code: 'DIR' }), true);
  assert.equal(rhReimbursementCanSubmitUser({ role: 'SUPERADMIN', job_code: '' }), true);
  assert.equal(rhReimbursementCanSubmitUser({ role: 'SUPERADMIN', employee: { job_code: 'MGR' } }), true);
  assert.equal(rhReimbursementCanSubmitUser({ role: 'KARYAWAN', job_code: 'STAFF' }), false);
  assert.equal(rhReimbursementCanSubmitUser({ role: 'ADMIN', job_code: 'HYBRID' }), false);
  assert.equal(rhReimbursementCanSubmitUser(null), false);
});

test('rhCanActReimbursementRow supports non-Hybrid Superadmin requests for ATASAN and HR stages without self-approval', () => {
  const { rhCanActReimbursementRow } = loadPureHelpersFromHtml();
  const atasanRow = {
    employee_id: 'DIR01',
    job_code: 'DIR',
    status: 'PENDING_ATASAN',
    pending_stage: 'ATASAN',
    approval_line_id: 'AT01'
  };
  assert.equal(rhCanActReimbursementRow(atasanRow, { nik: 'AT01', role: 'KARYAWAN' }), true);
  assert.equal(rhCanActReimbursementRow(atasanRow, { nik: 'AT01', role: 'SUPERADMIN' }), true);
  assert.equal(rhCanActReimbursementRow(atasanRow, { nik: 'DIR01', role: 'SUPERADMIN' }), false);
  assert.equal(rhCanActReimbursementRow(atasanRow, { nik: 'OTHER', role: 'KARYAWAN' }), false);
  assert.equal(rhCanActReimbursementRow(atasanRow, { nik: 'AT01', role: 'ADMIN' }), false);

  const hrRow = {
    employee_id: 'DIR01',
    job_code: 'DIR',
    status: 'PENDING_HR',
    pending_stage: 'HR',
    approval_line_id: 'AT01'
  };
  assert.equal(rhCanActReimbursementRow(hrRow, { nik: 'HR01', role: 'SUPERADMIN' }), true);
  assert.equal(rhCanActReimbursementRow(hrRow, { nik: 'DIR01', role: 'SUPERADMIN' }), false);
  assert.equal(rhCanActReimbursementRow(hrRow, { nik: 'AT01', role: 'KARYAWAN' }), false);
  assert.equal(rhCanActReimbursementRow(hrRow, { nik: 'HR01', role: 'ADMIN' }), false);
});

test('rhShouldCacheReadRpc and rhReadTtlForFnPure optimize read RPCs while keeping critical status uncached', () => {
  const { rhShouldCacheReadRpc, rhReadTtlForFnPure } = loadPureHelpersFromHtml();
  assert.equal(rhShouldCacheReadRpc('hr_get_my_reimbursement_balance'), true);
  assert.equal(rhShouldCacheReadRpc('admin_get_attendance_history'), true);
  assert.equal(rhShouldCacheReadRpc('get_karyawan_options'), true);
  assert.equal(rhShouldCacheReadRpc('hr_get_reimbursement_approval_status'), false);
  assert.equal(rhShouldCacheReadRpc('log_activity'), false);
  assert.equal(rhShouldCacheReadRpc('hr_submit_reimbursement_request'), false);

  assert.equal(rhReadTtlForFnPure('get_karyawan_options', 4000), 300000);
  assert.equal(rhReadTtlForFnPure('hr_get_app_rules', 4000), 300000);
  assert.equal(rhReadTtlForFnPure('hr_get_personal_file', 4000), 90000);
  assert.equal(rhReadTtlForFnPure('hr_get_my_reimbursement_requests', 4000), 90000);
  assert.equal(rhReadTtlForFnPure('hr_get_attendance_monitoring', 4000), 60000);
  assert.equal(rhReadTtlForFnPure('hr_get_my_reimbursement_balance', 4000), 45000);
  assert.equal(rhReadTtlForFnPure('bootstrap', 4000), 20000);
  assert.equal(rhReadTtlForFnPure('admin_get_timeoff_records', 4000), 20000);
  assert.equal(rhReadTtlForFnPure('unknown_rpc', 4000), 4000);
});

test('rhActivityLogSignature produces deterministic normalized keys for log dedupe', () => {
  const { rhActivityLogSignature } = loadPureHelpersFromHtml();
  assert.equal(
    rhActivityLogSignature('001', 'update', 'settings', 'Aturan', 'Detail', 'ok'),
    '001|UPDATE|SETTINGS|Aturan|Detail|OK'
  );
  assert.equal(
    rhActivityLogSignature('', '', '', '', '', ''),
    '|EVENT|SYSTEM|||SUCCESS'
  );
});
