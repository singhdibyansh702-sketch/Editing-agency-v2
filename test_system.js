/**
 * Comprehensive In-Memory System Test Suite
 * Dispatches requests directly to Express without network TCP sockets,
 * guaranteeing 100% reliable execution in sandboxed environments.
 */

const { EventEmitter } = require('events');
const app = require('./src/app');
const db = require('./src/db');
const { seedDatabase } = require('./src/db/seed');

// In-Memory Request / Response mock for Express
function dispatchRequest(method, urlPath, options = {}) {
  return new Promise((resolve) => {
    const req = new EventEmitter();
    req.method = method;
    req.url = urlPath;
    req.originalUrl = urlPath;
    req.headers = {
      'content-type': 'application/json',
      host: 'localhost',
      ...(options.headers || {})
    };
    req.cookies = {};

    // Parse cookie header if present
    if (req.headers.cookie) {
      const parts = req.headers.cookie.split(';');
      for (const p of parts) {
        const [k, v] = p.trim().split('=');
        if (k && v) req.cookies[k] = v;
      }
    }

    req.body = options.body || {};
    req.ip = '127.0.0.1';
    req.connection = { remoteAddress: '127.0.0.1' };
    req.socket = { remoteAddress: '127.0.0.1' };

    const res = new EventEmitter();
    let statusCode = 200;
    const headers = {};
    let bodyData = '';

    res._headers = headers;
    res.statusCode = 200;
    res.setHeader = (name, val) => {
      headers[name.toLowerCase()] = val;
    };
    res.getHeader = (name) => headers[name.toLowerCase()];
    res.get = (name) => headers[name.toLowerCase()];
    res.removeHeader = (name) => {
      delete headers[name.toLowerCase()];
    };
    res.status = (code) => {
      statusCode = code;
      res.statusCode = code;
      return res;
    };
    res.cookie = (name, val, cookieOpts) => {
      const cookieStr = `${name}=${val}; Path=/; HttpOnly`;
      headers['set-cookie'] = headers['set-cookie'] || [];
      headers['set-cookie'].push(cookieStr);
    };
    res.clearCookie = (name) => {
      headers['set-cookie'] = headers['set-cookie'] || [];
      headers['set-cookie'].push(`${name}=; Max-Age=0; Path=/`);
    };

    res.send = (data) => {
      bodyData = data;
      finish();
    };
    res.json = (data) => {
      headers['content-type'] = 'application/json';
      bodyData = JSON.stringify(data);
      finish();
    };
    res.end = (data) => {
      if (data) bodyData = data;
      finish();
    };

    function finish() {
      let parsed = null;
      try {
        parsed = JSON.parse(bodyData);
      } catch {
        parsed = bodyData;
      }

      let cookieToken = null;
      if (headers['set-cookie']) {
        const c = Array.isArray(headers['set-cookie']) ? headers['set-cookie'][0] : headers['set-cookie'];
        const m = c.match(/token=([^;]+)/);
        if (m) cookieToken = m[1];
      }

      resolve({
        status: statusCode,
        headers,
        data: parsed,
        cookie: cookieToken
      });
    }

    // Pass into Express app
    app.handle(req, res);
  });
}

async function runTests() {
  console.log('====================================================');
  console.log('   STARTING FULL SYSTEM VERIFICATION TEST SUITE     ');
  console.log('====================================================');

  await db.initDatabase();
  await seedDatabase(true, true);

  let passed = 0;
  let failed = 0;

  function assert(condition, testName) {
    if (condition) {
      console.log(`  ✓ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${testName}`);
      failed++;
    }
  }

  try {
    // ----------------------------------------------------
    // TEST 1: Authentication & Role Verification
    // ----------------------------------------------------
    console.log('\n--- Test Group 1: Authentication & Role Verification ---');

    // Admin login with new credentials (BADAL_12345 / admin dibyansh)
    const adminLogin = await dispatchRequest('POST', '/api/auth/login', {
      body: { email: 'admin', password: 'BADAL_12345' }
    });
    assert(adminLogin.status === 200 && adminLogin.data.user.role === 'ADMIN' && adminLogin.data.user.name === 'admin dibyansh', 'Admin Dibyansh signs in successfully with username alias');
    const adminToken = adminLogin.cookie || adminLogin.data.token;

    // Admin login with full email
    const adminEmailLogin = await dispatchRequest('POST', '/api/auth/login', {
      body: { email: 'admin@videoagency.com', password: 'BADAL_12345' }
    });
    assert(adminEmailLogin.status === 200 && adminEmailLogin.data.user.name === 'admin dibyansh', 'Admin Dibyansh signs in with full email address');

    // Editor login
    const editorLogin = await dispatchRequest('POST', '/api/auth/login', {
      body: { email: 'editor1@videoagency.com', password: 'EditorPass123!' }
    });
    assert(editorLogin.status === 200 && editorLogin.data.user.role === 'EDITOR', 'Editor signs in successfully');
    const editorToken = editorLogin.cookie || editorLogin.data.token;

    // Client login
    const clientLogin = await dispatchRequest('POST', '/api/auth/login', {
      body: { email: 'client1@techflow.io', password: 'ClientPass123!' }
    });
    assert(clientLogin.status === 200 && clientLogin.data.user.role === 'CLIENT', 'Client signs in successfully');
    const clientToken = clientLogin.cookie || clientLogin.data.token;

    // Client Self-Registration
    const clientReg = await dispatchRequest('POST', '/api/auth/register', {
      body: {
        role: 'CLIENT',
        name: 'Sarah Jenkins',
        email: `sarah_${Date.now()}@jenkinsmedia.com`,
        password: 'ClientPassword123!',
        company_name: 'Jenkins Media',
        phone: '+1 (555) 019-2834'
      }
    });
    assert(clientReg.status === 201 && clientReg.data.user.role === 'CLIENT' && clientReg.data.user.profile.company_name === 'Jenkins Media', 'Client self-registration succeeds with company & phone');

    // Editor Self-Registration
    const editorReg = await dispatchRequest('POST', '/api/auth/register', {
      body: {
        role: 'EDITOR',
        name: 'David Ross',
        email: `david_${Date.now()}@rossedits.com`,
        password: 'EditorPassword123!',
        phone: '+1 (555) 234-5678',
        portfolio_link: 'https://vimeo.com/davidross-edits',
        skills: 'Premiere Pro, After Effects, DaVinci Resolve'
      }
    });
    assert(editorReg.status === 201 && editorReg.data.user.role === 'EDITOR' && editorReg.data.user.profile.skills.includes('Premiere'), 'Editor self-registration succeeds with portfolio & tools');

    // Prevent duplicate email registration
    const dupReg = await dispatchRequest('POST', '/api/auth/register', {
      body: {
        role: 'CLIENT',
        name: 'Duplicate Sarah',
        email: clientReg.data.user.email,
        password: 'AnotherPassword123!',
        company_name: 'Jenkins Media',
        phone: '+1 (555) 019-2834'
      }
    });
    assert(dupReg.status === 409, 'Duplicate email registration rejected with 409 Conflict');

    // ----------------------------------------------------
    // TEST 2: Strict Privacy Boundaries & Data Sanitization
    // ----------------------------------------------------
    console.log('\n--- Test Group 2: Privacy Boundaries & Sanitization ---');

    // Editor views projects
    const editorProjects = await dispatchRequest('GET', '/api/projects', {
      headers: { cookie: `token=${editorToken}` }
    });
    assert(editorProjects.status === 200, 'Editor fetches assigned projects');
    const ep0 = editorProjects.data.projects[0];
    assert(ep0 && ep0.client_name === undefined, 'Editor CANNOT see client name');
    assert(ep0 && ep0.client_price === undefined, 'Editor CANNOT see client price');
    assert(ep0 && ep0.client_budget === undefined, 'Editor CANNOT see client budget');
    assert(ep0 && ep0.net_margin === undefined, 'Editor CANNOT see agency profit margin');
    assert(ep0 && ep0.editor_payment !== undefined, 'Editor CAN see agreed editor payout');

    // Client views projects
    const clientProjects = await dispatchRequest('GET', '/api/projects', {
      headers: { cookie: `token=${clientToken}` }
    });
    assert(clientProjects.status === 200, 'Client fetches own projects');
    const cp0 = clientProjects.data.projects[0];
    assert(cp0 && cp0.editor_name === undefined, 'Client CANNOT see editor name');
    assert(cp0 && cp0.editor_email === undefined, 'Client CANNOT see editor email');
    assert(cp0 && cp0.editor_payment === undefined, 'Client CANNOT see editor payout');
    assert(cp0 && cp0.net_margin === undefined, 'Client CANNOT see agency profit margin');
    assert(cp0 && cp0.client_price !== undefined, 'Client CAN see client price');

    // Direct Client <-> Editor Chat Block (Backend 403 Forbidden)
    const clientMsgEditor = await dispatchRequest('POST', '/api/chat/send', {
      headers: { cookie: `token=${clientToken}` },
      body: { receiver_id: 'u-editor-001', message: 'Direct message attempt to editor!' }
    });
    assert(clientMsgEditor.status === 403, 'Direct messaging from Client to Editor is BLOCKED (403 Forbidden)');

    const editorMsgClient = await dispatchRequest('POST', '/api/chat/send', {
      headers: { cookie: `token=${editorToken}` },
      body: { receiver_id: 'u-client-001', message: 'Direct message attempt to client!' }
    });
    assert(editorMsgClient.status === 403, 'Direct messaging from Editor to Client is BLOCKED (403 Forbidden)');

    // Permitted Chat with Admin
    const clientMsgAdmin = await dispatchRequest('POST', '/api/chat/send', {
      headers: { cookie: `token=${clientToken}` },
      body: { receiver_id: 'u-admin-001', message: 'Hello agency admin, please check project status.' }
    });
    assert(clientMsgAdmin.status === 201, 'Client messaging Admin is ALLOWED (201 Created)');

    const editorMsgAdmin = await dispatchRequest('POST', '/api/chat/send', {
      headers: { cookie: `token=${editorToken}` },
      body: { receiver_id: 'u-admin-001', message: 'Hello admin, cut 1 is rendering now.' }
    });
    assert(editorMsgAdmin.status === 201, 'Editor messaging Admin is ALLOWED (201 Created)');

    // Verify Chat Unread Summary Endpoint
    const adminUnread = await dispatchRequest('GET', '/api/chat/unread', {
      headers: { cookie: `token=${adminToken}` }
    });
    assert(adminUnread.status === 200 && adminUnread.data.unread_messages >= 2, 'Admin unread summary returns accurate message count');
    assert(adminUnread.data.unread_senders >= 2, 'Admin unread summary tracks distinct senders count');
    assert(adminUnread.data.by_tab && adminUnread.data.by_tab.clients >= 1 && adminUnread.data.by_tab.editors >= 1, 'Admin unread breakdown segregates clients and editors tabs');

    // Admin opens client conversation to mark messages read
    const readClientChat = await dispatchRequest('GET', '/api/chat/messages/u-client-001', {
      headers: { cookie: `token=${adminToken}` }
    });
    assert(readClientChat.status === 200, 'Admin fetches and marks client messages as read');

    const adminUnreadAfter = await dispatchRequest('GET', '/api/chat/unread', {
      headers: { cookie: `token=${adminToken}` }
    });
    assert(adminUnreadAfter.status === 200 && adminUnreadAfter.data.by_tab.clients === 0, 'Client unread count resets to 0 after conversation is read');

    // ----------------------------------------------------
    // TEST 3: Multi-Currency & Negotiation Workflow
    // ----------------------------------------------------
    console.log('\n--- Test Group 3: Multi-Currency & Negotiation Workflow ---');

    // Client 2 creates a new request in INR
    const client2Login = await dispatchRequest('POST', '/api/auth/login', {
      body: { email: 'client2@apexfitness.com', password: 'ClientPass123!' }
    });
    const client2Token = client2Login.cookie || client2Login.data.token;

    const newReq = await dispatchRequest('POST', '/api/projects', {
      headers: { cookie: `token=${client2Token}` },
      body: {
        title: 'New Winter Collection High-Energy Reel',
        video_type: 'Reels / TikTok',
        currency: 'INR',
        client_budget: 35000.00,
        reference_link: 'https://drive.google.com/drive/folders/test-winter-reel',
        editing_requirements: 'Vertical 9:16 format with dynamic zooms and beat drops'
      }
    });
    assert(newReq.status === 201 && newReq.data.project.status === 'Pending Approval', 'Client creates request in INR with proposed budget');
    const createdProjectId = newReq.data.project.id;

    // Admin reviews, counter-quotes, and assigns editor
    const adminQuote = await dispatchRequest('POST', `/api/projects/${createdProjectId}/quote`, {
      headers: { cookie: `token=${adminToken}` },
      body: {
        client_price: 32000.00,
        admin_quote_note: 'Accepted package price including 3 revisions and color LUT',
        editor_id: 'u-editor-002',
        editor_payment: 18000.00,
        deadline: new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString(),
        status: 'In Progress'
      }
    });
    assert(adminQuote.status === 200, 'Admin approves counter-quote and assigns editor');

    // Verify Client visibility
    const clientView = await dispatchRequest('GET', `/api/projects/${createdProjectId}`, {
      headers: { cookie: `token=${client2Token}` }
    });
    assert(clientView.data.project.client_price === 32000.00, 'Client sees confirmed price of ₹32,000');
    assert(clientView.data.project.admin_quote_note !== undefined, 'Client sees admin negotiation note');
    assert(clientView.data.project.editor_payment === undefined, 'Client cannot see editor payout');

    // ----------------------------------------------------
    // TEST 4: Editor Cut Submission & Admin Review
    // ----------------------------------------------------
    console.log('\n--- Test Group 4: Cut Submission & Review Workflow ---');

    const editor2Login = await dispatchRequest('POST', '/api/auth/login', {
      body: { email: 'editor2@videoagency.com', password: 'EditorPass123!' }
    });
    const editor2Token = editor2Login.cookie || editor2Login.data.token;

    // Editor submits cut
    const cutSub = await dispatchRequest('POST', `/api/projects/${createdProjectId}/submit`, {
      headers: { cookie: `token=${editor2Token}` },
      body: {
        submission_link: 'https://drive.google.com/file/d/test-cut-v1/view',
        notes: 'First cut completed with music sync'
      }
    });
    assert(cutSub.status === 201, 'Editor submits cut version 1');

    // Admin requests revision
    const reqRevision = await dispatchRequest('POST', `/api/projects/${createdProjectId}/review-cut`, {
      headers: { cookie: `token=${adminToken}` },
      body: {
        action: 'REQUEST_REVISION',
        notes: 'Speed up intro hook by 1.5 seconds and brighten gym floor lighting'
      }
    });
    assert(reqRevision.status === 200, 'Admin requests cut revision with feedback');

    // Editor submits revised cut
    const cutSub2 = await dispatchRequest('POST', `/api/projects/${createdProjectId}/submit`, {
      headers: { cookie: `token=${editor2Token}` },
      body: {
        submission_link: 'https://drive.google.com/file/d/test-cut-v2/view',
        notes: 'Intro trimmed and exposure lifted on shadow areas'
      }
    });
    assert(cutSub2.status === 201, 'Editor submits cut version 2');

    // Admin approves cut
    const approveCut = await dispatchRequest('POST', `/api/projects/${createdProjectId}/review-cut`, {
      headers: { cookie: `token=${adminToken}` },
      body: { action: 'APPROVE' }
    });
    assert(approveCut.status === 200, 'Admin approves editor cut');

    // Admin completes project and delivers master link
    const completeProj = await dispatchRequest('POST', `/api/projects/${createdProjectId}/complete`, {
      headers: { cookie: `token=${adminToken}` },
      body: { final_delivery_link: 'https://drive.google.com/drive/folders/final-masters-winter-reel' }
    });
    assert(completeProj.status === 200, 'Admin marks project completed and delivers master download link');

    // ----------------------------------------------------
    // TEST 5: Financial Ledger & Transactions
    // ----------------------------------------------------
    console.log('\n--- Test Group 5: Finance Ledger & Payments ---');

    // Record Client Payment in INR via UPI
    const pmt1 = await dispatchRequest('POST', '/api/finance/record-payment', {
      headers: { cookie: `token=${adminToken}` },
      body: {
        project_id: createdProjectId,
        type: 'CLIENT_PAYMENT',
        amount: 32000.00,
        currency: 'INR',
        payment_method: 'UPI / GPay / IMPS',
        reference_id: 'UPI-TEST-998822',
        notes: 'Full payment cleared via UPI'
      }
    });
    assert(pmt1.status === 201, 'Admin records client payment via UPI (INR 32,000)');

    // Record Editor Payout in INR via Bank Wire
    const pmt2 = await dispatchRequest('POST', '/api/finance/record-payment', {
      headers: { cookie: `token=${adminToken}` },
      body: {
        project_id: createdProjectId,
        type: 'EDITOR_PAYMENT',
        amount: 18000.00,
        currency: 'INR',
        payment_method: 'Bank Wire / ACH',
        reference_id: 'IMPS-TEST-334411',
        notes: 'Final payout dispatched to editor'
      }
    });
    assert(pmt2.status === 201, 'Admin records editor payout via Bank Wire (INR 18,000)');

    // Check financial ledger
    const ledgerRes = await dispatchRequest('GET', '/api/finance/ledger', {
      headers: { cookie: `token=${adminToken}` }
    });
    assert(ledgerRes.status === 200, 'Admin retrieves financial ledger table');
    const targetRow = ledgerRes.data.ledger.find(r => r.id === createdProjectId);
    assert(targetRow && targetRow.client_payment_status === 'PAID', 'Project marked PAID for client');
    assert(targetRow && targetRow.editor_payment_status === 'PAID', 'Project marked PAID for editor');
    assert(targetRow && targetRow.net_margin === 14000.00, 'Net margin correctly calculated as ₹14,000 (32,000 - 18,000)');

    // ----------------------------------------------------
    // TEST 6: Video Metadata Inspection
    // ----------------------------------------------------
    console.log('\n--- Test Group 6: Video Inspector Service ---');

    const videoInspect = await dispatchRequest('POST', '/api/video/inspect', {
      headers: { cookie: `token=${adminToken}` },
      body: { url: 'https://drive.google.com/file/d/test-footage-4k-prores.mov/view' }
    });
    assert(videoInspect.status === 200, 'Video inspection succeeds');
    const vData = videoInspect.data.data;
    assert(vData && vData.duration_seconds > 0, 'Duration parsed');
    assert(vData && vData.resolution !== undefined, 'Resolution parsed');
    assert(vData && vData.thumbnails && vData.thumbnails.length === 3, 'Keyframe thumbnails generated (10%, 50%, 80%)');

    // ----------------------------------------------------
    // TEST 7: Client Project Deletion & Protection
    // ----------------------------------------------------
    console.log('\n--- Test Group 7: Project Deletion Workflow ---');

    // Client creates an accidental / mistaken project
    const accidentalProject = await dispatchRequest('POST', '/api/projects', {
      headers: { cookie: `token=${clientToken}` },
      body: {
        title: 'Accidental Project Submission',
        video_type: 'Shorts / TikTok',
        currency: 'USD',
        client_budget: 150.00,
        reference_link: 'https://drive.google.com/drive/folders/mistaken-upload'
      }
    });
    assert(accidentalProject.status === 201, 'Client submits accidental project request');
    const accidentalId = accidentalProject.data.project.id;

    // Editor attempts to delete client project -> 403 Forbidden
    const editorDeleteAttempt = await dispatchRequest('DELETE', `/api/projects/${accidentalId}`, {
      headers: { cookie: `token=${editorToken}` }
    });
    assert(editorDeleteAttempt.status === 403, 'Editor deletion of project is BLOCKED (403 Forbidden)');

    // Client deletes their own mistaken project -> 200 OK
    const clientDelete = await dispatchRequest('DELETE', `/api/projects/${accidentalId}`, {
      headers: { cookie: `token=${clientToken}` }
    });
    assert(clientDelete.status === 200, 'Client successfully deletes own mistaken project (200 OK)');

    // Verification: project is gone
    const fetchDeleted = await dispatchRequest('GET', `/api/projects/${accidentalId}`, {
      headers: { cookie: `token=${clientToken}` }
    });
    assert(fetchDeleted.status === 404, 'Deleted project no longer exists in system (404 Not Found)');

    // ----------------------------------------------------
    // TEST 8: Full End-to-End Workflow: Project Editing, Waiting for Editor, Client Revision/Approval, UTR Payment & Deduction
    // ----------------------------------------------------
    console.log('\n--- Test Group 8: Comprehensive 7-Feature Lifecycle Verification ---');

    // 1. Client creates a project with Advance Payment
    const advProject = await dispatchRequest('POST', '/api/projects', {
      headers: { cookie: `token=${clientToken}` },
      body: {
        title: 'Brand Launch Commercial',
        video_type: 'Commercial / Ad',
        currency: 'USD',
        client_budget: 1200.00,
        reference_link: 'https://drive.google.com/drive/folders/brand-footage-raw',
        editing_requirements: 'Cinema grade colors with sound design and SFX',
        advance_payment: {
          amount: 300.00,
          payment_method: 'Stripe / Card',
          reference_id: 'ADV-STRIPE-4421',
          notes: '25% advance payment submitted'
        }
      }
    });
    assert(advProject.status === 201 && advProject.data.project.status === 'Pending Approval', 'Client creates project with Advance Payment (Pending Approval)');
    const advProjectId = advProject.data.project.id;

    // 2. Client edits project while still Pending Approval
    const clientPreEdit = await dispatchRequest('PUT', `/api/projects/${advProjectId}`, {
      headers: { cookie: `token=${clientToken}` },
      body: {
        title: 'Brand Launch Commercial (Updated Requirements)',
        client_budget: 1300.00,
        editing_requirements: 'Updated: include 3 aspect ratio cuts (16:9, 9:16, 1:1)'
      }
    });
    assert(clientPreEdit.status === 200 && clientPreEdit.data.project.title.includes('Updated Requirements'), 'Client successfully edits request while Pending Approval');

    // 3. Admin reviews, quotes, and assigns Kshitiz Singh -> status becomes 'Waiting for Editor'
    const adminQuoteAdv = await dispatchRequest('POST', `/api/projects/${advProjectId}/quote`, {
      headers: { cookie: `token=${adminToken}` },
      body: {
        client_price: 1300.00,
        admin_quote_note: 'Approved with 3 format renders included',
        editor_id: 'u-editor-kshitiz',
        editor_payment: 700.00,
        deadline: new Date(Date.now() + 5 * 24 * 3600 * 1000).toISOString()
      }
    });
    assert(adminQuoteAdv.status === 200, 'Admin approves and quotes project');
    
    // Verify status is 'Waiting for Editor'
    const checkWaitEditor = await dispatchRequest('GET', `/api/projects/${advProjectId}`, {
      headers: { cookie: `token=${adminToken}` }
    });
    assert(checkWaitEditor.data.project.status === 'Waiting for Editor', 'Project transitions to "Waiting for Editor" state');

    // 4. Client attempts to edit AFTER approval -> must be rejected with 403
    const clientPostEditAttempt = await dispatchRequest('PUT', `/api/projects/${advProjectId}`, {
      headers: { cookie: `token=${clientToken}` },
      body: { title: 'Unauthorized Post-Approval Change' }
    });
    assert(clientPostEditAttempt.status === 403, 'Client edit attempt AFTER Admin approval is blocked (403 Forbidden)');

    // 5. Admin edits project anytime -> must succeed
    const adminEditProject = await dispatchRequest('PUT', `/api/projects/${advProjectId}`, {
      headers: { cookie: `token=${adminToken}` },
      body: { title: 'Brand Launch Commercial (Admin Final Cut Spec)' }
    });
    assert(adminEditProject.status === 200 && adminEditProject.data.project.title.includes('Admin Final Cut Spec'), 'Admin can edit project details anytime (200 OK)');

    // 6. Editor (Kshitiz Singh) logs in and accepts assignment
    const kshitizLogin = await dispatchRequest('POST', '/api/auth/login', {
      body: { email: 'kshitizs780@gmail.com', password: 'BADAL_12345' }
    });
    assert(kshitizLogin.status === 200, 'Editor Kshitiz Singh logs in successfully');
    const kshitizToken = kshitizLogin.cookie || kshitizLogin.data.token;

    const editorAccept = await dispatchRequest('POST', `/api/projects/${advProjectId}/accept-assignment`, {
      headers: { cookie: `token=${kshitizToken}` }
    });
    assert(editorAccept.status === 200, 'Editor accepts assignment ("Accept & Start Working")');

    const checkInProgress = await dispatchRequest('GET', `/api/projects/${advProjectId}`, {
      headers: { cookie: `token=${kshitizToken}` }
    });
    assert(checkInProgress.data.project.status === 'In Progress', 'Project status transitioned to "In Progress"');

    // 7. Editor submits cut
    await dispatchRequest('POST', `/api/projects/${advProjectId}/submit`, {
      headers: { cookie: `token=${kshitizToken}` },
      body: { submission_link: 'https://drive.google.com/file/d/brand-cut-v1/view', notes: 'First assembly' }
    });

    // 8. Admin approves cut & completes delivery
    await dispatchRequest('POST', `/api/projects/${advProjectId}/review-cut`, {
      headers: { cookie: `token=${adminToken}` },
      body: { action: 'APPROVE' }
    });
    await dispatchRequest('POST', `/api/projects/${advProjectId}/complete`, {
      headers: { cookie: `token=${adminToken}` },
      body: { final_delivery_link: 'https://drive.google.com/drive/folders/brand-deliverables-v1' }
    });

    // 9. Client receives edit and requests revision
    const clientRevReq = await dispatchRequest('POST', `/api/projects/${advProjectId}/client-revision`, {
      headers: { cookie: `token=${clientToken}` },
      body: { revision_notes: 'Tone down the bass at 1:15 and adjust end logo framing' }
    });
    assert(clientRevReq.status === 200, 'Client requests delivery revision with notes');

    const checkRevState = await dispatchRequest('GET', `/api/projects/${advProjectId}`, {
      headers: { cookie: `token=${adminToken}` }
    });
    assert(checkRevState.data.project.status === 'Revision Required' && checkRevState.data.project.client_revision_notes.includes('Tone down the bass'), 'Project marked "Revision Required" with client feedback');

    // 10. Client approves revision / final delivery
    const clientApprove = await dispatchRequest('POST', `/api/projects/${advProjectId}/client-approve`, {
      headers: { cookie: `token=${clientToken}` }
    });
    assert(clientApprove.status === 200, 'Client approves delivered video');

    // 11. Client submits final payment with UTR number
    const clientSubmitUtr = await dispatchRequest('POST', `/api/projects/${advProjectId}/submit-payment`, {
      headers: { cookie: `token=${clientToken}` },
      body: {
        amount: 1000.00,
        payment_method: 'Bank Wire / IMPS',
        reference_id: 'UTR-HDFC-99228811',
        receipt_url: 'https://cdn.receipts.com/utr-99228811.pdf',
        notes: 'Final balance paid via RTGS/UTR transfer'
      }
    });
    assert(clientSubmitUtr.status === 201 && clientSubmitUtr.data.payment.status === 'PENDING_VERIFICATION', 'Client submits payment with UTR (status: PENDING_VERIFICATION)');
    const clientPaymentId = clientSubmitUtr.data.payment.id;

    // 12. Admin checks pending verifications & approves client payment
    const adminFinanceView = await dispatchRequest('GET', '/api/finance/overview', {
      headers: { cookie: `token=${adminToken}` }
    });
    assert(adminFinanceView.status === 200, 'Admin fetches financial overview');
    assert(adminFinanceView.data.pendingVerifications && adminFinanceView.data.pendingVerifications.some(p => p.id === clientPaymentId), 'Pending UTR payment visible in Admin verification queue');

    const adminApprovePmt = await dispatchRequest('POST', `/api/finance/payments/${clientPaymentId}/approve`, {
      headers: { cookie: `token=${adminToken}` }
    });
    assert(adminApprovePmt.status === 200, 'Admin verifies and approves client UTR payment');

    // 13. Admin records Editor payment with late penalty / deduction
    const editorPayoutDeduction = await dispatchRequest('POST', '/api/finance/record-payment', {
      headers: { cookie: `token=${adminToken}` },
      body: {
        project_id: advProjectId,
        type: 'EDITOR_PAYMENT',
        amount: 600.00,
        deduction_amount: 100.00,
        deduction_reason: 'Late delivery penalty by 1 day',
        currency: 'USD',
        payment_method: 'Wise / Direct Wire',
        reference_id: 'WISE-PAY-441199',
        notes: 'Agreed $700, deducted $100 penalty, paid $600'
      }
    });
    assert(editorPayoutDeduction.status === 201, 'Admin records editor payout with penalty deduction ($600 paid + $100 deducted)');

    // 14. Verify Project editor payment status is marked PAID with deduction breakdown
    const checkEditorPaidState = await dispatchRequest('GET', `/api/projects/${advProjectId}`, {
      headers: { cookie: `token=${adminToken}` }
    });
    const projDetail = checkEditorPaidState.data.project;
    assert(projDetail.editor_payment_status === 'PAID', 'Project editor payment status evaluated as PAID');
    assert(projDetail.editor_deduction_amount === 100.00, 'Editor deduction amount recorded as $100.00');

    // 15. Verify Multi-Period Profit & Loss Hub
    const finOverview = await dispatchRequest('GET', '/api/finance/overview', {
      headers: { cookie: `token=${adminToken}` }
    });
    assert(finOverview.data.periods !== undefined, 'Financial overview returns multi-period analysis');
    assert(finOverview.data.periods.day !== undefined, 'Profit/Loss includes Day (1D) interval');
    assert(finOverview.data.periods.week !== undefined, 'Profit/Loss includes Week (7D) interval');
    assert(finOverview.data.periods.month !== undefined, 'Profit/Loss includes Month (30D) interval');
    assert(finOverview.data.periods.year !== undefined, 'Profit/Loss includes Year (1Y) interval');
    assert(finOverview.data.periods.three_year !== undefined, 'Profit/Loss includes 3 Years (3Y) interval');
    assert(finOverview.data.periods.all !== undefined, 'Profit/Loss includes All Time interval');
    assert(finOverview.data.periods.all.USD.net_profit_loss !== undefined, 'Net profit/loss calculated for USD');
    assert(finOverview.data.periods.all.INR.net_profit_loss !== undefined, 'Net profit/loss calculated for INR');

    // ----------------------------------------------------
    // TEST 9: CineFlow Creative Showcase & Portfolio Management
    // ----------------------------------------------------
    console.log('\n--- Test Group 9: CineFlow Creative Showcase & Portfolio Management ---');

    // 1. Editor uploads a new portfolio entry
    const newPortItem = await dispatchRequest('POST', '/api/portfolio', {
      headers: { cookie: `token=${kshitizToken}` },
      body: {
        title: 'Cyberpunk Hyperlapse City Tour',
        description: 'Dynamic neon color grade with seamless speed ramps and audio sound design',
        category: 'Cinematic',
        editing_style: 'Cinematic',
        video_url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
        thumbnail_url: 'https://images.unsplash.com/photo-1503899036084-c55cdd92da26',
        tags: '4K, Speedramp, Tokyo, Grade',
        software_used: 'DaVinci Resolve, Premiere Pro'
      }
    });
    assert(newPortItem.status === 201 && newPortItem.data.item.approval_status === 'Pending Review', 'Editor submits portfolio entry (Status: Pending Review)');
    const portItemId = newPortItem.data.item.id;

    // 2. Client queries showcase - pending review item MUST NOT appear
    const clientShowcasePre = await dispatchRequest('GET', '/api/portfolio', {
      headers: { cookie: `token=${clientToken}` }
    });
    const foundPendingInClient = clientShowcasePre.data.items.find(i => i.id === portItemId);
    assert(!foundPendingInClient, 'Client CANNOT see unapproved/pending portfolio submissions in Showcase');

    // 3. Admin views portfolio submissions queue
    const adminPortfolioView = await dispatchRequest('GET', '/api/portfolio', {
      headers: { cookie: `token=${adminToken}` }
    });
    const adminFoundItem = adminPortfolioView.data.items.find(i => i.id === portItemId);
    assert(adminFoundItem && adminFoundItem.editor_name === 'Kshitiz Singh', 'Admin can see submission and internal editor identity');

    // 4. Admin approves the submission
    const adminApprovePort = await dispatchRequest('PUT', `/api/portfolio/${portItemId}`, {
      headers: { cookie: `token=${adminToken}` },
      body: { approval_status: 'Approved' }
    });
    assert(adminApprovePort.status === 200 && adminApprovePort.data.item.approval_status === 'Approved', 'Admin approves portfolio submission for Creative Showcase');

    // 5. Client views showcase - item now appears, and editor details are strictly sanitized
    const clientShowcasePost = await dispatchRequest('GET', '/api/portfolio', {
      headers: { cookie: `token=${clientToken}` }
    });
    const approvedInClient = clientShowcasePost.data.items.find(i => i.id === portItemId);
    assert(approvedInClient && approvedInClient.title === 'Cyberpunk Hyperlapse City Tour', 'Approved item is now visible in Client Creative Showcase');
    assert(approvedInClient.editor_id === undefined, 'STRICT PRIVACY: Client CANNOT see editor_id');
    assert(approvedInClient.editor_name === undefined, 'STRICT PRIVACY: Client CANNOT see editor_name');
    assert(approvedInClient.editor_email === undefined, 'STRICT PRIVACY: Client CANNOT see editor_email');
    assert(approvedInClient.editor_phone === undefined, 'STRICT PRIVACY: Client CANNOT see editor_phone');
    assert(approvedInClient.admin_review_notes === undefined, 'STRICT PRIVACY: Client CANNOT see admin_review_notes');

    // 6. Client views single item details
    const clientItemDetail = await dispatchRequest('GET', `/api/portfolio/${portItemId}`, {
      headers: { cookie: `token=${clientToken}` }
    });
    assert(clientItemDetail.status === 200 && clientItemDetail.data.item.editor_name === undefined, 'Client accesses item details safely without leaking editor identities');

    // 7. Client submits "Request Similar Editing"
    const clientShowcaseReq = await dispatchRequest('POST', '/api/portfolio/requests', {
      headers: { cookie: `token=${clientToken}` },
      body: {
        portfolio_item_id: portItemId,
        title: 'Brand Launch 60s Reel in Cyberpunk Style',
        description: 'Need exact speed ramp transitions and neon color grading for our headphone launch',
        deadline: '2026-11-20',
        additional_instructions: 'Export in 9:16 vertical and 16:9 widescreen formats',
        reference_link: 'https://drive.google.com/drive/folders/brand-headphones-raw'
      }
    });
    assert(clientShowcaseReq.status === 201 && clientShowcaseReq.data.request_id !== undefined, 'Client submits "Request Similar Editing" inquiry (Status: Pending Admin Review)');
    const showcaseReqId = clientShowcaseReq.data.request_id;

    // 8. Client views their own showcase requests
    const clientReqsView = await dispatchRequest('GET', '/api/portfolio/requests', {
      headers: { cookie: `token=${clientToken}` }
    });
    const clientReq = clientReqsView.data.requests.find(r => r.id === showcaseReqId);
    assert(clientReq && clientReq.title.includes('Brand Launch 60s Reel'), 'Client retrieves own style inquiries');
    assert(clientReq.editor_id === undefined, 'STRICT PRIVACY: Client cannot see editor_id on showcase request');

    // 9. Admin views all showcase requests
    const adminReqsView = await dispatchRequest('GET', '/api/portfolio/requests', {
      headers: { cookie: `token=${adminToken}` }
    });
    const adminReq = adminReqsView.data.requests.find(r => r.id === showcaseReqId);
    assert(adminReq && adminReq.client_name !== undefined, 'Admin sees client identity on inquiry');
    assert(adminReq && adminReq.editor_id === 'u-editor-kshitiz' && adminReq.editor_name === 'Kshitiz Singh', 'Admin sees internal editor who produced the inspiration sample');

    // 10. Admin updates inquiry status
    const adminUpdateReq = await dispatchRequest('PUT', `/api/portfolio/requests/${showcaseReqId}`, {
      headers: { cookie: `token=${adminToken}` },
      body: {
        status: 'Contacted',
        admin_notes: 'Reached out to client in chat to quote package.'
      }
    });
    assert(adminUpdateReq.status === 200, 'Admin updates showcase request status to Contacted');

    // 11. Editor edits own submission -> resets to Pending Review
    const editorEditItem = await dispatchRequest('PUT', `/api/portfolio/${portItemId}`, {
      headers: { cookie: `token=${kshitizToken}` },
      body: {
        title: 'Cyberpunk Tokyo Hyperlapse (Updated 4K Export)'
      }
    });
    assert(editorEditItem.status === 200 && editorEditItem.data.item.approval_status === 'Pending Review', 'Editor edit automatically resets status to Pending Review for re-moderation');

    // 12. Editor deletes own portfolio entry
    const editorDeleteItem = await dispatchRequest('DELETE', `/api/portfolio/${portItemId}`, {
      headers: { cookie: `token=${kshitizToken}` }
    });
    assert(editorDeleteItem.status === 200, 'Editor can delete their own portfolio item');

    // ====================================================
    // TEST GROUP 10: Multi-Service Agency Architecture & Service Catalogue
    // ====================================================
    console.log('\n--- Test Group 10: Multi-Service Agency Architecture & Deliverables ---');

    // 1. Client fetches active services catalogue
    const servicesRes = await dispatchRequest('GET', '/api/services', {
      headers: { cookie: `token=${clientToken}` }
    });
    assert(servicesRes.status === 200 && Array.isArray(servicesRes.data.services), 'Client retrieves service catalogue');
    const catalogCodes = servicesRes.data.services.map(s => s.code);
    assert(catalogCodes.includes('VIDEO_EDITING') && catalogCodes.includes('WEBSITE_DEV') && catalogCodes.includes('THUMBNAIL_DESIGN') && catalogCodes.includes('SOCIAL_MEDIA'), 'Catalogue contains all 4 service disciplines');
    const webService = servicesRes.data.services.find(s => s.code === 'WEBSITE_DEV');
    assert(webService.packages && webService.packages.length > 0, 'Website Dev packages populated with pricing');

    // 2. Admin creates a new custom service package
    const newPkgRes = await dispatchRequest('POST', '/api/services/packages', {
      headers: { cookie: `token=${adminToken}` },
      body: {
        service_id: 'srv-web',
        title: 'Next.js Micro-SaaS Portal',
        description: 'Fullstack Next.js app with Supabase and Stripe integration',
        base_price_usd: 750.00,
        base_price_inr: 50000.00,
        estimated_delivery_days: 7,
        is_popular: 1
      }
    });
    assert(newPkgRes.status === 201 && newPkgRes.data.packageId, 'Admin creates new service package');
    const newPkgId = newPkgRes.data.packageId;

    // 3. Admin updates package pricing
    const updatePkgRes = await dispatchRequest('PUT', `/api/services/packages/${newPkgId}`, {
      headers: { cookie: `token=${adminToken}` },
      body: { base_price_usd: 800.00 }
    });
    assert(updatePkgRes.status === 200, 'Admin updates service package configuration');

    // 4. Client creates Website Development project
    const webProjRes = await dispatchRequest('POST', '/api/projects', {
      headers: { cookie: `token=${clientToken}` },
      body: {
        title: 'AI Copilot SaaS Web Platform',
        service_code: 'WEBSITE_DEV',
        currency: 'USD',
        client_budget: 800.00,
        website_details: {
          website_type: 'SaaS Landing Page',
          page_count: 5,
          tech_stack: 'Next.js, Tailwind CSS, Node.js',
          domain_name: 'aicopilot.dev'
        }
      }
    });
    assert(webProjRes.status === 201 && webProjRes.data.project.id, 'Client orders Website Development service');
    const webProjId = webProjRes.data.project.id;

    // 5. Admin quotes and assigns developer
    const quoteWebRes = await dispatchRequest('POST', `/api/projects/${webProjId}/quote`, {
      headers: { cookie: `token=${adminToken}` },
      body: {
        client_price: 800.00,
        editor_id: 'u-editor-kshitiz',
        editor_payment: 450.00,
        status: 'In Progress'
      }
    });
    assert(quoteWebRes.status === 200, 'Admin quotes website project and allocates developer');

    // 6. Strict Privacy Boundary: Client fetches web project
    const clientWebProj = await dispatchRequest('GET', `/api/projects/${webProjId}`, {
      headers: { cookie: `token=${clientToken}` }
    });
    const cwp = clientWebProj.data.project;
    assert(cwp.service_code === 'WEBSITE_DEV', 'Project records service_code = WEBSITE_DEV');
    assert(cwp.website_details && cwp.website_details.website_type === 'SaaS Landing Page', 'Service-specific details joined and returned');
    assert(!cwp.editor_id && !cwp.team_member_id && !cwp.editor_payment && !cwp.team_payout, 'STRICT PRIVACY: Client cannot see internal developer assignment or payout');

    // 7. Developer submits Staging Deliverable
    const webDeliverableRes = await dispatchRequest('POST', `/api/projects/${webProjId}/deliverables`, {
      headers: { cookie: `token=${kshitizToken}` },
      body: {
        deliverable_type: 'STAGING_URL',
        primary_url: 'https://staging.aicopilot.dev',
        notes: 'Live staging deployed with auth flow and dark theme ready.'
      }
    });
    assert(webDeliverableRes.status === 201 && webDeliverableRes.data.version === 1, 'Developer submits staging URL deliverable');

    // 8. Client approves delivery
    const clientApproveWeb = await dispatchRequest('POST', `/api/projects/${webProjId}/client-approve`, {
      headers: { cookie: `token=${clientToken}` }
    });
    assert(clientApproveWeb.status === 200, 'Client approves website staging delivery');

    // 9. Client creates Thumbnail Design project in INR
    const thumbProjRes = await dispatchRequest('POST', '/api/projects', {
      headers: { cookie: `token=${clientToken}` },
      body: {
        title: 'Top 10 Productivity Tools Video Cover',
        service_code: 'THUMBNAIL_DESIGN',
        currency: 'INR',
        client_budget: 2500.00,
        thumbnail_details: {
          thumbnail_type: 'Single YouTube Thumbnail',
          quantity: 1,
          title_hook_text: '10X YOUR CODE SPEED!'
        }
      }
    });
    assert(thumbProjRes.status === 201, 'Client orders Thumbnail Design project in INR');
    const thumbProjId = thumbProjRes.data.project.id;

    // 10. Admin quotes and designer delivers thumbnail proof
    await dispatchRequest('POST', `/api/projects/${thumbProjId}/quote`, {
      headers: { cookie: `token=${adminToken}` },
      body: { client_price: 2500.00, editor_id: 'u-editor-kshitiz', editor_payment: 1200.00, status: 'In Progress' }
    });
    const thumbDeliverableRes = await dispatchRequest('POST', `/api/projects/${thumbProjId}/deliverables`, {
      headers: { cookie: `token=${kshitizToken}` },
      body: {
        deliverable_type: 'THUMBNAIL_PROOF',
        primary_url: 'https://drive.google.com/file/d/thumb_4k.png',
        preview_thumbnail_url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe',
        notes: 'Rendered in 1280x720 with eye contrast enhancement.'
      }
    });
    assert(thumbDeliverableRes.status === 201, 'Designer submits thumbnail proof and preview URL');

    // 11. Social Media Management Retainer Contract & Content Calendar
    const smmProjRes = await dispatchRequest('POST', '/api/projects', {
      headers: { cookie: `token=${clientToken}` },
      body: {
        title: 'Apex Fitness Monthly Social Media Retainer',
        service_code: 'SOCIAL_MEDIA',
        currency: 'USD',
        client_budget: 400.00,
        smm_details: {
          target_platforms: 'Instagram, LinkedIn, YouTube',
          quota_static_posts: 12,
          quota_video_reels: 4
        }
      }
    });
    assert(smmProjRes.status === 201, 'Client initiates Social Media recurring retainer project');
    const smmProjId = smmProjRes.data.project.id;

    // Check SMM contracts
    const smmContractsRes = await dispatchRequest('GET', '/api/smm/contracts', {
      headers: { cookie: `token=${clientToken}` }
    });
    assert(smmContractsRes.status === 200 && smmContractsRes.data.contracts.length > 0, 'SMM retainer contract active for client');
    const smmContract = smmContractsRes.data.contracts.find(c => c.project_id === smmProjId);
    assert(smmContract && smmContract.quota_static_posts === 12, 'Contract quotas match agreed package');

    // Fetch calendar
    const contractDetRes = await dispatchRequest('GET', `/api/smm/contracts/${smmContract.id}`, {
      headers: { cookie: `token=${clientToken}` }
    });
    assert(contractDetRes.status === 200 && contractDetRes.data.calendars.length > 0, 'Monthly content calendar provisioned');
    const calendarId = contractDetRes.data.calendars[0].id;

    // Team schedules a post item
    const postItemRes = await dispatchRequest('POST', `/api/smm/calendars/${calendarId}/items`, {
      headers: { cookie: `token=${kshitizToken}` },
      body: {
        title: 'Monday Gym Mindset Carousel',
        platform: 'Instagram',
        post_type: 'CAROUSEL',
        caption: 'Consistency beats intensity every single time.',
        hashtags: '#fitness #motivation #mindset',
        scheduled_date: '2026-12-01 09:00:00'
      }
    });
    assert(postItemRes.status === 201 && postItemRes.data.itemId, 'Team member schedules content item in calendar');
    const postItemId = postItemRes.data.itemId;

    // Client approves post item
    const approveItemRes = await dispatchRequest('PATCH', `/api/smm/items/${postItemId}/status`, {
      headers: { cookie: `token=${clientToken}` },
      body: { status: 'APPROVED' }
    });
    assert(approveItemRes.status === 200, 'Client approves scheduled content post');

    // Client requests feedback on item
    const feedbackItemRes = await dispatchRequest('POST', `/api/smm/items/${postItemId}/feedback`, {
      headers: { cookie: `token=${clientToken}` },
      body: { feedback: 'Please switch second slide font to bold white.' }
    });
    assert(feedbackItemRes.status === 200, 'Client requests post revision with feedback');

    // 12. Invoices & Receipts
    const invoicesRes = await dispatchRequest('GET', '/api/invoices', {
      headers: { cookie: `token=${clientToken}` }
    });
    assert(invoicesRes.status === 200 && Array.isArray(invoicesRes.data.invoices), 'Client fetches official invoice list');
    const targetInv = invoicesRes.data.invoices.find(i => i.project_id === webProjId);
    assert(targetInv && targetInv.invoice_number, 'Official invoice generated for quoted web project');

    // Download invoice HTML receipt
    const invDownloadRes = await dispatchRequest('GET', `/api/invoices/${targetInv.id}/download`, {
      headers: { cookie: `token=${clientToken}` }
    });
    assert(invDownloadRes.status === 200 && typeof invDownloadRes.data === 'string' && invDownloadRes.data.includes('CineFlow Studio'), 'Printable invoice HTML generated successfully');

    // ----------------------------------------------------
    // SUMMARY
    // ----------------------------------------------------
    console.log('\n====================================================');
    console.log(`TEST SUITE RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log('====================================================\n');

  } catch (err) {
    console.error('Unhandled error during test suite:', err);
    failed++;
  } finally {
    process.exit(failed > 0 ? 1 : 0);
  }
}

runTests();
