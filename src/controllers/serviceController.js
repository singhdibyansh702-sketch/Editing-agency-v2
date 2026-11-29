const db = require('../db');

function generateId(prefix = 'pkg') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 7)}`;
}

// ==========================================
// LIST ALL SERVICES & PACKAGES
// ==========================================
async function getServices(req, res, next) {
  try {
    const user = req.user;
    const isAdmin = user && user.role === 'ADMIN';

    const [services] = await db.query(`
      SELECT * FROM services 
      WHERE status = 'ACTIVE' OR ? = 1
      ORDER BY 
        CASE code 
          WHEN 'VIDEO_EDITING' THEN 1 
          WHEN 'WEBSITE_DEV' THEN 2 
          WHEN 'THUMBNAIL_DESIGN' THEN 3 
          WHEN 'SOCIAL_MEDIA' THEN 4 
          ELSE 5 
        END
    `, [isAdmin ? 1 : 0]);

    const [packages] = await db.query(`
      SELECT * FROM service_packages 
      WHERE status = 'ACTIVE' OR ? = 1
      ORDER BY base_price_usd ASC
    `, [isAdmin ? 1 : 0]);

    // Group packages under their service
    const serviceList = services.map(s => {
      return {
        ...s,
        packages: packages.filter(p => p.service_id === s.id)
      };
    });

    res.json({
      success: true,
      services: serviceList
    });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// GET SINGLE SERVICE / PACKAGE
// ==========================================
async function getPackageById(req, res, next) {
  try {
    const { id } = req.params;
    const [rows] = await db.query(`
      SELECT sp.*, s.code AS service_code, s.name AS service_name, s.icon AS service_icon
      FROM service_packages sp
      JOIN services s ON sp.service_id = s.id
      WHERE sp.id = ?
      LIMIT 1
    `, [id]);

    if (!rows || rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Package not found.' });
    }

    res.json({ success: true, package: rows[0] });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// ADMIN: CREATE SERVICE PACKAGE
// ==========================================
async function createPackage(req, res, next) {
  try {
    const {
      service_id,
      title,
      description,
      base_price_usd,
      base_price_inr,
      estimated_delivery_days,
      is_popular
    } = req.body;

    if (!service_id || !title) {
      return res.status(400).json({ success: false, message: 'Service ID and Package title are required.' });
    }

    const packageId = generateId('pkg');
    await db.query(`
      INSERT INTO service_packages (
        id, service_id, title, description, base_price_usd, base_price_inr,
        estimated_delivery_days, is_popular, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
    `, [
      packageId,
      service_id,
      title.trim(),
      description || null,
      parseFloat(base_price_usd) || 0.00,
      parseFloat(base_price_inr) || 0.00,
      parseInt(estimated_delivery_days, 10) || 3,
      is_popular ? 1 : 0
    ]);

    res.status(201).json({
      success: true,
      message: 'Service package created successfully.',
      packageId
    });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// ADMIN: UPDATE SERVICE PACKAGE
// ==========================================
async function updatePackage(req, res, next) {
  try {
    const { id } = req.params;
    const {
      title,
      description,
      base_price_usd,
      base_price_inr,
      estimated_delivery_days,
      is_popular,
      status
    } = req.body;

    const [existing] = await db.query('SELECT * FROM service_packages WHERE id = ? LIMIT 1', [id]);
    if (!existing || existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Package not found.' });
    }

    const updates = [];
    const params = [];

    if (title !== undefined) { updates.push('title = ?'); params.push(title.trim()); }
    if (description !== undefined) { updates.push('description = ?'); params.push(description); }
    if (base_price_usd !== undefined) { updates.push('base_price_usd = ?'); params.push(parseFloat(base_price_usd) || 0.00); }
    if (base_price_inr !== undefined) { updates.push('base_price_inr = ?'); params.push(parseFloat(base_price_inr) || 0.00); }
    if (estimated_delivery_days !== undefined) { updates.push('estimated_delivery_days = ?'); params.push(parseInt(estimated_delivery_days, 10) || 1); }
    if (is_popular !== undefined) { updates.push('is_popular = ?'); params.push(is_popular ? 1 : 0); }
    if (status !== undefined) { updates.push('status = ?'); params.push(status); }

    if (updates.length > 0) {
      params.push(id);
      await db.query(`UPDATE service_packages SET ${updates.join(', ')} WHERE id = ?`, params);
    }

    res.json({ success: true, message: 'Package updated successfully.' });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// TEAM MEMBER SKILLS MANAGEMENT
// ==========================================
async function getTeamSkills(req, res, next) {
  try {
    const user = req.user;
    const targetUserId = (user.role === 'ADMIN' && req.query.user_id) ? req.query.user_id : user.id;

    const [skills] = await db.query(`
      SELECT us.*, s.name AS service_name, s.icon AS service_icon, u.name AS user_name, u.email AS user_email
      FROM user_skills us
      JOIN services s ON us.service_code = s.code
      JOIN users u ON us.user_id = u.id
      WHERE us.user_id = ?
    `, [targetUserId]);

    res.json({ success: true, skills });
  } catch (err) {
    next(err);
  }
}

async function updateTeamSkills(req, res, next) {
  try {
    const { user_id, service_code, proficiency_level, custom_rate_usd, custom_rate_inr } = req.body;

    if (!user_id || !service_code) {
      return res.status(400).json({ success: false, message: 'User ID and service code are required.' });
    }

    const skillId = `usk-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;

    // Upsert skill
    const [existing] = await db.query(
      'SELECT id FROM user_skills WHERE user_id = ? AND service_code = ? LIMIT 1',
      [user_id, service_code]
    );

    if (existing && existing.length > 0) {
      await db.query(`
        UPDATE user_skills 
        SET proficiency_level = ?, custom_rate_usd = ?, custom_rate_inr = ?
        WHERE id = ?
      `, [
        proficiency_level || 'MID',
        custom_rate_usd ? parseFloat(custom_rate_usd) : null,
        custom_rate_inr ? parseFloat(custom_rate_inr) : null,
        existing[0].id
      ]);
    } else {
      await db.query(`
        INSERT INTO user_skills (id, user_id, service_code, proficiency_level, custom_rate_usd, custom_rate_inr)
        VALUES (?, ?, ?, ?, ?, ?)
      `, [
        skillId,
        user_id,
        service_code,
        proficiency_level || 'MID',
        custom_rate_usd ? parseFloat(custom_rate_usd) : null,
        custom_rate_inr ? parseFloat(custom_rate_inr) : null
      ]);
    }

    res.json({ success: true, message: 'Team member skill configuration updated.' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getServices,
  getPackageById,
  createPackage,
  updatePackage,
  getTeamSkills,
  updateTeamSkills
};
