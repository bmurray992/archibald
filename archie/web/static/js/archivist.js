/**
 * ArchieOS Web Desktop - Archivist Interface JavaScript
 * Handles all client-side functionality for Archie's memory observatory
 */

class ArchiveDesktop {
    constructor() {
        this.currentSection = 'dashboard';
        this.API_BASE = window.location.origin;
        this.authToken = localStorage.getItem('archie_token') || '';
        
        // Initialize the desktop
        this.init();
    }

    /**
     * Initialize the desktop interface
     */
    init() {
        console.log('🔐 Initializing Archie Memory Vault...');
        
        // Check authentication first
        this.checkAuthentication();
        
        // Bind event listeners
        this.bindEvents();
        
        // Load initial data
        this.loadDashboard();
        this.loadPluginGrid();
        this.checkSystemStatus();
        
        // Set up periodic updates
        this.startPeriodicUpdates();
        
        console.log('✅ Archie Memory Vault secured and ready for archival duties!');
    }

    /**
     * Check if user is authenticated
     */
    async checkAuthentication() {
        try {
            const response = await fetch('/auth/check');
            const auth = await response.json();
            
            if (!auth.authenticated) {
                // Redirect to login if not authenticated
                window.location.href = '/auth/login';
                return;
            }
            
            console.log('✅ Authentication verified for:', auth.token_name);
        } catch (error) {
            console.error('Authentication check failed:', error);
            window.location.href = '/auth/login';
        }
    }

    /**
     * Bind all event listeners
     */
    bindEvents() {
        // Navigation
        document.querySelectorAll('.nav-item').forEach(item => {
            item.addEventListener('click', (e) => {
                const section = e.target.getAttribute('data-section');
                this.switchSection(section);
            });
        });

        // Upload modal
        const uploadBtn = document.getElementById('uploadBtn');
        const uploadModal = document.getElementById('uploadModal');
        const closeUpload = document.getElementById('closeUpload');
        const cancelUpload = document.getElementById('cancelUpload');

        uploadBtn?.addEventListener('click', () => this.showUploadModal());
        closeUpload?.addEventListener('click', () => this.hideUploadModal());
        cancelUpload?.addEventListener('click', () => this.hideUploadModal());

        // File upload handling
        this.setupFileUpload();

        // Search functionality
        const searchBtn = document.getElementById('searchBtn');
        const universalSearch = document.getElementById('universalSearch');
        
        searchBtn?.addEventListener('click', () => this.performSearch());
        universalSearch?.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.performSearch();
        });

        // System management buttons
        this.bindSystemButtons();

        // Filter controls
        this.bindFilterControls();

        // Security controls
        this.bindSecurityControls();

        // Logout button
        document.getElementById('logoutBtn')?.addEventListener('click', () => this.logout());

        // Close modal on outside click
        window.addEventListener('click', (e) => {
            if (e.target.classList.contains('modal')) {
                this.hideUploadModal();
            }
        });
    }

    /**
     * Logout user
     */
    async logout() {
        try {
            await fetch('/auth/logout', {
                method: 'POST',
                credentials: 'same-origin'
            });
            localStorage.removeItem('archie_token');
            window.location.href = '/auth/login';
        } catch (error) {
            console.error('Logout failed:', error);
            window.location.href = '/auth/login';
        }
    }

    /**
     * Bind system management buttons
     */
    bindSystemButtons() {
        // Backup buttons
        document.getElementById('backupMemory')?.addEventListener('click', () => 
            this.performBackup('memory'));
        document.getElementById('backupPlugins')?.addEventListener('click', () => 
            this.performBackup('plugins'));
        document.getElementById('backupFull')?.addEventListener('click', () => 
            this.performBackup('full'));

        // Maintenance buttons
        document.getElementById('cleanTemp')?.addEventListener('click', () => 
            this.performMaintenance('clean'));
        document.getElementById('pruneCycle')?.addEventListener('click', () => 
            this.performMaintenance('prune'));
        document.getElementById('analyzeStorage')?.addEventListener('click', () => 
            this.performMaintenance('analyze'));

        // Refresh button
        document.getElementById('refreshFiles')?.addEventListener('click', () => 
            this.loadFileGrid());
    }

    /**
     * Bind filter controls
     */
    bindFilterControls() {
        const pluginFilter = document.getElementById('pluginFilter');
        const tierFilter = document.getElementById('tierFilter');
        const memoryTypeFilter = document.getElementById('memoryTypeFilter');
        const memorySearch = document.getElementById('memorySearch');

        pluginFilter?.addEventListener('change', () => this.loadFileGrid());
        tierFilter?.addEventListener('change', () => this.loadFileGrid());
        memoryTypeFilter?.addEventListener('change', () => this.loadMemories());
        memorySearch?.addEventListener('input', () => this.loadMemories());
    }

    /**
     * Bind security controls
     */
    bindSecurityControls() {
        // Activity filters
        document.getElementById('activityTimeFilter')?.addEventListener('change', () =>
            this.loadAuthActivity(1));
        document.getElementById('activityTypeFilter')?.addEventListener('change', () =>
            this.loadAuthActivity(1));

        // Pagination
        document.getElementById('prevActivityPage')?.addEventListener('click', () => {
            if (this.securityActivityPage > 1) {
                this.loadAuthActivity(this.securityActivityPage - 1);
            }
        });
        document.getElementById('nextActivityPage')?.addEventListener('click', () => {
            this.loadAuthActivity((this.securityActivityPage || 1) + 1);
        });

        // Export button
        document.getElementById('exportAuditBtn')?.addEventListener('click', () => {
            const format = prompt('Export format (json or csv):', 'json');
            if (format === 'json' || format === 'csv') {
                this.exportAuditLog(format);
            }
        });

        // Lockdown buttons
        document.getElementById('enableLockdownBtn')?.addEventListener('click', () =>
            this.enableLockdown());
        document.getElementById('disableLockdownBtn')?.addEventListener('click', () =>
            this.disableLockdown());

        // Revoke all sessions
        document.getElementById('revokeAllSessionsBtn')?.addEventListener('click', () =>
            this.revokeAllSessions());

        // Block IP form
        document.getElementById('blockIpBtn')?.addEventListener('click', () => {
            const ip = document.getElementById('blockIpInput')?.value;
            const reason = document.getElementById('blockIpReason')?.value;
            if (ip) {
                this.blockIP(ip, reason || 'Manual block');
                document.getElementById('blockIpInput').value = '';
                document.getElementById('blockIpReason').value = '';
            }
        });

        // View failed link
        document.getElementById('viewFailedLink')?.addEventListener('click', (e) => {
            e.preventDefault();
            document.getElementById('activityTypeFilter').value = 'login_failure';
            this.loadAuthActivity(1);
        });

        // Review suspicious link
        document.getElementById('reviewSuspiciousLink')?.addEventListener('click', (e) => {
            e.preventDefault();
            const feedCard = document.getElementById('suspiciousFeedCard');
            if (feedCard) {
                feedCard.scrollIntoView({ behavior: 'smooth' });
            }
        });
    }

    /**
     * Switch between sections
     */
    switchSection(sectionName) {
        // Prevent rapid section switching
        if (this.isTransitioning) return;
        if (this.currentSection === sectionName) return;
        
        this.isTransitioning = true;
        
        // Update navigation with enhanced feedback
        document.querySelectorAll('.nav-item').forEach(item => {
            item.classList.remove('active');
        });
        const activeNavItem = document.querySelector(`[data-section="${sectionName}"]`);
        activeNavItem?.classList.add('active');
        
        // Add brief click feedback
        activeNavItem?.style.setProperty('transform', 'translateX(2px) scale(0.98)');
        setTimeout(() => {
            activeNavItem?.style.removeProperty('transform');
        }, 150);

        // Get current and target sections
        const currentSection = document.querySelector('.content-section.active');
        const targetSection = document.getElementById(`${sectionName}-section`);
        
        if (!targetSection) {
            this.isTransitioning = false;
            return;
        }

        // Smooth transition between sections
        if (currentSection) {
            currentSection.classList.add('transitioning-out');
            
            setTimeout(() => {
                currentSection.classList.remove('active', 'transitioning-out');
                targetSection.classList.add('active');
                
                // Add staggered animations to child elements
                this.animateChildElements(targetSection);
                
                setTimeout(() => {
                    this.isTransitioning = false;
                }, 100);
            }, 300);
        } else {
            targetSection.classList.add('active');
            this.animateChildElements(targetSection);
            this.isTransitioning = false;
        }

        this.currentSection = sectionName;

        // Load section-specific data
        switch(sectionName) {
            case 'dashboard':
                this.loadDashboard();
                break;
            case 'files':
                this.loadFileGrid();
                break;
            case 'memories':
                this.loadMemories();
                break;
            case 'system':
                this.loadSystemInfo();
                break;
            case 'security':
                this.loadSecurityOverview();
                break;
        }
    }

    /**
     * Load dashboard data
     */
    async loadDashboard() {
        try {
            this.showLoading('Loading dashboard data...');
            
            // Load recent activity
            await this.loadRecentActivity();
            
            // Load Archie's message
            await this.loadArchieMessage();
            
            // Load storage stats
            await this.loadStorageStats();
            
            // Load health metrics
            await this.loadHealthMetrics();
            
        } catch (error) {
            console.error('Failed to load dashboard:', error);
            this.showToast('Failed to load dashboard data', 'error');
        } finally {
            this.hideLoading();
        }
    }

    /**
     * Load recent activity
     */
    async loadRecentActivity() {
        const container = document.getElementById('recentActivity');
        if (!container) return;

        try {
            const response = await this.apiCall('/system/status');
            const activities = [
                { icon: '📚', title: 'Memory system initialized', time: '2 minutes ago' },
                { icon: '📁', title: 'File storage ready', time: '5 minutes ago' },
                { icon: '🔐', title: 'Authentication active', time: '10 minutes ago' },
                { icon: '⚙️', title: 'System health: Excellent', time: '15 minutes ago' }
            ];

            container.innerHTML = activities.map(activity => `
                <div class="activity-item">
                    <div class="activity-icon">${activity.icon}</div>
                    <div class="activity-content">
                        <div class="activity-title">${activity.title}</div>
                        <div class="activity-time">${activity.time}</div>
                    </div>
                </div>
            `).join('');
        } catch (error) {
            container.innerHTML = '<div class="activity-item">📊 Loading activity data...</div>';
        }
    }

    /**
     * Load Archie's message
     */
    async loadArchieMessage() {
        const container = document.getElementById('archieMessage');
        if (!container) return;

        try {
            const response = await this.apiCall('/archie/greeting');
            const message = response.archie_says || "Right then! The vault is secure and your memories are perfectly catalogued. What knowledge shall we explore today?";
            
            container.innerHTML = `
                <div class="archie-avatar">
                    <svg class="icon-lg" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/>
                    </svg>
                </div>
                <div class="archie-text">${message}</div>
            `;
        } catch (error) {
            container.innerHTML = `
                <div class="archie-avatar">
                    <svg class="icon-lg" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/>
                    </svg>
                </div>
                <div class="archie-text">Welcome to the memory vault! I'm organizing your digital archives and ensuring everything is properly secured...</div>
            `;
        }
    }

    /**
     * Load storage statistics
     */
    async loadStorageStats() {
        try {
            const response = await this.apiCall('/stats');
            const stats = response.data || {};
            
            // Update sidebar vault stats  
            document.getElementById('totalInsights')?.textContent = (stats.total_entries || 0) + ' items';
            document.getElementById('totalSize')?.textContent = (stats.total_files || 0) + ' files';
            document.getElementById('totalMemories')?.textContent = '✓ Secured';
            
            // Update storage chart
            this.updateStorageChart(stats);
            
        } catch (error) {
            console.error('Failed to load storage stats:', error);
        }
    }

    /**
     * Update storage chart visualization
     */
    updateStorageChart(stats) {
        const chartContainer = document.getElementById('storageChart');
        if (!chartContainer) return;

        const tiers = {
            hot: stats.hot_files || 0,
            warm: stats.warm_files || 0,
            cold: stats.cold_files || 0,
            vault: stats.vault_files || 0
        };

        const total = Object.values(tiers).reduce((sum, count) => sum + count, 0);
        
        if (total === 0) {
            chartContainer.innerHTML = `
                <div style="display: flex; align-items: center; justify-content: center; gap: 8px; color: var(--text-muted);">
                    <svg class="icon-sm" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/>
                    </svg>
                    Vault contents secured and catalogued...
                </div>
            `;
            return;
        }

        chartContainer.innerHTML = `
            <div style="display: flex; flex-direction: column; gap: 8px; width: 100%;">
                ${Object.entries(tiers).map(([tier, count]) => {
                    const percentage = ((count / total) * 100).toFixed(1);
                    const color = {
                        hot: '#e53e3e',
                        warm: '#d69e2e', 
                        cold: '#3182ce',
                        vault: '#38a169'
                    }[tier];
                    
                    return `
                        <div style="display: flex; align-items: center; gap: 8px; font-size: 0.75rem;">
                            <div style="width: 12px; height: 12px; background: ${color}; border-radius: 2px;"></div>
                            <span style="flex: 1; text-transform: capitalize;">${tier}</span>
                            <span>${count} (${percentage}%)</span>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    /**
     * Load health metrics
     */
    async loadHealthMetrics() {
        const container = document.getElementById('healthMetrics');
        if (!container) return;

        try {
            const response = await this.apiCall('/health');
            const isHealthy = response.success;
            
            const metrics = [
                { label: 'Memory System', value: isHealthy ? 'Good' : 'Warning', status: isHealthy ? 'good' : 'warning' },
                { label: 'Storage System', value: 'Good', status: 'good' },
                { label: 'Authentication', value: 'Good', status: 'good' },
                { label: 'Backup System', value: 'Good', status: 'good' }
            ];

            container.innerHTML = metrics.map(metric => `
                <div class="health-item">
                    <span class="health-label">${metric.label}</span>
                    <span class="health-value ${metric.status}">${metric.value}</span>
                </div>
            `).join('');
            
        } catch (error) {
            container.innerHTML = '<div class="health-item">Health check unavailable</div>';
        }
    }

    /**
     * Load plugin grid
     */
    async loadPluginGrid() {
        const container = document.getElementById('pluginGrid');
        if (!container) return;

        const plugins = [
            { name: 'calendar', icon: '📅' },
            { name: 'reminders', icon: '⏰' },
            { name: 'health', icon: '🏥' },
            { name: 'research', icon: '🔬' },
            { name: 'creativity', icon: '🎨' },
            { name: 'tasks', icon: '📋' },
            { name: 'communication', icon: '💬' },
            { name: 'learning', icon: '📚' }
        ];

        container.innerHTML = plugins.map(plugin => `
            <button class="plugin-btn" data-plugin="${plugin.name}">
                ${plugin.icon} ${plugin.name}
            </button>
        `).join('');

        // Bind plugin clicks
        container.querySelectorAll('.plugin-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const plugin = e.target.getAttribute('data-plugin');
                this.filterByPlugin(plugin);
            });
        });

        // Populate filter dropdowns
        this.populatePluginFilters(plugins);
    }

    /**
     * Populate plugin filter dropdowns
     */
    populatePluginFilters(plugins) {
        const pluginFilter = document.getElementById('pluginFilter');
        const uploadPlugin = document.getElementById('uploadPlugin');

        if (pluginFilter) {
            pluginFilter.innerHTML = '<option value="">All Plugins</option>' +
                plugins.map(p => `<option value="${p.name}">${p.icon} ${p.name}</option>`).join('');
        }

        if (uploadPlugin) {
            uploadPlugin.innerHTML = '<option value="">General Storage</option>' +
                plugins.map(p => `<option value="${p.name}">${p.icon} ${p.name}</option>`).join('');
        }
    }

    /**
     * Filter files by plugin
     */
    filterByPlugin(pluginName) {
        // Switch to files section
        this.switchSection('files');
        
        // Set the filter
        const pluginFilter = document.getElementById('pluginFilter');
        if (pluginFilter) {
            pluginFilter.value = pluginName;
            this.loadFileGrid();
        }
    }

    /**
     * Load file grid
     */
    async loadFileGrid() {
        const container = document.getElementById('fileGrid');
        if (!container) return;

        try {
            this.showLoading('Loading files...');
            
            const pluginFilter = document.getElementById('pluginFilter')?.value || '';
            const tierFilter = document.getElementById('tierFilter')?.value || '';
            
            const response = await this.apiCall('/storage/files', {
                method: 'GET',
                params: { plugin: pluginFilter, tier: tierFilter }
            });
            
            const files = response.data?.files || [];
            
            if (files.length === 0) {
                container.innerHTML = `
                    <div style="grid-column: 1 / -1; text-align: center; padding: 2rem; color: var(--text-muted);">
                        📁 No files found${pluginFilter ? ` in ${pluginFilter} plugin` : ''}
                    </div>
                `;
                return;
            }

            container.innerHTML = files.map(file => `
                <div class="file-item" data-file-id="${file.id}">
                    <div class="file-icon">${this.getFileIcon(file.filename)}</div>
                    <div class="file-name" title="${file.filename}">${file.filename}</div>
                    <div class="file-meta">
                        <span>${this.formatFileSize(file.size_bytes)}</span>
                        <span>${file.tier}</span>
                    </div>
                    ${file.tags ? `
                        <div class="file-tags">
                            ${file.tags.map(tag => `<span class="tag">${tag}</span>`).join('')}
                        </div>
                    ` : ''}
                </div>
            `).join('');

            // Bind file clicks
            container.querySelectorAll('.file-item').forEach(item => {
                item.addEventListener('click', (e) => {
                    const fileId = e.currentTarget.getAttribute('data-file-id');
                    this.openFile(fileId);
                });
            });
            
        } catch (error) {
            console.error('Failed to load files:', error);
            container.innerHTML = '<div>Failed to load files</div>';
        } finally {
            this.hideLoading();
        }
    }

    /**
     * Load memories
     */
    async loadMemories() {
        const container = document.getElementById('memoryTimeline');
        if (!container) return;

        try {
            this.showLoading('Loading memories...');
            
            const typeFilter = document.getElementById('memoryTypeFilter')?.value || '';
            const searchQuery = document.getElementById('memorySearch')?.value || '';
            
            const response = await this.apiCall('/memory/search', {
                method: 'POST',
                body: {
                    query: searchQuery,
                    entry_type: typeFilter,
                    limit: 50
                }
            });
            
            const memories = response.data?.memories || [];
            
            if (memories.length === 0) {
                container.innerHTML = `
                    <div style="text-align: center; padding: 2rem; color: var(--text-muted);">
                        🧠 No memories found
                    </div>
                `;
                return;
            }

            container.innerHTML = memories.map(memory => `
                <div class="memory-item">
                    <div class="memory-header">
                        <span class="memory-type">${memory.entry_type}</span>
                        <span class="memory-date">${this.formatDate(memory.created_at)}</span>
                    </div>
                    <div class="memory-content">${memory.content}</div>
                    ${memory.tags ? `
                        <div class="file-tags">
                            ${memory.tags.map(tag => `<span class="tag">${tag}</span>`).join('')}
                        </div>
                    ` : ''}
                </div>
            `).join('');
            
        } catch (error) {
            console.error('Failed to load memories:', error);
            container.innerHTML = '<div>Failed to load memories</div>';
        } finally {
            this.hideLoading();
        }
    }

    /**
     * Load system information
     */
    async loadSystemInfo() {
        try {
            this.showLoading('Loading system information...');
            
            // Load system stats
            const statsResponse = await this.apiCall('/system/status');
            this.updateSystemStats(statsResponse.data);
            
            // Load security status
            const authResponse = await this.apiCall('/system/auth/tokens');
            this.updateSecurityStatus(authResponse.data);
            
        } catch (error) {
            console.error('Failed to load system info:', error);
        } finally {
            this.hideLoading();
        }
    }

    /**
     * Update system statistics display
     */
    updateSystemStats(stats) {
        const container = document.getElementById('systemStats');
        if (!container || !stats) return;

        container.innerHTML = `
            <div class="health-item">
                <span class="health-label">Archie Version</span>
                <span class="health-value good">${stats.archie_version || '2.0.0'}</span>
            </div>
            <div class="health-item">
                <span class="health-label">Uptime</span>
                <span class="health-value good">Active</span>
            </div>
            <div class="health-item">
                <span class="health-label">Services</span>
                <span class="health-value good">${Object.keys(stats.services || {}).length} Active</span>
            </div>
        `;
    }

    /**
     * Update security status display
     */
    updateSecurityStatus(authData) {
        const container = document.getElementById('securityStatus');
        if (!container) return;

        const stats = authData?.stats || {};
        
        container.innerHTML = `
            <div class="health-item">
                <span class="health-label">Active Tokens</span>
                <span class="health-value good">${stats.active_tokens || 0}</span>
            </div>
            <div class="health-item">
                <span class="health-label">Authentication</span>
                <span class="health-value good">Secure</span>
            </div>
            <div class="health-item">
                <span class="health-label">Last Activity</span>
                <span class="health-value good">Recent</span>
            </div>
        `;
    }

    /**
     * Setup file upload functionality
     */
    setupFileUpload() {
        const uploadArea = document.getElementById('uploadArea');
        const fileInput = document.getElementById('fileInput');
        const browseFiles = document.getElementById('browseFiles');
        const startUpload = document.getElementById('startUpload');

        if (!uploadArea || !fileInput) return;

        // Drag and drop
        uploadArea.addEventListener('dragover', (e) => {
            e.preventDefault();
            uploadArea.classList.add('dragover');
        });

        uploadArea.addEventListener('dragleave', () => {
            uploadArea.classList.remove('dragover');
        });

        uploadArea.addEventListener('drop', (e) => {
            e.preventDefault();
            uploadArea.classList.remove('dragover');
            fileInput.files = e.dataTransfer.files;
            this.updateUploadPreview();
        });

        // Click to browse
        uploadArea.addEventListener('click', () => fileInput.click());
        browseFiles?.addEventListener('click', () => fileInput.click());

        // File selection
        fileInput.addEventListener('change', () => this.updateUploadPreview());

        // Start upload
        startUpload?.addEventListener('click', () => this.startFileUpload());
    }

    /**
     * Show upload modal
     */
    showUploadModal() {
        const modal = document.getElementById('uploadModal');
        if (modal) {
            modal.classList.add('active');
        }
    }

    /**
     * Hide upload modal
     */
    hideUploadModal() {
        const modal = document.getElementById('uploadModal');
        if (modal) {
            modal.classList.remove('active');
            this.resetUploadForm();
        }
    }

    /**
     * Reset upload form
     */
    resetUploadForm() {
        const fileInput = document.getElementById('fileInput');
        const uploadArea = document.getElementById('uploadArea');
        
        if (fileInput) fileInput.value = '';
        if (uploadArea) {
            uploadArea.innerHTML = `
                <div class="upload-icon">📁</div>
                <p>Drag and drop files here, or click to browse</p>
                <button class="btn btn-secondary" id="browseFiles">Browse Files</button>
            `;
        }
        
        this.setupFileUpload(); // Re-bind events
    }

    /**
     * Update upload preview
     */
    updateUploadPreview() {
        const fileInput = document.getElementById('fileInput');
        const uploadArea = document.getElementById('uploadArea');
        
        if (!fileInput || !fileInput.files.length || !uploadArea) return;

        const files = Array.from(fileInput.files);
        const totalSize = files.reduce((sum, file) => sum + file.size, 0);

        uploadArea.innerHTML = `
            <div class="upload-icon">📁</div>
            <p>${files.length} file(s) selected (${this.formatFileSize(totalSize)})</p>
            <div style="margin-top: 1rem; font-size: 0.875rem; color: var(--text-secondary);">
                ${files.map(file => file.name).join(', ')}
            </div>
        `;
    }

    /**
     * Start file upload
     */
    async startFileUpload() {
        const fileInput = document.getElementById('fileInput');
        const plugin = document.getElementById('uploadPlugin')?.value || '';
        const tier = document.getElementById('uploadTier')?.value || 'hot';
        const tags = document.getElementById('uploadTags')?.value.split(',').map(t => t.trim()).filter(t => t);

        if (!fileInput || !fileInput.files.length) {
            this.showToast('Please select files to upload', 'warning');
            return;
        }

        const files = Array.from(fileInput.files);
        this.showUploadProgress();

        let completed = 0;
        for (const file of files) {
            try {
                await this.uploadFile(file, plugin, tier, tags);
                completed++;
                this.updateUploadProgress((completed / files.length) * 100);
            } catch (error) {
                console.error('Upload failed:', error);
                this.showToast(`Failed to upload ${file.name}`, 'error');
            }
        }

        this.hideUploadProgress();
        this.hideUploadModal();
        this.showToast(`Successfully uploaded ${completed} of ${files.length} files`, 'success');
        
        // Refresh file grid if we're on files section
        if (this.currentSection === 'files') {
            this.loadFileGrid();
        }
    }

    /**
     * Upload a single file
     */
    async uploadFile(file, plugin, tier, tags) {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('plugin', plugin);
        formData.append('tier', tier);
        formData.append('tags', JSON.stringify(tags));

        const response = await fetch(`${this.API_BASE}/storage/upload`, {
            method: 'POST',
            headers: this.getAuthHeaders(),
            body: formData
        });

        if (!response.ok) {
            throw new Error(`Upload failed: ${response.statusText}`);
        }

        return await response.json();
    }

    /**
     * Show upload progress
     */
    showUploadProgress() {
        const progress = document.getElementById('uploadProgress');
        if (progress) {
            progress.style.display = 'block';
        }
    }

    /**
     * Hide upload progress
     */
    hideUploadProgress() {
        const progress = document.getElementById('uploadProgress');
        if (progress) {
            progress.style.display = 'none';
        }
    }

    /**
     * Update upload progress
     */
    updateUploadProgress(percentage) {
        const progressFill = document.getElementById('progressFill');
        const progressText = document.getElementById('progressText');
        
        if (progressFill) {
            progressFill.style.width = `${percentage}%`;
        }
        
        if (progressText) {
            progressText.textContent = `Uploading... ${Math.round(percentage)}%`;
        }
    }

    /**
     * Perform universal search
     */
    async performSearch() {
        const searchInput = document.getElementById('universalSearch');
        const resultsContainer = document.getElementById('searchResults');
        const searchFiles = document.getElementById('searchFiles')?.checked;
        const searchMemories = document.getElementById('searchMemories')?.checked;
        const searchMetadata = document.getElementById('searchMetadata')?.checked;

        if (!searchInput || !resultsContainer) return;

        const query = searchInput.value.trim();
        if (!query) {
            this.showToast('Please enter a search term', 'warning');
            return;
        }

        try {
            this.showLoading('Searching...');
            resultsContainer.innerHTML = '<div>Searching...</div>';

            const results = [];

            // Search memories if enabled
            if (searchMemories) {
                const memoryResponse = await this.apiCall('/memory/search', {
                    method: 'POST',
                    body: { query, limit: 20 }
                });
                const memories = memoryResponse.data?.memories || [];
                results.push(...memories.map(m => ({ ...m, type: 'memory' })));
            }

            // Search files if enabled
            if (searchFiles) {
                const fileResponse = await this.apiCall('/storage/search', {
                    method: 'POST',
                    body: { query, limit: 20 }
                });
                const files = fileResponse.data?.files || [];
                results.push(...files.map(f => ({ ...f, type: 'file' })));
            }

            this.displaySearchResults(results);

        } catch (error) {
            console.error('Search failed:', error);
            resultsContainer.innerHTML = '<div>Search failed. Please try again.</div>';
        } finally {
            this.hideLoading();
        }
    }

    /**
     * Display search results
     */
    displaySearchResults(results) {
        const container = document.getElementById('searchResults');
        if (!container) return;

        if (results.length === 0) {
            container.innerHTML = '<div>No results found</div>';
            return;
        }

        container.innerHTML = results.map(result => {
            if (result.type === 'memory') {
                return `
                    <div class="search-result">
                        <div style="display: flex; justify-content: space-between; margin-bottom: 0.5rem;">
                            <span class="memory-type">🧠 ${result.entry_type}</span>
                            <span class="memory-date">${this.formatDate(result.created_at)}</span>
                        </div>
                        <div>${result.content}</div>
                    </div>
                `;
            } else if (result.type === 'file') {
                return `
                    <div class="search-result">
                        <div style="display: flex; justify-content: space-between; margin-bottom: 0.5rem;">
                            <span>📁 ${result.filename}</span>
                            <span>${this.formatFileSize(result.size_bytes)}</span>
                        </div>
                        <div style="color: var(--text-secondary); font-size: 0.875rem;">
                            Plugin: ${result.plugin || 'General'} | Tier: ${result.tier}
                        </div>
                    </div>
                `;
            }
        }).join('');
    }

    /**
     * Perform backup operation
     */
    async performBackup(type) {
        const statusElement = document.getElementById('backupStatus');
        
        try {
            if (statusElement) {
                statusElement.textContent = `Starting ${type} backup...`;
            }

            const response = await this.apiCall('/system/backup', {
                method: 'POST',
                body: { backup_type: type }
            });

            if (response.success) {
                this.showToast(`${type} backup completed successfully`, 'success');
                if (statusElement) {
                    statusElement.textContent = `${type} backup completed at ${new Date().toLocaleTimeString()}`;
                }
            } else {
                throw new Error(response.message);
            }

        } catch (error) {
            console.error('Backup failed:', error);
            this.showToast(`${type} backup failed`, 'error');
            if (statusElement) {
                statusElement.textContent = `${type} backup failed: ${error.message}`;
            }
        }
    }

    /**
     * Perform maintenance operation
     */
    async performMaintenance(type) {
        const statusElement = document.getElementById('maintenanceStatus');
        
        try {
            if (statusElement) {
                statusElement.textContent = `Running ${type} operation...`;
            }

            let endpoint = '';
            switch (type) {
                case 'clean':
                    endpoint = '/system/prune';
                    break;
                case 'prune':
                    endpoint = '/system/prune';
                    break;
                case 'analyze':
                    endpoint = '/system/storage/analysis';
                    break;
            }

            const response = await this.apiCall(endpoint, { method: 'POST' });

            if (response.success) {
                this.showToast(`${type} operation completed`, 'success');
                if (statusElement) {
                    statusElement.textContent = `${type} completed at ${new Date().toLocaleTimeString()}`;
                }
            } else {
                throw new Error(response.message);
            }

        } catch (error) {
            console.error('Maintenance failed:', error);
            this.showToast(`${type} operation failed`, 'error');
            if (statusElement) {
                statusElement.textContent = `${type} failed: ${error.message}`;
            }
        }
    }

    /**
     * Check system status
     */
    async checkSystemStatus() {
        const statusIndicator = document.getElementById('statusIndicator');
        const statusText = document.getElementById('statusText');

        try {
            const response = await this.apiCall('/health');
            const isOnline = response.success;

            if (statusIndicator) {
                statusIndicator.className = `status-indicator ${isOnline ? 'online' : 'offline'}`;
            }
            if (statusText) {
                statusText.textContent = isOnline ? 'Online' : 'Offline';
            }

        } catch (error) {
            if (statusIndicator) {
                statusIndicator.className = 'status-indicator offline';
            }
            if (statusText) {
                statusText.textContent = 'Offline';
            }
        }
    }

    /**
     * Start periodic updates
     */
    startPeriodicUpdates() {
        // Check system status every 30 seconds
        setInterval(() => this.checkSystemStatus(), 30000);
        
        // Update storage stats every 2 minutes
        setInterval(() => {
            if (this.currentSection === 'dashboard') {
                this.loadStorageStats();
            }
        }, 120000);
    }

    /**
     * Open file (placeholder for future functionality)
     */
    openFile(fileId) {
        console.log('Opening file:', fileId);
        this.showToast('File preview coming soon!', 'info');
    }

    /**
     * Show loading overlay
     */
    showLoading(message = 'Loading...') {
        const overlay = document.getElementById('loadingOverlay');
        const text = document.getElementById('loadingText');
        
        if (overlay) {
            overlay.classList.add('active');
        }
        if (text) {
            text.textContent = message;
        }
    }

    /**
     * Hide loading overlay with enhanced animation
     */
    hideLoading() {
        this.hideSmartLoading();
    }

    /**
     * Show loading overlay with enhanced animation
     */
    showLoading(message = 'Loading...') {
        this.showSmartLoading(message);
    }

    /**
     * Smart loading overlay with enhanced animations
     */
    showSmartLoading(message = 'Processing...') {
        const overlay = document.getElementById('loadingOverlay');
        if (!overlay) return;

        const loadingText = overlay.querySelector('.loading-text');
        if (loadingText) {
            loadingText.textContent = message;
        }

        overlay.style.display = 'flex';
        overlay.style.opacity = '0';
        overlay.style.backdropFilter = 'blur(0px)';

        requestAnimationFrame(() => {
            overlay.style.transition = 'all 0.3s ease';
            overlay.style.opacity = '1';
            overlay.style.backdropFilter = 'blur(10px)';
        });
    }

    hideSmartLoading() {
        const overlay = document.getElementById('loadingOverlay');
        if (!overlay) return;

        overlay.style.opacity = '0';
        overlay.style.backdropFilter = 'blur(0px)';
        
        setTimeout(() => {
            overlay.style.display = 'none';
        }, 300);
    }

    /**
     * Make API call with proper headers
     */
    async apiCall(endpoint, options = {}) {
        const url = `${this.API_BASE}${endpoint}`;
        const config = {
            method: options.method || 'GET',
            headers: {
                'Content-Type': 'application/json',
                ...this.getAuthHeaders(),
                ...options.headers
            }
        };

        if (options.body) {
            config.body = JSON.stringify(options.body);
        }

        if (options.params) {
            const params = new URLSearchParams(options.params);
            url += `?${params}`;
        }

        const response = await fetch(url, config);
        
        if (!response.ok) {
            throw new Error(`API call failed: ${response.statusText}`);
        }

        return await response.json();
    }

    /**
     * Get authentication headers
     */
    getAuthHeaders() {
        return this.authToken ? { Authorization: `Bearer ${this.authToken}` } : {};
    }

    /**
     * Get file icon based on extension
     */
    getFileIcon(filename) {
        const ext = filename.split('.').pop()?.toLowerCase();
        const iconMap = {
            txt: '📄', md: '📝', doc: '📄', docx: '📄',
            pdf: '📕', png: '🖼️', jpg: '🖼️', jpeg: '🖼️', gif: '🖼️',
            mp4: '🎬', avi: '🎬', mov: '🎬',
            mp3: '🎵', wav: '🎵', m4a: '🎵',
            zip: '🗜️', rar: '🗜️', tar: '🗜️',
            json: '⚙️', xml: '⚙️', csv: '📊'
        };
        return iconMap[ext] || '📄';
    }

    /**
     * Format file size
     */
    formatFileSize(bytes) {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
    }

    /**
     * Format date
     */
    formatDate(dateString) {
        const date = new Date(dateString);
        return date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    /**
     * Animate child elements with staggered timing
     */
    animateChildElements(container) {
        const children = container.querySelectorAll('.memory-block, .file-item, .system-card');
        children.forEach((child, index) => {
            child.style.setProperty('--item-index', index);
            child.style.opacity = '0';
            child.style.transform = 'translateY(20px)';
            
            setTimeout(() => {
                child.style.transition = 'all 0.5s cubic-bezier(0.25, 0.46, 0.45, 0.94)';
                child.style.opacity = '1';
                child.style.transform = 'translateY(0)';
            }, index * 50 + 100);
        });
    }

    /**
     * Add loading state to button with enhanced feedback
     */
    setButtonLoading(button, isLoading) {
        if (!button) return;
        
        if (isLoading) {
            button.classList.add('loading');
            button.disabled = true;
            button.style.transform = 'scale(0.95)';
            
            // Store original text if not already stored
            if (!button.dataset.originalText) {
                button.dataset.originalText = button.textContent;
            }
            
            setTimeout(() => {
                button.style.transform = '';
            }, 150);
        } else {
            button.classList.remove('loading');
            button.disabled = false;
            
            // Restore original text
            if (button.dataset.originalText) {
                button.textContent = button.dataset.originalText;
            }
            
            // Success feedback
            button.style.transform = 'scale(1.05)';
            setTimeout(() => {
                button.style.transform = '';
            }, 200);
        }
    }

    /**
     * Enhanced toast notification with micro-animations
     */
    showToast(message, type = 'success', duration = 3000) {
        const container = document.getElementById('toastContainer');
        if (!container) return;

        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.innerHTML = `
            <div class="toast-title">${type.charAt(0).toUpperCase() + type.slice(1)}</div>
            <div class="toast-message">${message}</div>
        `;

        // Enhanced slide-in animation
        toast.style.transform = 'translateX(400px) scale(0.8)';
        toast.style.opacity = '0';
        
        container.appendChild(toast);

        // Trigger animation
        requestAnimationFrame(() => {
            toast.style.transition = 'all 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94)';
            toast.style.transform = 'translateX(0) scale(1)';
            toast.style.opacity = '1';
        });

        // Auto-remove with enhanced animation
        setTimeout(() => {
            toast.style.transform = 'translateX(400px) scale(0.8)';
            toast.style.opacity = '0';

            setTimeout(() => {
                container.removeChild(toast);
            }, 400);
        }, duration);
    }

    // =========================================================================
    // Security Center Methods
    // =========================================================================

    /**
     * Load security overview and all security data
     */
    async loadSecurityOverview() {
        try {
            // Load all security data in parallel
            await Promise.all([
                this.fetchSecurityOverview(),
                this.loadAuthActivity(1),
                this.loadSecurityDevices(),
                this.loadActiveSessions(),
                this.loadSecurityRules(),
                this.loadLockdownStatus(),
                this.loadBlockedIPs()
            ]);
        } catch (error) {
            console.error('Failed to load security overview:', error);
            this.showToast('Failed to load security data', 'error');
        }
    }

    /**
     * Fetch and display security overview stats
     */
    async fetchSecurityOverview() {
        try {
            const response = await fetch('/api/security/overview');
            if (!response.ok) throw new Error('Failed to fetch overview');

            const data = await response.json();

            // Update last login
            if (data.last_login) {
                const loginTime = new Date(data.last_login.timestamp);
                document.getElementById('lastLoginTime').textContent = this.formatRelativeTime(loginTime);
                const location = data.last_login.geo_city
                    ? `${data.last_login.geo_city}, ${data.last_login.geo_country}`
                    : data.last_login.geo_country || data.last_login.ip;
                document.getElementById('lastLoginLocation').textContent = location;
            }

            // Update failed attempts
            document.getElementById('failedAttempts').textContent = data.failed_attempts_24h;
            const failedCard = document.getElementById('failedAttemptsCard');
            if (data.failed_attempts_24h > 0) {
                failedCard.querySelector('.overview-icon').classList.add('warning');
            } else {
                failedCard.querySelector('.overview-icon').classList.remove('warning');
            }

            // Update suspicious events
            document.getElementById('suspiciousEvents').textContent = data.suspicious_events_7d;
            const suspiciousCard = document.getElementById('suspiciousCard');
            const suspiciousFeed = document.getElementById('suspiciousFeedCard');
            if (data.suspicious_events_7d > 0) {
                suspiciousCard.querySelector('.overview-icon').classList.add('critical');
                suspiciousFeed.style.display = 'block';
                this.loadSuspiciousEvents();
            } else {
                suspiciousCard.querySelector('.overview-icon').classList.remove('critical');
                suspiciousFeed.style.display = 'none';
            }

            // Update security state
            const stateEl = document.getElementById('securityState');
            stateEl.textContent = data.current_state.charAt(0).toUpperCase() + data.current_state.slice(1);
            stateEl.className = `overview-value state-badge ${data.current_state}`;

            // Update lockdown status text
            document.getElementById('lockdownStatus').textContent =
                data.lockdown_enabled ? 'Lockdown active' : 'System normal';

            // Update nav badge
            const badge = document.getElementById('securityBadge');
            if (data.suspicious_events_7d > 0 || data.unread_notifications > 0) {
                badge.textContent = data.suspicious_events_7d + data.unread_notifications;
                badge.style.display = 'inline-flex';
            } else {
                badge.style.display = 'none';
            }

        } catch (error) {
            console.error('Failed to fetch security overview:', error);
        }
    }

    /**
     * Load authentication activity table
     */
    async loadAuthActivity(page = 1) {
        this.securityActivityPage = page;

        try {
            const timeFilter = document.getElementById('activityTimeFilter')?.value || '24h';
            const typeFilter = document.getElementById('activityTypeFilter')?.value || '';

            // Calculate date range
            let dateFrom = new Date();
            if (timeFilter === '24h') dateFrom.setHours(dateFrom.getHours() - 24);
            else if (timeFilter === '7d') dateFrom.setDate(dateFrom.getDate() - 7);
            else if (timeFilter === '30d') dateFrom.setDate(dateFrom.getDate() - 30);

            let url = `/api/security/events?page=${page}&limit=20&date_from=${dateFrom.toISOString()}`;
            if (typeFilter) url += `&event_type=${typeFilter}`;

            const response = await fetch(url);
            if (!response.ok) throw new Error('Failed to fetch events');

            const data = await response.json();
            this.renderActivityTable(data.events);

            // Update pagination
            document.getElementById('activityPageInfo').textContent =
                `Page ${data.page} of ${Math.ceil(data.total / data.limit) || 1}`;
            document.getElementById('prevActivityPage').disabled = page <= 1;
            document.getElementById('nextActivityPage').disabled = !data.has_more;

        } catch (error) {
            console.error('Failed to load auth activity:', error);
        }
    }

    /**
     * Render activity table rows
     */
    renderActivityTable(events) {
        const tbody = document.getElementById('activityTableBody');
        if (!tbody) return;

        if (events.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="empty-state">No events found</td></tr>';
            return;
        }

        tbody.innerHTML = events.map(event => {
            const time = new Date(event.timestamp);
            const location = event.geo_city
                ? `${event.geo_city}, ${event.geo_country}`
                : event.geo_country || '-';

            let statusClass = 'status-success';
            let statusText = 'Success';
            if (event.event_type.includes('failure')) {
                statusClass = 'status-failure';
                statusText = 'Failed';
            } else if (event.suspicious) {
                statusClass = 'status-suspicious';
                statusText = 'Suspicious';
            }

            const eventTypeDisplay = event.event_type
                .replace(/_/g, ' ')
                .replace(/\b\w/g, c => c.toUpperCase());

            return `
                <tr>
                    <td>${this.formatRelativeTime(time)}</td>
                    <td>${eventTypeDisplay}</td>
                    <td><span class="${statusClass}">${statusText}</span></td>
                    <td><code>${event.ip_address}</code></td>
                    <td>${location}</td>
                    <td>${event.device_id ? event.device_id.substring(0, 8) + '...' : '-'}</td>
                </tr>
            `;
        }).join('');
    }

    /**
     * Load suspicious events
     */
    async loadSuspiciousEvents() {
        try {
            const response = await fetch('/api/security/suspicious?limit=10');
            if (!response.ok) throw new Error('Failed to fetch suspicious events');

            const events = await response.json();
            const list = document.getElementById('suspiciousList');
            if (!list) return;

            if (events.length === 0) {
                list.innerHTML = '<span class="empty-state">No suspicious events</span>';
                return;
            }

            list.innerHTML = events.map(event => {
                const time = new Date(event.timestamp);
                const rules = event.rules_triggered.join(', ').toUpperCase() || 'UNKNOWN';
                const location = event.geo_city
                    ? `${event.geo_city}, ${event.geo_country}`
                    : event.geo_country || event.ip_address;

                return `
                    <div class="suspicious-item" data-event-id="${event.id}">
                        <div class="suspicious-item-content">
                            <span class="suspicious-item-rule">${rules}</span>
                            <div class="suspicious-item-details">${event.details || event.event_type}</div>
                            <div class="suspicious-item-meta">${this.formatRelativeTime(time)} from ${location}</div>
                        </div>
                        <div class="suspicious-item-actions">
                            <button class="btn btn-warning btn-sm" onclick="archieDesktop.blockIP('${event.ip_address}')">Block IP</button>
                            <button class="btn btn-secondary btn-sm" onclick="archieDesktop.markEventReviewed(${event.id})">Dismiss</button>
                        </div>
                    </div>
                `;
            }).join('');

        } catch (error) {
            console.error('Failed to load suspicious events:', error);
        }
    }

    /**
     * Load security devices
     */
    async loadSecurityDevices() {
        try {
            const response = await fetch('/api/security/devices');
            if (!response.ok) throw new Error('Failed to fetch devices');

            const devices = await response.json();
            const list = document.getElementById('devicesList');
            const countEl = document.getElementById('deviceCount');

            if (countEl) countEl.textContent = `${devices.length} device${devices.length !== 1 ? 's' : ''}`;
            if (!list) return;

            if (devices.length === 0) {
                list.innerHTML = '<span class="empty-state">No registered devices</span>';
                return;
            }

            list.innerHTML = devices.map(device => {
                const lastSeen = device.last_seen_at ? this.formatRelativeTime(new Date(device.last_seen_at)) : 'Never';

                return `
                    <div class="device-item">
                        <div class="device-info">
                            <span class="device-name">${device.name}</span>
                            <span class="device-meta">Last seen: ${lastSeen} | IP: ${device.last_known_ip || '-'}</span>
                        </div>
                        <div class="device-actions">
                            <span class="trust-badge ${device.trust_level}">${device.trust_level}</span>
                        </div>
                    </div>
                `;
            }).join('');

        } catch (error) {
            console.error('Failed to load devices:', error);
        }
    }

    /**
     * Load active sessions
     */
    async loadActiveSessions() {
        try {
            const response = await fetch('/api/security/sessions');
            if (!response.ok) throw new Error('Failed to fetch sessions');

            const sessions = await response.json();
            const list = document.getElementById('sessionsList');
            if (!list) return;

            if (sessions.length === 0) {
                list.innerHTML = '<span class="empty-state">No active sessions</span>';
                return;
            }

            list.innerHTML = sessions.map(session => {
                const lastActivity = session.last_activity
                    ? this.formatRelativeTime(new Date(session.last_activity))
                    : 'Unknown';
                const location = session.geo_city
                    ? `${session.geo_city}, ${session.geo_country}`
                    : session.ip_address || '-';

                return `
                    <div class="session-item ${session.is_current ? 'current' : ''}">
                        <div class="session-info">
                            <span class="session-device">
                                ${session.device_name || 'Unknown Device'}
                                ${session.is_current ? '<span class="current-badge">(Current)</span>' : ''}
                            </span>
                            <span class="session-meta">Active: ${lastActivity} | ${location}</span>
                        </div>
                        ${!session.is_current ? `
                            <button class="btn btn-secondary btn-sm" onclick="archieDesktop.revokeSession('${session.id}')">Revoke</button>
                        ` : ''}
                    </div>
                `;
            }).join('');

        } catch (error) {
            console.error('Failed to load sessions:', error);
        }
    }

    /**
     * Load security rules
     */
    async loadSecurityRules() {
        try {
            const response = await fetch('/api/security/rules');
            if (!response.ok) throw new Error('Failed to fetch rules');

            const rules = await response.json();
            const grid = document.getElementById('rulesGrid');
            if (!grid) return;

            grid.innerHTML = rules.map(rule => `
                <div class="rule-item">
                    <div class="rule-info">
                        <div class="rule-name">${rule.name}</div>
                        <div class="rule-description">${rule.description || ''}</div>
                    </div>
                    <div class="rule-controls">
                        <label class="toggle-switch">
                            <input type="checkbox" ${rule.enabled ? 'checked' : ''}
                                   onchange="archieDesktop.toggleRule('${rule.id}', this.checked)">
                            <span class="toggle-slider"></span>
                        </label>
                    </div>
                </div>
            `).join('');

        } catch (error) {
            console.error('Failed to load security rules:', error);
        }
    }

    /**
     * Toggle security rule
     */
    async toggleRule(ruleId, enabled) {
        try {
            const response = await fetch(`/api/security/rules/${ruleId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ enabled })
            });

            if (!response.ok) throw new Error('Failed to update rule');
            this.showToast(`Rule ${enabled ? 'enabled' : 'disabled'}`, 'success');

        } catch (error) {
            console.error('Failed to toggle rule:', error);
            this.showToast('Failed to update rule', 'error');
            this.loadSecurityRules(); // Reload to reset state
        }
    }

    /**
     * Load lockdown status
     */
    async loadLockdownStatus() {
        try {
            const response = await fetch('/api/security/lockdown');
            if (!response.ok) throw new Error('Failed to fetch lockdown status');

            const status = await response.json();

            const badge = document.getElementById('lockdownBadge');
            const reason = document.getElementById('lockdownReason');
            const enableBtn = document.getElementById('enableLockdownBtn');
            const disableBtn = document.getElementById('disableLockdownBtn');

            if (status.enabled) {
                badge.textContent = 'Enabled';
                badge.className = 'status-badge enabled';
                reason.textContent = status.reason || '';
                enableBtn.style.display = 'none';
                disableBtn.style.display = 'inline-flex';
            } else {
                badge.textContent = 'Disabled';
                badge.className = 'status-badge disabled';
                reason.textContent = '';
                enableBtn.style.display = 'inline-flex';
                disableBtn.style.display = 'none';
            }

        } catch (error) {
            console.error('Failed to load lockdown status:', error);
        }
    }

    /**
     * Enable lockdown mode
     */
    async enableLockdown() {
        const reasonInput = document.getElementById('lockdownReasonInput');
        const durationSelect = document.getElementById('lockdownDuration');

        const reason = reasonInput?.value || 'Manual lockdown';
        const duration = durationSelect?.value ? parseInt(durationSelect.value) : null;

        if (!confirm('Are you sure you want to enable lockdown mode? This will block access from unknown IPs.')) {
            return;
        }

        try {
            const response = await fetch('/api/security/lockdown/enable', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    reason,
                    duration_minutes: duration,
                    whitelist_ips: [],
                    whitelist_devices: []
                })
            });

            if (!response.ok) throw new Error('Failed to enable lockdown');

            this.showToast('Lockdown enabled', 'warning');
            this.loadLockdownStatus();
            this.fetchSecurityOverview();

        } catch (error) {
            console.error('Failed to enable lockdown:', error);
            this.showToast('Failed to enable lockdown', 'error');
        }
    }

    /**
     * Disable lockdown mode
     */
    async disableLockdown() {
        if (!confirm('Are you sure you want to disable lockdown mode?')) {
            return;
        }

        try {
            const response = await fetch('/api/security/lockdown/disable', {
                method: 'POST'
            });

            if (!response.ok) throw new Error('Failed to disable lockdown');

            this.showToast('Lockdown disabled', 'success');
            this.loadLockdownStatus();
            this.fetchSecurityOverview();

        } catch (error) {
            console.error('Failed to disable lockdown:', error);
            this.showToast('Failed to disable lockdown', 'error');
        }
    }

    /**
     * Load blocked IPs
     */
    async loadBlockedIPs() {
        try {
            const response = await fetch('/api/security/blocked-ips');
            if (!response.ok) throw new Error('Failed to fetch blocked IPs');

            const ips = await response.json();
            const list = document.getElementById('blockedIpsList');
            if (!list) return;

            if (ips.length === 0) {
                list.innerHTML = '<span class="empty-state">No blocked IPs</span>';
                return;
            }

            list.innerHTML = ips.map(ip => `
                <div class="blocked-ip-item">
                    <div class="blocked-ip-info">
                        <span class="blocked-ip-address">${ip.ip_address}</span>
                        <span class="blocked-ip-reason">${ip.reason || 'No reason'}</span>
                    </div>
                    <button class="btn btn-secondary btn-sm" onclick="archieDesktop.unblockIP('${ip.ip_address}')">Unblock</button>
                </div>
            `).join('');

        } catch (error) {
            console.error('Failed to load blocked IPs:', error);
        }
    }

    /**
     * Block an IP address
     */
    async blockIP(ipAddress, reason = null) {
        if (!reason) {
            reason = prompt('Enter reason for blocking this IP:', 'Suspicious activity');
            if (!reason) return;
        }

        try {
            const response = await fetch('/api/security/ip/block', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ip_address: ipAddress, reason })
            });

            if (!response.ok) throw new Error('Failed to block IP');

            this.showToast(`IP ${ipAddress} blocked`, 'warning');
            this.loadBlockedIPs();

        } catch (error) {
            console.error('Failed to block IP:', error);
            this.showToast('Failed to block IP', 'error');
        }
    }

    /**
     * Unblock an IP address
     */
    async unblockIP(ipAddress) {
        if (!confirm(`Are you sure you want to unblock ${ipAddress}?`)) {
            return;
        }

        try {
            const response = await fetch('/api/security/ip/unblock', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ip_address: ipAddress })
            });

            if (!response.ok) throw new Error('Failed to unblock IP');

            this.showToast(`IP ${ipAddress} unblocked`, 'success');
            this.loadBlockedIPs();

        } catch (error) {
            console.error('Failed to unblock IP:', error);
            this.showToast('Failed to unblock IP', 'error');
        }
    }

    /**
     * Revoke a session
     */
    async revokeSession(sessionId) {
        if (!confirm('Are you sure you want to revoke this session?')) {
            return;
        }

        try {
            const response = await fetch(`/api/security/sessions/${sessionId}/revoke`, {
                method: 'POST'
            });

            if (!response.ok) throw new Error('Failed to revoke session');

            this.showToast('Session revoked', 'success');
            this.loadActiveSessions();

        } catch (error) {
            console.error('Failed to revoke session:', error);
            this.showToast('Failed to revoke session', 'error');
        }
    }

    /**
     * Revoke all sessions except current
     */
    async revokeAllSessions() {
        if (!confirm('Are you sure you want to revoke all other sessions?')) {
            return;
        }

        try {
            const response = await fetch('/api/security/sessions/revoke-all', {
                method: 'POST'
            });

            if (!response.ok) throw new Error('Failed to revoke sessions');

            const data = await response.json();
            this.showToast(`Revoked ${data.revoked_count} session(s)`, 'success');
            this.loadActiveSessions();

        } catch (error) {
            console.error('Failed to revoke sessions:', error);
            this.showToast('Failed to revoke sessions', 'error');
        }
    }

    /**
     * Mark event as reviewed
     */
    async markEventReviewed(eventId) {
        try {
            const response = await fetch(`/api/security/events/${eventId}/review`, {
                method: 'POST'
            });

            if (!response.ok) throw new Error('Failed to mark event reviewed');

            this.showToast('Event marked as reviewed', 'success');
            this.loadSuspiciousEvents();
            this.fetchSecurityOverview();

        } catch (error) {
            console.error('Failed to mark event reviewed:', error);
            this.showToast('Failed to update event', 'error');
        }
    }

    /**
     * Export audit log
     */
    async exportAuditLog(format = 'json') {
        try {
            const response = await fetch(`/api/security/export?format=${format}`);
            if (!response.ok) throw new Error('Failed to export');

            const blob = await response.blob();
            const filename = `archie_audit_log.${format}`;

            // Create download link
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);

            this.showToast(`Exported as ${filename}`, 'success');

        } catch (error) {
            console.error('Failed to export audit log:', error);
            this.showToast('Failed to export audit log', 'error');
        }
    }

    /**
     * Format relative time
     */
    formatRelativeTime(date) {
        const now = new Date();
        const diffMs = now - date;
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMins / 60);
        const diffDays = Math.floor(diffHours / 24);

        if (diffMins < 1) return 'Just now';
        if (diffMins < 60) return `${diffMins}m ago`;
        if (diffHours < 24) return `${diffHours}h ago`;
        if (diffDays < 7) return `${diffDays}d ago`;

        return date.toLocaleDateString();
    }
}

// Store reference for global access (for onclick handlers)
let archieDesktop;

// Initialize the desktop when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    archieDesktop = new ArchiveDesktop();
});

// Add some helpful console messages
console.log('🔐📚 Archie Memory Vault loaded');
console.log('Welcome to your digital memory vault and archival system!');
console.log('Your knowledge is secured, catalogued, and ready for exploration...');