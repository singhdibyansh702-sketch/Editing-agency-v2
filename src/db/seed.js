const bcrypt = require('bcryptjs');
const db = require('./index');

async function seedDatabase(force = false, isTest = false) {
  try {
    // Ensure database is initialized before querying
    await db.initDatabase();

    const adminHash = await bcrypt.hash('BADAL_12345', 10);
    const adminId = 'u-admin-001';

    // 1. Purge legacy demo users and demo data
    const demoEmails = [
      'editor1@videoagency.com',
      'editor2@videoagency.com',
      'client1@techflow.io',
      'client2@apexfitness.com'
    ];

    if (!isTest || force) {
      console.log('[Seed] Purging legacy demo accounts and demo data...');
      try {
        await db.query(`DELETE FROM users WHERE email IN ('editor1@videoagency.com', 'editor2@videoagency.com', 'client1@techflow.io', 'client2@apexfitness.com') OR id IN ('u-editor-001', 'u-editor-002', 'u-client-001', 'u-client-002')`);
        await db.query(`DELETE FROM client_profiles WHERE id IN ('cp-001', 'cp-002') OR user_id IN ('u-client-001', 'u-client-002')`);
        await db.query(`DELETE FROM editor_profiles WHERE id IN ('ep-001', 'ep-002') OR user_id IN ('u-editor-001', 'u-editor-002')`);
        await db.query(`DELETE FROM payments WHERE project_id IN ('prj-001', 'prj-002', 'prj-003', 'prj-004')`);
        await db.query(`DELETE FROM project_submissions WHERE project_id IN ('prj-001', 'prj-002', 'prj-003', 'prj-004')`);
        await db.query(`DELETE FROM direct_messages WHERE sender_id IN ('u-editor-001', 'u-editor-002', 'u-client-001', 'u-client-002') OR receiver_id IN ('u-editor-001', 'u-editor-002', 'u-client-001', 'u-client-002')`);
        await db.query(`DELETE FROM projects WHERE id IN ('prj-001', 'prj-002', 'prj-003', 'prj-004')`);
      } catch (purgeErr) {
        console.warn('[Seed] Warning during demo cleanup:', purgeErr.message);
      }
    }

    // 2. Ensure Admin Dibyansh is provisioned with password BADAL_12345
    const [existingAdmins] = await db.query('SELECT * FROM users WHERE role = "ADMIN" OR email = "admin@videoagency.com" OR id = ? LIMIT 1', [adminId]);

    if (existingAdmins && existingAdmins.length > 0) {
      await db.query(
        'UPDATE users SET name = ?, email = ?, password_hash = ?, status = "ACTIVE" WHERE id = ?',
        ['admin dibyansh', 'admin@videoagency.com', adminHash, existingAdmins[0].id]
      );
      console.log(`[Seed] Administrator updated to "admin dibyansh" with new credentials.`);
    } else {
      await db.query(
        'INSERT INTO users (id, email, password_hash, name, role, status) VALUES (?, ?, ?, ?, ?, ?)',
        [adminId, 'admin@videoagency.com', adminHash, 'admin dibyansh', 'ADMIN', 'ACTIVE']
      );
      console.log('[Seed] Admin "admin dibyansh" provisioned successfully.');
    }

    // 3. Ensure Kshitiz Singh (Editor) is permanently preserved across deployments
    const [existingKshitiz] = await db.query('SELECT * FROM users WHERE email = "kshitizs780@gmail.com" LIMIT 1');
    const kshitizHash = await bcrypt.hash('BADAL_12345', 10);
    const kshitizId = 'u-editor-kshitiz';

    if (!existingKshitiz || existingKshitiz.length === 0) {
      await db.query(
        'INSERT INTO users (id, email, password_hash, name, role, status) VALUES (?, ?, ?, ?, ?, ?)',
        [kshitizId, 'kshitizs780@gmail.com', kshitizHash, 'Kshitiz Singh', 'EDITOR', 'ACTIVE']
      );
      await db.query(
        'INSERT INTO editor_profiles (id, user_id, phone, skills, experience, portfolio_link, payment_rate, internal_notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        ['ep-kshitiz', kshitizId, '+919470437531', 'AFTER EFFECTS & PREMIER PRO', 'Professional Video Editor', 'https://iameditor.my.canva.site/', 0.00, 'Permanent editor account']
      );
      console.log('[Seed] Editor "Kshitiz Singh" permanently provisioned.');
    } else {
      // Keep password updated to BADAL_12345
      await db.query(
        'UPDATE users SET password_hash = ?, status = "ACTIVE" WHERE email = "kshitizs780@gmail.com"',
        [kshitizHash]
      );
    }

    // 4. Ensure demo 1 (Editor) is permanently preserved across deployments
    const [existingDemo1] = await db.query('SELECT * FROM users WHERE email = "demo1@gmail.com" LIMIT 1');
    const demo1Hash = await bcrypt.hash('BADAL_12345', 10);
    const demo1Id = 'u-editor-demo1';

    if (!existingDemo1 || existingDemo1.length === 0) {
      await db.query(
        'INSERT INTO users (id, email, password_hash, name, role, status) VALUES (?, ?, ?, ?, ?, ?)',
        [demo1Id, 'demo1@gmail.com', demo1Hash, 'demo 1', 'EDITOR', 'ACTIVE']
      );
      await db.query(
        'INSERT INTO editor_profiles (id, user_id, phone, skills, experience, portfolio_link, payment_rate, internal_notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        ['ep-demo1', demo1Id, '7977824229', 'capcut', 'Self-registered editor', 'https://docs.google.com/videos/d/1AZO6MMZzaqSopXy82mZYxvYSb13t0NhqEbhwxRUlCGk/edit?scene=id.p#scene=id.p', 0.00, 'Demo 1 editor account']
      );
      console.log('[Seed] Editor "demo 1" permanently provisioned.');
    } else {
      await db.query(
        'UPDATE users SET password_hash = ?, status = "ACTIVE" WHERE email = "demo1@gmail.com"',
        [demo1Hash]
      );
    }

    // 5. Ensure demo 2 (Client) is permanently preserved across deployments
    const [existingDemo2] = await db.query('SELECT * FROM users WHERE email = "demo2@gmail.com" LIMIT 1');
    const demo2Hash = await bcrypt.hash('BADAL_12345', 10);
    const demo2Id = 'u-client-demo2';

    if (!existingDemo2 || existingDemo2.length === 0) {
      await db.query(
        'INSERT INTO users (id, email, password_hash, name, role, status) VALUES (?, ?, ?, ?, ?, ?)',
        [demo2Id, 'demo2@gmail.com', demo2Hash, 'demo 2', 'CLIENT', 'ACTIVE']
      );
      await db.query(
        'INSERT INTO client_profiles (id, user_id, phone, company_name, notes) VALUES (?, ?, ?, ?, ?)',
        ['cp-demo2', demo2Id, '28920202', 'demo', 'Self-registered client']
      );
      console.log('[Seed] Client "demo 2" permanently provisioned.');
    } else {
      await db.query(
        'UPDATE users SET password_hash = ?, status = "ACTIVE" WHERE email = "demo2@gmail.com"',
        [demo2Hash]
      );
    }

    // 6. Ensure default CineFlow Creative Showcase samples are provisioned
    try {
      const [existingPortfolio] = await db.query('SELECT COUNT(*) as count FROM portfolio_items');
      const portCount = existingPortfolio && existingPortfolio[0] ? (existingPortfolio[0].count || 0) : 0;
      if (portCount === 0) {
      const showcaseSamples = [
        [
          'port-tokyo-cinematic',
          kshitizId,
          'Tokyo Nights: Cinematic Travel Visuals',
          'High-contrast teal & orange color grading, seamless speed ramps, sound design with atmospheric urban foley, and cinematic anamorphic framing.',
          'Cinematic',
          'Cinematic',
          'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
          'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=800&q=80',
          '4K, Color Grade, Sound Design, Travel, Transitions',
          'Premiere Pro, DaVinci Resolve',
          'Approved'
        ],
        [
          'port-tech-explainer',
          kshitizId,
          'Tech & AI Deep-Dive Video Explainer',
          'High-retention YouTube editing with kinetic typography, custom motion graphics callouts, paper tear textures, and sound design pacing.',
          'YouTube',
          'Fast-paced',
          'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
          'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=800&q=80',
          'Explainer, Motion Graphics, YouTube, Sound Effects',
          'After Effects, Premiere Pro',
          'Approved'
        ],
        [
          'port-viral-reels',
          demo1Id,
          'Viral High-Retention Vertical Short',
          '9:16 vertical edit with animated word-by-word subtitles, zoom punches, pop-up graphics, and beat-matched cuts designed for maximum watch time.',
          'Instagram Reels',
          'Subtitles and Captions',
          'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
          'https://images.unsplash.com/photo-1517838277536-f5f99be501cd?auto=format&fit=crop&w=800&q=80',
          'Reels, TikTok, Viral, Captions, 9:16',
          'CapCut, Premiere Pro',
          'Approved'
        ],
        [
          'port-founder-documentary',
          kshitizId,
          'Origin Story: Building from 0 to 1',
          'Story-driven documentary editing with archival b-roll pacing, cinematic score mixing, sound mastering (-14 LUFS), and subtle film grain emulation.',
          'Documentary',
          'Storytelling',
          'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
          'https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=800&q=80',
          'Documentary, Narrative, Color Grade, Audio Mix',
          'DaVinci Resolve, Premiere Pro',
          'Approved'
        ],
        [
          'port-ecommerce-commercial',
          demo1Id,
          'Apex Performance Apparel Launch Ad',
          'Punchy 30-second commercial with 3D product tracking, kinetic typography, dynamic sound design, and CTA bumper.',
          'Advertisement',
          'Commercial',
          'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/WeAreGoingOnBullrun.mp4',
          'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=800&q=80',
          'Commercial, Ad, Motion Design, Color Grading',
          'After Effects, DaVinci Resolve',
          'Approved'
        ]
      ];

      for (const s of showcaseSamples) {
        await db.query(
          `INSERT INTO portfolio_items (
            id, editor_id, title, description, category, editing_style,
            video_url, thumbnail_url, tags, software_used, approval_status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          s
        );
      }
      console.log('[Seed] Default CineFlow Creative Showcase samples provisioned.');
    }
  } catch (portErr) {
    console.warn('[Seed] Warning during showcase provisioning:', portErr.message);
  }

  // 7. Ensure default Service Catalogue is provisioned
  try {
    const [existingServices] = await db.query('SELECT COUNT(*) as count FROM services');
    const srvCount = existingServices && existingServices[0] ? (existingServices[0].count || 0) : 0;
    if (srvCount === 0) {
      const defaultServices = [
        ['srv-video', 'VIDEO_EDITING', 'Video Editing & Post-Production', 'High-retention social reels, long-form YouTube documentaries, podcasts, and commercial color grading.', 'video', 'ACTIVE'],
        ['srv-web', 'WEBSITE_DEV', 'Website Development & Engineering', 'Custom responsive SaaS landing pages, multi-page business websites, Shopify/e-commerce, and maintenance.', 'globe', 'ACTIVE'],
        ['srv-thumb', 'THUMBNAIL_DESIGN', 'Thumbnail & Graphic Design', 'High-CTR YouTube thumbnails, podcast cover art, social banners, and A/B test thumbnail packs.', 'image', 'ACTIVE'],
        ['srv-smm', 'SOCIAL_MEDIA', 'Social Media Management & Growth', 'Full-service monthly retainers: content calendars, static posts, viral reels, copy, and analytics reporting.', 'share-2', 'ACTIVE']
      ];

      for (const srv of defaultServices) {
        await db.query('INSERT INTO services (id, code, name, description, icon, status) VALUES (?, ?, ?, ?, ?, ?)', srv);
      }

      const defaultPackages = [
        // Video Editing Packages
        ['pkg-v-reels', 'srv-video', 'Instagram Reels & YouTube Shorts', 'Vertical 9:16 high-retention edit with animated subtitles, sound design, and b-roll cuts.', 40.00, 2500.00, 2, 1, 'ACTIVE'],
        ['pkg-v-long', 'srv-video', 'Long-Form YouTube Explainer / Documentary', 'Full YouTube edit with story pacing, custom motion graphics callouts, and sound mastering.', 150.00, 9000.00, 4, 1, 'ACTIVE'],
        ['pkg-v-podcast', 'srv-video', 'Multi-Cam Podcast / Vodcast', 'Multi-angle switching, speech leveling, intro/outro bumpers, and chapter marker setup.', 120.00, 7500.00, 3, 0, 'ACTIVE'],
        ['pkg-v-commercial', 'srv-video', 'Brand Commercial & Motion Graphics', 'Premium broadcast-quality commercial with custom grading, 3D element tracking, and sound FX.', 250.00, 16000.00, 5, 0, 'ACTIVE'],

        // Website Development Packages
        ['pkg-w-landing', 'srv-web', 'High-Converting SaaS Landing Page', 'Custom modern landing page built with React/Tailwind, mobile-first responsiveness, and SEO optimization.', 300.00, 20000.00, 5, 1, 'ACTIVE'],
        ['pkg-w-business', 'srv-web', 'Corporate Multi-Page Business Website', '5 to 8 page professional corporate portal with CMS integration, contact forms, and analytics.', 600.00, 40000.00, 10, 1, 'ACTIVE'],
        ['pkg-w-ecommerce', 'srv-web', 'E-Commerce & Online Storefront', 'Full-featured online store with payment gateway, product management, and shopping cart flow.', 900.00, 60000.00, 14, 0, 'ACTIVE'],
        ['pkg-w-maintenance', 'srv-web', 'Monthly Web Maintenance & SLA', 'Continuous security patches, uptime monitoring, speed optimization, and content updates.', 150.00, 10000.00, 30, 0, 'ACTIVE'],

        // Thumbnail Design Packages
        ['pkg-t-single', 'srv-thumb', 'Single High-CTR YouTube Thumbnail', 'Eye-catching 1280x720 thumbnail with expression enhancement, cutout compositing, and bold hooks.', 25.00, 1500.00, 1, 1, 'ACTIVE'],
        ['pkg-t-bundle-5', 'srv-thumb', '5x Viral Thumbnail Pack (A/B Test Ready)', 'Bundle of 5 diverse thumbnail concepts ready for YouTube A/B testing to maximize click-through rate.', 100.00, 6500.00, 3, 1, 'ACTIVE'],
        ['pkg-t-podcast', 'srv-thumb', 'Podcast Cover Art & Visual Identity', '3000x3000 Spotify and Apple Podcasts compliant cover art with distinctive typography.', 80.00, 5000.00, 2, 0, 'ACTIVE'],

        // Social Media Management Packages (Monthly Retainers)
        ['pkg-s-starter', 'srv-smm', 'Starter Growth: 12 Posts + 4 Reels / Mo', 'Monthly content calendar, 12 graphic carousels/posts, 4 edited short-form reels, and captions.', 400.00, 25000.00, 30, 1, 'ACTIVE'],
        ['pkg-s-scale', 'srv-smm', 'Full Growth: 20 Posts + 12 Reels + Engagement', 'Aggressive omnichannel growth: 20 static/carousel posts, 12 reels, community management, and monthly analytics.', 800.00, 5000.000, 30, 1, 'ACTIVE'],
        ['pkg-s-enterprise', 'srv-smm', 'Omnichannel Omnipresence & Ad Creatives', 'Comprehensive digital agency management across Instagram, LinkedIn, TikTok, and YouTube with monthly ROI reports.', 1500.00, 95000.00, 30, 0, 'ACTIVE']
      ];

      for (const pkg of defaultPackages) {
        await db.query(
          'INSERT INTO service_packages (id, service_id, title, description, base_price_usd, base_price_inr, estimated_delivery_days, is_popular, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          pkg
        );
      }
      console.log('[Seed] Default Multi-Service Catalogue provisioned.');
    }

    // Provision skills for existing team members
    const teamSkills = [
      ['usk-kshitiz-video', kshitizId, 'VIDEO_EDITING', 'SENIOR', 0.00, 0.00],
      ['usk-kshitiz-thumb', kshitizId, 'THUMBNAIL_DESIGN', 'MID', 0.00, 0.00],
      ['usk-demo1-video', demo1Id, 'VIDEO_EDITING', 'MID', 0.00, 0.00],
      ['usk-demo1-smm', demo1Id, 'SOCIAL_MEDIA', 'MID', 0.00, 0.00]
    ];
    for (const ts of teamSkills) {
      try {
        await db.query(
          'INSERT INTO user_skills (id, user_id, service_code, proficiency_level, custom_rate_usd, custom_rate_inr) VALUES (?, ?, ?, ?, ?, ?)',
          ts
        );
      } catch {}
    }
  } catch (srvErr) {
    console.warn('[Seed] Warning during service catalogue provisioning:', srvErr.message);
  }

    // If not in automated test mode, stop here: production stays clean!
    if (!isTest) {
      console.log('[Seed] Production database ready. All accounts synchronized.');
      return;
    }

    // ----------------------------------------------------
    // TEST RUNNER ONLY (isTest = true)
    // ----------------------------------------------------
    const editorHash = await bcrypt.hash('EditorPass123!', 10);
    const clientHash = await bcrypt.hash('ClientPass123!', 10);

    const editor1Id = 'u-editor-001';
    const editor2Id = 'u-editor-002';
    const client1Id = 'u-client-001';
    const client2Id = 'u-client-002';

    const testUsers = [
      [editor1Id, 'editor1@videoagency.com', editorHash, 'Liam Vance', 'EDITOR', 'ACTIVE'],
      [editor2Id, 'editor2@videoagency.com', editorHash, 'Sophia Ray', 'EDITOR', 'ACTIVE'],
      [client1Id, 'client1@techflow.io', clientHash, 'Marcus Brody', 'CLIENT', 'ACTIVE'],
      [client2Id, 'client2@apexfitness.com', clientHash, 'Elena Vance', 'CLIENT', 'ACTIVE'],
    ];

    for (const u of testUsers) {
      await db.query(
        'INSERT INTO users (id, email, password_hash, name, role, status) VALUES (?, ?, ?, ?, ?, ?)',
        u
      );
    }

    await db.query(
      'INSERT INTO client_profiles (id, user_id, phone, company_name, notes) VALUES (?, ?, ?, ?, ?)',
      ['cp-001', client1Id, '+1 (555) 234-5678', 'TechFlow Media', 'High-growth tech SaaS and developer review channel. Bi-weekly releases.']
    );
    await db.query(
      'INSERT INTO client_profiles (id, user_id, phone, company_name, notes) VALUES (?, ?, ?, ?, ?)',
      ['cp-002', client2Id, '+1 (555) 876-5432', 'Apex Athletics', 'Performance fitness brand. High demand for vertical reels and fast-paced brand spots.']
    );

    await db.query(
      'INSERT INTO editor_profiles (id, user_id, phone, skills, experience, portfolio_link, payment_rate, internal_notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [
        'ep-001',
        editor1Id,
        '+1 (555) 444-1122',
        'Premiere Pro, After Effects, DaVinci Resolve, Motion Design, Sound Mixing',
        '6+ Years, Lead YouTube & Motion Specialist',
        'https://vimeo.com/liamvance-edits',
        45.00,
        'Top tier motion design, fast turnaround, exceptional pacing.'
      ]
    );
    await db.query(
      'INSERT INTO editor_profiles (id, user_id, phone, skills, experience, portfolio_link, payment_rate, internal_notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [
        'ep-002',
        editor2Id,
        '+1 (555) 444-2233',
        'Final Cut Pro, Premiere Pro, Color Grading, TikTok/Reels Pacing, Subtitles',
        '4 Years, Commercial & Short-Form Specialist',
        'https://behance.net/sophiaray_edits',
        35.00,
        'Expert in viral short-form retention, hooks, dynamic captions and audio sync.'
      ]
    );

    const testProjects = [
      [
        'prj-001',
        'PRJ-1001',
        'TechFlow AI Assistant SaaS Showcase (4K)',
        'High-energy product overview highlighting automated multi-agent features, slick UI zooms, and custom sound design.',
        'SaaS Showcase',
        'Include 3D camera tracker titles, subtle sound fx on interface clicks, 4K Rec.709 color grade.',
        'https://drive.google.com/drive/folders/1aBcDeFgHiJkLmNoPqRsTuVwXyZ',
        'https://docs.google.com/document/d/1tEChFlOw-sPec-dOc',
        'USD',
        750.00,
        700.00,
        'Budget negotiated; includes 2 revision rounds and 4K color grade',
        client1Id,
        editor1Id,
        350.00,
        'In Progress',
        new Date(Date.now() + 5 * 24 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' '),
        new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' '),
        null
      ],
      [
        'prj-002',
        'PRJ-1002',
        'Apex Athletics Summer Launch Commercial & 3x Reels',
        'Brand film for gym wear launch plus 3 high-impact vertical cutdowns for Instagram & TikTok.',
        'Commercial',
        'Fast rhythmic cuts to the beat, heavy bass drops, bold typography, speed ramps on athlete sprints.',
        'https://drive.google.com/drive/folders/2bCdEfGhIjKlMnOpQrStUvWxYz',
        'https://docs.google.com/document/d/2aPexAthletics-Commercial-Brief',
        'INR',
        45000.00,
        42000.00,
        'Special package rate confirmed for 60s main master cut + 3 distinct vertical reels',
        client2Id,
        editor2Id,
        22000.00,
        'Submitted for Review',
        new Date(Date.now() + 2 * 24 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' '),
        new Date(Date.now() - 4 * 24 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' '),
        null
      ],
      [
        'prj-003',
        'PRJ-1003',
        'NextGen Cloud Architecture YouTube Explainer',
        'Comprehensive 12-minute deep-dive breakdown of modern serverless infrastructure.',
        'YouTube Explainer',
        'Clean animated diagrams, lower thirds, engaging retention b-roll, high retention chapter cuts.',
        'https://drive.google.com/drive/folders/3cDeFgHiJkLmNoPqRsTuVwXyZa',
        'https://docs.google.com/document/d/3cNextGenBrief',
        'USD',
        500.00,
        500.00,
        'Agreed as quoted with final ProRes 422 delivery',
        client1Id,
        editor1Id,
        260.00,
        'Completed',
        new Date(Date.now() - 1 * 24 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' '),
        new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' '),
        'https://drive.google.com/drive/folders/1NextGenCloudFinalDeliveryMasters'
      ],
      [
        'prj-004',
        'PRJ-1004',
        'High-Intensity Hybrid Training Masterclass Module 1',
        'First episode of 5-part training course for elite athletes with voiceover and dual camera angles.',
        'Documentary',
        'Maintain natural skin tones, smooth audio leveling between two lavalier mics, clean chapter title cards.',
        'https://drive.google.com/drive/folders/4dEfGhIjKlMnOpQrStUvWxYzb',
        'https://docs.google.com/document/d/4dMasterclassBrief',
        'INR',
        28000.00,
        0.00,
        null,
        client2Id,
        null,
        0.00,
        'Pending Approval',
        new Date(Date.now() + 8 * 24 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' '),
        null,
        null
      ]
    ];

    for (const p of testProjects) {
      await db.query(
        `INSERT INTO projects (
          id, project_code, title, description, video_type, editing_requirements,
          reference_link, spec_doc_url, currency, client_budget, client_price,
          admin_quote_note, client_id, editor_id, editor_payment, status,
          deadline, start_date, final_delivery_link
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        p
      );
    }

    await db.query(
      `INSERT INTO project_submissions (id, project_id, editor_id, submission_link, notes, version, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        'sub-001',
        'prj-002',
        editor2Id,
        'https://drive.google.com/file/d/1_Apex_Summer_Cut1_Master/view',
        'Rough cut 1 complete! Main 60s film and 3 vertical cuts uploaded with audio mix at -14 LUFS. Please review intro pacing.',
        1,
        'PENDING_REVIEW'
      ]
    );

    const payments = [
      ['pmt-001', 'prj-001', 'CLIENT_PAYMENT', 350.00, 'USD', 'Stripe', new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' '), 'ch_3N1aBcDeFgHiJkLm', '50% upfront deposit'],
      ['pmt-002', 'prj-002', 'CLIENT_PAYMENT', 42000.00, 'INR', 'UPI / GPay / IMPS', new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' '), 'UPI-8849201948', 'Full payment received upfront via UPI'],
      ['pmt-003', 'prj-002', 'EDITOR_PAYMENT', 10000.00, 'INR', 'Bank Wire / ACH', new Date(Date.now() - 1 * 24 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' '), 'IMPS-77492100', 'Partial milestone payout to Sophia Ray'],
      ['pmt-004', 'prj-003', 'CLIENT_PAYMENT', 500.00, 'USD', 'PayPal', new Date(Date.now() - 6 * 24 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' '), 'PP-9948201', 'Paid in full on project booking'],
      ['pmt-005', 'prj-003', 'EDITOR_PAYMENT', 260.00, 'USD', 'Wise', new Date(Date.now() - 1 * 24 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' '), 'WISE-112849', 'Final payout settled for PRJ-1003']
    ];

    for (const pmt of payments) {
      await db.query(
        'INSERT INTO payments (id, project_id, type, amount, currency, payment_method, payment_date, reference_id, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        pmt
      );
    }

    const messages = [
      [
        'msg-001',
        client1Id,
        adminId,
        'prj-001',
        'Hi Admin! Just uploaded the raw footage for the AI Assistant showcase. Can we ensure the intro hook has that crisp 3D UI tracker zoom?',
        1,
        new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ')
      ],
      [
        'msg-002',
        adminId,
        client1Id,
        'prj-001',
        'Hey Marcus! Absolutely. The spec doc is confirmed and our motion team is already setting up the 3D title trackers.',
        1,
        new Date(Date.now() - 1 * 24 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ')
      ],
      [
        'msg-003',
        editor2Id,
        adminId,
        'prj-002',
        'Hey Admin, Cut 1 for the Apex Athletics Commercial is ready and submitted in the portal.',
        1,
        new Date(Date.now() - 12 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ')
      ],
      [
        'msg-004',
        adminId,
        editor2Id,
        'prj-002',
        'Reviewing now Sophia! Pacing looks fantastic, loving the beat drops.',
        0,
        new Date(Date.now() - 6 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ')
      ]
    ];

    for (const m of messages) {
      await db.query(
        'INSERT INTO direct_messages (id, sender_id, receiver_id, project_id, message, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        m
      );
    }

    console.log('[Seed] Test runner fixture records populated.');
  } catch (err) {
    console.error('[Seed] Error seeding database:', err);
  }
}

module.exports = { seedDatabase };
