const db = require('../db');
const {
  sanitizePortfolioItem,
  sanitizePortfolioItems,
  sanitizeShowcaseRequest,
  sanitizeShowcaseRequests
} = require('../middleware/sanitizer');

function generateId(prefix = 'port') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 7)}`;
}

const VALID_CATEGORIES = [
  'Talking Head',
  'Cinematic',
  'Travel',
  'Podcast',
  'YouTube',
  'Instagram Reels',
  'Gaming',
  'Documentary',
  'Advertisement',
  'Motion Graphics',
  'Other'
];

const VALID_EDITING_STYLES = [
  'Minimal',
  'Fast-paced',
  'Cinematic',
  'Professional',
  'Storytelling',
  'Motion Graphics',
  'Subtitles and Captions',
  'Commercial'
];

// ==========================================
// 1. GET PORTFOLIO ITEMS
// ==========================================
async function getPortfolioItems(req, res, next) {
  try {
    const user = req.user;
    const { category, style, search, status } = req.query;

    let sql = `
      SELECT 
        pi.*,
        eu.name AS editor_name,
        eu.email AS editor_email,
        ep.phone AS editor_phone
      FROM portfolio_items pi
      LEFT JOIN users eu ON pi.editor_id = eu.id
      LEFT JOIN editor_profiles ep ON eu.id = ep.user_id
      WHERE 1=1
    `;
    const params = [];

    // Role-based visibility
    if (user.role === 'CLIENT') {
      // Clients strictly only see Approved portfolio items
      sql += ` AND pi.approval_status = 'Approved'`;
    } else if (user.role === 'EDITOR') {
      // Editors strictly manage their own submissions
      sql += ` AND pi.editor_id = ?`;
      params.push(user.id);
    } else if (user.role === 'ADMIN') {
      // Admin can filter by status
      if (status && status !== 'ALL') {
        sql += ` AND pi.approval_status = ?`;
        params.push(status);
      }
    }

    // Category filter
    if (category && category !== 'ALL') {
      sql += ` AND pi.category = ?`;
      params.push(category);
    }

    // Style filter
    if (style && style !== 'ALL') {
      sql += ` AND pi.editing_style = ?`;
      params.push(style);
    }

    // Search query
    if (search && search.trim()) {
      const q = `%${search.trim()}%`;
      sql += ` AND (pi.title LIKE ? OR pi.description LIKE ? OR pi.tags LIKE ? OR pi.software_used LIKE ?)`;
      params.push(q, q, q, q);
    }

    sql += ` ORDER BY pi.created_at DESC`;

    const [rows] = await db.query(sql, params);

    res.json({
      success: true,
      items: sanitizePortfolioItems(rows || [], user.role),
      categories: VALID_CATEGORIES,
      styles: VALID_EDITING_STYLES
    });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// 2. GET SINGLE PORTFOLIO ITEM
// ==========================================
async function getPortfolioItemById(req, res, next) {
  try {
    const { id } = req.params;
    const user = req.user;

    const [rows] = await db.query(
      `SELECT 
        pi.*,
        eu.name AS editor_name,
        eu.email AS editor_email
      FROM portfolio_items pi
      LEFT JOIN users eu ON pi.editor_id = eu.id
      WHERE pi.id = ?
      LIMIT 1`,
      [id]
    );

    if (!rows || rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Portfolio item not found.' });
    }

    const item = rows[0];

    // Role verification
    if (user.role === 'CLIENT' && item.approval_status !== 'Approved') {
      return res.status(403).json({ success: false, message: 'Portfolio item is not publicly available.' });
    }
    if (user.role === 'EDITOR' && item.editor_id !== user.id) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    res.json({
      success: true,
      item: sanitizePortfolioItem(item, user.role)
    });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// 3. CREATE PORTFOLIO ITEM
// ==========================================
async function createPortfolioItem(req, res, next) {
  try {
    const user = req.user;
    if (user.role !== 'EDITOR' && user.role !== 'ADMIN') {
      return res.status(403).json({ success: false, message: 'Only video editors and administrators can upload portfolio samples.' });
    }

    const {
      title,
      description,
      category,
      editing_style,
      video_url,
      thumbnail_url,
      tags,
      software_used
    } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Video title is required.' });
    }
    if (!video_url || !video_url.trim()) {
      return res.status(400).json({ success: false, message: 'Video URL or hosted video link is required.' });
    }
    if (!category || !VALID_CATEGORIES.includes(category)) {
      return res.status(400).json({ success: false, message: `Please select a valid category from: ${VALID_CATEGORIES.join(', ')}` });
    }
    if (!editing_style || !VALID_EDITING_STYLES.includes(editing_style)) {
      return res.status(400).json({ success: false, message: `Please select a valid editing style from: ${VALID_EDITING_STYLES.join(', ')}` });
    }

    const itemId = generateId('port');
    // Editor submissions default to Pending Review. Admin submissions can be auto-approved.
    const approvalStatus = user.role === 'ADMIN' ? 'Approved' : 'Pending Review';

    await db.query(
      `INSERT INTO portfolio_items (
        id, editor_id, title, description, category, editing_style,
        video_url, thumbnail_url, tags, software_used, approval_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        itemId,
        user.id,
        title.trim(),
        description ? description.trim() : null,
        category,
        editing_style,
        video_url.trim(),
        thumbnail_url ? thumbnail_url.trim() : null,
        tags ? tags.trim() : null,
        software_used ? software_used.trim() : null,
        approvalStatus
      ]
    );

    // Notify Admin on editor submission
    if (user.role === 'EDITOR') {
      const [admins] = await db.query('SELECT id FROM users WHERE role = "ADMIN"');
      for (const adm of admins) {
        await db.query(
          `INSERT INTO notifications (id, user_id, title, message, link, type) VALUES (?, ?, ?, ?, ?, ?)`,
          [
            generateId('ntf'),
            adm.id,
            'New Portfolio Submission for Review',
            `Editor ${user.name} submitted a new video sample "${title.trim()}" in ${category}. Review and moderate for the Creative Showcase.`,
            '/#portfolio',
            'PORTFOLIO_SUBMISSION'
          ]
        );
      }
    }

    const [createdRows] = await db.query('SELECT * FROM portfolio_items WHERE id = ?', [itemId]);
    const created = createdRows[0];

    res.status(201).json({
      success: true,
      message: user.role === 'ADMIN' 
        ? 'Portfolio sample published to Creative Showcase!' 
        : 'Portfolio sample submitted for review! Admin will verify before publishing to Showcase.',
      item: sanitizePortfolioItem(created, user.role)
    });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// 4. UPDATE PORTFOLIO ITEM
// ==========================================
async function updatePortfolioItem(req, res, next) {
  try {
    const { id } = req.params;
    const user = req.user;

    const [existing] = await db.query('SELECT * FROM portfolio_items WHERE id = ?', [id]);
    if (!existing || existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Portfolio item not found.' });
    }
    const item = existing[0];

    // Authorization
    if (user.role === 'EDITOR' && item.editor_id !== user.id) {
      return res.status(403).json({ success: false, message: 'You can only edit your own portfolio submissions.' });
    }
    if (user.role === 'CLIENT') {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    const {
      title,
      description,
      category,
      editing_style,
      video_url,
      thumbnail_url,
      tags,
      software_used,
      approval_status,
      admin_review_notes
    } = req.body;

    if (category && !VALID_CATEGORIES.includes(category)) {
      return res.status(400).json({ success: false, message: `Invalid category.` });
    }
    if (editing_style && !VALID_EDITING_STYLES.includes(editing_style)) {
      return res.status(400).json({ success: false, message: `Invalid editing style.` });
    }

    let finalStatus = item.approval_status;
    let finalNotes = item.admin_review_notes;

    if (user.role === 'ADMIN') {
      if (approval_status && ['Pending Review', 'Approved', 'Rejected'].includes(approval_status)) {
        finalStatus = approval_status;
      }
      if (admin_review_notes !== undefined) {
        finalNotes = admin_review_notes ? admin_review_notes.trim() : null;
      }
    } else if (user.role === 'EDITOR') {
      // Editor updating an item resets to Pending Review for re-moderation
      finalStatus = 'Pending Review';
    }

    await db.query(
      `UPDATE portfolio_items SET
        title = COALESCE(?, title),
        description = COALESCE(?, description),
        category = COALESCE(?, category),
        editing_style = COALESCE(?, editing_style),
        video_url = COALESCE(?, video_url),
        thumbnail_url = COALESCE(?, thumbnail_url),
        tags = COALESCE(?, tags),
        software_used = COALESCE(?, software_used),
        approval_status = ?,
        admin_review_notes = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?`,
      [
        title ? title.trim() : null,
        description !== undefined ? (description ? description.trim() : null) : null,
        category || null,
        editing_style || null,
        video_url ? video_url.trim() : null,
        thumbnail_url !== undefined ? (thumbnail_url ? thumbnail_url.trim() : null) : null,
        tags !== undefined ? (tags ? tags.trim() : null) : null,
        software_used !== undefined ? (software_used ? software_used.trim() : null) : null,
        finalStatus,
        finalNotes,
        id
      ]
    );

    // If Admin changed status, notify the editor
    if (user.role === 'ADMIN' && approval_status && approval_status !== item.approval_status) {
      const notifTitle = approval_status === 'Approved' 
        ? 'Portfolio Sample Approved!' 
        : 'Portfolio Sample Update / Feedback';
      const notifMsg = approval_status === 'Approved'
        ? `Your video sample "${item.title}" has been approved and is now live in the CineFlow Creative Showcase!`
        : `Your portfolio sample "${item.title}" status is now ${approval_status}.${finalNotes ? ` Feedback: "${finalNotes}"` : ''}`;

      await db.query(
        `INSERT INTO notifications (id, user_id, title, message, link, type) VALUES (?, ?, ?, ?, ?, ?)`,
        [generateId('ntf'), item.editor_id, notifTitle, notifMsg, '/#portfolio', 'PORTFOLIO_STATUS']
      );
    }

    const [updatedRows] = await db.query('SELECT * FROM portfolio_items WHERE id = ?', [id]);
    res.json({
      success: true,
      message: 'Portfolio item updated successfully.',
      item: sanitizePortfolioItem(updatedRows[0], user.role)
    });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// 5. DELETE PORTFOLIO ITEM
// ==========================================
async function deletePortfolioItem(req, res, next) {
  try {
    const { id } = req.params;
    const user = req.user;

    const [existing] = await db.query('SELECT * FROM portfolio_items WHERE id = ?', [id]);
    if (!existing || existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Portfolio item not found.' });
    }
    const item = existing[0];

    if (user.role === 'EDITOR' && item.editor_id !== user.id) {
      return res.status(403).json({ success: false, message: 'You can only delete your own portfolio items.' });
    }
    if (user.role === 'CLIENT') {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    await db.query('DELETE FROM portfolio_items WHERE id = ?', [id]);

    res.json({
      success: true,
      message: 'Portfolio item deleted successfully.'
    });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// 6. SUBMIT SHOWCASE REQUEST (REQUEST SIMILAR EDITING)
// ==========================================
async function createShowcaseRequest(req, res, next) {
  try {
    const user = req.user;
    if (user.role !== 'CLIENT' && user.role !== 'ADMIN') {
      return res.status(403).json({ success: false, message: 'Only clients can submit editing requests from the Showcase.' });
    }

    const {
      portfolio_item_id,
      title,
      description,
      deadline,
      additional_instructions,
      reference_link
    } = req.body;

    if (!portfolio_item_id) {
      return res.status(400).json({ success: false, message: 'Portfolio sample selection is required.' });
    }
    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Project title is required.' });
    }
    if (!description || !description.trim()) {
      return res.status(400).json({ success: false, message: 'Project requirements and description are required.' });
    }

    // Verify sample exists and is approved
    const [samples] = await db.query(
      `SELECT pi.*, eu.name AS editor_name, eu.email AS editor_email 
       FROM portfolio_items pi
       LEFT JOIN users eu ON pi.editor_id = eu.id
       WHERE pi.id = ? AND pi.approval_status = 'Approved'`,
      [portfolio_item_id]
    );

    if (!samples || samples.length === 0) {
      return res.status(404).json({ success: false, message: 'Selected showcase sample not found or not approved.' });
    }
    const sample = samples[0];

    const requestId = generateId('req');
    await db.query(
      `INSERT INTO showcase_requests (
        id, client_id, portfolio_item_id, title, description,
        deadline, additional_instructions, reference_link, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending Admin Review')`,
      [
        requestId,
        user.id,
        portfolio_item_id,
        title.trim(),
        description.trim(),
        deadline ? deadline.trim() : null,
        additional_instructions ? additional_instructions.trim() : null,
        reference_link ? reference_link.trim() : null
      ]
    );

    // Notify Administrators with internal editor context
    const [admins] = await db.query('SELECT id FROM users WHERE role = "ADMIN"');
    for (const adm of admins) {
      await db.query(
        `INSERT INTO notifications (id, user_id, title, message, link, type) VALUES (?, ?, ?, ?, ?, ?)`,
        [
          generateId('ntf'),
          adm.id,
          'New Client Showcase Inquiry',
          `Client ${user.name} requested similar editing based on "${sample.title}" (${sample.category} / ${sample.editing_style}). Sample editor: ${sample.editor_name}.`,
          '/#portfolio',
          'SHOWCASE_REQUEST'
        ]
      );
    }

    res.status(201).json({
      success: true,
      message: 'Your project request has been submitted to agency directors! We will review the style sample and get in touch with you shortly.',
      request_id: requestId
    });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// 7. GET SHOWCASE REQUESTS
// ==========================================
async function getShowcaseRequests(req, res, next) {
  try {
    const user = req.user;

    if (user.role === 'EDITOR') {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    let sql = `
      SELECT 
        sr.*,
        pi.title AS sample_title,
        pi.category AS sample_category,
        pi.editing_style AS sample_style,
        pi.thumbnail_url AS sample_thumbnail,
        pi.video_url AS sample_video_url,
        pi.editor_id,
        eu.name AS editor_name,
        eu.email AS editor_email,
        cu.name AS client_name,
        cu.email AS client_email,
        cp.company_name AS client_company,
        cp.phone AS client_phone
      FROM showcase_requests sr
      JOIN portfolio_items pi ON sr.portfolio_item_id = pi.id
      LEFT JOIN users eu ON pi.editor_id = eu.id
      JOIN users cu ON sr.client_id = cu.id
      LEFT JOIN client_profiles cp ON cu.id = cp.user_id
      WHERE 1=1
    `;
    const params = [];

    if (user.role === 'CLIENT') {
      sql += ` AND sr.client_id = ?`;
      params.push(user.id);
    }

    sql += ` ORDER BY sr.created_at DESC`;

    const [rows] = await db.query(sql, params);

    res.json({
      success: true,
      requests: sanitizeShowcaseRequests(rows || [], user.role)
    });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// 8. UPDATE SHOWCASE REQUEST STATUS (ADMIN ONLY)
// ==========================================
async function updateShowcaseRequest(req, res, next) {
  try {
    const { id } = req.params;
    const user = req.user;

    if (user.role !== 'ADMIN') {
      return res.status(403).json({ success: false, message: 'Only administrators can update showcase request statuses.' });
    }

    const { status, admin_notes, converted_project_id } = req.body;

    const [existing] = await db.query('SELECT * FROM showcase_requests WHERE id = ?', [id]);
    if (!existing || existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Showcase request not found.' });
    }

    await db.query(
      `UPDATE showcase_requests SET
        status = COALESCE(?, status),
        admin_notes = COALESCE(?, admin_notes),
        converted_project_id = COALESCE(?, converted_project_id),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?`,
      [status || null, admin_notes || null, converted_project_id || null, id]
    );

    // If converted or contacted, notify the client
    if (status === 'Contacted' || status === 'Converted to Project') {
      await db.query(
        `INSERT INTO notifications (id, user_id, title, message, link, type) VALUES (?, ?, ?, ?, ?, ?)`,
        [
          generateId('ntf'),
          existing[0].client_id,
          'Showcase Request Update',
          status === 'Converted to Project' 
            ? `Your showcase inquiry "${existing[0].title}" has been approved and moved to active project production!` 
            : `Agency directors have reviewed your showcase inquiry "${existing[0].title}". Check Agency Chat or Project Orders.`,
          '/#overview',
          'SHOWCASE_STATUS'
        ]
      );
    }

    res.json({
      success: true,
      message: 'Showcase request updated successfully.'
    });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// 9. DELETE SHOWCASE REQUEST
// ==========================================
async function deleteShowcaseRequest(req, res, next) {
  try {
    const { id } = req.params;
    const user = req.user;

    const [existing] = await db.query('SELECT * FROM showcase_requests WHERE id = ?', [id]);
    if (!existing || existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Request not found.' });
    }

    if (user.role !== 'ADMIN' && existing[0].client_id !== user.id) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    await db.query('DELETE FROM showcase_requests WHERE id = ?', [id]);

    res.json({
      success: true,
      message: 'Showcase request removed.'
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  VALID_CATEGORIES,
  VALID_EDITING_STYLES,
  getPortfolioItems,
  getPortfolioItemById,
  createPortfolioItem,
  updatePortfolioItem,
  deletePortfolioItem,
  createShowcaseRequest,
  getShowcaseRequests,
  updateShowcaseRequest,
  deleteShowcaseRequest
};
