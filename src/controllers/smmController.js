const db = require('../db');

function generateId(prefix = 'smm') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 7)}`;
}

// ==========================================
// LIST CONTRACTS
// ==========================================
async function getContracts(req, res, next) {
  try {
    const user = req.user;
    let sql = `
      SELECT 
        sc.*,
        p.project_code,
        p.title AS project_title,
        p.status AS project_status,
        cu.name AS client_name,
        cu.email AS client_email,
        (SELECT COUNT(*) FROM content_calendars WHERE contract_id = sc.id) AS total_calendars
      FROM social_media_contracts sc
      JOIN projects p ON sc.project_id = p.id
      JOIN users cu ON sc.client_id = cu.id
      WHERE 1=1
    `;
    const params = [];

    if (user.role === 'CLIENT') {
      sql += ' AND sc.client_id = ?';
      params.push(user.id);
    } else if (user.role === 'EDITOR') {
      sql += ' AND (p.editor_id = ? OR p.team_member_id = ?)';
      params.push(user.id, user.id);
    }

    sql += ' ORDER BY sc.created_at DESC';
    const [contracts] = await db.query(sql, params);

    res.json({ success: true, contracts });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// GET SINGLE CONTRACT WITH CALENDARS
// ==========================================
async function getContractById(req, res, next) {
  try {
    const { id } = req.params;
    const user = req.user;

    const [rows] = await db.query(`
      SELECT 
        sc.*,
        p.project_code,
        p.title AS project_title,
        p.status AS project_status,
        p.editor_id,
        cu.name AS client_name,
        cu.email AS client_email
      FROM social_media_contracts sc
      JOIN projects p ON sc.project_id = p.id
      JOIN users cu ON sc.client_id = cu.id
      WHERE sc.id = ?
      LIMIT 1
    `, [id]);

    if (!rows || rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Social media contract not found.' });
    }

    const contract = rows[0];

    // Role checks
    if (user.role === 'CLIENT' && contract.client_id !== user.id) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }
    if (user.role === 'EDITOR' && contract.editor_id !== user.id) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    // Fetch calendars
    const [calendars] = await db.query(`
      SELECT cc.*,
        (SELECT COUNT(*) FROM content_items WHERE calendar_id = cc.id) AS total_items,
        (SELECT COUNT(*) FROM content_items WHERE calendar_id = cc.id AND status = 'APPROVED') AS approved_items,
        (SELECT COUNT(*) FROM content_items WHERE calendar_id = cc.id AND status = 'CLIENT_REVIEW') AS pending_review_items,
        (SELECT COUNT(*) FROM content_items WHERE calendar_id = cc.id AND status = 'PUBLISHED') AS published_items
      FROM content_calendars cc
      WHERE cc.contract_id = ?
      ORDER BY cc.year DESC, cc.month DESC
    `, [id]);

    // Role sanitization: remove editor info from client
    if (user.role === 'CLIENT') {
      delete contract.editor_id;
    }

    res.json({
      success: true,
      contract,
      calendars
    });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// CREATE SMM CONTRACT (ADMIN)
// ==========================================
async function createContract(req, res, next) {
  try {
    const {
      project_id,
      client_id,
      billing_interval,
      monthly_fee,
      currency,
      start_date,
      quota_static_posts,
      quota_video_reels,
      quota_stories,
      target_platforms,
      brand_voice_notes
    } = req.body;

    if (!project_id || !client_id) {
      return res.status(400).json({ success: false, message: 'Project ID and Client ID are required.' });
    }

    const contractId = generateId('smc');
    const startDateObj = start_date ? new Date(start_date) : new Date();
    const nextBillingDateObj = new Date(startDateObj);
    nextBillingDateObj.setMonth(nextBillingDateObj.getMonth() + 1);

    const startDateStr = startDateObj.toISOString().slice(0, 10);
    const nextBillingDateStr = nextBillingDateObj.toISOString().slice(0, 10);

    await db.query(`
      INSERT INTO social_media_contracts (
        id, project_id, client_id, billing_interval, monthly_fee, currency,
        start_date, next_billing_date, contract_status, quota_static_posts,
        quota_video_reels, quota_stories, target_platforms, brand_voice_notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?, ?, ?)
    `, [
      contractId,
      project_id,
      client_id,
      billing_interval || 'MONTHLY',
      parseFloat(monthly_fee) || 0.00,
      currency || 'USD',
      startDateStr,
      nextBillingDateStr,
      parseInt(quota_static_posts, 10) || 12,
      parseInt(quota_video_reels, 10) || 4,
      parseInt(quota_stories, 10) || 8,
      target_platforms || 'Instagram, LinkedIn, YouTube',
      brand_voice_notes || null
    ]);

    // Automatically create initial calendar for current month
    const calId = generateId('cal');
    const curMonth = startDateObj.getMonth() + 1;
    const curYear = startDateObj.getFullYear();

    await db.query(`
      INSERT INTO content_calendars (id, contract_id, month, year, status)
      VALUES (?, ?, ?, ?, 'PLANNING')
    `, [calId, contractId, curMonth, curYear]);

    res.status(201).json({
      success: true,
      message: 'Social media contract and initial calendar created.',
      contractId,
      calendarId: calId
    });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// GET CALENDAR & ITS CONTENT ITEMS
// ==========================================
async function getCalendar(req, res, next) {
  try {
    const { calendarId } = req.params;
    const user = req.user;

    const [calRows] = await db.query(`
      SELECT cc.*, sc.client_id, sc.project_id, p.editor_id, p.project_code, p.title AS project_title
      FROM content_calendars cc
      JOIN social_media_contracts sc ON cc.contract_id = sc.id
      JOIN projects p ON sc.project_id = p.id
      WHERE cc.id = ?
      LIMIT 1
    `, [calendarId]);

    if (!calRows || calRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Calendar not found.' });
    }

    const calendar = calRows[0];

    // Privacy checks
    if (user.role === 'CLIENT' && calendar.client_id !== user.id) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }
    if (user.role === 'EDITOR' && calendar.editor_id !== user.id) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    const [items] = await db.query(`
      SELECT * FROM content_items
      WHERE calendar_id = ?
      ORDER BY scheduled_date ASC, created_at ASC
    `, [calendarId]);

    res.json({
      success: true,
      calendar,
      items
    });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// CREATE CONTENT ITEM (ADMIN OR TEAM MEMBER)
// ==========================================
async function createContentItem(req, res, next) {
  try {
    const { calendarId } = req.params;
    const {
      title,
      platform,
      post_type,
      caption,
      hashtags,
      media_asset_url,
      scheduled_date,
      status
    } = req.body;

    if (!title || !platform || !scheduled_date) {
      return res.status(400).json({ success: false, message: 'Title, platform, and scheduled date are required.' });
    }

    const itemId = generateId('citem');
    const itemStatus = status || 'CLIENT_REVIEW';

    await db.query(`
      INSERT INTO content_items (
        id, calendar_id, title, platform, post_type, caption, hashtags,
        media_asset_url, scheduled_date, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      itemId,
      calendarId,
      title.trim(),
      platform,
      post_type || 'POST',
      caption || null,
      hashtags || null,
      media_asset_url || null,
      scheduled_date,
      itemStatus
    ]);

    res.status(201).json({
      success: true,
      message: 'Content item scheduled successfully.',
      itemId
    });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// UPDATE CONTENT ITEM (ADMIN OR TEAM)
// ==========================================
async function updateContentItem(req, res, next) {
  try {
    const { id } = req.params;
    const {
      title,
      platform,
      post_type,
      caption,
      hashtags,
      media_asset_url,
      scheduled_date,
      status
    } = req.body;

    const [existing] = await db.query('SELECT * FROM content_items WHERE id = ? LIMIT 1', [id]);
    if (!existing || existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Content item not found.' });
    }

    const updates = [];
    const params = [];

    if (title !== undefined) { updates.push('title = ?'); params.push(title.trim()); }
    if (platform !== undefined) { updates.push('platform = ?'); params.push(platform); }
    if (post_type !== undefined) { updates.push('post_type = ?'); params.push(post_type); }
    if (caption !== undefined) { updates.push('caption = ?'); params.push(caption); }
    if (hashtags !== undefined) { updates.push('hashtags = ?'); params.push(hashtags); }
    if (media_asset_url !== undefined) { updates.push('media_asset_url = ?'); params.push(media_asset_url); }
    if (scheduled_date !== undefined) { updates.push('scheduled_date = ?'); params.push(scheduled_date); }
    if (status !== undefined) { updates.push('status = ?'); params.push(status); }

    if (updates.length > 0) {
      params.push(id);
      await db.query(`UPDATE content_items SET ${updates.join(', ')} WHERE id = ?`, params);
    }

    res.json({ success: true, message: 'Content item updated successfully.' });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// UPDATE ITEM STATUS (CLIENT APPROVE / REQUEST REVISION / ADMIN PUBLISH)
// ==========================================
async function updateItemStatus(req, res, next) {
  try {
    const { id } = req.params;
    const { status, feedback } = req.body;
    const user = req.user;

    const validStatuses = ['DRAFT', 'CLIENT_REVIEW', 'APPROVED', 'REVISION_REQUESTED', 'PUBLISHED'];
    if (!status || !validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: `Invalid status. Must be one of: ${validStatuses.join(', ')}` });
    }

    const [existing] = await db.query('SELECT * FROM content_items WHERE id = ? LIMIT 1', [id]);
    if (!existing || existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Content item not found.' });
    }

    const updates = ['status = ?'];
    const params = [status];

    if (feedback !== undefined) {
      updates.push('client_feedback = ?');
      params.push(feedback);
    }

    params.push(id);
    await db.query(`UPDATE content_items SET ${updates.join(', ')} WHERE id = ?`, params);

    res.json({
      success: true,
      message: `Content item status changed to ${status}.`
    });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// POST CLIENT FEEDBACK ON CONTENT ITEM
// ==========================================
async function postItemFeedback(req, res, next) {
  try {
    const { id } = req.params;
    const { feedback } = req.body;

    if (!feedback || !feedback.trim()) {
      return res.status(400).json({ success: false, message: 'Feedback text is required.' });
    }

    await db.query(`
      UPDATE content_items 
      SET client_feedback = ?, status = 'REVISION_REQUESTED'
      WHERE id = ?
    `, [feedback.trim(), id]);

    res.json({
      success: true,
      message: 'Revision feedback recorded. Content item marked for revision.'
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getContracts,
  getContractById,
  createContract,
  getCalendar,
  createContentItem,
  updateContentItem,
  updateItemStatus,
  postItemFeedback
};
