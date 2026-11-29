const db = require('../db');

function generateId(prefix = 'inv') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 7)}`;
}

async function getNextInvoiceNumber() {
  const [rows] = await db.query('SELECT invoice_number FROM invoices');
  let maxNum = 1000;
  if (rows && rows.length > 0) {
    for (const r of rows) {
      if (r.invoice_number) {
        const match = r.invoice_number.match(/INV-(\d+)/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (num > maxNum) maxNum = num;
        }
      }
    }
  }
  return `INV-${maxNum + 1}`;
}

// ==========================================
// LIST INVOICES
// ==========================================
async function getInvoices(req, res, next) {
  try {
    const user = req.user;
    let sql = `
      SELECT 
        i.*,
        p.project_code,
        p.title AS project_title,
        p.service_code,
        cu.name AS client_name,
        cu.email AS client_email,
        cp.company_name AS client_company,
        cp.phone AS client_phone
      FROM invoices i
      JOIN projects p ON i.project_id = p.id
      JOIN users cu ON i.client_id = cu.id
      LEFT JOIN client_profiles cp ON cu.id = cp.user_id
      WHERE 1=1
    `;
    const params = [];

    if (user.role === 'CLIENT') {
      sql += ' AND i.client_id = ?';
      params.push(user.id);
    }

    sql += ' ORDER BY i.created_at DESC';
    const [invoices] = await db.query(sql, params);

    res.json({ success: true, invoices });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// GET SINGLE INVOICE
// ==========================================
async function getInvoiceById(req, res, next) {
  try {
    const { id } = req.params;
    const user = req.user;

    const [rows] = await db.query(`
      SELECT 
        i.*,
        p.project_code,
        p.title AS project_title,
        p.service_code,
        p.description AS project_desc,
        cu.name AS client_name,
        cu.email AS client_email,
        cp.company_name AS client_company,
        cp.phone AS client_phone
      FROM invoices i
      JOIN projects p ON i.project_id = p.id
      JOIN users cu ON i.client_id = cu.id
      LEFT JOIN client_profiles cp ON cu.id = cp.user_id
      WHERE i.id = ?
      LIMIT 1
    `, [id]);

    if (!rows || rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Invoice not found.' });
    }

    const invoice = rows[0];
    if (user.role === 'CLIENT' && invoice.client_id !== user.id) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    const [payments] = await db.query(
      'SELECT * FROM payments WHERE project_id = ? AND type = "CLIENT_PAYMENT" ORDER BY payment_date DESC',
      [invoice.project_id]
    );

    res.json({ success: true, invoice, payments });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// CREATE OR GENERATE INVOICE FOR PROJECT
// ==========================================
async function generateInvoice(req, res, next) {
  try {
    const { project_id, due_days } = req.body;
    if (!project_id) {
      return res.status(400).json({ success: false, message: 'Project ID is required.' });
    }

    const [projects] = await db.query('SELECT * FROM projects WHERE id = ? LIMIT 1', [project_id]);
    if (!projects || projects.length === 0) {
      return res.status(404).json({ success: false, message: 'Project not found.' });
    }

    const proj = projects[0];
    const amount = parseFloat(proj.client_price || proj.client_budget || 0);

    // Check if invoice already exists
    const [existing] = await db.query('SELECT * FROM invoices WHERE project_id = ? LIMIT 1', [project_id]);
    if (existing && existing.length > 0) {
      return res.json({
        success: true,
        message: 'Invoice already exists for this project.',
        invoiceId: existing[0].id,
        invoiceNumber: existing[0].invoice_number
      });
    }

    const invoiceId = generateId('inv');
    const invoiceNumber = await getNextInvoiceNumber();
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + (parseInt(due_days, 10) || 7));
    const dueDateStr = dueDate.toISOString().slice(0, 10);

    await db.query(`
      INSERT INTO invoices (
        id, invoice_number, project_id, client_id, amount, currency,
        status, due_date
      ) VALUES (?, ?, ?, ?, ?, ?, 'ISSUED', ?)
    `, [
      invoiceId,
      invoiceNumber,
      project_id,
      proj.client_id,
      amount,
      proj.currency || 'USD',
      dueDateStr
    ]);

    res.status(201).json({
      success: true,
      message: 'Invoice generated successfully.',
      invoiceId,
      invoiceNumber
    });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// DOWNLOAD / RENDER HTML PRINTABLE INVOICE
// ==========================================
async function downloadInvoiceHtml(req, res, next) {
  try {
    const { id } = req.params;
    const user = req.user;

    const [rows] = await db.query(`
      SELECT 
        i.*,
        p.project_code,
        p.title AS project_title,
        p.service_code,
        p.description AS project_desc,
        cu.name AS client_name,
        cu.email AS client_email,
        cp.company_name AS client_company,
        cp.phone AS client_phone
      FROM invoices i
      JOIN projects p ON i.project_id = p.id
      JOIN users cu ON i.client_id = cu.id
      LEFT JOIN client_profiles cp ON cu.id = cp.user_id
      WHERE i.id = ?
      LIMIT 1
    `, [id]);

    if (!rows || rows.length === 0) {
      return res.status(404).send('<h1>Invoice not found</h1>');
    }

    const inv = rows[0];
    if (user.role === 'CLIENT' && inv.client_id !== user.id) {
      return res.status(403).send('<h1>Access denied</h1>');
    }

    const [payments] = await db.query(
      'SELECT * FROM payments WHERE project_id = ? AND type = "CLIENT_PAYMENT" AND status = "VERIFIED"',
      [inv.project_id]
    );

    const totalPaid = payments.reduce((acc, p) => acc + parseFloat(p.amount || 0), 0);
    const balanceDue = Math.max(0, +(parseFloat(inv.amount) - totalPaid).toFixed(2));
    const isPaid = balanceDue <= 0 && parseFloat(inv.amount) > 0;
    const currSymbol = inv.currency === 'INR' ? '₹' : '$';

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Invoice ${inv.invoice_number} - CineFlow Studio</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    body { background: #f8fafc; color: #1e293b; padding: 40px 20px; }
    .invoice-card { max-width: 800px; margin: 0 auto; background: #ffffff; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.06); padding: 48px; border: 1px solid #e2e8f0; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #f1f5f9; padding-bottom: 24px; margin-bottom: 28px; }
    .brand-title { font-size: 26px; font-weight: 800; color: #0f172a; letter-spacing: -0.5px; }
    .brand-sub { font-size: 13px; color: #64748b; font-weight: 500; }
    .inv-meta { text-align: right; }
    .inv-num { font-size: 20px; font-weight: 700; color: #2563eb; }
    .meta-text { font-size: 13px; color: #64748b; margin-top: 4px; }
    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; margin-bottom: 32px; }
    .info-label { font-size: 11px; text-transform: uppercase; font-weight: 700; color: #94a3b8; letter-spacing: 0.5px; margin-bottom: 6px; }
    .info-value { font-size: 14px; font-weight: 600; color: #1e293b; }
    .table-container { margin-bottom: 32px; }
    table { width: 100%; border-collapse: collapse; }
    th { text-align: left; padding: 12px; background: #f8fafc; font-size: 12px; font-weight: 700; color: #475569; border-bottom: 2px solid #e2e8f0; }
    td { padding: 14px 12px; border-bottom: 1px solid #f1f5f9; font-size: 14px; color: #334155; }
    .totals { margin-left: auto; width: 320px; }
    .total-row { display: flex; justify-content: space-between; padding: 8px 0; font-size: 14px; color: #64748b; }
    .total-grand { font-size: 18px; font-weight: 800; color: #0f172a; border-top: 2px solid #e2e8f0; padding-top: 12px; margin-top: 4px; }
    .badge { display: inline-block; padding: 6px 12px; border-radius: 9999px; font-size: 12px; font-weight: 700; text-transform: uppercase; }
    .badge-paid { background: #dcfce7; color: #15803d; }
    .badge-due { background: #fee2e2; color: #b91c1c; }
    .actions { display: flex; justify-content: center; gap: 12px; margin-top: 32px; }
    .btn { padding: 10px 20px; border-radius: 8px; font-weight: 600; font-size: 14px; cursor: pointer; border: none; }
    .btn-print { background: #2563eb; color: #fff; }
    @media print {
      body { background: #fff; padding: 0; }
      .invoice-card { box-shadow: none; border: none; padding: 0; }
      .actions { display: none; }
    }
  </style>
</head>
<body>
  <div class="invoice-card">
    <div class="header">
      <div>
        <div class="brand-title">CineFlow Studio</div>
        <div class="brand-sub">Full-Service Digital & Creative Agency</div>
      </div>
      <div class="inv-meta">
        <div class="inv-num">${inv.invoice_number}</div>
        <div class="meta-text">Date: ${new Date(inv.created_at).toLocaleDateString()}</div>
        <div class="meta-text">Due: ${new Date(inv.due_date).toLocaleDateString()}</div>
        <div style="margin-top:8px">
          <span class="badge ${isPaid ? 'badge-paid' : 'badge-due'}">${isPaid ? 'PAID IN FULL' : 'PAYMENT DUE'}</span>
        </div>
      </div>
    </div>

    <div class="info-grid">
      <div>
        <div class="info-label">BILLED TO</div>
        <div class="info-value">${inv.client_name}</div>
        ${inv.client_company ? `<div style="font-size:13px;color:#64748b">${inv.client_company}</div>` : ''}
        <div style="font-size:13px;color:#64748b">${inv.client_email}</div>
        ${inv.client_phone ? `<div style="font-size:13px;color:#64748b">${inv.client_phone}</div>` : ''}
      </div>
      <div>
        <div class="info-label">PROJECT DETAILS</div>
        <div class="info-value">${inv.project_code} — ${inv.project_title}</div>
        <div style="font-size:13px;color:#64748b">Service: ${inv.service_code || 'VIDEO_EDITING'}</div>
        <div style="font-size:13px;color:#64748b">Currency: ${inv.currency}</div>
      </div>
    </div>

    <div class="table-container">
      <table>
        <thead>
          <tr>
            <th>Description</th>
            <th>Type</th>
            <th style="text-align:right">Amount (${inv.currency})</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <strong>${inv.project_title}</strong>
              ${inv.project_desc ? `<div style="font-size:12px;color:#64748b;margin-top:4px">${inv.project_desc}</div>` : ''}
            </td>
            <td>${inv.service_code || 'Digital Services'}</td>
            <td style="text-align:right;font-weight:600">${currSymbol}${parseFloat(inv.amount).toFixed(2)}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="totals">
      <div class="total-row">
        <span>Subtotal:</span>
        <span>${currSymbol}${parseFloat(inv.amount).toFixed(2)}</span>
      </div>
      <div class="total-row">
        <span>Total Paid:</span>
        <span style="color:#15803d">-${currSymbol}${totalPaid.toFixed(2)}</span>
      </div>
      <div class="total-row total-grand">
        <span>Balance Due:</span>
        <span>${currSymbol}${balanceDue.toFixed(2)}</span>
      </div>
    </div>

    <div class="actions">
      <button class="btn btn-print" onclick="window.print()">Print or Save as PDF</button>
    </div>
  </div>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html');
    res.send(html);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getInvoices,
  getInvoiceById,
  generateInvoice,
  downloadInvoiceHtml
};
