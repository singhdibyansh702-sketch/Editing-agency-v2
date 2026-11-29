const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const config = require('../config');

// Safe loader for native sqlite3 (which can fail on different GLIBC linux versions)
let sqlite3 = null;
try {
  sqlite3 = require('sqlite3').verbose();
} catch (e) {
  console.warn(`[DB] Native sqlite3 addon unavailable (${e.message}). Will use pure WebAssembly sql.js fallback.`);
}

let initSqlJs = null;
try {
  initSqlJs = require('sql.js');
} catch (e) {
  // sql.js not installed
}

let activeDbType = 'mysql';
let mysqlPool = null;
let sqliteDb = null;

// Native SQLite3 Wrapper
class NativeSQLiteAdapter {
  constructor(dbPath) {
    this.db = new sqlite3.Database(dbPath);
  }

  run(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.run(sql, params, function (err) {
        if (err) return reject(err);
        resolve({ affectedRows: this.changes, insertId: this.lastID });
      });
    });
  }

  all(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.all(sql, params, (err, rows) => {
        if (err) return reject(err);
        resolve(rows || []);
      });
    });
  }

  exec(sql) {
    return new Promise((resolve, reject) => {
      this.db.exec(sql, (err) => {
        if (err) return reject(err);
        resolve();
      });
    });
  }
}

// Pure WebAssembly SQLite Wrapper (Immune to Linux GLIBC issues)
class WasmSQLiteAdapter {
  constructor(dbPath, SQL) {
    this.dbPath = dbPath;
    if (fs.existsSync(dbPath)) {
      try {
        const fileBuffer = fs.readFileSync(dbPath);
        this.db = new SQL.Database(fileBuffer);
      } catch {
        this.db = new SQL.Database();
      }
    } else {
      this.db = new SQL.Database();
    }
  }

  save() {
    try {
      const data = this.db.export();
      fs.writeFileSync(this.dbPath, Buffer.from(data));
    } catch (e) {
      console.warn('[DB] Disk persistence warning:', e.message);
    }
  }

  run(sql, params = []) {
    return new Promise((resolve, reject) => {
      try {
        this.db.run(sql, params);
        this.save();
        const changes = this.db.getRowsModified();
        resolve({ affectedRows: changes, insertId: 0 });
      } catch (err) {
        reject(err);
      }
    });
  }

  all(sql, params = []) {
    return new Promise((resolve, reject) => {
      try {
        const stmt = this.db.prepare(sql);
        stmt.bind(params);
        const rows = [];
        while (stmt.step()) {
          rows.push(stmt.getAsObject());
        }
        stmt.free();
        resolve(rows);
      } catch (err) {
        reject(err);
      }
    });
  }

  exec(sql) {
    return new Promise((resolve, reject) => {
      try {
        this.db.exec(sql);
        this.save();
        resolve();
      } catch (err) {
        reject(err);
      }
    });
  }
}

async function initDatabase() {
  // 1. Try MySQL connection first if configured
  if (config.db.type === 'mysql') {
    try {
      console.log(`[DB] Attempting connection to MySQL at ${config.db.host}:${config.db.port}...`);
      
      try {
        const rootConn = await mysql.createConnection({
          host: config.db.host,
          port: config.db.port,
          user: config.db.user,
          password: config.db.password,
          connectTimeout: 2000
        });
        await rootConn.query(`CREATE DATABASE IF NOT EXISTS \`${config.db.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
        await rootConn.end();
      } catch (dbErr) {
        // Continue to pool connection attempt
      }

      mysqlPool = mysql.createPool({
        host: config.db.host,
        port: config.db.port,
        user: config.db.user,
        password: config.db.password,
        database: config.db.database,
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
        connectTimeout: 2500
      });

      // Test ping
      const [test] = await mysqlPool.query('SELECT 1 AS val');
      if (test && test[0] && test[0].val === 1) {
        activeDbType = 'mysql';
        console.log(`[DB] Successfully connected to MySQL 8.0+ database: ${config.db.database}`);
        
        // Execute MySQL DDL migration
        const schemaPath = path.resolve(__dirname, '../../schema.sql');
        if (fs.existsSync(schemaPath)) {
          const schemaSql = fs.readFileSync(schemaPath, 'utf8');
          const statements = schemaSql
            .split(';')
            .map(s => s.trim())
            .filter(s => s.length > 0 && !s.startsWith('--') && !s.toLowerCase().startsWith('create database') && !s.toLowerCase().startsWith('use '));
          
          for (const statement of statements) {
            try {
              await mysqlPool.query(statement);
            } catch (stmtErr) {
              // Ignore duplicate errors during startup
            }
          }
        }

        // Apply schema migrations (new tables & columns) on MySQL
        await migrateSchema();
        return;
      }
    } catch (mysqlErr) {
      console.warn(`[DB] MySQL 8.0 server not reachable (${mysqlErr.message}). Switching gracefully to embedded Relational SQLite store.`);
    }
  }

  // 2. Embedded Relational SQLite
  activeDbType = 'sqlite';
  const dbDir = path.resolve(__dirname, '../../data');
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }
  const dbFilePath = path.join(dbDir, 'agency.sqlite');

  // Attempt native sqlite3 if binary loaded without GLIBC error
  if (sqlite3) {
    try {
      sqliteDb = new NativeSQLiteAdapter(dbFilePath);
      console.log(`[DB] Embedded Relational SQLite (native driver) active at: ${dbFilePath}`);
    } catch (err) {
      console.warn(`[DB] Native SQLite adapter init failed (${err.message}). Falling back to WebAssembly SQLite.`);
      sqliteDb = null;
    }
  }

  // If native sqlite3 failed or is absent, use WebAssembly sql.js
  if (!sqliteDb && initSqlJs) {
    const SQL = await initSqlJs();
    sqliteDb = new WasmSQLiteAdapter(dbFilePath, SQL);
    console.log(`[DB] Embedded Relational SQLite (WebAssembly engine) active at: ${dbFilePath}`);
  }

  if (!sqliteDb) {
    throw new Error('No database driver could be initialized.');
  }

  // Enable foreign keys
  await sqliteDb.run('PRAGMA foreign_keys = ON;');
  
  // Apply schema
  const schemaPath = path.resolve(__dirname, '../../schema_sqlite.sql');
  if (fs.existsSync(schemaPath)) {
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    await sqliteDb.exec(schemaSql);
  }

  // Safe migration for column additions on existing databases
  await migrateSchema();
}

async function migrateSchema() {
  const isMysql = activeDbType === 'mysql';

  const alterStatements = [
    // payments table additions
    `ALTER TABLE payments ADD COLUMN status TEXT NOT NULL DEFAULT 'VERIFIED'`,
    `ALTER TABLE payments ADD COLUMN payer_user_id TEXT DEFAULT NULL`,
    `ALTER TABLE payments ADD COLUMN receipt_url TEXT DEFAULT NULL`,
    `ALTER TABLE payments ADD COLUMN deduction_amount REAL NOT NULL DEFAULT 0.00`,
    `ALTER TABLE payments ADD COLUMN deduction_reason TEXT DEFAULT NULL`,
    `ALTER TABLE payments ADD COLUMN verified_at TEXT DEFAULT NULL`,
    `ALTER TABLE payments ADD COLUMN verified_by TEXT DEFAULT NULL`,

    // projects table additions
    `ALTER TABLE projects ADD COLUMN client_approved_at TEXT DEFAULT NULL`,
    `ALTER TABLE projects ADD COLUMN client_revision_notes TEXT DEFAULT NULL`,
    `ALTER TABLE projects ADD COLUMN advance_payment_status TEXT NOT NULL DEFAULT 'NONE'`,
    `ALTER TABLE projects ADD COLUMN service_code TEXT NOT NULL DEFAULT 'VIDEO_EDITING'`,
    `ALTER TABLE projects ADD COLUMN package_id TEXT DEFAULT NULL`,
    `ALTER TABLE projects ADD COLUMN team_member_id TEXT DEFAULT NULL`,
    `ALTER TABLE projects ADD COLUMN team_payout REAL NOT NULL DEFAULT 0.00`,
    `ALTER TABLE projects ADD COLUMN is_recurring INTEGER NOT NULL DEFAULT 0`
  ];

  for (const stmt of alterStatements) {
    try {
      await query(stmt);
    } catch {
      // Column may already exist
    }
  }

  try {
    await query(`CREATE INDEX IF NOT EXISTS idx_payments_status ON payments (status)`);
    await query(`CREATE INDEX IF NOT EXISTS idx_proj_service ON projects (service_code)`);
    await query(`CREATE INDEX IF NOT EXISTS idx_proj_team ON projects (team_member_id)`);
  } catch {}

  // CineFlow Creative Showcase Tables Migration
  const createPortfolioTable = isMysql
    ? `CREATE TABLE IF NOT EXISTS \`portfolio_items\` (
        \`id\` VARCHAR(64) NOT NULL,
        \`editor_id\` VARCHAR(64) NOT NULL,
        \`title\` VARCHAR(255) NOT NULL,
        \`description\` TEXT NULL,
        \`category\` VARCHAR(64) NOT NULL,
        \`editing_style\` VARCHAR(64) NOT NULL,
        \`video_url\` TEXT NOT NULL,
        \`video_storage_path\` VARCHAR(512) NULL,
        \`thumbnail_url\` TEXT NULL,
        \`tags\` VARCHAR(512) NULL,
        \`software_used\` VARCHAR(255) NULL,
        \`approval_status\` VARCHAR(32) NOT NULL DEFAULT 'Pending Review',
        \`admin_review_notes\` TEXT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`),
        INDEX \`idx_portfolio_editor\` (\`editor_id\`),
        INDEX \`idx_portfolio_status\` (\`approval_status\`),
        INDEX \`idx_portfolio_category\` (\`category\`),
        INDEX \`idx_portfolio_style\` (\`editing_style\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`
    : `CREATE TABLE IF NOT EXISTS \`portfolio_items\` (
        \`id\` TEXT PRIMARY KEY,
        \`editor_id\` TEXT NOT NULL,
        \`title\` TEXT NOT NULL,
        \`description\` TEXT DEFAULT NULL,
        \`category\` TEXT NOT NULL,
        \`editing_style\` TEXT NOT NULL,
        \`video_url\` TEXT NOT NULL,
        \`video_storage_path\` TEXT DEFAULT NULL,
        \`thumbnail_url\` TEXT DEFAULT NULL,
        \`tags\` TEXT DEFAULT NULL,
        \`software_used\` TEXT DEFAULT NULL,
        \`approval_status\` TEXT NOT NULL DEFAULT 'Pending Review',
        \`admin_review_notes\` TEXT DEFAULT NULL,
        \`created_at\` TEXT NOT NULL DEFAULT (datetime('now')),
        \`updated_at\` TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (\`editor_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE
      );`;

  const createShowcaseRequestsTable = isMysql
    ? `CREATE TABLE IF NOT EXISTS \`showcase_requests\` (
        \`id\` VARCHAR(64) NOT NULL,
        \`client_id\` VARCHAR(64) NOT NULL,
        \`portfolio_item_id\` VARCHAR(64) NOT NULL,
        \`title\` VARCHAR(255) NOT NULL,
        \`description\` TEXT NOT NULL,
        \`deadline\` VARCHAR(64) NULL,
        \`additional_instructions\` TEXT NULL,
        \`reference_link\` TEXT NULL,
        \`status\` VARCHAR(64) NOT NULL DEFAULT 'Pending Admin Review',
        \`converted_project_id\` VARCHAR(64) NULL,
        \`admin_notes\` TEXT NULL,
        \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`),
        INDEX \`idx_showcase_client\` (\`client_id\`),
        INDEX \`idx_showcase_portfolio\` (\`portfolio_item_id\`),
        INDEX \`idx_showcase_status\` (\`status\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`
    : `CREATE TABLE IF NOT EXISTS \`showcase_requests\` (
        \`id\` TEXT PRIMARY KEY,
        \`client_id\` TEXT NOT NULL,
        \`portfolio_item_id\` TEXT NOT NULL,
        \`title\` TEXT NOT NULL,
        \`description\` TEXT NOT NULL,
        \`deadline\` TEXT DEFAULT NULL,
        \`additional_instructions\` TEXT DEFAULT NULL,
        \`reference_link\` TEXT DEFAULT NULL,
        \`status\` TEXT NOT NULL DEFAULT 'Pending Admin Review',
        \`converted_project_id\` TEXT DEFAULT NULL,
        \`admin_notes\` TEXT DEFAULT NULL,
        \`created_at\` TEXT NOT NULL DEFAULT (datetime('now')),
        \`updated_at\` TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (\`client_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE,
        FOREIGN KEY (\`portfolio_item_id\`) REFERENCES \`portfolio_items\` (\`id\`) ON DELETE CASCADE,
        FOREIGN KEY (\`converted_project_id\`) REFERENCES \`projects\` (\`id\`) ON DELETE SET NULL
      );`;

  try {
    await query(createPortfolioTable);
    await query(createShowcaseRequestsTable);
    if (!isMysql) {
      await query(`CREATE INDEX IF NOT EXISTS idx_portfolio_editor ON portfolio_items (editor_id)`);
      await query(`CREATE INDEX IF NOT EXISTS idx_portfolio_status ON portfolio_items (approval_status)`);
      await query(`CREATE INDEX IF NOT EXISTS idx_portfolio_category ON portfolio_items (category)`);
      await query(`CREATE INDEX IF NOT EXISTS idx_portfolio_style ON portfolio_items (editing_style)`);
      await query(`CREATE INDEX IF NOT EXISTS idx_showcase_client ON showcase_requests (client_id)`);
      await query(`CREATE INDEX IF NOT EXISTS idx_showcase_portfolio ON showcase_requests (portfolio_item_id)`);
      await query(`CREATE INDEX IF NOT EXISTS idx_showcase_status ON showcase_requests (status)`);
    }
  } catch (err) {
    console.warn('[DB] Showcase table migration warning:', err.message);
  }

  // ========================================================
  // Multi-Service Agency Architecture Tables Migration
  // ========================================================
  try {
    // 1. Services
    await query(isMysql
      ? `CREATE TABLE IF NOT EXISTS \`services\` (
          \`id\` VARCHAR(64) NOT NULL,
          \`code\` VARCHAR(50) NOT NULL UNIQUE,
          \`name\` VARCHAR(150) NOT NULL,
          \`description\` TEXT NULL,
          \`icon\` VARCHAR(50) NOT NULL DEFAULT 'folder',
          \`status\` VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
          \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (\`id\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`
      : `CREATE TABLE IF NOT EXISTS \`services\` (
          \`id\` TEXT PRIMARY KEY,
          \`code\` TEXT NOT NULL UNIQUE,
          \`name\` TEXT NOT NULL,
          \`description\` TEXT DEFAULT NULL,
          \`icon\` TEXT NOT NULL DEFAULT 'folder',
          \`status\` TEXT NOT NULL DEFAULT 'ACTIVE',
          \`created_at\` TEXT NOT NULL DEFAULT (datetime('now'))
        );`
    );

    // 2. Service Packages
    await query(isMysql
      ? `CREATE TABLE IF NOT EXISTS \`service_packages\` (
          \`id\` VARCHAR(64) NOT NULL,
          \`service_id\` VARCHAR(64) NOT NULL,
          \`title\` VARCHAR(255) NOT NULL,
          \`description\` TEXT NULL,
          \`base_price_usd\` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
          \`base_price_inr\` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
          \`estimated_delivery_days\` INT NOT NULL DEFAULT 3,
          \`is_popular\` TINYINT(1) NOT NULL DEFAULT 0,
          \`status\` VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
          \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (\`id\`),
          INDEX \`idx_pkg_service\` (\`service_id\`),
          FOREIGN KEY (\`service_id\`) REFERENCES \`services\` (\`id\`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`
      : `CREATE TABLE IF NOT EXISTS \`service_packages\` (
          \`id\` TEXT PRIMARY KEY,
          \`service_id\` TEXT NOT NULL,
          \`title\` TEXT NOT NULL,
          \`description\` TEXT DEFAULT NULL,
          \`base_price_usd\` REAL NOT NULL DEFAULT 0.00,
          \`base_price_inr\` REAL NOT NULL DEFAULT 0.00,
          \`estimated_delivery_days\` INTEGER NOT NULL DEFAULT 3,
          \`is_popular\` INTEGER NOT NULL DEFAULT 0,
          \`status\` TEXT NOT NULL DEFAULT 'ACTIVE',
          \`created_at\` TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (\`service_id\`) REFERENCES \`services\` (\`id\`) ON DELETE CASCADE
        );`
    );

    // 3. User Skills
    await query(isMysql
      ? `CREATE TABLE IF NOT EXISTS \`user_skills\` (
          \`id\` VARCHAR(64) NOT NULL,
          \`user_id\` VARCHAR(64) NOT NULL,
          \`service_code\` VARCHAR(50) NOT NULL,
          \`proficiency_level\` VARCHAR(20) NOT NULL DEFAULT 'MID',
          \`custom_rate_usd\` DECIMAL(12,2) DEFAULT NULL,
          \`custom_rate_inr\` DECIMAL(12,2) DEFAULT NULL,
          \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (\`id\`),
          UNIQUE KEY \`uk_user_service\` (\`user_id\`, \`service_code\`),
          FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`
      : `CREATE TABLE IF NOT EXISTS \`user_skills\` (
          \`id\` TEXT PRIMARY KEY,
          \`user_id\` TEXT NOT NULL,
          \`service_code\` TEXT NOT NULL,
          \`proficiency_level\` TEXT NOT NULL DEFAULT 'MID',
          \`custom_rate_usd\` REAL DEFAULT NULL,
          \`custom_rate_inr\` REAL DEFAULT NULL,
          \`created_at\` TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE (\`user_id\`, \`service_code\`),
          FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE
        );`
    );

    // 4. Video Project Details
    await query(isMysql
      ? `CREATE TABLE IF NOT EXISTS \`video_project_details\` (
          \`project_id\` VARCHAR(64) NOT NULL,
          \`aspect_ratio\` VARCHAR(20) NOT NULL DEFAULT '16:9',
          \`target_duration\` VARCHAR(50) NULL,
          \`raw_footage_url\` VARCHAR(1000) NULL,
          \`audio_specs\` VARCHAR(255) DEFAULT '-14 LUFS standard broadcast',
          \`captions_required\` TINYINT(1) NOT NULL DEFAULT 1,
          PRIMARY KEY (\`project_id\`),
          FOREIGN KEY (\`project_id\`) REFERENCES \`projects\` (\`id\`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`
      : `CREATE TABLE IF NOT EXISTS \`video_project_details\` (
          \`project_id\` TEXT PRIMARY KEY,
          \`aspect_ratio\` TEXT NOT NULL DEFAULT '16:9',
          \`target_duration\` TEXT DEFAULT NULL,
          \`raw_footage_url\` TEXT DEFAULT NULL,
          \`audio_specs\` TEXT DEFAULT '-14 LUFS standard broadcast',
          \`captions_required\` INTEGER NOT NULL DEFAULT 1,
          FOREIGN KEY (\`project_id\`) REFERENCES \`projects\` (\`id\`) ON DELETE CASCADE
        );`
    );

    // 5. Website Project Details
    await query(isMysql
      ? `CREATE TABLE IF NOT EXISTS \`website_project_details\` (
          \`project_id\` VARCHAR(64) NOT NULL,
          \`website_type\` VARCHAR(100) NOT NULL,
          \`page_count\` INT NOT NULL DEFAULT 1,
          \`tech_stack\` VARCHAR(255) DEFAULT 'React, Node.js, Tailwind CSS',
          \`figma_url\` VARCHAR(1000) NULL,
          \`content_provided\` VARCHAR(50) NOT NULL DEFAULT 'CLIENT_PROVIDED',
          \`domain_name\` VARCHAR(255) NULL,
          \`domain_status\` VARCHAR(50) NOT NULL DEFAULT 'ALREADY_OWNED',
          \`hosting_provider\` VARCHAR(100) DEFAULT 'Vercel / Cloudflare',
          \`repository_url\` VARCHAR(1000) NULL,
          \`staging_url\` VARCHAR(1000) NULL,
          \`production_url\` VARCHAR(1000) NULL,
          PRIMARY KEY (\`project_id\`),
          FOREIGN KEY (\`project_id\`) REFERENCES \`projects\` (\`id\`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`
      : `CREATE TABLE IF NOT EXISTS \`website_project_details\` (
          \`project_id\` TEXT PRIMARY KEY,
          \`website_type\` TEXT NOT NULL,
          \`page_count\` INTEGER NOT NULL DEFAULT 1,
          \`tech_stack\` TEXT DEFAULT 'React, Node.js, Tailwind CSS',
          \`figma_url\` TEXT DEFAULT NULL,
          \`content_provided\` TEXT NOT NULL DEFAULT 'CLIENT_PROVIDED',
          \`domain_name\` TEXT DEFAULT NULL,
          \`domain_status\` TEXT NOT NULL DEFAULT 'ALREADY_OWNED',
          \`hosting_provider\` TEXT DEFAULT 'Vercel / Cloudflare',
          \`repository_url\` TEXT DEFAULT NULL,
          \`staging_url\` TEXT DEFAULT NULL,
          \`production_url\` TEXT DEFAULT NULL,
          FOREIGN KEY (\`project_id\`) REFERENCES \`projects\` (\`id\`) ON DELETE CASCADE
        );`
    );

    // 6. Thumbnail Project Details
    await query(isMysql
      ? `CREATE TABLE IF NOT EXISTS \`thumbnail_project_details\` (
          \`project_id\` VARCHAR(64) NOT NULL,
          \`thumbnail_type\` VARCHAR(100) NOT NULL,
          \`quantity\` INT NOT NULL DEFAULT 1,
          \`title_hook_text\` VARCHAR(255) NOT NULL,
          \`brand_guidelines_url\` VARCHAR(1000) NULL,
          \`source_assets_url\` VARCHAR(1000) NULL,
          \`target_dimensions\` VARCHAR(50) NOT NULL DEFAULT '1280x720',
          \`ab_testing_variations\` TINYINT(1) NOT NULL DEFAULT 0,
          PRIMARY KEY (\`project_id\`),
          FOREIGN KEY (\`project_id\`) REFERENCES \`projects\` (\`id\`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`
      : `CREATE TABLE IF NOT EXISTS \`thumbnail_project_details\` (
          \`project_id\` TEXT PRIMARY KEY,
          \`thumbnail_type\` TEXT NOT NULL,
          \`quantity\` INTEGER NOT NULL DEFAULT 1,
          \`title_hook_text\` TEXT NOT NULL,
          \`brand_guidelines_url\` TEXT DEFAULT NULL,
          \`source_assets_url\` TEXT DEFAULT NULL,
          \`target_dimensions\` TEXT NOT NULL DEFAULT '1280x720',
          \`ab_testing_variations\` INTEGER NOT NULL DEFAULT 0,
          FOREIGN KEY (\`project_id\`) REFERENCES \`projects\` (\`id\`) ON DELETE CASCADE
        );`
    );

    // 7. Social Media Contracts
    await query(isMysql
      ? `CREATE TABLE IF NOT EXISTS \`social_media_contracts\` (
          \`id\` VARCHAR(64) NOT NULL,
          \`project_id\` VARCHAR(64) NOT NULL,
          \`client_id\` VARCHAR(64) NOT NULL,
          \`billing_interval\` VARCHAR(30) NOT NULL DEFAULT 'MONTHLY',
          \`monthly_fee\` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
          \`currency\` VARCHAR(10) NOT NULL DEFAULT 'USD',
          \`start_date\` VARCHAR(50) NOT NULL,
          \`next_billing_date\` VARCHAR(50) NOT NULL,
          \`contract_status\` VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
          \`quota_static_posts\` INT NOT NULL DEFAULT 12,
          \`quota_video_reels\` INT NOT NULL DEFAULT 4,
          \`quota_stories\` INT NOT NULL DEFAULT 8,
          \`target_platforms\` VARCHAR(255) NOT NULL DEFAULT 'Instagram, LinkedIn, YouTube',
          \`brand_voice_notes\` TEXT NULL,
          \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (\`id\`),
          INDEX \`idx_smc_client\` (\`client_id\`),
          INDEX \`idx_smc_project\` (\`project_id\`),
          FOREIGN KEY (\`project_id\`) REFERENCES \`projects\` (\`id\`) ON DELETE CASCADE,
          FOREIGN KEY (\`client_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`
      : `CREATE TABLE IF NOT EXISTS \`social_media_contracts\` (
          \`id\` TEXT PRIMARY KEY,
          \`project_id\` TEXT NOT NULL,
          \`client_id\` TEXT NOT NULL,
          \`billing_interval\` TEXT NOT NULL DEFAULT 'MONTHLY',
          \`monthly_fee\` REAL NOT NULL DEFAULT 0.00,
          \`currency\` TEXT NOT NULL DEFAULT 'USD',
          \`start_date\` TEXT NOT NULL,
          \`next_billing_date\` TEXT NOT NULL,
          \`contract_status\` TEXT NOT NULL DEFAULT 'ACTIVE',
          \`quota_static_posts\` INTEGER NOT NULL DEFAULT 12,
          \`quota_video_reels\` INTEGER NOT NULL DEFAULT 4,
          \`quota_stories\` INTEGER NOT NULL DEFAULT 8,
          \`target_platforms\` TEXT NOT NULL DEFAULT 'Instagram, LinkedIn, YouTube',
          \`brand_voice_notes\` TEXT DEFAULT NULL,
          \`created_at\` TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (\`project_id\`) REFERENCES \`projects\` (\`id\`) ON DELETE CASCADE,
          FOREIGN KEY (\`client_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE
        );`
    );

    // 8. Content Calendars
    await query(isMysql
      ? `CREATE TABLE IF NOT EXISTS \`content_calendars\` (
          \`id\` VARCHAR(64) NOT NULL,
          \`contract_id\` VARCHAR(64) NOT NULL,
          \`month\` INT NOT NULL,
          \`year\` INT NOT NULL,
          \`status\` VARCHAR(30) NOT NULL DEFAULT 'PLANNING',
          \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (\`id\`),
          UNIQUE KEY \`uk_contract_period\` (\`contract_id\`, \`month\`, \`year\`),
          FOREIGN KEY (\`contract_id\`) REFERENCES \`social_media_contracts\` (\`id\`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`
      : `CREATE TABLE IF NOT EXISTS \`content_calendars\` (
          \`id\` TEXT PRIMARY KEY,
          \`contract_id\` TEXT NOT NULL,
          \`month\` INTEGER NOT NULL,
          \`year\` INTEGER NOT NULL,
          \`status\` TEXT NOT NULL DEFAULT 'PLANNING',
          \`created_at\` TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE (\`contract_id\`, \`month\`, \`year\`),
          FOREIGN KEY (\`contract_id\`) REFERENCES \`social_media_contracts\` (\`id\`) ON DELETE CASCADE
        );`
    );

    // 9. Content Items
    await query(isMysql
      ? `CREATE TABLE IF NOT EXISTS \`content_items\` (
          \`id\` VARCHAR(64) NOT NULL,
          \`calendar_id\` VARCHAR(64) NOT NULL,
          \`title\` VARCHAR(255) NOT NULL,
          \`platform\` VARCHAR(50) NOT NULL,
          \`post_type\` VARCHAR(50) NOT NULL,
          \`caption\` TEXT NULL,
          \`hashtags\` TEXT NULL,
          \`media_asset_url\` VARCHAR(1000) NULL,
          \`scheduled_date\` VARCHAR(50) NOT NULL,
          \`status\` VARCHAR(50) NOT NULL DEFAULT 'DRAFT',
          \`client_feedback\` TEXT NULL,
          \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (\`id\`),
          INDEX \`idx_ci_calendar\` (\`calendar_id\`),
          INDEX \`idx_ci_status\` (\`status\`),
          FOREIGN KEY (\`calendar_id\`) REFERENCES \`content_calendars\` (\`id\`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`
      : `CREATE TABLE IF NOT EXISTS \`content_items\` (
          \`id\` TEXT PRIMARY KEY,
          \`calendar_id\` TEXT NOT NULL,
          \`title\` TEXT NOT NULL,
          \`platform\` TEXT NOT NULL,
          \`post_type\` TEXT NOT NULL,
          \`caption\` TEXT DEFAULT NULL,
          \`hashtags\` TEXT DEFAULT NULL,
          \`media_asset_url\` TEXT DEFAULT NULL,
          \`scheduled_date\` TEXT NOT NULL,
          \`status\` TEXT NOT NULL DEFAULT 'DRAFT',
          \`client_feedback\` TEXT DEFAULT NULL,
          \`created_at\` TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (\`calendar_id\`) REFERENCES \`content_calendars\` (\`id\`) ON DELETE CASCADE
        );`
    );

    // 10. Project Deliverables
    await query(isMysql
      ? `CREATE TABLE IF NOT EXISTS \`project_deliverables\` (
          \`id\` VARCHAR(64) NOT NULL,
          \`project_id\` VARCHAR(64) NOT NULL,
          \`author_user_id\` VARCHAR(64) NOT NULL,
          \`version_number\` INT NOT NULL DEFAULT 1,
          \`deliverable_type\` VARCHAR(50) NOT NULL,
          \`primary_url\` VARCHAR(1000) NOT NULL,
          \`preview_thumbnail_url\` VARCHAR(1000) NULL,
          \`notes\` TEXT NULL,
          \`approval_status\` VARCHAR(50) NOT NULL DEFAULT 'PENDING_ADMIN',
          \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (\`id\`),
          INDEX \`idx_pd_project\` (\`project_id\`),
          FOREIGN KEY (\`project_id\`) REFERENCES \`projects\` (\`id\`) ON DELETE CASCADE,
          FOREIGN KEY (\`author_user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`
      : `CREATE TABLE IF NOT EXISTS \`project_deliverables\` (
          \`id\` TEXT PRIMARY KEY,
          \`project_id\` TEXT NOT NULL,
          \`author_user_id\` TEXT NOT NULL,
          \`version_number\` INTEGER NOT NULL DEFAULT 1,
          \`deliverable_type\` TEXT NOT NULL,
          \`primary_url\` TEXT NOT NULL,
          \`preview_thumbnail_url\` TEXT DEFAULT NULL,
          \`notes\` TEXT DEFAULT NULL,
          \`approval_status\` TEXT NOT NULL DEFAULT 'PENDING_ADMIN',
          \`created_at\` TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (\`project_id\`) REFERENCES \`projects\` (\`id\`) ON DELETE CASCADE,
          FOREIGN KEY (\`author_user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE
        );`
    );

    // 11. Invoices
    await query(isMysql
      ? `CREATE TABLE IF NOT EXISTS \`invoices\` (
          \`id\` VARCHAR(64) NOT NULL,
          \`invoice_number\` VARCHAR(50) NOT NULL UNIQUE,
          \`project_id\` VARCHAR(64) NOT NULL,
          \`client_id\` VARCHAR(64) NOT NULL,
          \`amount\` DECIMAL(12,2) NOT NULL,
          \`currency\` VARCHAR(10) NOT NULL DEFAULT 'USD',
          \`status\` VARCHAR(30) NOT NULL DEFAULT 'ISSUED',
          \`due_date\` VARCHAR(50) NOT NULL,
          \`paid_at\` VARCHAR(50) NULL,
          \`payment_id\` VARCHAR(64) NULL,
          \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (\`id\`),
          INDEX \`idx_inv_client\` (\`client_id\`),
          INDEX \`idx_inv_project\` (\`project_id\`),
          FOREIGN KEY (\`project_id\`) REFERENCES \`projects\` (\`id\`) ON DELETE CASCADE,
          FOREIGN KEY (\`client_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`
      : `CREATE TABLE IF NOT EXISTS \`invoices\` (
          \`id\` TEXT PRIMARY KEY,
          \`invoice_number\` TEXT NOT NULL UNIQUE,
          \`project_id\` TEXT NOT NULL,
          \`client_id\` TEXT NOT NULL,
          \`amount\` REAL NOT NULL,
          \`currency\` TEXT NOT NULL DEFAULT 'USD',
          \`status\` TEXT NOT NULL DEFAULT 'ISSUED',
          \`due_date\` TEXT NOT NULL,
          \`paid_at\` TEXT DEFAULT NULL,
          \`payment_id\` TEXT DEFAULT NULL,
          \`created_at\` TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (\`project_id\`) REFERENCES \`projects\` (\`id\`) ON DELETE CASCADE,
          FOREIGN KEY (\`client_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE
        );`
    );

    // Backfill historical projects
    await query(`UPDATE projects SET service_code = 'VIDEO_EDITING' WHERE service_code IS NULL OR service_code = ''`);
    await query(`UPDATE projects SET team_member_id = editor_id, team_payout = editor_payment WHERE team_member_id IS NULL AND editor_id IS NOT NULL`);
  } catch (msErr) {
    console.warn('[DB] Multi-Service table migration warning:', msErr.message);
  }
}

/**
 * Universal Query Method
 */
async function query(sql, params = []) {
  if (activeDbType === 'mysql' && mysqlPool) {
    return await mysqlPool.query(sql, params);
  }

  const trimmed = sql.trim().toUpperCase();
  if (trimmed.startsWith('SELECT') || trimmed.startsWith('PRAGMA')) {
    const rows = await sqliteDb.all(sql, params);
    return [rows, []];
  } else {
    const result = await sqliteDb.run(sql, params);
    return [result, []];
  }
}

async function execute(sql, params = []) {
  return await query(sql, params);
}

function getDbType() {
  return activeDbType;
}

module.exports = {
  initDatabase,
  query,
  execute,
  getDbType
};
