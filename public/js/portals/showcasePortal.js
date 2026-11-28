/**
 * CineFlow Creative Showcase & Portfolio Portal Controller
 * - Client: Unified agency discovery gallery, responsive video viewer, and "Request Similar Editing" flow.
 * - Editor: Portfolio upload and submission management, approval status, and feedback.
 * - Admin: Submissions moderation (approve, reject, edit) and client showcase inquiry management.
 * 
 * STRICT PRIVACY: Client views NEVER receive or expose editor identities or direct contact info.
 */

const ShowcasePortal = {
  currentCategory: 'ALL',
  currentStyle: 'ALL',
  searchQuery: '',
  activeClientTab: 'explore', // 'explore' or 'my_requests'
  activeAdminTab: 'submissions', // 'submissions' or 'requests'
  editorFilterStatus: 'ALL',
  adminFilterStatus: 'ALL',
  cachedItems: [],
  categories: [],
  styles: [],

  // Helper: Safely generate responsive HTML5 video or iframe embed
  renderVideoEmbed(videoUrl) {
    if (!videoUrl) {
      return `<div style="text-align:center;padding:40px;color:var(--text-muted)">No video source link provided.</div>`;
    }

    const trimmed = videoUrl.trim();

    // YouTube parser
    const ytMatch = trimmed.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i);
    if (ytMatch && ytMatch[1]) {
      return `
        <div class="video-player-frame">
          <iframe 
            src="https://www.youtube-nocookie.com/embed/${ytMatch[1]}?autoplay=1&rel=0&modestbranding=1" 
            title="Video Sample" 
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" 
            allowfullscreen>
          </iframe>
        </div>
      `;
    }

    // Vimeo parser
    const vimeoMatch = trimmed.match(/(?:vimeo\.com\/(?:channels\/(?:\w+\/)?|groups\/([^\/]*)\/videos\/|album\/(\d+)\/video\/|)(\d+))/i);
    if (vimeoMatch && vimeoMatch[3]) {
      return `
        <div class="video-player-frame">
          <iframe 
            src="https://player.vimeo.com/video/${vimeoMatch[3]}?autoplay=1" 
            title="Video Sample" 
            allow="autoplay; fullscreen; picture-in-picture" 
            allowfullscreen>
          </iframe>
        </div>
      `;
    }

    // Google Drive Preview parser
    if (trimmed.includes('drive.google.com')) {
      const driveEmbedUrl = trimmed.replace(/\/view(\?.*)?$/, '/preview').replace(/\/edit(\?.*)?$/, '/preview');
      return `
        <div class="video-player-frame">
          <iframe src="${driveEmbedUrl}" title="Video Sample" allow="autoplay; fullscreen"></iframe>
        </div>
      `;
    }

    // Direct MP4 / WebM video tag
    return `
      <div class="video-player-frame">
        <video controls autoplay playsinline controlsList="nodownload" poster="">
          <source src="${trimmed}" type="video/mp4">
          <source src="${trimmed}" type="video/webm">
          Your browser does not support HTML5 video preview.
        </video>
      </div>
    `;
  },

  // =========================================================================
  // 1. CLIENT SHOWCASE VIEW ("Explore Work" / "Showcase")
  // =========================================================================
  async render(container) {
    container.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;flex-wrap:wrap;gap:12px">
        <div>
          <h1 class="page-title">CineFlow Creative Showcase</h1>
          <p class="card-subtitle">Discover signature editing styles from agency editors. Request tailored video production inspired by any sample.</p>
        </div>

        <div style="display:flex;gap:10px">
          <button class="btn ${this.activeClientTab === 'explore' ? 'btn-primary' : 'btn-outline'}" onclick="ShowcasePortal.setClientTab('explore')">
            <i data-lucide="compass" style="width:16px;height:16px"></i> Explore Work
          </button>
          <button class="btn ${this.activeClientTab === 'my_requests' ? 'btn-primary' : 'btn-outline'}" onclick="ShowcasePortal.setClientTab('my_requests')">
            <i data-lucide="sparkles" style="width:16px;height:16px"></i> My Style Inquiries
          </button>
        </div>
      </div>

      <div id="showcase-content-view">Loading showcase gallery...</div>
    `;

    if (window.lucide) window.lucide.createIcons();
    await this.loadClientView();
  },

  async setClientTab(tab) {
    this.activeClientTab = tab;
    const container = document.getElementById('main-content-view');
    if (container) this.render(container);
  },

  async loadClientView() {
    const wrap = document.getElementById('showcase-content-view');
    if (!wrap) return;

    if (this.activeClientTab === 'my_requests') {
      await this.loadClientInquiries(wrap);
      return;
    }

    try {
      const res = await API.get('/portfolio');
      this.cachedItems = res.items || [];
      this.categories = res.categories || [];
      this.styles = res.styles || [];

      wrap.innerHTML = `
        <!-- Filter Controls Bar -->
        <div class="card" style="margin-bottom:22px;padding:18px">
          <div style="display:flex;gap:12px;margin-bottom:14px;flex-wrap:wrap;align-items:center">
            <div style="flex:1;min-width:240px;position:relative">
              <i data-lucide="search" style="position:absolute;left:14px;top:50%;transform:translateY(-50%);width:16px;height:16px;color:var(--text-muted)"></i>
              <input 
                type="text" 
                id="showcase-search-input" 
                class="form-control" 
                style="padding-left:38px" 
                placeholder="Search styles, keywords, software, or video types..." 
                value="${this.searchQuery}"
                oninput="ShowcasePortal.handleSearch(this.value)">
            </div>

            <div style="min-width:180px">
              <select id="showcase-style-select" class="form-control" onchange="ShowcasePortal.handleStyleFilter(this.value)">
                <option value="ALL">All Editing Styles</option>
                ${this.styles.map(s => `<option value="${s}" ${this.currentStyle === s ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
            </div>
          </div>

          <!-- Category Pills -->
          <div class="showcase-pill-filter">
            <button class="showcase-pill-btn ${this.currentCategory === 'ALL' ? 'active' : ''}" onclick="ShowcasePortal.handleCategoryFilter('ALL')">
              All Categories
            </button>
            ${this.categories.map(c => `
              <button class="showcase-pill-btn ${this.currentCategory === c ? 'active' : ''}" onclick="ShowcasePortal.handleCategoryFilter('${c}')">
                ${c}
              </button>
            `).join('')}
          </div>
        </div>

        <!-- Video Gallery Grid -->
        <div id="showcase-gallery-grid"></div>
      `;

      if (window.lucide) window.lucide.createIcons();
      this.renderFilteredGallery();
    } catch (err) {
      console.error(err);
      wrap.innerHTML = `<div style="text-align:center;padding:40px;color:var(--accent-danger)">Failed to load showcase gallery: ${err.message}</div>`;
    }
  },

  renderFilteredGallery() {
    const gridEl = document.getElementById('showcase-gallery-grid');
    if (!gridEl) return;

    let items = this.cachedItems;

    // Filter by Category
    if (this.currentCategory !== 'ALL') {
      items = items.filter(i => i.category === this.currentCategory);
    }

    // Filter by Style
    if (this.currentStyle !== 'ALL') {
      items = items.filter(i => i.editing_style === this.currentStyle);
    }

    // Filter by Search Query
    if (this.searchQuery && this.searchQuery.trim()) {
      const q = this.searchQuery.trim().toLowerCase();
      items = items.filter(i => 
        (i.title && i.title.toLowerCase().includes(q)) ||
        (i.description && i.description.toLowerCase().includes(q)) ||
        (i.tags && i.tags.toLowerCase().includes(q)) ||
        (i.software_used && i.software_used.toLowerCase().includes(q)) ||
        (i.category && i.category.toLowerCase().includes(q)) ||
        (i.editing_style && i.editing_style.toLowerCase().includes(q))
      );
    }

    if (items.length === 0) {
      gridEl.innerHTML = `
        <div class="card" style="text-align:center;padding:60px 20px;color:var(--text-muted)">
          <i data-lucide="film" style="width:48px;height:48px;margin-bottom:12px;opacity:0.4"></i>
          <h3 style="font-size:1.15rem;font-weight:700;color:var(--text-primary);margin-bottom:6px">No Video Samples Found</h3>
          <p style="font-size:0.88rem;max-width:440px;margin:0 auto">
            No video edits match your current filter selection. Try selecting "All Categories" or clearing your search term.
          </p>
        </div>
      `;
      if (window.lucide) window.lucide.createIcons();
      return;
    }

    gridEl.innerHTML = `
      <div class="showcase-grid">
        ${items.map(item => `
          <div class="showcase-card" onclick="ShowcasePortal.openViewerModal('${item.id}')">
            <div class="showcase-thumb-wrap">
              ${item.thumbnail_url ? `
                <img src="${item.thumbnail_url}" alt="${item.title}" class="showcase-thumb-img" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?auto=format&fit=crop&w=800&q=80'">
              ` : `
                <div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,rgba(37,99,235,0.2),rgba(15,23,42,0.8));color:var(--accent-primary)">
                  <i data-lucide="film" style="width:42px;height:42px"></i>
                </div>
              `}
              
              <div class="showcase-badge-overlay">
                <span class="showcase-badge-pill">${item.category}</span>
                <span class="showcase-badge-pill style-pill">${item.editing_style}</span>
              </div>

              <div class="showcase-play-overlay">
                <div class="showcase-play-icon">
                  <i data-lucide="play" style="width:22px;height:22px;fill:currentColor"></i>
                </div>
              </div>
            </div>

            <div class="showcase-card-body">
              <h3 class="showcase-card-title">${item.title}</h3>
              <p class="showcase-card-desc">${item.description || 'Professional CineFlow agency edit. Click to inspect sample playback.'}</p>

              ${item.software_used ? `
                <div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:12px">
                  <i data-lucide="cpu" style="width:12px;height:12px;display:inline;vertical-align:-1px"></i> ${item.software_used}
                </div>
              ` : ''}

              <div class="showcase-card-footer" onclick="event.stopPropagation()">
                <button class="btn btn-sm btn-outline" onclick="ShowcasePortal.openViewerModal('${item.id}')">
                  <i data-lucide="play" style="width:13px;height:13px"></i> Watch Sample
                </button>

                <button class="btn btn-sm btn-primary" onclick="ShowcasePortal.openRequestModal('${item.id}')">
                  <i data-lucide="sparkles" style="width:13px;height:13px"></i> Request Similar
                </button>
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    `;

    if (window.lucide) window.lucide.createIcons();
  },

  handleCategoryFilter(cat) {
    this.currentCategory = cat;
    document.querySelectorAll('.showcase-pill-btn').forEach(btn => {
      btn.classList.toggle('active', btn.textContent.trim() === (cat === 'ALL' ? 'All Categories' : cat));
    });
    this.renderFilteredGallery();
  },

  handleStyleFilter(style) {
    this.currentStyle = style;
    this.renderFilteredGallery();
  },

  handleSearch(val) {
    this.searchQuery = val;
    this.renderFilteredGallery();
  },

  // =========================================================================
  // 2. VIDEO VIEWER MODAL
  // =========================================================================
  async openViewerModal(itemId) {
    try {
      const res = await API.get(`/portfolio/${itemId}`);
      const item = res.item;

      Modal.open({
        title: item.title,
        size: 'lg',
        bodyHtml: `
          <!-- Responsive Video Player -->
          ${this.renderVideoEmbed(item.video_url)}

          <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px;margin-bottom:16px">
            <div>
              <div style="display:flex;gap:8px;margin-bottom:8px">
                <span class="badge badge-progress" style="font-weight:700">${item.category}</span>
                <span class="badge badge-review" style="font-weight:700">${item.editing_style}</span>
                ${item.software_used ? `<span class="badge" style="background:var(--bg-tertiary);color:var(--text-secondary)">${item.software_used}</span>` : ''}
              </div>
              <h2 style="font-size:1.35rem;font-weight:800;color:var(--text-primary);line-height:1.3">${item.title}</h2>
            </div>

            <button class="btn btn-primary" style="padding:10px 20px;font-weight:700" onclick="Modal.close(); ShowcasePortal.openRequestModal('${item.id}')">
              <i data-lucide="sparkles" style="width:16px;height:16px"></i> Request Similar Editing
            </button>
          </div>

          <div style="background:var(--bg-tertiary);border-radius:var(--radius-lg);padding:16px;margin-bottom:16px">
            <h4 style="font-size:0.8rem;text-transform:uppercase;color:var(--text-muted);font-weight:700;margin-bottom:6px">Editing Style & Creative Breakdown</h4>
            <p style="font-size:0.92rem;line-height:1.6;color:var(--text-primary);white-space:pre-line">
              ${item.description || 'Custom crafted CineFlow agency cut.'}
            </p>
          </div>

          ${item.tags ? `
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:0.82rem;color:var(--text-muted)">
              <i data-lucide="tag" style="width:14px;height:14px"></i>
              ${item.tags.split(',').map(t => `<span style="background:var(--bg-card);border:1px solid var(--border-color);padding:2px 8px;border-radius:var(--radius-sm)">#${t.trim()}</span>`).join('')}
            </div>
          ` : ''}
        `,
        footerHtml: `
          <button class="btn btn-secondary" onclick="Modal.close()">Close Player</button>
          <button class="btn btn-primary" onclick="Modal.close(); ShowcasePortal.openRequestModal('${item.id}')">
            <i data-lucide="sparkles" style="width:16px;height:16px"></i> Request Similar Editing
          </button>
        `
      });

      if (window.lucide) window.lucide.createIcons();
    } catch (err) {
      console.error(err);
      Toast.error('Failed to load video sample.');
    }
  },

  // =========================================================================
  // 3. "REQUEST SIMILAR EDITING" FORM MODAL
  // =========================================================================
  async openRequestModal(itemId) {
    try {
      const res = await API.get(`/portfolio/${itemId}`);
      const item = res.item;

      Modal.open({
        title: 'Request Similar Video Editing',
        size: 'lg',
        bodyHtml: `
          <!-- Selected Sample Banner -->
          <div style="background:var(--bg-tertiary);border:1px solid var(--border-color);border-radius:var(--radius-lg);padding:14px;margin-bottom:18px;display:flex;align-items:center;gap:14px">
            ${item.thumbnail_url ? `
              <img src="${item.thumbnail_url}" style="width:96px;aspect-ratio:16/9;object-fit:cover;border-radius:var(--radius-md)" alt="Sample">
            ` : `<div style="width:96px;aspect-ratio:16/9;background:var(--bg-card);border-radius:var(--radius-md);display:flex;align-items:center;justify-content:center"><i data-lucide="film"></i></div>`}
            <div>
              <div style="font-size:0.75rem;font-weight:700;color:var(--accent-primary);text-transform:uppercase">Inspired by Sample:</div>
              <strong style="font-size:1.05rem;color:var(--text-primary)">${item.title}</strong>
              <div style="font-size:0.82rem;color:var(--text-secondary);margin-top:2px">
                Category: <strong>${item.category}</strong> | Style: <strong>${item.editing_style}</strong>
              </div>
            </div>
          </div>

          <form id="showcase-inquiry-form">
            <div class="form-group">
              <label class="form-label">What do you want to create? (Project Title) *</label>
              <input type="text" id="inq-title" class="form-control" placeholder="e.g. 5x YouTube Explainer Episodes in this style" required>
            </div>

            <div class="form-group">
              <label class="form-label">Project Description & Creative Requirements *</label>
              <textarea id="inq-description" class="form-control" style="min-height:95px" placeholder="Describe your footage, pacing expectations, branding elements, and target audience..." required></textarea>
            </div>

            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Expected Target Deadline</label>
                <input type="date" id="inq-deadline" class="form-control">
              </div>

              <div class="form-group">
                <label class="form-label">Optional Raw Footage / Reference Drive Link</label>
                <input type="url" id="inq-ref-link" class="form-control" placeholder="https://drive.google.com/drive/folders/...">
              </div>
            </div>

            <div class="form-group">
              <label class="form-label">Additional Instructions (Pacing, Music, Format, LUTs)</label>
              <textarea id="inq-instructions" class="form-control" style="min-height:70px" placeholder="e.g. 9:16 vertical export format, dynamic beat drops, use our company hex brand colors..."></textarea>
            </div>
          </form>

          <p style="font-size:0.8rem;color:var(--text-muted);margin-top:12px">
            <i data-lucide="shield-check" style="width:13px;height:13px;display:inline;color:var(--accent-success)"></i> 
            Direct agency management: CineFlow directors will review your style inquiry, match specs with qualified editors, and contact you in chat.
          </p>
        `,
        footerHtml: `
          <button class="btn btn-secondary" onclick="Modal.close()">Cancel</button>
          <button class="btn btn-primary" onclick="ShowcasePortal.submitShowcaseRequest('${item.id}')">
            Submit Request to Agency
          </button>
        `
      });

      if (window.lucide) window.lucide.createIcons();
    } catch (err) {
      console.error(err);
      Toast.error('Could not prepare editing request modal.');
    }
  },

  async submitShowcaseRequest(portfolioItemId) {
    const title = document.getElementById('inq-title')?.value;
    const description = document.getElementById('inq-description')?.value;
    const deadline = document.getElementById('inq-deadline')?.value;
    const reference_link = document.getElementById('inq-ref-link')?.value;
    const additional_instructions = document.getElementById('inq-instructions')?.value;

    if (!title || !title.trim()) {
      Toast.error('Please enter a project title.');
      return;
    }
    if (!description || !description.trim()) {
      Toast.error('Please describe your editing requirements.');
      return;
    }

    try {
      const res = await API.post('/portfolio/requests', {
        portfolio_item_id: portfolioItemId,
        title,
        description,
        deadline,
        reference_link,
        additional_instructions
      });

      Modal.close();
      Toast.success(res.message || 'Request submitted successfully!');
      this.setClientTab('my_requests');
    } catch (err) {
      console.error(err);
      Toast.error(err.message || 'Failed to submit request.');
    }
  },

  // Client's submitted inquiries list
  async loadClientInquiries(wrap) {
    try {
      const res = await API.get('/portfolio/requests');
      const requests = res.requests || [];

      if (requests.length === 0) {
        wrap.innerHTML = `
          <div class="card" style="text-align:center;padding:50px 20px;color:var(--text-muted)">
            <i data-lucide="sparkles" style="width:40px;height:40px;margin-bottom:12px;opacity:0.4"></i>
            <h3 style="font-size:1.1rem;font-weight:700;color:var(--text-primary);margin-bottom:6px">No Style Inquiries Yet</h3>
            <p style="font-size:0.85rem;max-width:440px;margin:0 auto 16px">
              Browse the Creative Showcase and click "Request Similar Editing" on any video to initiate a tailored production inquiry.
            </p>
            <button class="btn btn-primary" onclick="ShowcasePortal.setClientTab('explore')">
              Explore Showcase Gallery
            </button>
          </div>
        `;
        if (window.lucide) window.lucide.createIcons();
        return;
      }

      wrap.innerHTML = `
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">My Showcase Style Inquiries</h2>
              <p class="card-subtitle">Production requests submitted from the CineFlow Creative Showcase.</p>
            </div>
          </div>

          <div style="display:flex;flex-direction:column;gap:16px;padding:20px">
            ${requests.map(r => `
              <div style="border:1px solid var(--border-color);border-radius:var(--radius-lg);padding:18px;background:var(--bg-card);display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:14px">
                <div style="display:flex;gap:14px;align-items:flex-start">
                  ${r.sample_thumbnail ? `
                    <img src="${r.sample_thumbnail}" style="width:110px;aspect-ratio:16/9;object-fit:cover;border-radius:var(--radius-md)" alt="Sample">
                  ` : `<div style="width:110px;aspect-ratio:16/9;background:var(--bg-tertiary);border-radius:var(--radius-md);display:flex;align-items:center;justify-content:center"><i data-lucide="film"></i></div>`}

                  <div>
                    <h4 style="font-size:1.1rem;font-weight:700;color:var(--text-primary)">${r.title}</h4>
                    <div style="font-size:0.83rem;color:var(--text-secondary);margin-top:2px">
                      Inspired by: <strong>${r.sample_title}</strong> (${r.sample_category} / ${r.sample_style})
                    </div>
                    <div style="font-size:0.85rem;color:var(--text-primary);margin-top:8px;line-height:1.5">
                      ${r.description}
                    </div>
                    ${r.deadline ? `<div style="font-size:0.8rem;color:var(--text-muted);margin-top:6px">Target Deadline: <strong>${State.formatDate(r.deadline)}</strong></div>` : ''}
                  </div>
                </div>

                <div style="text-align:right">
                  <span class="badge ${r.status === 'Converted to Project' ? 'badge-approved' : r.status === 'Contacted' ? 'badge-progress' : 'badge-review'}">
                    ${r.status}
                  </span>
                  <div style="font-size:0.75rem;color:var(--text-muted);margin-top:6px">
                    Submitted: ${State.formatDate(r.created_at)}
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;

      if (window.lucide) window.lucide.createIcons();
    } catch (err) {
      console.error(err);
      wrap.innerHTML = `<div style="color:var(--accent-danger)">Error loading inquiries: ${err.message}</div>`;
    }
  },

  // =========================================================================
  // 4. EDITOR PORTFOLIO MANAGEMENT VIEW ("My Portfolio")
  // =========================================================================
  async renderEditor(container) {
    container.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:24px;flex-wrap:wrap;gap:12px">
        <div>
          <h1 class="page-title">My Creative Portfolio</h1>
          <p class="card-subtitle">Upload and showcase your best video cuts to attract clients through the CineFlow Creative Showcase.</p>
        </div>

        <button class="btn btn-primary" onclick="ShowcasePortal.openCreatePortfolioModal()">
          <i data-lucide="plus-circle" style="width:16px;height:16px"></i> Upload Portfolio Entry
        </button>
      </div>

      <!-- Editor Stats Row -->
      <div id="editor-portfolio-stats" class="stats-grid" style="margin-bottom:24px"></div>

      <!-- Portfolio Table / Cards -->
      <div class="card">
        <div class="card-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
          <div>
            <h2 class="card-title">My Portfolio Entries</h2>
            <p class="card-subtitle">Submissions require Admin approval before appearing publicly to clients in Showcase.</p>
          </div>

          <div style="display:flex;gap:8px">
            <select id="editor-status-filter" class="form-control" style="width:auto" onchange="ShowcasePortal.filterEditorItems(this.value)">
              <option value="ALL">All Statuses</option>
              <option value="Approved">Approved (Live)</option>
              <option value="Pending Review">Pending Review</option>
              <option value="Rejected">Needs Changes</option>
            </select>
          </div>
        </div>

        <div id="editor-portfolio-list" style="padding:20px">Loading entries...</div>
      </div>
    `;

    if (window.lucide) window.lucide.createIcons();
    await this.loadEditorData();
  },

  async loadEditorData() {
    try {
      const res = await API.get('/portfolio');
      this.cachedItems = res.items || [];
      this.categories = res.categories || [];
      this.styles = res.styles || [];

      // Render stats
      const total = this.cachedItems.length;
      const approved = this.cachedItems.filter(i => i.approval_status === 'Approved').length;
      const pending = this.cachedItems.filter(i => i.approval_status === 'Pending Review').length;
      const rejected = this.cachedItems.filter(i => i.approval_status === 'Rejected').length;

      const statsEl = document.getElementById('editor-portfolio-stats');
      if (statsEl) {
        statsEl.innerHTML = `
          <div class="stat-card">
            <div>
              <div class="stat-title">Total Submissions</div>
              <div class="stat-value">${total}</div>
              <div class="stat-meta">In your portfolio</div>
            </div>
            <div class="stat-icon icon-blue"><i data-lucide="film"></i></div>
          </div>

          <div class="stat-card">
            <div>
              <div class="stat-title">Live in Showcase</div>
              <div class="stat-value" style="color:var(--accent-success)">${approved}</div>
              <div class="stat-meta">Approved by Admin</div>
            </div>
            <div class="stat-icon icon-green"><i data-lucide="check-circle"></i></div>
          </div>

          <div class="stat-card">
            <div>
              <div class="stat-title">Awaiting Approval</div>
              <div class="stat-value" style="color:var(--accent-warning)">${pending}</div>
              <div class="stat-meta">Pending Admin review</div>
            </div>
            <div class="stat-icon icon-amber"><i data-lucide="clock"></i></div>
          </div>

          <div class="stat-card">
            <div>
              <div class="stat-title">Needs Revisions</div>
              <div class="stat-value" style="color:${rejected > 0 ? 'var(--accent-danger)' : 'inherit'}">${rejected}</div>
              <div class="stat-meta">Feedback provided</div>
            </div>
            <div class="stat-icon icon-purple"><i data-lucide="alert-triangle"></i></div>
          </div>
        `;
      }

      this.renderEditorItemsList();
    } catch (err) {
      console.error(err);
      const listEl = document.getElementById('editor-portfolio-list');
      if (listEl) listEl.innerHTML = `<div style="color:var(--accent-danger)">Error loading portfolio: ${err.message}</div>`;
    }
  },

  filterEditorItems(status) {
    this.editorFilterStatus = status;
    this.renderEditorItemsList();
  },

  renderEditorItemsList() {
    const listEl = document.getElementById('editor-portfolio-list');
    if (!listEl) return;

    let items = this.cachedItems;
    if (this.editorFilterStatus !== 'ALL') {
      items = items.filter(i => i.approval_status === this.editorFilterStatus);
    }

    if (items.length === 0) {
      listEl.innerHTML = `
        <div style="text-align:center;padding:40px;color:var(--text-muted)">
          <i data-lucide="upload-cloud" style="width:40px;height:40px;margin-bottom:10px;opacity:0.4"></i>
          <p>No portfolio entries match the selected filter. Click "Upload Portfolio Entry" to add your work.</p>
        </div>
      `;
      if (window.lucide) window.lucide.createIcons();
      return;
    }

    listEl.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:14px">
        ${items.map(item => `
          <div style="border:1px solid var(--border-color);border-radius:var(--radius-lg);padding:16px;background:var(--bg-card);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:14px">
            <div style="display:flex;align-items:center;gap:14px">
              ${item.thumbnail_url ? `
                <img src="${item.thumbnail_url}" style="width:110px;aspect-ratio:16/9;object-fit:cover;border-radius:var(--radius-md)" alt="Thumbnail">
              ` : `
                <div style="width:110px;aspect-ratio:16/9;background:var(--bg-tertiary);border-radius:var(--radius-md);display:flex;align-items:center;justify-content:center;color:var(--accent-primary)">
                  <i data-lucide="film"></i>
                </div>
              `}

              <div>
                <div style="display:flex;align-items:center;gap:8px">
                  <h4 style="font-weight:700;font-size:1.05rem;color:var(--text-primary)">${item.title}</h4>
                  <span class="badge ${item.approval_status === 'Approved' ? 'badge-approved' : item.approval_status === 'Pending Review' ? 'badge-review' : 'badge-danger'}">
                    ${item.approval_status}
                  </span>
                </div>
                <div style="font-size:0.83rem;color:var(--text-secondary);margin-top:3px">
                  Category: <strong>${item.category}</strong> | Style: <strong>${item.editing_style}</strong>
                  ${item.software_used ? ` | Software: <strong>${item.software_used}</strong>` : ''}
                </div>
                ${item.admin_review_notes ? `
                  <div style="font-size:0.82rem;color:var(--accent-danger);margin-top:6px;background:rgba(239,68,68,0.08);padding:4px 10px;border-radius:var(--radius-sm);border-left:3px solid var(--accent-danger)">
                    <strong>Admin Note:</strong> ${item.admin_review_notes}
                  </div>
                ` : ''}
              </div>
            </div>

            <div style="display:flex;gap:8px">
              <button class="btn btn-sm btn-outline" onclick="ShowcasePortal.openViewerModal('${item.id}')">
                <i data-lucide="play" style="width:13px;height:13px"></i> Preview
              </button>
              <button class="btn btn-sm btn-outline" onclick="ShowcasePortal.openEditPortfolioModal('${item.id}')">
                <i data-lucide="edit-3" style="width:13px;height:13px"></i> Edit
              </button>
              <button class="btn btn-sm btn-outline" style="color:var(--accent-danger);border-color:rgba(239,68,68,0.25)" onclick="ShowcasePortal.confirmDeletePortfolioItem('${item.id}', '${item.title}')">
                <i data-lucide="trash-2" style="width:13px;height:13px"></i>
              </button>
            </div>
          </div>
        `).join('')}
      </div>
    `;

    if (window.lucide) window.lucide.createIcons();
  },

  openCreatePortfolioModal() {
    Modal.open({
      title: 'Upload Portfolio Entry to Showcase',
      size: 'lg',
      bodyHtml: `
        <form id="portfolio-create-form">
          <div class="form-group">
            <label class="form-label">Video Title *</label>
            <input type="text" id="port-title" class="form-control" placeholder="e.g. Cinematic Japan 4K Travel Edit" required>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label class="form-label">Category *</label>
              <select id="port-category" class="form-control" required>
                ${this.categories.map(c => `<option value="${c}">${c}</option>`).join('')}
              </select>
            </div>

            <div class="form-group">
              <label class="form-label">Editing Style *</label>
              <select id="port-style" class="form-control" required>
                ${this.styles.map(s => `<option value="${s}">${s}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label">Video File Link / Hosted Stream URL *</label>
            <input type="url" id="port-video-url" class="form-control" placeholder="Direct MP4 link, YouTube, Vimeo, or Google Drive preview link" required>
            <div style="font-size:0.75rem;color:var(--text-muted);margin-top:4px">Accepts direct MP4/WebM URLs, YouTube unlisted, Vimeo, or public Google Drive video links.</div>
          </div>

          <div class="form-group">
            <label class="form-label">Thumbnail Image URL (Optional)</label>
            <input type="url" id="port-thumb-url" class="form-control" placeholder="https://images.unsplash.com/... or public image link">
          </div>

          <div class="form-group">
            <label class="form-label">Description & Editing Technique</label>
            <textarea id="port-desc" class="form-control" style="min-height:80px" placeholder="Describe the pacing, grading LUTs, motion graphics, audio mastering (-14 LUFS), or story techniques used..."></textarea>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label class="form-label">Software Used (Optional)</label>
              <input type="text" id="port-software" class="form-control" placeholder="e.g. Premiere Pro, After Effects, DaVinci Resolve">
            </div>

            <div class="form-group">
              <label class="form-label">Tags (Optional, comma-separated)</label>
              <input type="text" id="port-tags" class="form-control" placeholder="e.g. 4K, Color Grade, Sound Design, 9:16">
            </div>
          </div>
        </form>
      `,
      footerHtml: `
        <button class="btn btn-secondary" onclick="Modal.close()">Cancel</button>
        <button class="btn btn-primary" onclick="ShowcasePortal.submitCreatePortfolio()">
          Submit for Review
        </button>
      `
    });
  },

  async submitCreatePortfolio() {
    const title = document.getElementById('port-title')?.value;
    const category = document.getElementById('port-category')?.value;
    const editing_style = document.getElementById('port-style')?.value;
    const video_url = document.getElementById('port-video-url')?.value;
    const thumbnail_url = document.getElementById('port-thumb-url')?.value;
    const description = document.getElementById('port-desc')?.value;
    const software_used = document.getElementById('port-software')?.value;
    const tags = document.getElementById('port-tags')?.value;

    if (!title || !title.trim()) {
      Toast.error('Please enter a video title.');
      return;
    }
    if (!video_url || !video_url.trim()) {
      Toast.error('Please enter a video URL.');
      return;
    }

    try {
      const res = await API.post('/portfolio', {
        title,
        category,
        editing_style,
        video_url,
        thumbnail_url,
        description,
        software_used,
        tags
      });

      Modal.close();
      Toast.success(res.message || 'Portfolio item submitted!');
      await this.loadEditorData();
    } catch (err) {
      console.error(err);
      Toast.error(err.message || 'Failed to submit portfolio item.');
    }
  },

  async openEditPortfolioModal(itemId) {
    try {
      const res = await API.get(`/portfolio/${itemId}`);
      const item = res.item;

      Modal.open({
        title: `Edit Portfolio Item: ${item.title}`,
        size: 'lg',
        bodyHtml: `
          <div style="background:rgba(245,158,11,0.08);border:1px solid rgba(245,158,11,0.25);border-radius:var(--radius-md);padding:10px 14px;margin-bottom:14px;font-size:0.85rem;color:var(--text-primary)">
            <i data-lucide="info" style="width:14px;height:14px;display:inline;color:var(--accent-warning)"></i>
            Note: Saving modifications will place this entry back into <strong>Pending Review</strong> for Admin verification.
          </div>

          <form id="portfolio-edit-form">
            <div class="form-group">
              <label class="form-label">Video Title *</label>
              <input type="text" id="edit-port-title" class="form-control" value="${item.title}" required>
            </div>

            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Category *</label>
                <select id="edit-port-category" class="form-control" required>
                  ${this.categories.map(c => `<option value="${c}" ${item.category === c ? 'selected' : ''}>${c}</option>`).join('')}
                </select>
              </div>

              <div class="form-group">
                <label class="form-label">Editing Style *</label>
                <select id="edit-port-style" class="form-control" required>
                  ${this.styles.map(s => `<option value="${s}" ${item.editing_style === s ? 'selected' : ''}>${s}</option>`).join('')}
                </select>
              </div>
            </div>

            <div class="form-group">
              <label class="form-label">Video Link / Hosted URL *</label>
              <input type="url" id="edit-port-video-url" class="form-control" value="${item.video_url || ''}" required>
            </div>

            <div class="form-group">
              <label class="form-label">Thumbnail Image URL</label>
              <input type="url" id="edit-port-thumb-url" class="form-control" value="${item.thumbnail_url || ''}">
            </div>

            <div class="form-group">
              <label class="form-label">Description & Techniques</label>
              <textarea id="edit-port-desc" class="form-control" style="min-height:80px">${item.description || ''}</textarea>
            </div>

            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Software Used</label>
                <input type="text" id="edit-port-software" class="form-control" value="${item.software_used || ''}">
              </div>

              <div class="form-group">
                <label class="form-label">Tags (comma-separated)</label>
                <input type="text" id="edit-port-tags" class="form-control" value="${item.tags || ''}">
              </div>
            </div>
          </form>
        `,
        footerHtml: `
          <button class="btn btn-secondary" onclick="Modal.close()">Cancel</button>
          <button class="btn btn-primary" onclick="ShowcasePortal.submitUpdatePortfolio('${item.id}')">
            Save Changes
          </button>
        `
      });

      if (window.lucide) window.lucide.createIcons();
    } catch (err) {
      console.error(err);
      Toast.error('Failed to load item for editing.');
    }
  },

  async submitUpdatePortfolio(itemId) {
    const title = document.getElementById('edit-port-title')?.value;
    const category = document.getElementById('edit-port-category')?.value;
    const editing_style = document.getElementById('edit-port-style')?.value;
    const video_url = document.getElementById('edit-port-video-url')?.value;
    const thumbnail_url = document.getElementById('edit-port-thumb-url')?.value;
    const description = document.getElementById('edit-port-desc')?.value;
    const software_used = document.getElementById('edit-port-software')?.value;
    const tags = document.getElementById('edit-port-tags')?.value;

    try {
      const res = await API.put(`/portfolio/${itemId}`, {
        title,
        category,
        editing_style,
        video_url,
        thumbnail_url,
        description,
        software_used,
        tags
      });

      Modal.close();
      Toast.success(res.message || 'Portfolio item updated!');
      await this.loadEditorData();
    } catch (err) {
      console.error(err);
      Toast.error(err.message || 'Failed to update item.');
    }
  },

  confirmDeletePortfolioItem(itemId, itemTitle) {
    Modal.open({
      title: 'Delete Portfolio Entry',
      bodyHtml: `
        <p style="font-size:0.95rem;margin-bottom:12px;color:var(--text-primary)">
          Are you sure you want to delete <strong>${itemTitle}</strong>?
        </p>
        <p style="font-size:0.85rem;color:var(--text-muted)">
          This will permanently remove the sample from your portfolio and from the CineFlow Creative Showcase.
        </p>
      `,
      footerHtml: `
        <button class="btn btn-secondary" onclick="Modal.close()">Cancel</button>
        <button class="btn btn-danger" onclick="ShowcasePortal.deletePortfolioItem('${itemId}')">
          <i data-lucide="trash-2" style="width:14px;height:14px"></i> Yes, Delete
        </button>
      `
    });
  },

  async deletePortfolioItem(itemId) {
    try {
      await API.delete(`/portfolio/${itemId}`);
      Modal.close();
      Toast.success('Portfolio item deleted.');
      await this.loadEditorData();
    } catch (err) {
      console.error(err);
      Toast.error(err.message || 'Failed to delete item.');
    }
  },

  // =========================================================================
  // 5. ADMIN PORTFOLIO MODERATION VIEW ("Portfolio Management")
  // =========================================================================
  async renderAdmin(container) {
    container.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;flex-wrap:wrap;gap:12px">
        <div>
          <h1 class="page-title">Portfolio Management & Showcase Moderation</h1>
          <p class="card-subtitle">Approve editor portfolio submissions and process incoming client style inquiries.</p>
        </div>

        <div style="display:flex;gap:10px">
          <button class="btn ${this.activeAdminTab === 'submissions' ? 'btn-primary' : 'btn-outline'}" onclick="ShowcasePortal.setAdminTab('submissions')">
            <i data-lucide="layers" style="width:16px;height:16px"></i> Submissions Review
          </button>
          <button class="btn ${this.activeAdminTab === 'requests' ? 'btn-primary' : 'btn-outline'}" onclick="ShowcasePortal.setAdminTab('requests')">
            <i data-lucide="sparkles" style="width:16px;height:16px"></i> Client Showcase Requests
          </button>
        </div>
      </div>

      <div id="admin-portfolio-content">Loading management hub...</div>
    `;

    if (window.lucide) window.lucide.createIcons();
    await this.loadAdminData();
  },

  async setAdminTab(tab) {
    this.activeAdminTab = tab;
    const container = document.getElementById('main-content-view');
    if (container) this.renderAdmin(container);
  },

  async loadAdminData() {
    const wrap = document.getElementById('admin-portfolio-content');
    if (!wrap) return;

    if (this.activeAdminTab === 'requests') {
      await this.loadAdminShowcaseRequests(wrap);
      return;
    }

    try {
      const res = await API.get('/portfolio');
      this.cachedItems = res.items || [];
      this.categories = res.categories || [];
      this.styles = res.styles || [];

      wrap.innerHTML = `
        <div class="card" style="margin-bottom:20px;padding:16px">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
            <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
              <span style="font-size:0.85rem;font-weight:700;color:var(--text-muted)">FILTER STATUS:</span>
              <select id="admin-status-filter" class="form-control" style="width:auto" onchange="ShowcasePortal.filterAdminSubmissions(this.value)">
                <option value="ALL" ${this.adminFilterStatus === 'ALL' ? 'selected' : ''}>All Submissions (${this.cachedItems.length})</option>
                <option value="Pending Review" ${this.adminFilterStatus === 'Pending Review' ? 'selected' : ''}>Pending Review (${this.cachedItems.filter(i => i.approval_status === 'Pending Review').length})</option>
                <option value="Approved" ${this.adminFilterStatus === 'Approved' ? 'selected' : ''}>Approved (Live) (${this.cachedItems.filter(i => i.approval_status === 'Approved').length})</option>
                <option value="Rejected" ${this.adminFilterStatus === 'Rejected' ? 'selected' : ''}>Rejected (${this.cachedItems.filter(i => i.approval_status === 'Rejected').length})</option>
              </select>
            </div>

            <button class="btn btn-primary" onclick="ShowcasePortal.openCreatePortfolioModal()">
              <i data-lucide="plus" style="width:14px;height:14px"></i> Post Agency Sample
            </button>
          </div>
        </div>

        <div id="admin-submissions-table"></div>
      `;

      if (window.lucide) window.lucide.createIcons();
      this.renderAdminSubmissionsList();
    } catch (err) {
      console.error(err);
      wrap.innerHTML = `<div style="color:var(--accent-danger)">Failed to load admin moderation: ${err.message}</div>`;
    }
  },

  filterAdminSubmissions(status) {
    this.adminFilterStatus = status;
    this.renderAdminSubmissionsList();
  },

  renderAdminSubmissionsList() {
    const tableEl = document.getElementById('admin-submissions-table');
    if (!tableEl) return;

    let items = this.cachedItems;
    if (this.adminFilterStatus !== 'ALL') {
      items = items.filter(i => i.approval_status === this.adminFilterStatus);
    }

    if (items.length === 0) {
      tableEl.innerHTML = `
        <div class="card" style="text-align:center;padding:50px 20px;color:var(--text-muted)">
          <i data-lucide="inbox" style="width:40px;height:40px;margin-bottom:10px;opacity:0.4"></i>
          <p>No submissions found under status "${this.adminFilterStatus}".</p>
        </div>
      `;
      if (window.lucide) window.lucide.createIcons();
      return;
    }

    tableEl.innerHTML = `
      <div class="card">
        <div class="table-responsive">
          <table class="data-table">
            <thead>
              <tr>
                <th>Sample / Title</th>
                <th>Category & Style</th>
                <th>Editor (Internal ID)</th>
                <th>Status</th>
                <th>Submitted</th>
                <th style="text-align:right">Moderation Actions</th>
              </tr>
            </thead>
            <tbody>
              ${items.map(item => `
                <tr>
                  <td>
                    <div style="display:flex;align-items:center;gap:10px">
                      ${item.thumbnail_url ? `
                        <img src="${item.thumbnail_url}" style="width:58px;aspect-ratio:16/9;object-fit:cover;border-radius:var(--radius-sm)" alt="Thumb">
                      ` : `<div style="width:58px;aspect-ratio:16/9;background:var(--bg-tertiary);border-radius:var(--radius-sm);display:flex;align-items:center;justify-content:center"><i data-lucide="film" style="width:16px;height:16px"></i></div>`}

                      <div>
                        <strong style="color:var(--text-primary)">${item.title}</strong>
                        ${item.software_used ? `<div style="font-size:0.75rem;color:var(--text-muted)">${item.software_used}</div>` : ''}
                      </div>
                    </div>
                  </td>
                  <td>
                    <div style="font-weight:600">${item.category}</div>
                    <div style="font-size:0.75rem;color:var(--text-muted)">${item.editing_style}</div>
                  </td>
                  <td>
                    <span style="font-weight:700;color:var(--accent-secondary)">${item.editor_name || 'Agency Staff'}</span>
                    <div style="font-size:0.75rem;color:var(--text-muted)">ID: ${item.editor_id}</div>
                  </td>
                  <td>
                    <span class="badge ${item.approval_status === 'Approved' ? 'badge-approved' : item.approval_status === 'Pending Review' ? 'badge-review' : 'badge-danger'}">
                      ${item.approval_status}
                    </span>
                  </td>
                  <td>
                    <span style="font-size:0.82rem;color:var(--text-muted)">${State.formatDate(item.created_at)}</span>
                  </td>
                  <td style="text-align:right">
                    <div style="display:flex;gap:6px;justify-content:flex-end">
                      <button class="btn btn-sm btn-outline" onclick="ShowcasePortal.openViewerModal('${item.id}')" title="Preview Video">
                        <i data-lucide="play" style="width:14px;height:14px"></i>
                      </button>

                      ${item.approval_status !== 'Approved' ? `
                        <button class="btn btn-sm btn-success" onclick="ShowcasePortal.adminModerateStatus('${item.id}', 'Approved')" title="Approve & Publish to Showcase">
                          <i data-lucide="check" style="width:14px;height:14px"></i> Approve
                        </button>
                      ` : ''}

                      ${item.approval_status !== 'Rejected' ? `
                        <button class="btn btn-sm btn-outline" style="color:var(--accent-danger);border-color:rgba(239,68,68,0.25)" onclick="ShowcasePortal.openRejectModal('${item.id}', '${item.title}')" title="Reject / Request Changes">
                          <i data-lucide="x" style="width:14px;height:14px"></i> Reject
                        </button>
                      ` : ''}

                      <button class="btn btn-sm btn-outline" onclick="ShowcasePortal.openEditPortfolioModal('${item.id}')" title="Edit Entry">
                        <i data-lucide="edit-3" style="width:14px;height:14px"></i>
                      </button>

                      <button class="btn btn-sm btn-outline" style="color:var(--accent-danger)" onclick="ShowcasePortal.confirmDeletePortfolioItem('${item.id}', '${item.title}')" title="Delete">
                        <i data-lucide="trash-2" style="width:14px;height:14px"></i>
                      </button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    if (window.lucide) window.lucide.createIcons();
  },

  async adminModerateStatus(itemId, newStatus, notes = null) {
    try {
      await API.put(`/portfolio/${itemId}`, {
        approval_status: newStatus,
        admin_review_notes: notes
      });

      Toast.success(`Portfolio submission marked as ${newStatus}!`);
      await this.loadAdminData();
    } catch (err) {
      console.error(err);
      Toast.error(err.message || 'Status update failed.');
    }
  },

  openRejectModal(itemId, title) {
    Modal.open({
      title: `Reject / Request Changes: ${title}`,
      bodyHtml: `
        <div class="form-group">
          <label class="form-label">Feedback / Reason for Editor</label>
          <textarea id="admin-reject-notes" class="form-control" style="min-height:90px" placeholder="e.g. Please re-export at 1080p minimum with standard loudness audio (-14 LUFS) or provide higher quality thumbnail..."></textarea>
          <div style="font-size:0.75rem;color:var(--text-muted);margin-top:4px">This message will be sent directly to the editor's notification inbox and portfolio dashboard.</div>
        </div>
      `,
      footerHtml: `
        <button class="btn btn-secondary" onclick="Modal.close()">Cancel</button>
        <button class="btn btn-danger" onclick="ShowcasePortal.submitAdminReject('${itemId}')">
          Reject Submission
        </button>
      `
    });
  },

  async submitAdminReject(itemId) {
    const notes = document.getElementById('admin-reject-notes')?.value || '';
    Modal.close();
    await this.adminModerateStatus(itemId, 'Rejected', notes);
  },

  // Admin Client Showcase Requests Tab
  async loadAdminShowcaseRequests(wrap) {
    try {
      const res = await API.get('/portfolio/requests');
      const requests = res.requests || [];

      if (requests.length === 0) {
        wrap.innerHTML = `
          <div class="card" style="text-align:center;padding:50px 20px;color:var(--text-muted)">
            <i data-lucide="sparkles" style="width:40px;height:40px;margin-bottom:12px;opacity:0.4"></i>
            <h3 style="font-size:1.1rem;font-weight:700;color:var(--text-primary);margin-bottom:6px">No Client Inquiries Yet</h3>
            <p style="font-size:0.85rem">When clients click "Request Similar Editing" from the Showcase, inquiries will appear here.</p>
          </div>
        `;
        if (window.lucide) window.lucide.createIcons();
        return;
      }

      wrap.innerHTML = `
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Client Showcase Production Inquiries (${requests.length})</h2>
              <p class="card-subtitle">Convert style inquiries into active agency projects or assign designated editors.</p>
            </div>
          </div>

          <div class="table-responsive">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Project Requested</th>
                  <th>Sample Style</th>
                  <th>Sample Editor (Internal)</th>
                  <th>Target Deadline</th>
                  <th>Status</th>
                  <th style="text-align:right">Actions</th>
                </tr>
              </thead>
              <tbody>
                ${requests.map(r => `
                  <tr>
                    <td>
                      <strong style="color:var(--text-primary)">${r.client_name}</strong>
                      <div style="font-size:0.75rem;color:var(--text-muted)">${r.client_company || r.client_email}</div>
                    </td>
                    <td>
                      <div style="font-weight:700">${r.title}</div>
                      <div style="font-size:0.8rem;color:var(--text-secondary);max-width:280px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
                        ${r.description}
                      </div>
                    </td>
                    <td>
                      <span class="badge badge-progress">${r.sample_category}</span>
                      <div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px">${r.sample_style}</div>
                    </td>
                    <td>
                      <span style="font-weight:700;color:var(--accent-secondary)">${r.editor_name || 'Unassigned'}</span>
                      <div style="font-size:0.72rem;color:var(--text-muted)">ID: ${r.editor_id}</div>
                    </td>
                    <td>
                      <span style="font-size:0.85rem">${r.deadline ? State.formatDate(r.deadline) : 'Flexible'}</span>
                    </td>
                    <td>
                      <span class="badge ${r.status === 'Converted to Project' ? 'badge-approved' : r.status === 'Contacted' ? 'badge-progress' : 'badge-review'}">
                        ${r.status}
                      </span>
                    </td>
                    <td style="text-align:right">
                      <div style="display:flex;gap:6px;justify-content:flex-end">
                        <button class="btn btn-sm btn-outline" onclick="ShowcasePortal.openAdminRequestDetailModal('${r.id}')" title="View Full Inquiry">
                          <i data-lucide="eye" style="width:14px;height:14px"></i> Details
                        </button>
                        <a href="#chat" class="btn btn-sm btn-secondary" title="Chat with Client">
                          <i data-lucide="message-square" style="width:14px;height:14px"></i>
                        </a>
                      </div>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;

      if (window.lucide) window.lucide.createIcons();
    } catch (err) {
      console.error(err);
      wrap.innerHTML = `<div style="color:var(--accent-danger)">Error loading requests: ${err.message}</div>`;
    }
  },

  async openAdminRequestDetailModal(requestId) {
    try {
      const res = await API.get('/portfolio/requests');
      const r = (res.requests || []).find(x => x.id === requestId);
      if (!r) return;

      Modal.open({
        title: `Showcase Inquiry: ${r.title}`,
        size: 'lg',
        bodyHtml: `
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:16px">
            <div style="background:var(--bg-tertiary);padding:14px;border-radius:var(--radius-md)">
              <div style="font-size:0.75rem;font-weight:700;color:var(--text-muted);text-transform:uppercase">Client Information</div>
              <strong style="font-size:1.05rem;color:var(--text-primary);display:block;margin-top:2px">${r.client_name}</strong>
              <div style="font-size:0.85rem;color:var(--text-secondary)">Company: ${r.client_company || '—'} | Phone: ${r.client_phone || '—'}</div>
              <div style="font-size:0.85rem;color:var(--text-secondary)">Email: ${r.client_email}</div>
            </div>

            <div style="background:var(--bg-tertiary);padding:14px;border-radius:var(--radius-md)">
              <div style="font-size:0.75rem;font-weight:700;color:var(--text-muted);text-transform:uppercase">Sample Editor (Internal Match)</div>
              <strong style="font-size:1.05rem;color:var(--accent-secondary);display:block;margin-top:2px">${r.editor_name || 'Staff Editor'}</strong>
              <div style="font-size:0.85rem;color:var(--text-secondary)">Email: ${r.editor_email || '—'}</div>
              <div style="font-size:0.78rem;color:var(--text-muted);margin-top:4px">Internal ID: ${r.editor_id} (Client cannot see this identity)</div>
            </div>
          </div>

          <div style="background:var(--bg-card);border:1px solid var(--border-color);border-radius:var(--radius-md);padding:14px;margin-bottom:16px">
            <div style="font-size:0.75rem;font-weight:700;color:var(--accent-primary);text-transform:uppercase;margin-bottom:4px">Selected Showcase Sample</div>
            <div style="display:flex;align-items:center;gap:12px">
              ${r.sample_thumbnail ? `<img src="${r.sample_thumbnail}" style="width:80px;aspect-ratio:16/9;object-fit:cover;border-radius:var(--radius-sm)">` : ''}
              <div>
                <strong>${r.sample_title}</strong>
                <div style="font-size:0.82rem;color:var(--text-secondary)">${r.sample_category} | ${r.sample_style}</div>
              </div>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label">Client Requirements & Brief</label>
            <div style="background:var(--bg-tertiary);padding:12px;border-radius:var(--radius-sm);font-size:0.9rem;line-height:1.5">
              ${r.description}
            </div>
          </div>

          ${r.additional_instructions ? `
            <div class="form-group">
              <label class="form-label">Additional Instructions</label>
              <div style="background:var(--bg-tertiary);padding:12px;border-radius:var(--radius-sm);font-size:0.88rem;line-height:1.5">
                ${r.additional_instructions}
              </div>
            </div>
          ` : ''}

          ${r.reference_link ? `
            <div class="form-group">
              <label class="form-label">Reference / Footage Link Provided by Client</label>
              <div><a href="${r.reference_link}" target="_blank" style="color:var(--accent-primary);text-decoration:underline">${r.reference_link}</a></div>
            </div>
          ` : ''}

          <div class="form-row">
            <div class="form-group">
              <label class="form-label">Update Status</label>
              <select id="admin-req-status" class="form-control">
                <option value="Pending Admin Review" ${r.status === 'Pending Admin Review' ? 'selected' : ''}>Pending Admin Review</option>
                <option value="Contacted" ${r.status === 'Contacted' ? 'selected' : ''}>Contacted Client</option>
                <option value="Converted to Project" ${r.status === 'Converted to Project' ? 'selected' : ''}>Converted to Active Project</option>
                <option value="Rejected" ${r.status === 'Rejected' ? 'selected' : ''}>Rejected / Archived</option>
              </select>
            </div>

            <div class="form-group">
              <label class="form-label">Admin Internal Notes</label>
              <input type="text" id="admin-req-notes" class="form-control" value="${r.admin_notes || ''}" placeholder="Internal notes for directors...">
            </div>
          </div>
        `,
        footerHtml: `
          <button class="btn btn-secondary" onclick="Modal.close()">Close</button>
          <button class="btn btn-primary" onclick="ShowcasePortal.saveAdminRequestStatus('${r.id}')">
            Save Status
          </button>
        `
      });

      if (window.lucide) window.lucide.createIcons();
    } catch (err) {
      console.error(err);
      Toast.error('Failed to open request details.');
    }
  },

  async saveAdminRequestStatus(requestId) {
    const status = document.getElementById('admin-req-status')?.value;
    const admin_notes = document.getElementById('admin-req-notes')?.value;

    try {
      await API.put(`/portfolio/requests/${requestId}`, {
        status,
        admin_notes
      });

      Modal.close();
      Toast.success('Request status updated!');
      await this.loadAdminData();
    } catch (err) {
      console.error(err);
      Toast.error(err.message || 'Failed to update request.');
    }
  }
};

window.ShowcasePortal = ShowcasePortal;
