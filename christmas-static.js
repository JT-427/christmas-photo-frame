/**
 * 靜態合併版本 - 所有模組已合併為單一文件
 * 此文件不需要 HTTP 服務器，可直接使用 file:// 協議打開
 * 生成時間: 2025-12-25T06:20:23.270Z
 */

// 靜態合併版本 - 所有代碼都在全域作用域中


// ========== src/resource-manager.js ==========
/**
 * 資源管理器 - 統一管理 Canvas、Blob URL 和其他資源
 * 防止記憶體洩漏，提供自動清理機制
 */
class ResourceManager {
    constructor() {
        // 追蹤所有活躍的資源
        this.blobUrls = new Set();
        this.canvases = new Map(); // 儲存 canvas 和其用途
        this.timers = new Set();
        
        // 記憶體監控相關
        this.memoryWarningThreshold = 50 * 1024 * 1024; // 50MB 警告閾值
        this.lastMemoryCheck = 0;
        this.memoryCheckInterval = 30000; // 30秒檢查一次
        
        // 自動清理設定
        this.autoCleanupEnabled = true;
        this.cleanupInterval = 60000; // 1分鐘清理一次
        this.maxBlobAge = 300000; // 5分鐘後自動清理未使用的 Blob
        
        // 資源使用統計
        this.stats = {
            blobsCreated: 0,
            blobsDestroyed: 0,
            canvasesCreated: 0,
            canvasesDestroyed: 0,
            memoryWarnings: 0
        };
        
        this.init();
    }
    
    init() {
        console.log('ResourceManager: 初始化資源管理器');
        
        if (this.autoCleanupEnabled) {
            this.startAutoCleanup();
        }
        
        // 頁面卸載時清理所有資源
        window.addEventListener('beforeunload', () => {
            this.cleanup();
        });
        
        // 定期記憶體檢查
        this.startMemoryMonitoring();
    }
    
    /**
     * 創建並追蹤 Blob URL
     */
    createBlobUrl(blob, purpose = 'unknown') {
        const url = URL.createObjectURL(blob);
        const resource = {
            url,
            blob,
            purpose,
            createdAt: Date.now(),
            size: blob.size
        };
        
        this.blobUrls.add(resource);
        this.stats.blobsCreated++;
        
        console.log(`ResourceManager: 創建 Blob URL (${purpose}):`, {
            url: url.substring(0, 50) + '...',
            size: this.formatBytes(blob.size),
            total: this.blobUrls.size
        });
        
        return url;
    }
    
    /**
     * 撤銷並移除 Blob URL
     */
    revokeBlobUrl(url) {
        if (!url) return false;
        
        // 從追蹤集合中找到並移除
        for (const resource of this.blobUrls) {
            if (resource.url === url) {
                URL.revokeObjectURL(url);
                this.blobUrls.delete(resource);
                this.stats.blobsDestroyed++;
                
                console.log(`ResourceManager: 撤銷 Blob URL (${resource.purpose}):`, {
                    size: this.formatBytes(resource.size),
                    age: Date.now() - resource.createdAt + 'ms',
                    remaining: this.blobUrls.size
                });
                return true;
            }
        }
        
        // 如果找不到追蹤記錄，仍然嘗試撤銷
        try {
            URL.revokeObjectURL(url);
            return true;
        } catch (error) {
            console.warn('ResourceManager: 撤銷 Blob URL 失敗:', error);
            return false;
        }
    }
    
    /**
     * 創建並追蹤 Canvas
     */
    createCanvas(width, height, purpose = 'unknown') {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        
        const resource = {
            canvas,
            purpose,
            createdAt: Date.now(),
            width,
            height
        };
        
        const id = `canvas_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        this.canvases.set(id, resource);
        this.stats.canvasesCreated++;
        
        console.log(`ResourceManager: 創建 Canvas (${purpose}):`, {
            id,
            size: `${width}x${height}`,
            total: this.canvases.size
        });
        
        // 為 canvas 添加標識以便後續清理
        canvas.resourceId = id;
        return canvas;
    }
    
    /**
     * 釋放 Canvas 資源
     */
    releaseCanvas(canvas) {
        if (!canvas || !canvas.resourceId) {
            console.warn('ResourceManager: 嘗試釋放未追蹤的 Canvas');
            return false;
        }
        
        const resource = this.canvases.get(canvas.resourceId);
        if (resource) {
            // 清理 Canvas 內容
            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.clearRect(0, 0, canvas.width, canvas.height);
            }
            
            this.canvases.delete(canvas.resourceId);
            this.stats.canvasesDestroyed++;
            
            console.log(`ResourceManager: 釋放 Canvas (${resource.purpose}):`, {
                id: canvas.resourceId,
                age: Date.now() - resource.createdAt + 'ms',
                remaining: this.canvases.size
            });
            return true;
        }
        
        return false;
    }
    
    /**
     * 創建可追蹤的 Timer
     */
    createTimer(callback, delay, type = 'timeout') {
        const timerId = type === 'interval' 
            ? setInterval(callback, delay)
            : setTimeout(callback, delay);
        
        this.timers.add(timerId);
        
        // 自動清理 setTimeout
        if (type === 'timeout') {
            setTimeout(() => {
                this.timers.delete(timerId);
            }, delay + 100);
        }
        
        return timerId;
    }
    
    /**
     * 清除 Timer
     */
    clearTimer(timerId) {
        if (this.timers.has(timerId)) {
            clearTimeout(timerId);
            clearInterval(timerId);
            this.timers.delete(timerId);
            return true;
        }
        return false;
    }
    
    /**
     * 自動清理過期資源
     */
    startAutoCleanup() {
        const cleanupTimer = setInterval(() => {
            this.performCleanup();
        }, this.cleanupInterval);
        
        this.timers.add(cleanupTimer);
        console.log('ResourceManager: 啟動自動清理機制');
    }
    
    /**
     * 執行清理操作
     */
    performCleanup() {
        const now = Date.now();
        let cleanedBlobs = 0;
        
        // 清理過期的 Blob URLs
        for (const resource of this.blobUrls) {
            if (now - resource.createdAt > this.maxBlobAge) {
                this.revokeBlobUrl(resource.url);
                cleanedBlobs++;
            }
        }
        
        if (cleanedBlobs > 0) {
            console.log(`ResourceManager: 自動清理了 ${cleanedBlobs} 個過期 Blob URL`);
        }
        
        // 觸發垃圾回收建議（僅在支援的瀏覽器中）
        if (window.gc && typeof window.gc === 'function') {
            window.gc();
        }
    }
    
    /**
     * 開始記憶體監控
     */
    startMemoryMonitoring() {
        const monitorTimer = setInterval(() => {
            this.checkMemoryUsage();
        }, this.memoryCheckInterval);
        
        this.timers.add(monitorTimer);
    }
    
    /**
     * 檢查記憶體使用狀況
     */
    checkMemoryUsage() {
        if (!performance.memory) {
            return; // 瀏覽器不支援記憶體 API
        }
        
        const memInfo = performance.memory;
        const usedMemory = memInfo.usedJSHeapSize;
        const totalMemory = memInfo.totalJSHeapSize;
        const memoryLimit = memInfo.jsHeapSizeLimit;
        
        // 檢查是否超過警告閾值
        if (usedMemory > this.memoryWarningThreshold) {
            this.stats.memoryWarnings++;
            console.warn('ResourceManager: 記憶體使用量警告', {
                used: this.formatBytes(usedMemory),
                total: this.formatBytes(totalMemory),
                limit: this.formatBytes(memoryLimit),
                percentage: ((usedMemory / memoryLimit) * 100).toFixed(1) + '%'
            });
            
            // 執行緊急清理
            this.performEmergencyCleanup();
        }
        
        this.lastMemoryCheck = Date.now();
    }
    
    /**
     * 緊急清理
     */
    performEmergencyCleanup() {
        console.log('ResourceManager: 執行緊急清理');
        
        // 清理所有 Blob URLs
        const blobCount = this.blobUrls.size;
        for (const resource of this.blobUrls) {
            this.revokeBlobUrl(resource.url);
        }
        
        // 觸發垃圾回收
        if (window.gc && typeof window.gc === 'function') {
            window.gc();
        }
        
        console.log(`ResourceManager: 緊急清理完成，釋放了 ${blobCount} 個 Blob URL`);
    }
    
    /**
     * 取得資源使用統計
     */
    getStats() {
        const memInfo = performance.memory || {};
        
        return {
            ...this.stats,
            activeBlobUrls: this.blobUrls.size,
            activeCanvases: this.canvases.size,
            activeTimers: this.timers.size,
            memory: {
                used: memInfo.usedJSHeapSize || 0,
                total: memInfo.totalJSHeapSize || 0,
                limit: memInfo.jsHeapSizeLimit || 0
            }
        };
    }
    
    /**
     * 清理所有資源
     */
    cleanup() {
        console.log('ResourceManager: 開始清理所有資源');
        
        // 清理所有 Blob URLs
        for (const resource of this.blobUrls) {
            URL.revokeObjectURL(resource.url);
        }
        this.blobUrls.clear();
        
        // 清理所有 Canvas
        for (const [id, resource] of this.canvases) {
            const ctx = resource.canvas.getContext('2d');
            if (ctx) {
                ctx.clearRect(0, 0, resource.canvas.width, resource.canvas.height);
            }
        }
        this.canvases.clear();
        
        // 清理所有 Timers
        for (const timerId of this.timers) {
            clearTimeout(timerId);
            clearInterval(timerId);
        }
        this.timers.clear();
        
        console.log('ResourceManager: 資源清理完成');
    }
    
    /**
     * 格式化位元組大小
     */
    formatBytes(bytes) {
        if (bytes === 0) return '0 Bytes';
        
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }
}

// 全域資源管理器實例
const resourceManager = new ResourceManager();

// ========== src/analytics.js ==========
/**
 * Google Analytics 追蹤模組
 * 提供隱私友善的使用行為追蹤功能
 */

class Analytics {
    constructor() {
        this.isEnabled = typeof gtag !== 'undefined';
        this.sessionStartTime = Date.now();
        
        if (this.isEnabled) {
            console.log('Analytics: Google Analytics 初始化成功');
        } else {
            console.warn('Analytics: Google Analytics 未載入，追蹤功能已停用');
        }
    }

    /**
     * 安全的事件發送函數
     * @param {string} eventName 事件名稱
     * @param {Object} parameters 事件參數
     */
    trackEvent(eventName, parameters = {}) {
        if (!this.isEnabled) return;
        
        try {
            // 添加通用參數
            const eventData = {
                ...parameters,
                timestamp: Date.now(),
                session_duration: Math.round((Date.now() - this.sessionStartTime) / 1000)
            };
            
            gtag('event', eventName, eventData);
            console.log(`Analytics: 事件已發送 - ${eventName}`, eventData);
        } catch (error) {
            console.error('Analytics: 事件發送失敗', error);
        }
    }

    /**
     * 追蹤主題選擇
     * @param {string} themeName 主題名稱 (johnny-be-good/christmas)
     * @param {string} source 來源 (homepage/direct)
     */
    trackThemeSelected(themeName, source = 'homepage') {
        this.trackEvent('theme_selected', {
            theme_name: themeName,
            source: source,
            event_category: 'navigation'
        });
    }

    /**
     * 追蹤頁面訪問
     * @param {string} pageName 頁面名稱
     * @param {string} theme 當前主題
     */
    trackPageView(pageName, theme = null) {
        this.trackEvent('page_view', {
            page_name: pageName,
            theme: theme,
            event_category: 'engagement'
        });
    }

    /**
     * 追蹤照片上傳
     * @param {string} method 上傳方式 (file_select/camera/drag_drop)
     * @param {string} theme 當前主題
     * @param {number} fileSize 檔案大小 (bytes)
     */
    trackPhotoUpload(method, theme, fileSize = null) {
        this.trackEvent('photo_upload', {
            upload_method: method,
            theme: theme,
            file_size: fileSize,
            event_category: 'user_action'
        });
    }

    /**
     * 追蹤邊框風格選擇
     * @param {string} styleName 風格名稱
     * @param {string} theme 當前主題
     * @param {boolean} isPreview 是否為預覽模式
     */
    trackFrameStyleSelected(styleName, theme, isPreview = false) {
        this.trackEvent('frame_style_selected', {
            style_name: styleName,
            theme: theme,
            is_preview: isPreview,
            event_category: 'customization'
        });
    }

    /**
     * 追蹤輸出格式選擇
     * @param {string} format 格式 (square/portrait/story)
     * @param {string} theme 當前主題
     */
    trackFormatSelected(format, theme) {
        this.trackEvent('format_selected', {
            output_format: format,
            theme: theme,
            event_category: 'customization'
        });
    }

    /**
     * 追蹤照片處理完成
     * @param {string} format 輸出格式
     * @param {string} style 使用的風格
     * @param {string} theme 當前主題
     * @param {number} processingTime 處理時間 (毫秒)
     */
    trackPhotoProcessed(format, style, theme, processingTime) {
        this.trackEvent('photo_processed', {
            output_format: format,
            style_used: style,
            theme: theme,
            processing_time: Math.round(processingTime),
            event_category: 'completion'
        });
    }

    /**
     * 追蹤分享操作
     * @param {string} method 分享方式 (native_share/download/copy_link)
     * @param {string} format 分享格式
     * @param {string} theme 當前主題
     * @param {boolean} success 是否成功
     */
    trackShare(method, format, theme, success = true) {
        this.trackEvent('share_attempt', {
            share_method: method,
            output_format: format,
            theme: theme,
            success: success,
            event_category: 'sharing'
        });
    }

    /**
     * 追蹤下載操作
     * @param {string} format 下載格式
     * @param {string} theme 當前主題
     * @param {boolean} success 是否成功
     */
    trackDownload(format, theme, success = true) {
        this.trackEvent('download_attempt', {
            output_format: format,
            theme: theme,
            success: success,
            event_category: 'sharing'
        });
    }

    /**
     * 追蹤精確調整模式使用
     * @param {string} action 動作 (enter/exit/use)
     * @param {string} theme 當前主題
     * @param {number} duration 使用時長 (毫秒)
     */
    trackPrecisionMode(action, theme, duration = null) {
        this.trackEvent('precision_mode', {
            action: action,
            theme: theme,
            duration: duration ? Math.round(duration) : null,
            event_category: 'advanced_feature'
        });
    }

    /**
     * 追蹤手勢操作
     * @param {string} gestureType 手勢類型 (drag/pinch/rotate/double_tap)
     * @param {string} theme 當前主題
     * @param {boolean} isPrecisionMode 是否在精確模式
     */
    trackGesture(gestureType, theme, isPrecisionMode = false) {
        this.trackEvent('gesture_used', {
            gesture_type: gestureType,
            theme: theme,
            precision_mode: isPrecisionMode,
            event_category: 'interaction'
        });
    }

    /**
     * 追蹤手勢提示完成
     * @param {string} theme 當前主題
     * @param {number} completionRate 完成率 (0-1)
     */
    trackGestureHintsCompleted(theme, completionRate) {
        this.trackEvent('gesture_hints_completed', {
            theme: theme,
            completion_rate: completionRate,
            event_category: 'onboarding'
        });
    }

    /**
     * 追蹤錯誤事件
     * @param {string} errorType 錯誤類型
     * @param {string} errorMessage 錯誤訊息
     * @param {string} context 錯誤發生的上下文
     */
    trackError(errorType, errorMessage, context = null) {
        this.trackEvent('app_error', {
            error_type: errorType,
            error_message: errorMessage.substring(0, 150), // 限制長度保護隱私
            context: context,
            event_category: 'error'
        });
    }

    /**
     * 追蹤使用者離開時的最終狀態
     * @param {string} theme 當前主題
     * @param {boolean} hasCompletedPhoto 是否完成照片處理
     * @param {number} sessionDuration 會話時長
     */
    trackSessionEnd(theme, hasCompletedPhoto, sessionDuration) {
        this.trackEvent('session_end', {
            theme: theme,
            completed_photo: hasCompletedPhoto,
            session_duration: Math.round(sessionDuration / 1000),
            event_category: 'engagement'
        });
    }

    /**
     * 獲取當前主題名稱 (從頁面URL推斷)
     * @returns {string} 主題名稱
     */
    getCurrentTheme() {
        const pathname = window.location.pathname;
        if (pathname.includes('johnny-be-good')) return 'johnny-be-good';
        if (pathname.includes('christmas')) return 'christmas';
        return 'homepage';
    }

    /**
     * 獲取設備類型
     * @returns {string} 設備類型
     */
    getDeviceType() {
        const userAgent = navigator.userAgent.toLowerCase();
        const isMobile = /android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini/i.test(userAgent);
        const isTablet = /ipad|android.*tablet|kindle|silk/i.test(userAgent);
        
        if (isTablet) return 'tablet';
        if (isMobile) return 'mobile';
        return 'desktop';
    }
}

// 創建全域實例
const analytics = new Analytics();

// 頁面載入時自動追蹤頁面訪問
document.addEventListener('DOMContentLoaded', () => {
    const theme = analytics.getCurrentTheme();
    const pageName = theme === 'homepage' ? 'theme_selector' : 'photo_editor';
    
    analytics.trackPageView(pageName, theme);
    
    // 追蹤設備資訊 (僅一次)
    analytics.trackEvent('device_info', {
        device_type: analytics.getDeviceType(),
        user_agent: navigator.userAgent.substring(0, 100), // 限制長度
        screen_resolution: `${screen.width}x${screen.height}`,
        viewport_size: `${window.innerWidth}x${window.innerHeight}`,
        event_category: 'technical'
    });
});

// 頁面離開時追蹤會話結束
window.addEventListener('beforeunload', () => {
    const theme = analytics.getCurrentTheme();
    const sessionDuration = Date.now() - analytics.sessionStartTime;
    const hasPhoto = document.querySelector('canvas') && document.querySelector('canvas').style.display !== 'none';
    
    analytics.trackSessionEnd(theme, hasPhoto, sessionDuration);
});

// ========== src/theme-config.js ==========
/**
 * Theme Configuration System
 * Manages different themes and their properties for dynamic loading
 */

class ThemeConfig {
    constructor() {
        this.themes = {
            'johnny-be-good': {
                name: 'Johnny Be Good!',
                description: 'Warm orange theme with professional styling',
                cssFile: 'themes/johnny-be-good.css',
                primaryColor: '#f97316',
                frameStyles: [
                    {
                        value: 'modern-gallery',
                        label: '🖼️ 現代畫廊',
                        description: '專業深灰邊框配白色內框',
                        availableFormats: ['square', 'portrait', 'story']
                    },
                    {
                        value: 'gradient-glow',
                        label: '✨ 漸變光暈',
                        description: '彩虹漸變配光暈效果',
                        availableFormats: ['square', 'portrait', 'story']
                    },
                    {
                        value: 'geometric-art',
                        label: '🔶 幾何抽象',
                        description: '橙色主框配青色多層裝飾',
                        availableFormats: ['square', 'portrait', 'story']
                    },
                    {
                        value: 'minimal-lines',
                        label: '➖ 極簡線條',
                        description: '四角線條的簡約設計',
                        availableFormats: ['square', 'portrait'] // 測試：只支援正方形和直式
                    },
                    {
                        value: 'tech-modern',
                        label: '💻 科技現代',
                        description: '藍色科技風配內部線條',
                        availableFormats: ['square', 'portrait', 'story']
                    }
                ],
                shareMessage: "Farewell, Johnny! Go be good! (Like the song! 😉)",
                url: "https://calebtestbeta.github.io/web-photo-booth/johnny-be-good.html",
                favicon: {
                    svg: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzIiIGhlaWdodD0iMzIiIHZpZXdCb3g9IjAgMCAzMiAzMiIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KICA8IS0tIOiDjOaZryAtLT4KICA8cmVjdCB3aWR0aD0iMzIiIGhlaWdodD0iMzIiIHJ4PSIzIiBmaWxsPSIjZjhmOWZhIi8+CiAgCiAgPCEtLSDnm7jmhoYgKOmHkeiJsuaBuOWxpCkgLS0+CiAgPGRlZnM+CiAgICA8bGluZWFyR3JhZGllbnQgaWQ9ImdvbGRHcmFkaWVudCIgeDE9IjAlIiB5MT0iMCUiIHgyPSIxMDAlIiB5Mj0iMTAwJSI+CiAgICAgIDxzdG9wIG9mZnNldD0iMCUiIHN0eWxlPSJzdG9wLWNvbG9yOiNGRkQ3MDAiLz4KICAgICAgPHN0b3Agb2Zmc2V0PSI1MCUiIHN0eWxlPSJzdG9wLWNvbG9yOiNGRkE1MDAiLz4KICAgICAgPHN0b3Agb2Zmc2V0PSIxMDAlIiBzdHlsZT0ic3RvcC1jb2xvcjojRkY4QzAwIi8+CiAgICA8L2xpbmVhckdyYWRpZW50PgogIDwvZGVmcz4KICAKICA8IS0tIOWkluahhuW9tiAtLT4KICA8cmVjdCB4PSIyIiB5PSIyIiB3aWR0aD0iMjgiIGhlaWdodD0iMjgiIHJ4PSIyIiBmaWxsPSJub25lIiBzdHJva2U9InVybCgjZ29sZEdyYWRpZW50KSIgc3Ryb2tlLXdpZHRoPSI0Ii8+CiAgCiAgPCEtLSDlhaXpg6jnhafniYflnY/ln58gLS0+CiAgPHJlY3QgeD0iNiIgeT0iNiIgd2lkdGg9IjIwIiBoZWlnaHQ9IjIwIiByeD0iMSIgZmlsbD0id2hpdGUiLz4KICAKICA8IS0tIOebuOmKn+Wcluaomeq8nCAtLT4KICA8cmVjdCB4PSIxMiIgeT0iMTQiIHdpZHRoPSI4IiBoZWlnaHQ9IjUiIHJ4PSIxIiBmaWxsPSIjMzQ5OGRiIi8+CiAgPGNpcmNsZSBjeD0iMTYiIGN5PSIxNi41IiByPSIyIiBmaWxsPSIjMzQ5OGRiIi8+CiAgCiAgPCEtLSDoo4Xpo77npbkgLS0+CiAgPGNpcmNsZSBjeD0iOCIgY3k9IjgiIHI9IjEuNSIgZmlsbD0idXJsKCNnb2xkR3JhZGllbnQpIi8+CiAgPGNpcmNsZSBjeD0iMjQiIGN5PSI4IiByPSIxLjUiIGZpbGw9InVybCgjZ29sZEdyYWRpZW50KSIvPgogIDxjaXJjbGUgY3g9IjgiIGN5PSIyNCIgcj0iMS41IiBmaWxsPSJ1cmwoI2dvbGRHcmFkaWVudCkiLz4KICA8Y2lyY2xlIGN4PSIyNCIgY3k9IjI0IiByPSIxLjUiIGZpbGw9InVybCgjZ29sZEdyYWRpZW50KSIvPgo8L3N2Zz4K'
                }
            },
            'christmas': {
                name: 'Christmas Magic',
                description: 'Festive red and green theme for holiday photos',
                cssFile: 'themes/christmas.css',
                primaryColor: '#dc2626',
                frameStyles: [
                    {
                        value: 'collage-christmas',
                        label: '🎨 拼貼聖誕',
                        description: '拼貼風格聖誕相框',
                        availableFormats: ['square', 'portrait']
                    },
                    {
                        value: 'botanical-christmas',
                        label: '🌿 聖誕植感',
                        description: '自然植物風格相框',
                        availableFormats: ['square', 'portrait']
                    },
                    {
                        value: 'joyful-christmas',
                        label: '🎉 聖誕歡樂',
                        description: '歡樂慶祝風格相框',
                        availableFormats: ['square', 'portrait']
                    },
                    {
                        value: 'joyful-stars',
                        label: '🌟 歡樂星星',
                        description: '閃耀祝福聖誕星光',
                        availableFormats: ['square', 'portrait']
                    },
                    {
                        value: 'nativity-poster',
                        label: '✝️ 耶穌降生',
                        description: '聖誕海報風格',
                        availableFormats: ['square', 'portrait']
                    },
                    {
                        value: 'heartfelt-christmas',
                        label: '❤️ 聖誕真心',
                        description: '溫馨真心聖誕祝福',
                        availableFormats: ['square', 'portrait']
                    },
                    {
                        value: 'cozy-coffee',
                        label: '☕ 聖誕咖啡',
                        description: '溫暖咖啡聖誕時光',
                        availableFormats: ['square', 'portrait']
                    },
                    {
                        value: 'polaroid',
                        label: '📸 信友拍立得',
                        description: '教會品牌拍立得風格',
                        availableFormats: ['square', 'portrait', 'story']
                    },
                    {
                        value: 'colorful-christmas',
                        label: '🎨 繽紛聖誕',
                        description: '多彩聖誕裝飾風格',
                        availableFormats: ['square', 'portrait', 'story']
                    },
                    {
                        value: 'christmas-feast',
                        label: '🍽️ 聖誕盛宴',
                        description: '溫馨聖誕餐桌風格',
                        availableFormats: ['square', 'portrait', 'story']
                    },
                    {
                        value: 'merry-christmas',
                        label: '🎅 聖誕歡樂',
                        description: '歡樂聖誕氛圍風格',
                        availableFormats: ['square', 'portrait', 'story']
                    },
                    {
                        value: 'christmas-fairy-tale',
                        label: '✨ 聖誕童話',
                        description: '夢幻童話聖誕風格',
                        availableFormats: ['square', 'portrait', 'story']
                    },
                    {
                        value: 'christmas-card',
                        label: '💌 聖誕卡片',
                        description: '卡片祝福風格',
                        availableFormats: ['square']
                    }
                ],
                shareMessage: "🎄 Merry Christmas! Sharing holiday magic ✨",
                url: "https://pse.is/8eafnd",
                favicon: {
                    svg: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzIiIGhlaWdodD0iMzIiIHZpZXdCb3g9IjAgMCAzMiAzMiIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KICA8cmVjdCB3aWR0aD0iMzIiIGhlaWdodD0iMzIiIHJ4PSIzIiBmaWxsPSIjZmVmMmYyIi8+CiAgPGRlZnM+CiAgICA8bGluZWFyR3JhZGllbnQgaWQ9ImNocmlzdG1hc0dyYWQiIHgxPSIwJSIgeTE9IjAlIiB4Mj0iMTAwJSIgeTI9IjEwMCUiPgogICAgICA8c3RvcCBvZmZzZXQ9IjAlIiBzdHlsZT0ic3RvcC1jb2xvcjojZGMyNjI2Ii8+CiAgICAgIDxzdG9wIG9mZnNldD0iNTAlIiBzdHlsZT0ic3RvcC1jb2xvcjojMTViOTgxIi8+CiAgICAgIDxzdG9wIG9mZnNldD0iMTAwJSIgc3R5bGU9InN0b3AtY29sb3I6I2RjMjYyNiIvPgogICAgPC9saW5lYXJHcmFkaWVudD4KICA8L2RlZnM+CiAgPHJlY3QgeD0iMiIgeT0iMiIgd2lkdGg9IjI4IiBoZWlnaHQ9IjI4IiByeD0iMiIgZmlsbD0ibm9uZSIgc3Ryb2tlPSJ1cmwoI2NocmlzdG1hc0dyYWQpIiBzdHJva2Utd2lkdGg9IjQiLz4KICA8cmVjdCB4PSI2IiB5PSI2IiB3aWR0aD0iMjAiIGhlaWdodD0iMjAiIHJ4PSIxIiBmaWxsPSJ3aGl0ZSIvPgogIDx0ZXh0IHg9IjE2IiB5PSIyMCIgZm9udC1mYW1pbHk9IkFyaWFsIiBmb250LXNpemU9IjE0IiBmaWxsPSIjZGMyNjI2IiB0ZXh0LWFuY2hvcj0ibWlkZGxlIj7wn44EPC90ZXh0Pgo8L3N2Zz4K'
                }
            }
        };
        
        this.currentTheme = 'johnny-be-good';
        this.loadedThemes = new Set();
    }
    
    /**
     * Get available themes
     * @returns {Object} Object containing all theme configurations
     */
    getThemes() {
        return this.themes;
    }
    
    /**
     * Get specific theme configuration
     * @param {string} themeId - Theme identifier
     * @returns {Object|null} Theme configuration or null if not found
     */
    getTheme(themeId) {
        return this.themes[themeId] || null;
    }
    
    /**
     * Get current theme configuration
     * @returns {Object} Current theme configuration
     */
    getCurrentTheme() {
        return this.themes[this.currentTheme];
    }
    
    /**
     * Set current theme
     * @param {string} themeId - Theme identifier
     * @returns {boolean} Success status
     */
    setCurrentTheme(themeId) {
        if (this.themes[themeId]) {
            this.currentTheme = themeId;
            return true;
        }
        return false;
    }
    
    /**
     * Load theme CSS dynamically
     * @param {string} themeId - Theme identifier
     * @returns {Promise<boolean>} Promise resolving to success status
     */
    async loadTheme(themeId) {
        const theme = this.getTheme(themeId);
        if (!theme) {
            console.error(`Theme '${themeId}' not found`);
            return false;
        }
        
        // Check if theme is already loaded
        if (this.loadedThemes.has(themeId)) {
            console.log(`Theme '${themeId}' already loaded`);
            return true;
        }
        
        try {
            // Remove existing theme stylesheets
            this.removeLoadedThemes();
            
            // Create new link element for theme CSS
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = theme.cssFile;
            link.id = `theme-${themeId}`;
            link.dataset.theme = themeId;
            
            // Add to document head
            document.head.appendChild(link);
            
            // Wait for CSS to load
            await new Promise((resolve, reject) => {
                link.onload = () => {
                    this.loadedThemes.add(themeId);
                    this.setCurrentTheme(themeId);
                    console.log(`Theme '${themeId}' loaded successfully`);
                    resolve();
                };
                
                link.onerror = () => {
                    console.error(`Failed to load theme '${themeId}' from ${theme.cssFile}`);
                    document.head.removeChild(link);
                    reject(new Error(`Failed to load theme CSS: ${theme.cssFile}`));
                };
                
                // Timeout after 10 seconds
                setTimeout(() => {
                    reject(new Error(`Theme loading timeout: ${themeId}`));
                }, 10000);
            });
            
            // Update favicon if provided
            if (theme.favicon) {
                this.updateFavicon(theme.favicon);
            }
            
            return true;
        } catch (error) {
            console.error(`Error loading theme '${themeId}':`, error);
            return false;
        }
    }
    
    /**
     * Remove all loaded theme stylesheets
     */
    removeLoadedThemes() {
        const themeLinks = document.querySelectorAll('link[data-theme]');
        themeLinks.forEach(link => {
            const themeId = link.dataset.theme;
            document.head.removeChild(link);
            this.loadedThemes.delete(themeId);
        });
    }
    
    /**
     * Update favicon for current theme
     * @param {Object} favicon - Favicon configuration
     */
    updateFavicon(favicon) {
        if (!favicon || !favicon.svg) return;
        
        // Remove existing favicons
        const existingFavicons = document.querySelectorAll('link[rel*="icon"]');
        existingFavicons.forEach(link => link.remove());
        
        // Add new favicon
        const link = document.createElement('link');
        link.rel = 'icon';
        link.type = 'image/svg+xml';
        link.href = favicon.svg;
        document.head.appendChild(link);
    }
    
    /**
     * Get theme-specific share message
     * @param {string} themeId - Theme identifier (optional, uses current theme if not provided)
     * @param {string} customUrl - Custom URL to override theme default URL
     * @returns {string} Formatted share message
     */
    getShareMessage(themeId = null, customUrl = null) {
        const theme = themeId ? this.getTheme(themeId) : this.getCurrentTheme();
        if (!theme) return '';
        
        const url = customUrl || theme.url || '';
        return `${theme.shareMessage}${url ? ' ' + url : ''}`;
    }
    
    /**
     * Get available frame styles for theme
     * @param {string} themeId - Theme identifier (optional, uses current theme if not provided)
     * @returns {Array} Array of frame style objects or identifiers
     */
    getFrameStyles(themeId = null) {
        const theme = themeId ? this.getTheme(themeId) : this.getCurrentTheme();
        return theme ? theme.frameStyles : [];
    }

    /**
     * Get frame style values (for backward compatibility)
     * @param {string} themeId - Theme identifier (optional, uses current theme if not provided)
     * @returns {Array} Array of frame style value strings
     */
    getFrameStyleValues(themeId = null) {
        const styles = this.getFrameStyles(themeId);
        if (!styles || styles.length === 0) return [];

        // Support both object and string formats
        return styles.map(style =>
            typeof style === 'string' ? style : style.value
        );
    }

    /**
     * Get frame style configuration by value
     * @param {string} styleValue - Frame style value identifier
     * @param {string} themeId - Theme identifier (optional, uses current theme if not provided)
     * @returns {Object|null} Frame style configuration object or null if not found
     */
    getFrameStyleConfig(styleValue, themeId = null) {
        const styles = this.getFrameStyles(themeId);
        if (!styles || styles.length === 0) return null;

        const style = styles.find(s =>
            (typeof s === 'string' ? s : s.value) === styleValue
        );

        // If style is a string (old format), convert to object format
        if (typeof style === 'string') {
            return {
                value: style,
                label: style,
                description: '',
                availableFormats: ['square', 'portrait', 'story']
            };
        }

        return style || null;
    }
    
    /**
     * Get theme CSS custom property value
     * @param {string} propertyName - CSS custom property name (with or without --)
     * @returns {string} Property value
     */
    getThemeProperty(propertyName) {
        const prop = propertyName.startsWith('--') ? propertyName : `--${propertyName}`;
        return getComputedStyle(document.documentElement).getPropertyValue(prop).trim();
    }
    
    /**
     * Initialize theme system
     * @param {string} defaultTheme - Default theme to load
     * @returns {Promise<boolean>} Promise resolving to success status
     */
    async initialize(defaultTheme = 'johnny-be-good') {
        try {
            console.log('Initializing theme system...');
            
            // Check if theme is already loaded via HTML
            const existingThemeLink = document.querySelector('link[href*="themes/"]');
            if (existingThemeLink) {
                const themeMatch = existingThemeLink.href.match(/themes\/(.+)\.css$/);
                if (themeMatch) {
                    const loadedThemeId = themeMatch[1];
                    this.loadedThemes.add(loadedThemeId);
                    this.setCurrentTheme(loadedThemeId);
                    console.log(`Found pre-loaded theme: ${loadedThemeId}`);
                    return true;
                }
            }
            
            // Load default theme if none found
            const success = await this.loadTheme(defaultTheme);
            if (success) {
                console.log(`Theme system initialized with theme: ${defaultTheme}`);
            }
            return success;
        } catch (error) {
            console.error('Failed to initialize theme system:', error);
            return false;
        }
    }
}

// Export singleton instance
const themeConfig = new ThemeConfig();

// ========== src/image.js ==========
class ImageHandler {
    constructor() {
        this.maxDimension = 3000;
        this.jpegQuality = 0.92;
        this.autoCorrectOrientation = true; // 可設定是否自動校正方向
    }
    
    async processImage(file, options = {}) {
        console.log('ImageHandler: 開始處理圖片');
        console.log('ImageHandler: 檔案資訊:', {
            name: file.name,
            type: file.type,
            size: file.size,
            lastModified: new Date(file.lastModified).toLocaleString()
        });
        
        try {
            // 讀取檔案為 ArrayBuffer
            console.log('ImageHandler: 讀取檔案資料');
            const imageData = await this.readFileAsArrayBuffer(file);
            
            // 安全地取得 EXIF 方向資訊
            console.log('ImageHandler: 解析 EXIF 方向資訊');
            const orientation = this.getExifOrientation(imageData);
            console.log('ImageHandler: EXIF 方向值:', orientation, this.getOrientationDescription(orientation));
            
            // 載入圖片
            console.log('ImageHandler: 載入圖片');
            const img = await this.loadImageFromFile(file);
            console.log('ImageHandler: 原始圖片尺寸:', img.width, 'x', img.height);
            
            // 決定是否套用方向校正
            const shouldCorrect = options.skipOrientation ? false : this.autoCorrectOrientation;
            let correctedImage = img;
            
            if (shouldCorrect && orientation !== 1) {
                console.log('ImageHandler: 套用 EXIF 方向校正');
                correctedImage = await this.applyOrientationCorrection(img, orientation);
                console.log('ImageHandler: 校正後圖片尺寸:', correctedImage.width, 'x', correctedImage.height);
            } else {
                console.log('ImageHandler: 跳過方向校正 (EXIF:', orientation, ', shouldCorrect:', shouldCorrect, ')');
            }
            
            // 調整大小（如果需要）
            console.log('ImageHandler: 檢查是否需要調整大小');
            const resizedImage = await this.resizeIfNeeded(correctedImage);
            
            console.log('ImageHandler: 圖片處理完成，最終尺寸:', resizedImage.width, 'x', resizedImage.height);
            return resizedImage;
        } catch (error) {
            console.error('ImageHandler: 圖片處理失敗:', error);
            throw error;
        }
    }
    
    getOrientationDescription(orientation) {
        const descriptions = {
            1: '正常 (0°)',
            2: '水平翻轉',
            3: '旋轉 180°',
            4: '垂直翻轉',
            5: '順時針 90° + 水平翻轉',
            6: '順時針 90°',
            7: '逆時針 90° + 水平翻轉',
            8: '逆時針 90°'
        };
        return descriptions[orientation] || '未知';
    }
    
    async loadImageFromFile(file) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            const url = resourceManager.createBlobUrl(file, 'image-loading');
            
            img.onload = () => {
                resourceManager.revokeBlobUrl(url);
                resolve(img);
            };
            
            img.onerror = () => {
                resourceManager.revokeBlobUrl(url);
                reject(new Error('Failed to load image'));
            };
            
            img.src = url;
        });
    }
    
    async loadImageFromUrl(url) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error(`Failed to load image from ${url}`));
            
            img.src = url;
        });
    }
    
    readFileAsArrayBuffer(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            
            reader.onload = (e) => resolve(e.target.result);
            reader.onerror = () => reject(new Error('Failed to read file'));
            
            reader.readAsArrayBuffer(file);
        });
    }
    
    getExifOrientation(buffer) {
        try {
            // 檢查 buffer 是否有效
            if (!buffer || buffer.byteLength < 4) {
                console.log('EXIF: Buffer 無效或過小，使用預設方向');
                return 1;
            }
            
            const view = new DataView(buffer);
            
            // 檢查 JPEG 檔頭
            if (view.getUint16(0, false) !== 0xFFD8) {
                console.log('EXIF: 非 JPEG 格式，使用預設方向');
                return 1;
            }
            
            let offset = 2;
            let marker;
            
            // 限制迴圈次數避免無限迴圈
            let iterations = 0;
            const maxIterations = 100;
            
            while (offset < view.byteLength && iterations < maxIterations) {
                iterations++;
                
                // 邊界檢查
                if (offset + 4 > view.byteLength) {
                    console.log('EXIF: 到達檔案結尾，使用預設方向');
                    break;
                }
                
                marker = view.getUint16(offset, false);
                
                if (marker === 0xFFE1) {
                    // 找到 EXIF 區段
                    const exifLength = view.getUint16(offset + 2, false);
                    const exifStart = offset + 4;
                    const tiffStart = exifStart + 6;
                    
                    // 邊界檢查
                    if (tiffStart + 8 > view.byteLength) {
                        console.log('EXIF: EXIF 資料不完整');
                        break;
                    }
                    
                    // 檢查 EXIF 標頭
                    if (view.getUint32(exifStart, false) !== 0x45786966) {
                        console.log('EXIF: 無效的 EXIF 標頭');
                        return 1;
                    }
                    
                    // 檢查字節順序
                    const little = view.getUint16(tiffStart, false) === 0x4949;
                    
                    // 檢查 TIFF 魔術數字
                    if (view.getUint16(tiffStart + 2, little) !== 0x002A) {
                        console.log('EXIF: 無效的 TIFF 標頭');
                        return 1;
                    }
                    
                    const firstIFDOffset = view.getUint32(tiffStart + 4, little);
                    const ifdStart = tiffStart + firstIFDOffset;
                    
                    // 邊界檢查
                    if (ifdStart + 2 > view.byteLength) {
                        console.log('EXIF: IFD 位置超出範圍');
                        return 1;
                    }
                    
                    const entries = view.getUint16(ifdStart, little);
                    
                    // 檢查合理的條目數量
                    if (entries > 1000) {
                        console.log('EXIF: 異常的條目數量:', entries);
                        return 1;
                    }
                    
                    for (let i = 0; i < entries; i++) {
                        const entryOffset = ifdStart + 2 + (i * 12);
                        
                        // 邊界檢查
                        if (entryOffset + 12 > view.byteLength) {
                            console.log('EXIF: 條目超出範圍');
                            break;
                        }
                        
                        const tag = view.getUint16(entryOffset, little);
                        
                        // 找到方向標籤 (0x0112)
                        if (tag === 0x0112) {
                            const orientation = view.getUint16(entryOffset + 8, little);
                            console.log('EXIF: 找到方向值:', orientation);
                            
                            // 驗證方向值是否在有效範圍內
                            if (orientation >= 1 && orientation <= 8) {
                                return orientation;
                            } else {
                                console.log('EXIF: 無效的方向值:', orientation);
                                return 1;
                            }
                        }
                    }
                    
                    break;
                }
                
                // 如果遇到圖片資料開始，停止搜尋
                if (marker === 0xFFDA) {
                    console.log('EXIF: 到達圖片資料區段，未找到方向資訊');
                    break;
                }
                
                // 移動到下一個標記
                const segmentSize = view.getUint16(offset + 2, false);
                if (segmentSize < 2) {
                    console.log('EXIF: 無效的區段大小');
                    break;
                }
                
                offset += 2 + segmentSize;
            }
            
            if (iterations >= maxIterations) {
                console.log('EXIF: 達到最大迭代次數，可能有損壞的檔案結構');
            }
            
            console.log('EXIF: 未找到方向資訊，使用預設方向');
            return 1;
            
        } catch (error) {
            console.error('EXIF: 解析過程出錯:', error);
            return 1;
        }
    }
    
    async applyOrientationCorrection(img, orientation) {
        if (orientation === 1) {
            console.log('Canvas: 無需方向校正');
            return img;
        }
        
        console.log('Canvas: 開始方向校正，方向值:', orientation);
        
        try {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            
            if (!ctx) {
                throw new Error('無法建立 Canvas 2D 繪圖環境');
            }
            
            let { width, height } = img;
            
            // 檢查圖片尺寸是否合理
            if (width <= 0 || height <= 0 || width > 32767 || height > 32767) {
                throw new Error(`無效的圖片尺寸: ${width} x ${height}`);
            }
            
            // 設定 Canvas 尺寸和變換
            switch (orientation) {
                case 2:
                    canvas.width = width;
                    canvas.height = height;
                    ctx.transform(-1, 0, 0, 1, width, 0);
                    break;
                case 3:
                    canvas.width = width;
                    canvas.height = height;
                    ctx.transform(-1, 0, 0, -1, width, height);
                    break;
                case 4:
                    canvas.width = width;
                    canvas.height = height;
                    ctx.transform(1, 0, 0, -1, 0, height);
                    break;
                case 5:
                    canvas.width = height;
                    canvas.height = width;
                    ctx.transform(0, 1, 1, 0, 0, 0);
                    break;
                case 6:
                    canvas.width = height;
                    canvas.height = width;
                    ctx.transform(0, 1, -1, 0, height, 0);
                    break;
                case 7:
                    canvas.width = height;
                    canvas.height = width;
                    ctx.transform(0, -1, -1, 0, height, width);
                    break;
                case 8:
                    canvas.width = height;
                    canvas.height = width;
                    ctx.transform(0, -1, 1, 0, 0, width);
                    break;
                default:
                    console.log('Canvas: 未知的方向值，使用預設');
                    canvas.width = width;
                    canvas.height = height;
            }
            
            // 設定繪圖品質
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            
            // 繪製圖片
            ctx.drawImage(img, 0, 0);
            
            // 使用 toBlob 而非 toDataURL 以提升效能
            console.log('Canvas: 轉換為 Blob');
            const blob = await new Promise((resolve, reject) => {
                canvas.toBlob(
                    (blob) => {
                        if (blob) {
                            resolve(blob);
                        } else {
                            reject(new Error('Canvas toBlob 失敗'));
                        }
                    },
                    'image/jpeg',
                    this.jpegQuality
                );
            });
            
            // 建立新的 Image 物件
            const correctedImg = new Image();
            const url = resourceManager.createBlobUrl(blob, 'orientation-correction');
            
            return new Promise((resolve, reject) => {
                correctedImg.onload = () => {
                    resourceManager.revokeBlobUrl(url);
                    console.log('Canvas: 方向校正完成');
                    resolve(correctedImg);
                };
                
                correctedImg.onerror = () => {
                    resourceManager.revokeBlobUrl(url);
                    reject(new Error('校正後的圖片載入失敗'));
                };
                
                correctedImg.src = url;
            });
            
        } catch (error) {
            console.error('Canvas: 方向校正失敗:', error);
            throw new Error(`方向校正失敗: ${error.message}`);
        }
    }
    
    async resizeIfNeeded(img) {
        const maxDim = Math.max(img.width, img.height);
        
        if (maxDim <= this.maxDimension) {
            console.log('Canvas: 圖片尺寸符合要求，無需調整');
            return img;
        }
        
        console.log('Canvas: 開始調整圖片大小，從', img.width, 'x', img.height);
        
        try {
            const scale = this.maxDimension / maxDim;
            const newWidth = Math.round(img.width * scale);
            const newHeight = Math.round(img.height * scale);
            
            console.log('Canvas: 調整至', newWidth, 'x', newHeight, '縮放比例:', scale.toFixed(3));
            
            // 檢查新尺寸是否合理
            if (newWidth <= 0 || newHeight <= 0 || newWidth > 32767 || newHeight > 32767) {
                throw new Error(`計算後的尺寸無效: ${newWidth} x ${newHeight}`);
            }
            
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            
            if (!ctx) {
                throw new Error('無法建立 Canvas 2D 繪圖環境');
            }
            
            canvas.width = newWidth;
            canvas.height = newHeight;
            
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            
            ctx.drawImage(img, 0, 0, newWidth, newHeight);
            
            // 使用 toBlob 而非 toDataURL
            console.log('Canvas: 轉換調整後的圖片為 Blob');
            const blob = await new Promise((resolve, reject) => {
                canvas.toBlob(
                    (blob) => {
                        if (blob) {
                            resolve(blob);
                        } else {
                            reject(new Error('Canvas toBlob 失敗'));
                        }
                    },
                    'image/jpeg',
                    this.jpegQuality
                );
            });
            
            const resizedImg = new Image();
            const url = resourceManager.createBlobUrl(blob, 'image-resize');
            
            return new Promise((resolve, reject) => {
                resizedImg.onload = () => {
                    resourceManager.revokeBlobUrl(url);
                    console.log('Canvas: 圖片大小調整完成');
                    resolve(resizedImg);
                };
                
                resizedImg.onerror = () => {
                    resourceManager.revokeBlobUrl(url);
                    reject(new Error('調整後的圖片載入失敗'));
                };
                
                resizedImg.src = url;
            });
            
        } catch (error) {
            console.error('Canvas: 圖片大小調整失敗:', error);
            throw new Error(`圖片大小調整失敗: ${error.message}`);
        }
    }
}

// ========== src/gesture.js ==========
class GestureHandler {
    constructor(canvas) {
        this.canvas = canvas;
        this.isEnabled = false;
        
        this.pointers = new Map();
        this.lastTransform = { x: 0, y: 0, scale: 1, rotation: 0 };
        this.gestureState = null;
        
        this.minScale = 0.1;
        this.maxScale = 5;
        this.rotationThreshold = Math.PI / 180 * 5;
        
        this.doubleTapTimeout = null;
        this.doubleTapDelay = 300;
        
        // 精確模式相關
        this.precisionMode = false;
        this.longPressTimeout = null;
        this.longPressDelay = 500; // 500ms 觸發精確模式
        this.precisionScaleSensitivity = 0.3; // 精確模式縮放靈敏度
        this.precisionRotationSensitivity = 0.2; // 精確模式旋轉靈敏度
        
        this.eventListeners = new Map();
        
        this.bindEvents();
    }
    
    bindEvents() {
        this.canvas.addEventListener('pointerdown', this.handlePointerDown.bind(this));
        this.canvas.addEventListener('pointermove', this.handlePointerMove.bind(this));
        this.canvas.addEventListener('pointerup', this.handlePointerUp.bind(this));
        this.canvas.addEventListener('pointercancel', this.handlePointerUp.bind(this));
        
        this.canvas.addEventListener('wheel', this.handleWheel.bind(this), { passive: false });
        
        this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
        
        this.canvas.addEventListener('touchstart', (e) => e.preventDefault());
        this.canvas.addEventListener('touchmove', (e) => e.preventDefault());
        this.canvas.addEventListener('touchend', (e) => e.preventDefault());
    }
    
    enable() {
        this.isEnabled = true;
    }
    
    disable() {
        this.isEnabled = false;
        this.pointers.clear();
        this.gestureState = null;
    }
    
    on(event, callback) {
        if (!this.eventListeners.has(event)) {
            this.eventListeners.set(event, []);
        }
        this.eventListeners.get(event).push(callback);
    }
    
    emit(event, data) {
        const listeners = this.eventListeners.get(event);
        if (listeners) {
            listeners.forEach(callback => callback(data));
        }
    }
    
    handlePointerDown(e) {
        if (!this.isEnabled) return;
        
        this.canvas.setPointerCapture(e.pointerId);
        this.pointers.set(e.pointerId, {
            x: e.clientX,
            y: e.clientY,
            startX: e.clientX,
            startY: e.clientY,
            timestamp: Date.now()
        });
        
        if (this.pointers.size === 1) {
            this.handleSinglePointerStart(e);
        } else if (this.pointers.size === 2) {
            this.handleTwoPointerStart();
        }
        
        if (this.pointers.size === 1) {
            this.emit('transformStart');
        }
    }
    
    handlePointerMove(e) {
        if (!this.isEnabled || !this.pointers.has(e.pointerId)) return;
        
        this.pointers.get(e.pointerId).x = e.clientX;
        this.pointers.get(e.pointerId).y = e.clientY;
        
        if (this.pointers.size === 1) {
            this.handleSinglePointerMove();
        } else if (this.pointers.size === 2) {
            this.handleTwoPointerMove();
        }
    }
    
    handlePointerUp(e) {
        if (!this.isEnabled || !this.pointers.has(e.pointerId)) return;
        
        const pointer = this.pointers.get(e.pointerId);
        const duration = Date.now() - pointer.timestamp;
        const distance = Math.sqrt(
            Math.pow(e.clientX - pointer.startX, 2) + 
            Math.pow(e.clientY - pointer.startY, 2)
        );
        
        if (this.pointers.size === 1 && duration < 300 && distance < 10) {
            this.handlePotentialTap(e);
        }
        
        this.pointers.delete(e.pointerId);
        
        if (this.pointers.size === 0) {
            this.gestureState = null;
            this.exitPrecisionMode();
            this.emit('transformEnd');
        } else if (this.pointers.size === 1) {
            this.handleTwoPointerEnd();
        }
    }
    
    handleSinglePointerStart(e) {
        this.gestureState = 'pan';
    }
    
    handleSinglePointerMove() {
        if (this.gestureState !== 'pan') return;
        
        const pointers = Array.from(this.pointers.values());
        const pointer = pointers[0];
        
        const rect = this.canvas.getBoundingClientRect();
        const scaleX = this.canvas.width / rect.width;
        const scaleY = this.canvas.height / rect.height;
        
        const dx = (pointer.x - (pointer.lastX || pointer.x)) * scaleX;
        const dy = (pointer.y - (pointer.lastY || pointer.y)) * scaleY;
        
        pointer.lastX = pointer.x;
        pointer.lastY = pointer.y;
        
        if (Math.abs(dx) > 0 || Math.abs(dy) > 0) {
            this.emit('transformUpdate', { dx, dy });
        }
    }
    
    handleTwoPointerStart() {
        this.gestureState = 'pinch';
        
        const pointers = Array.from(this.pointers.values());
        const [p1, p2] = pointers;
        
        this.lastTransform = {
            distance: this.getDistance(p1, p2),
            angle: this.getAngle(p1, p2),
            centerX: (p1.x + p2.x) / 2,
            centerY: (p1.y + p2.y) / 2
        };
        
        // 啟動精確模式長按檢測
        this.startPrecisionModeDetection();
    }
    
    handleTwoPointerMove() {
        if (this.gestureState !== 'pinch') return;
        
        const pointers = Array.from(this.pointers.values());
        const [p1, p2] = pointers;
        
        const currentDistance = this.getDistance(p1, p2);
        const currentAngle = this.getAngle(p1, p2);
        const currentCenterX = (p1.x + p2.x) / 2;
        const currentCenterY = (p1.y + p2.y) / 2;
        
        let scale = currentDistance / this.lastTransform.distance;
        let rotation = currentAngle - this.lastTransform.angle;
        
        if (Math.abs(rotation) > Math.PI) {
            rotation = rotation > 0 ? rotation - 2 * Math.PI : rotation + 2 * Math.PI;
        }
        
        // 精確模式：降低靈敏度
        if (this.precisionMode) {
            // 縮放靈敏度調整
            const scaleChange = scale - 1;
            scale = 1 + (scaleChange * this.precisionScaleSensitivity);
            
            // 旋轉靈敏度調整
            rotation = rotation * this.precisionRotationSensitivity;
        }
        
        const rect = this.canvas.getBoundingClientRect();
        const scaleX = this.canvas.width / rect.width;
        const scaleY = this.canvas.height / rect.height;
        
        const dx = (currentCenterX - this.lastTransform.centerX) * scaleX;
        const dy = (currentCenterY - this.lastTransform.centerY) * scaleY;
        
        const transform = { dx, dy, scale };
        
        // 精確模式或正常模式的旋轉閾值
        const rotationThreshold = this.precisionMode ? 0 : this.rotationThreshold;
        if (Math.abs(rotation) > rotationThreshold) {
            transform.rotation = rotation;
        }
        
        this.emit('transformUpdate', transform);
        
        this.lastTransform = {
            distance: currentDistance,
            angle: currentAngle,
            centerX: currentCenterX,
            centerY: currentCenterY
        };
    }
    
    handleTwoPointerEnd() {
        this.gestureState = 'pan';
        
        const remainingPointer = Array.from(this.pointers.values())[0];
        remainingPointer.lastX = remainingPointer.x;
        remainingPointer.lastY = remainingPointer.y;
    }
    
    handlePotentialTap(e) {
        if (this.doubleTapTimeout) {
            clearTimeout(this.doubleTapTimeout);
            this.doubleTapTimeout = null;
            this.emit('doubleTap', { x: e.clientX, y: e.clientY });
        } else {
            this.doubleTapTimeout = setTimeout(() => {
                this.doubleTapTimeout = null;
            }, this.doubleTapDelay);
        }
    }
    
    handleWheel(e) {
        if (!this.isEnabled) return;
        
        e.preventDefault();
        
        const scale = e.deltaY > 0 ? 0.9 : 1.1;
        
        const rect = this.canvas.getBoundingClientRect();
        const centerX = rect.width / 2;
        const centerY = rect.height / 2;
        
        const scaleX = this.canvas.width / rect.width;
        const scaleY = this.canvas.height / rect.height;
        
        const dx = (e.clientX - rect.left - centerX) * scaleX * (1 - scale);
        const dy = (e.clientY - rect.top - centerY) * scaleY * (1 - scale);
        
        this.emit('transformStart');
        this.emit('transformUpdate', { dx, dy, scale });
        
        clearTimeout(this.wheelTimeout);
        this.wheelTimeout = setTimeout(() => {
            this.emit('transformEnd');
        }, 100);
    }
    
    getDistance(p1, p2) {
        return Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2));
    }
    
    getAngle(p1, p2) {
        return Math.atan2(p2.y - p1.y, p2.x - p1.x);
    }
    
    // 精確模式相關方法
    startPrecisionModeDetection() {
        this.clearPrecisionModeTimeout();
        
        this.longPressTimeout = setTimeout(() => {
            this.enterPrecisionMode();
        }, this.longPressDelay);
    }
    
    enterPrecisionMode() {
        if (this.precisionMode) return;
        
        this.precisionMode = true;
        console.log('GestureHandler: 進入精確模式');
        
        // 觸覺反饋（如果支援）
        if (navigator.vibrate) {
            navigator.vibrate(50);
        }
        
        this.emit('precisionModeEnter');
    }
    
    exitPrecisionMode() {
        if (!this.precisionMode) return;
        
        this.precisionMode = false;
        this.clearPrecisionModeTimeout();
        console.log('GestureHandler: 退出精確模式');
        
        this.emit('precisionModeExit');
    }
    
    clearPrecisionModeTimeout() {
        if (this.longPressTimeout) {
            clearTimeout(this.longPressTimeout);
            this.longPressTimeout = null;
        }
    }
    
    isPrecisionMode() {
        return this.precisionMode;
    }
}

// ========== src/gesture-hints.js ==========
/**
 * 手勢提示系統 - 為新用戶提供視覺化的操作引導
 */
class GestureHints {
    constructor() {
        this.gestureHint = document.getElementById('gestureHint');
        this.gestureText = document.getElementById('gestureText');
        this.gestureHelp = document.getElementById('gestureHelp');
        
        this.hints = [
            { text: '拖拽移動照片', class: 'drag', duration: 3000 },
            { text: '雙指縮放照片', class: 'pinch', duration: 3000 },
            { text: '雙指旋轉照片', class: 'rotate', duration: 3000 }
        ];
        
        this.currentHintIndex = 0;
        this.hintTimer = null;
        this.isShowing = false;
        this.hasShownOnce = localStorage.getItem('gestureHintsShown') === 'true';
    }
    
    /**
     * 顯示手勢提示序列
     */
    showHints() {
        if (this.hasShownOnce || this.isShowing) return;
        
        console.log('GestureHints: 開始顯示手勢提示');
        this.isShowing = true;
        this.currentHintIndex = 0;
        
        // 開始提示序列，不立即顯示底部說明
        setTimeout(() => {
            this.showNextHint();
        }, 800);
    }
    
    /**
     * 顯示下一個提示
     */
    showNextHint() {
        if (this.currentHintIndex >= this.hints.length) {
            this.completeHints();
            return;
        }
        
        const hint = this.hints[this.currentHintIndex];
        console.log(`GestureHints: 顯示提示 ${this.currentHintIndex + 1}: ${hint.text}`);
        
        // 設置提示文字和動畫
        if (this.gestureText) {
            this.gestureText.textContent = hint.text;
        }
        
        if (this.gestureHint) {
            // 清除之前的動畫類
            this.gestureHint.className = 'gesture-hint';
            this.gestureHint.style.display = 'block';
            
            // 添加新的動畫類
            requestAnimationFrame(() => {
                this.gestureHint.classList.add('show', hint.class);
            });
        }
        
        // 設置定時器顯示下一個提示
        this.hintTimer = setTimeout(() => {
            this.hideCurrentHint();
            this.currentHintIndex++;
            setTimeout(() => {
                this.showNextHint();
            }, 500);
        }, hint.duration);
    }
    
    /**
     * 隱藏當前提示
     */
    hideCurrentHint() {
        if (this.gestureHint) {
            this.gestureHint.classList.remove('show');
        }
    }
    
    /**
     * 完成所有提示
     */
    completeHints() {
        console.log('GestureHints: 完成所有手勢提示');
        this.isShowing = false;
        
        // 隱藏中央提示元素
        if (this.gestureHint) {
            this.gestureHint.style.display = 'none';
            this.gestureHint.className = 'gesture-hint';
        }
        
        // 記錄已顯示過提示
        localStorage.setItem('gestureHintsShown', 'true');
        this.hasShownOnce = true;
        
        // 顯示底部說明文字（在中央提示完成後）
        setTimeout(() => {
            if (this.gestureHelp) {
                this.gestureHelp.style.display = 'block';
                this.gestureHelp.classList.remove('hidden');
                this.gestureHelp.style.opacity = '1';
                
                // 3秒後淡出底部說明
                setTimeout(() => {
                    this.gestureHelp.style.opacity = '0';
                    setTimeout(() => {
                        this.gestureHelp.style.display = 'none';
                    }, 300);
                }, 3000);
            }
        }, 500);
    }
    
    /**
     * 停止當前提示序列
     */
    stopHints() {
        if (this.hintTimer) {
            clearTimeout(this.hintTimer);
            this.hintTimer = null;
        }
        
        this.isShowing = false;
        
        if (this.gestureHint) {
            this.gestureHint.style.display = 'none';
            this.gestureHint.className = 'gesture-hint';
        }
        
        if (this.gestureHelp) {
            this.gestureHelp.style.display = 'none';
        }
    }
    
    /**
     * 重置提示狀態（用於測試）
     */
    resetHints() {
        localStorage.removeItem('gestureHintsShown');
        this.hasShownOnce = false;
        this.stopHints();
    }
    
    /**
     * 檢查是否應該顯示提示
     */
    shouldShowHints() {
        return !this.hasShownOnce && !this.isShowing;
    }
    
    /**
     * 手動觸發提示（用於重新引導）
     */
    triggerHints() {
        this.stopHints();
        this.hasShownOnce = false;
        setTimeout(() => {
            this.showHints();
        }, 500);
    }
}

// ========== src/render.js ==========
class RenderEngine {
    constructor(canvas, ctx) {
        this.canvas = canvas;
        this.ctx = ctx;
        
        this.outputFormats = {
            square: { width: 1080, height: 1080, name: '正方形 (IG 貼文)' },
            portrait: { width: 1080, height: 1350, name: '直式 (IG 貼文)' },
            story: { width: 1080, height: 1920, name: '限時動態 (IG/TikTok)' }
        };
        
        this.currentFormat = 'square';
        this.outputWidth = this.outputFormats[this.currentFormat].width;
        this.outputHeight = this.outputFormats[this.currentFormat].height;
        
        this.safeAreaMargin = 0.05;
        
        this.canvas.width = this.outputWidth;
        this.canvas.height = this.outputHeight;
        
        this.setupCanvas();
    }
    
    setupCanvas() {
        this.ctx.imageSmoothingEnabled = true;
        this.ctx.imageSmoothingQuality = 'high';
        
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
    }
    
    setOutputFormat(format) {
        if (this.outputFormats[format]) {
            this.currentFormat = format;
            this.outputWidth = this.outputFormats[format].width;
            this.outputHeight = this.outputFormats[format].height;
            
            this.canvas.width = this.outputWidth;
            this.canvas.height = this.outputHeight;
            
            this.setupCanvas();
            return true;
        }
        return false;
    }
    
    getCurrentFormat() {
        return {
            key: this.currentFormat,
            ...this.outputFormats[this.currentFormat]
        };
    }
    
    getAvailableFormats() {
        return Object.entries(this.outputFormats).map(([key, format]) => ({
            key,
            ...format
        }));
    }
    
    getSafeArea() {
        const margin = this.safeAreaMargin;
        const safeWidth = this.outputWidth * (1 - 2 * margin);
        const safeHeight = this.outputHeight * (1 - 2 * margin);
        
        return {
            x: this.outputWidth * margin,
            y: this.outputHeight * margin,
            width: safeWidth,
            height: safeHeight
        };
    }
    
    render(image, transform, frameImage, customState = null) {
        this.ctx.clearRect(0, 0, this.outputWidth, this.outputHeight);
        
        this.drawBackground();
        
        if (image) {
            this.drawImage(image, transform);
        }
        
        // 繪製自定義圖片（如果置於文字後方）
        if (customState && customState.image.enabled && customState.image.visible && 
            customState.image.data && customState.image.behindText) {
            this.drawCustomImage(customState.image);
        }
        
        // 繪製自定義文字
        if (customState && customState.text.enabled && customState.text.visible && 
            customState.text.content.trim()) {
            this.drawCustomText(customState.text);
        }
        
        // 繪製自定義圖片（如果置於文字前方）
        if (customState && customState.image.enabled && customState.image.visible && 
            customState.image.data && !customState.image.behindText) {
            this.drawCustomImage(customState.image);
        }
        
        if (frameImage) {
            this.drawFrame(frameImage);
        }
        
        if (!image) {
            this.drawPlaceholder();
        }
    }
    
    drawBackground() {
        this.ctx.fillStyle = '#ffffff';
        this.ctx.fillRect(0, 0, this.outputWidth, this.outputHeight);
    }
    
    drawImage(image, transform) {
        this.ctx.save();
        
        const centerX = this.outputWidth / 2;
        const centerY = this.outputHeight / 2;
        
        this.ctx.translate(centerX + transform.x, centerY + transform.y);
        
        if (transform.rotation) {
            this.ctx.rotate(transform.rotation);
        }
        
        this.ctx.scale(transform.scale, transform.scale);
        
        const drawWidth = image.width;
        const drawHeight = image.height;
        
        this.ctx.drawImage(
            image,
            -drawWidth / 2,
            -drawHeight / 2,
            drawWidth,
            drawHeight
        );
        
        this.ctx.restore();
    }
    
    drawFrame(frameImage) {
        this.ctx.drawImage(
            frameImage,
            0, 0,
            frameImage.width, frameImage.height,
            0, 0,
            this.outputWidth, this.outputHeight
        );
    }
    
    drawPlaceholder() {
        this.ctx.save();
        
        this.ctx.fillStyle = 'rgba(0, 0, 0, 0.1)';
        this.ctx.strokeStyle = 'rgba(0, 0, 0, 0.2)';
        this.ctx.lineWidth = 2;
        this.ctx.setLineDash([10, 5]);
        
        const safeArea = this.getSafeArea();
        
        this.ctx.strokeRect(
            safeArea.x,
            safeArea.y,
            safeArea.width,
            safeArea.height
        );
        
        
        this.ctx.restore();
    }
    
    drawCustomText(textState) {
        const text = textState.content.trim();
        if (!text) return;
        
        this.ctx.save();
        
        // 計算文字位置
        const textX = this.outputWidth * (textState.positionX / 100);
        const textY = this.outputHeight * (textState.positionY / 100);
        
        // 設定字體
        this.ctx.font = `${textState.fontSize}px "PingFang TC", "Microsoft JhengHei", "Noto Sans CJK TC", sans-serif`;
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        
        // 文字旋轉
        if (textState.rotation !== 0) {
            this.ctx.translate(textX, textY);
            this.ctx.rotate((textState.rotation * Math.PI) / 180);
            this.ctx.translate(-textX, -textY);
        }
        
        // 繪製文字陰影
        this.ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
        this.ctx.shadowBlur = 4;
        this.ctx.shadowOffsetX = 2;
        this.ctx.shadowOffsetY = 2;
        
        // 繪製文字
        this.ctx.fillStyle = textState.color;
        
        // 處理多行文字
        const lines = text.split('\n');
        const lineHeight = textState.fontSize * 1.2;
        const startY = textY - ((lines.length - 1) * lineHeight) / 2;
        
        lines.forEach((line, index) => {
            this.ctx.fillText(line, textX, startY + (index * lineHeight));
        });
        
        this.ctx.restore();
    }
    
    drawCustomImage(imageState) {
        if (!imageState.data) return;
        
        this.ctx.save();
        
        // 計算圖片位置和尺寸
        const size = imageState.size / 100;
        const opacity = imageState.opacity / 100;
        const posX = (imageState.positionX / 100) * this.outputWidth;
        const posY = (imageState.positionY / 100) * this.outputHeight;
        
        // 計算縮放尺寸
        const maxSize = Math.min(this.outputWidth, this.outputHeight) * 0.6;
        const scale = (maxSize * size) / Math.max(imageState.data.width, imageState.data.height);
        const drawWidth = imageState.data.width * scale;
        const drawHeight = imageState.data.height * scale;
        
        // 設定透明度
        this.ctx.globalAlpha = opacity;
        
        // 移動到圖片中心
        this.ctx.translate(posX, posY);
        
        // 繪製圖片
        this.ctx.drawImage(
            imageState.data,
            -drawWidth / 2,
            -drawHeight / 2,
            drawWidth,
            drawHeight
        );
        
        this.ctx.restore();
    }
    
    async exportImage(image, transform, frameImage, customState = null) {
        const exportCanvas = resourceManager.createCanvas(this.outputWidth, this.outputHeight, 'image-export');
        const exportCtx = exportCanvas.getContext('2d');
        
        exportCtx.imageSmoothingEnabled = true;
        exportCtx.imageSmoothingQuality = 'high';
        
        exportCtx.fillStyle = '#ffffff';
        exportCtx.fillRect(0, 0, this.outputWidth, this.outputHeight);
        
        if (image) {
            exportCtx.save();
            
            const centerX = this.outputWidth / 2;
            const centerY = this.outputHeight / 2;
            
            exportCtx.translate(centerX + transform.x, centerY + transform.y);
            
            if (transform.rotation) {
                exportCtx.rotate(transform.rotation);
            }
            
            exportCtx.scale(transform.scale, transform.scale);
            
            const drawWidth = image.width;
            const drawHeight = image.height;
            
            exportCtx.drawImage(
                image,
                -drawWidth / 2,
                -drawHeight / 2,
                drawWidth,
                drawHeight
            );
            
            exportCtx.restore();
        }
        
        // 導出時也需要渲染自定義元素
        if (customState) {
            // 暫時保存原始 ctx
            const originalCtx = this.ctx;
            this.ctx = exportCtx;
            
            // 繪製自定義圖片（如果置於文字後方）
            if (customState.image.enabled && customState.image.visible && 
                customState.image.data && customState.image.behindText) {
                this.drawCustomImage(customState.image);
            }
            
            // 繪製自定義文字
            if (customState.text.enabled && customState.text.visible && 
                customState.text.content.trim()) {
                this.drawCustomText(customState.text);
            }
            
            // 繪製自定義圖片（如果置於文字前方）
            if (customState.image.enabled && customState.image.visible && 
                customState.image.data && !customState.image.behindText) {
                this.drawCustomImage(customState.image);
            }
            
            // 恢復原始 ctx
            this.ctx = originalCtx;
        }
        
        if (frameImage) {
            exportCtx.drawImage(
                frameImage,
                0, 0,
                frameImage.width, frameImage.height,
                0, 0,
                this.outputWidth, this.outputHeight
            );
        }
        
        return new Promise((resolve) => {
            exportCanvas.toBlob((blob) => {
                // 清理 export canvas
                resourceManager.releaseCanvas(exportCanvas);
                resolve(blob);
            }, 'image/png', 1.0);
        });
    }
}

// ========== src/share.js ==========
class ShareHandler {
    constructor() {
        this.supportsShare = this.checkShareSupport();
        this.isDesktop = this.checkIfDesktop();
        this.isIOS = this.checkIfIOS();
        this.isIOSSafari = this.checkIfIOSSafari();
        this.iOSVersion = this.getIOSVersion();
        this.supportsFileShare = this.checkFileShareSupport();
        
        // 輸出初始化資訊
        console.log('ShareHandler 初始化完成:', this.getShareCapabilities());
    }
    
    checkShareSupport() {
        return 'share' in navigator;
    }
    
    checkFileShareSupport() {
        if (!this.supportsShare) {
            console.log('ShareHandler: 不支援基本分享功能');
            return false;
        }
        
        try {
            // 基本檢查
            if (!navigator.canShare) {
                console.log('ShareHandler: navigator.canShare 不存在');
                return false;
            }
            
            // iOS Safari 版本檢查
            if (this.isIOSSafari) {
                if (this.iOSVersion && this.iOSVersion.major < 12) {
                    console.log('ShareHandler: iOS 版本太舊，不支援 Web Share API');
                    return false;
                }
                if (this.iOSVersion && this.iOSVersion.major === 12 && this.iOSVersion.minor < 2) {
                    console.log('ShareHandler: iOS 12.2 以下不支援檔案分享');
                    return false;
                }
                console.log('ShareHandler: iOS Safari 版本檢查通過');
            }
            
            // 簡單測試檔案分享能力
            const canShareFiles = navigator.canShare({ files: [] });
            console.log('ShareHandler: 基本檔案分享檢測結果:', canShareFiles);
            
            return canShareFiles;
        } catch (error) {
            console.log('ShareHandler: 檔案分享檢測錯誤:', error);
            return false;
        }
    }
    
    checkIfDesktop() {
        // 檢測是否為桌面裝置
        const userAgent = navigator.userAgent.toLowerCase();
        const isMobile = /android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini/i.test(userAgent);
        return !isMobile;
    }
    
    checkIfIOS() {
        // 檢測是否為 iOS 裝置
        const userAgent = navigator.userAgent;
        return /iPad|iPhone|iPod/.test(userAgent) && !window.MSStream;
    }
    
    getIOSVersion() {
        // 取得 iOS 版本號
        if (!this.checkIfIOS()) return null;
        
        const match = navigator.userAgent.match(/OS (\d+)_(\d+)_?(\d+)?/);
        if (match) {
            return {
                major: parseInt(match[1], 10),
                minor: parseInt(match[2], 10),
                patch: match[3] ? parseInt(match[3], 10) : 0
            };
        }
        return null;
    }
    
    checkIfIOSSafari() {
        // 檢測是否為 iOS Safari（非第三方瀏覽器）
        if (!this.checkIfIOS()) return false;
        
        const userAgent = navigator.userAgent;
        // iOS Safari 不會包含 Chrome, CriOS, FxiOS 等標識
        return !/CriOS|FxiOS|OPiOS|mercury/i.test(userAgent) && /Safari/i.test(userAgent);
    }
    
    async shareBlob(blob, filename, text = '') {
        console.log('ShareHandler: 嘗試分享圖片', {
            supportsShare: this.supportsShare,
            supportsFileShare: this.supportsFileShare,
            isDesktop: this.isDesktop,
            isIOS: this.isIOS,
            isIOSSafari: this.isIOSSafari,
            iOSVersion: this.iOSVersion,
            isHttps: location.protocol === 'https:',
            blobSize: blob.size,
            filename: filename
        });
        
        // 桌面裝置直接下載
        if (this.isDesktop) {
            console.log('ShareHandler: 桌面裝置使用下載方式');
            await this.downloadBlob(blob, filename);
            return { 
                success: true, 
                method: 'download',
                message: '圖片已下載至您的裝置'
            };
        }
        
        // 嘗試多重分享策略
        return await this.tryMultipleShareStrategies(blob, filename, text);
    }
    
    async tryMultipleShareStrategies(blob, filename, text = '') {
        const strategies = [
            () => this.shareWithFile(blob, filename, text),
            () => this.shareWithDataUrl(blob, filename, text),
            () => this.fallbackToDownload(blob, filename)
        ];
        
        for (let i = 0; i < strategies.length; i++) {
            try {
                console.log(`ShareHandler: 嘗試策略 ${i + 1}`);
                const result = await strategies[i]();
                if (result.success || result.method === 'cancelled') {
                    // 追蹤分享成功
                    if (result.success) {
                        analytics.trackShare(result.method, 'unknown', analytics.getCurrentTheme(), true);
                    }
                    return result;
                }
            } catch (error) {
                console.log(`ShareHandler: 策略 ${i + 1} 失敗:`, error.name, error.message);
                // 繼續下一個策略
            }
        }
        
        // 所有策略都失敗
        analytics.trackShare('all_strategies_failed', 'unknown', analytics.getCurrentTheme(), false);
        analytics.trackError('share_all_failed', '所有分享策略都失敗', 'tryMultipleShareStrategies');
        
        return {
            success: false,
            method: 'failed',
            message: '所有分享方式都失敗了'
        };
    }
    
    async shareWithFile(blob, filename, text) {
        console.log('ShareHandler: 嘗試檔案分享');
        
        if (!this.supportsShare) {
            throw new Error('不支援基本分享功能');
        }
        
        const file = new File([blob], filename, { type: blob.type });
        
        // 在嘗試分享前即時檢查
        const canShare = navigator.canShare({ files: [file] });
        console.log('ShareHandler: 即時 canShare 檢測:', canShare);
        
        if (!canShare) {
            throw new Error('無法分享此檔案');
        }
        
        const shareData = {
            files: [file]
        };

        if (text) {
            shareData.text = text;
        }

        // 移除 title 欄位，只保留 text，避免平台自動添加頁面 URL
        
        console.log('ShareHandler: 分享參數:', shareData);
        await navigator.share(shareData);
        
        return {
            success: true,
            method: 'share',
            message: '分享成功'
        };
    }
    
    async shareWithDataUrl(blob, filename, text) {
        console.log('ShareHandler: 嘗試 Data URL 分享');
        
        if (!this.supportsShare) {
            throw new Error('不支援基本分享功能');
        }
        
        // 創建 data URL
        const dataUrl = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.readAsDataURL(blob);
        });
        
        const shareData = {
            text: text || '快來看看我的相框照片！',
            url: dataUrl
        };
        
        const canShare = navigator.canShare(shareData);
        console.log('ShareHandler: Data URL canShare 檢測:', canShare);
        
        if (!canShare) {
            throw new Error('無法分享 Data URL');
        }
        
        await navigator.share(shareData);
        
        return {
            success: true,
            method: 'share_dataurl',
            message: '分享成功（Data URL）'
        };
    }
    
    async fallbackToDownload(blob, filename) {
        console.log('ShareHandler: 回退到下載方式');
        await this.downloadBlob(blob, filename);
        return {
            success: true,
            method: 'download',
            message: '分享功能不可用，圖片已下載'
        };
    }
    
    async downloadBlob(blob, filename) {
        // 為行動裝置提供圖片預覽和操作指引
        if (!this.isDesktop) {
            return this.showImagePreviewForMobile(blob, filename);
        }
        
        // 桌面裝置使用傳統下載
        return new Promise((resolve, reject) => {
            try {
                const url = resourceManager.createBlobUrl(blob, 'download');
                const link = document.createElement('a');
                
                link.href = url;
                link.download = filename;
                link.style.display = 'none';
                
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                
                setTimeout(() => {
                    resourceManager.revokeBlobUrl(url);
                    resolve();
                }, 100);
            } catch (error) {
                reject(error);
            }
        });
    }
    
    async showImagePreviewForMobile(blob, filename) {
        return new Promise((resolve) => {
            // 創建彈窗容器
            const modal = document.createElement('div');
            modal.className = 'image-preview-modal';
            modal.style.cssText = `
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background: rgba(0, 0, 0, 0.9);
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                z-index: 10000;
                padding: 20px;
                box-sizing: border-box;
            `;
            
            // 創庺圖片元素
            const img = document.createElement('img');
            const imageUrl = resourceManager.createBlobUrl(blob, 'mobile-preview');
            img.src = imageUrl;
            img.className = 'preview-image';
            img.alt = '預覽圖片 - 長按可儲存';
            img.crossOrigin = 'anonymous'; // 支援跨域圖片
            img.style.cssText = `
                max-width: 90%;
                max-height: 60%;
                border-radius: 8px;
                box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5);
            `;
            
            // 創建指引文字
            const instructions = document.createElement('div');
            instructions.style.cssText = `
                color: white;
                text-align: center;
                margin-top: 20px;
                font-size: 16px;
                line-height: 1.5;
            `;
            
            if (this.isIOS) {
                instructions.innerHTML = `
                    <p style="margin: 10px 0; font-weight: bold; color: #3498db;">圖片已準備好！</p>
                    <p style="margin: 10px 0; font-size: 18px;">🔄 <strong>長按上方圖片</strong> 🔄</p>
                    <p style="margin: 10px 0; font-size: 16px;">然後選擇「<strong>儲存影像</strong>」或「<strong>儲存至相片</strong>」</p>
                    <p style="margin: 15px 0 5px 0; font-size: 14px; opacity: 0.7;">ℹ️ 如果長按沒有反應，請使用下方下載按鈕</p>
                `;
            } else {
                instructions.innerHTML = `
                    <p style="margin: 10px 0; font-weight: bold; color: #3498db;">圖片已準備好！</p>
                    <p style="margin: 10px 0; font-size: 18px;">🔄 <strong>長按上方圖片</strong> 🔄</p>
                    <p style="margin: 10px 0; font-size: 16px;">並選擇「<strong>保存圖片</strong>」或「<strong>下載</strong>」</p>
                    <p style="margin: 15px 0 5px 0; font-size: 14px; opacity: 0.7;">ℹ️ 如果長按沒有反應，請使用下方下載按鈕</p>
                `;
            }
            
            // 創建按鈕容器
            const buttonContainer = document.createElement('div');
            buttonContainer.className = 'preview-buttons';
            buttonContainer.style.cssText = `
                display: flex;
                gap: 15px;
                margin-top: 20px;
            `;
            
            // 下載按鈕
            const downloadBtn = document.createElement('button');
            downloadBtn.textContent = '下載';
            downloadBtn.style.cssText = `
                padding: 12px 24px;
                background: #3498db;
                color: white;
                border: none;
                border-radius: 6px;
                font-size: 16px;
                cursor: pointer;
                transition: background 0.2s;
            `;
            
            downloadBtn.onclick = () => {
                // 傳統下載方式
                const link = document.createElement('a');
                link.href = imageUrl;
                link.download = filename;
                link.click();
            };
            
            // 關閉按鈕
            const closeBtn = document.createElement('button');
            closeBtn.textContent = '關閉';
            closeBtn.style.cssText = `
                padding: 12px 24px;
                background: #666;
                color: white;
                border: none;
                border-radius: 6px;
                font-size: 16px;
                cursor: pointer;
                transition: background 0.2s;
            `;
            
            const cleanup = () => {
                resourceManager.revokeBlobUrl(imageUrl);
                document.body.removeChild(modal);
                resolve();
            };
            
            closeBtn.onclick = cleanup;
            
            // 優化事件處理，避免干擾圖片的長按事件
            modal.onclick = (e) => {
                // 只有點擊 modal 背景時才關閉，不包括圖片區域
                if (e.target === modal) {
                    cleanup();
                }
            };
            
            // 阻止圖片點擊事件冒泡到 modal
            img.onclick = (e) => {
                e.stopPropagation();
            };
            
            // 為圖片添加提示事件
            img.ontouchstart = (e) => {
                // 不阻止預設事件，讓長按正常運作
                console.log('長按圖片可儲存至相簿');
            };
            
            // 組裝元素
            buttonContainer.appendChild(downloadBtn);
            buttonContainer.appendChild(closeBtn);
            
            modal.appendChild(img);
            modal.appendChild(instructions);
            modal.appendChild(buttonContainer);
            
            document.body.appendChild(modal);
            
            // 防止背景滾動
            document.body.style.overflow = 'hidden';
            
            // 清理時恢復滾動
            const originalCleanup = cleanup;
            const newCleanup = () => {
                document.body.style.overflow = '';
                originalCleanup();
            };
            
            closeBtn.onclick = newCleanup;
            modal.onclick = (e) => {
                if (e.target === modal) newCleanup();
            };
        });
    }
    
    getShareCapabilities() {
        return {
            supportsShare: this.supportsShare,
            supportsFileShare: this.supportsFileShare,
            isDesktop: this.isDesktop,
            isIOS: this.isIOS,
            isIOSSafari: this.isIOSSafari,
            iOSVersion: this.iOSVersion,
            isHttps: location.protocol === 'https:',
            userAgent: navigator.userAgent
        };
    }
    
    getPlatformRecommendation(format) {
        const recommendations = {
            square: ['Instagram 貼文', 'Facebook 貼文', 'Twitter 貼文'],
            portrait: ['Instagram 直式貼文', 'Facebook 貼文'],
            story: ['Instagram 限時動態', 'TikTok', 'Facebook 限時動態']
        };
        
        return recommendations[format] || ['社群媒體分享'];
    }
    
    getShareMethodDescription() {
        if (this.isDesktop) {
            return '電腦裝置將自動下載圖片';
        } else if (this.isIOSSafari) {
            return 'iOS Safari - 將嘗試多種分享方式，如失敗則提供圖片預覽';
        } else if (this.isIOS) {
            return 'iOS 裝置 - 將嘗試原生分享或提供圖片預覽';
        } else if (this.supportsFileShare) {
            return '支援原生分享功能';
        } else {
            return '將提供圖片預覽和下載選項';
        }
    }
}

// ========== src/main.js ==========
class PhotoFrameApp {
    constructor() {
        this.canvas = document.getElementById('mainCanvas');
        this.ctx = this.canvas.getContext('2d');
        
        this.statusMessage = document.getElementById('statusMessage');
        this.loadingOverlay = document.getElementById('loadingOverlay');
        this.placeholderText = document.getElementById('placeholderText');
        
        this.fileInput = document.getElementById('fileInput');
        this.uploadBtn = document.getElementById('uploadBtn');
        this.resetBtn = document.getElementById('resetBtn');
        this.rotateBtn = document.getElementById('rotateBtn');
        this.customBtn = document.getElementById('customBtn');
        this.downloadBtn = document.getElementById('downloadBtn');
        this.shareBtn = document.getElementById('shareBtn');
        this.formatButtons = document.querySelectorAll('.format-btn[data-format]');
        this.styleButtons = document.querySelectorAll('.format-btn[data-style]');
        
        // 自定義面板元素
        this.customPanel = document.getElementById('customPanel');
        this.customPanelClose = document.getElementById('customPanelClose');
        this.appContainer = document.querySelector('.app-container');
        
        // 文字控制元素
        this.enableCustomText = document.getElementById('enableCustomText');
        this.textVisibilityBtn = document.getElementById('textVisibilityBtn');
        this.customTextInput = document.getElementById('customTextInput');
        this.textFontSize = document.getElementById('textFontSize');
        this.textFontSizeValue = document.getElementById('textFontSizeValue');
        this.textColor = document.getElementById('textColor');
        this.textRotation = document.getElementById('textRotation');
        this.textRotationValue = document.getElementById('textRotationValue');
        this.textPositionX = document.getElementById('textPositionX');
        this.textPositionXValue = document.getElementById('textPositionXValue');
        this.textPositionY = document.getElementById('textPositionY');
        this.textPositionYValue = document.getElementById('textPositionYValue');
        
        // 圖片控制元素
        this.enableCustomImage = document.getElementById('enableCustomImage');
        this.imageVisibilityBtn = document.getElementById('imageVisibilityBtn');
        this.customImageUpload = document.getElementById('customImageUpload');
        this.customImageInput = document.getElementById('customImageInput');
        this.customImagePreview = document.getElementById('customImagePreview');
        this.imageSize = document.getElementById('imageSize');
        this.imageSizeValue = document.getElementById('imageSizeValue');
        this.imageOpacity = document.getElementById('imageOpacity');
        this.imageOpacityValue = document.getElementById('imageOpacityValue');
        this.imagePositionX = document.getElementById('imagePositionX');
        this.imagePositionXValue = document.getElementById('imagePositionXValue');
        this.imagePositionY = document.getElementById('imagePositionY');
        this.imagePositionYValue = document.getElementById('imagePositionYValue');
        this.imageBehindText = document.getElementById('imageBehindText');
        
        // 面板動作按鈕
        this.resetCustom = document.getElementById('resetCustom');
        this.applyCustom = document.getElementById('applyCustom');
        
        // 精確調整面板元素 (原始版本 - 保留作為後備)
        this.precisionPanel = document.getElementById('precisionPanel');
        this.precisionToggle = document.getElementById('precisionToggle');
        this.precisionControls = document.getElementById('precisionControls');
        this.scaleSlider = document.getElementById('scaleSlider');
        this.rotationSlider = document.getElementById('rotationSlider');
        this.scaleValue = document.getElementById('scaleValue');
        this.rotationValue = document.getElementById('rotationValue');
        
        // 位置微調按鈕
        this.moveUpBtn = document.getElementById('moveUp');
        this.moveDownBtn = document.getElementById('moveDown');
        this.moveLeftBtn = document.getElementById('moveLeft');
        this.moveRightBtn = document.getElementById('moveRight');
        this.centerPositionBtn = document.getElementById('centerPosition');
        
        this.currentImage = null;
        this.frameImage = null;
        this.currentFrameStyle = 'collage-christmas'; // 預設風格：拼貼聖誕
        this.transform = {
            x: 0,
            y: 0,
            scale: 1,
            rotation: 0
        };
        
        // 自定義元素狀態
        this.customImage = null;
        this.customState = {
            // 文字狀態
            text: {
                enabled: false,
                visible: true,
                content: '',
                fontSize: 72,
                color: '#FFD700',
                rotation: 0,
                positionX: 50,
                positionY: 85
            },
            // 圖片狀態  
            image: {
                enabled: false,
                visible: true,
                data: null,
                size: 100,
                opacity: 100,
                positionX: 50,
                positionY: 20,
                behindText: false
            }
        };
        
        this.isInteracting = false;
        this.renderTimeout = null;
        
        // 防抖動相關
        this.lastClickTime = 0;
        this.clickDebounceDelay = 300; // 300ms 防抖延遲
        
        this.init();
    }
    
    async init() {
        try {
            // Initialize theme system first
            await themeConfig.initialize();
            
            this.imageHandler = new ImageHandler();
            this.gestureHandler = new GestureHandler(this.canvas);
            this.renderEngine = new RenderEngine(this.canvas, this.ctx);
            this.shareHandler = new ShareHandler();
            this.gestureHints = new GestureHints();
            
            // Update frame styles based on current theme
            this.updateFrameStylesForTheme();
            
            await this.loadFrame();
            this.setupEventListeners();
            this.updateUI();
            
            // 初始渲染邊框以供預覽
            this.scheduleRender();
            
            // 顯示分享方法說明
            const shareMethod = this.shareHandler.getShareMethodDescription();
            console.log('分享功能初始化：', shareMethod);
            
            // 環境檢測資訊
            console.log('PhotoFrameApp: 環境檢測資訊');
            console.log('- iOS Safari:', this.isIOSSafari());
            console.log('- User Agent:', navigator.userAgent);
            console.log('- 支援相機:', !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia));
            console.log('- 當前主題:', themeConfig.getCurrentTheme().name);
            
            const statusMessage = this.isIOSSafari() ?
                '準備就緒！點擊空白區域或上傳按鈕開始使用。' :
                '準備就緒！上傳照片開始使用。';
            this.showStatus(statusMessage, 'success');

            // Scroll to the active style button after DOM is ready
            setTimeout(() => {
                this.scrollToActiveStyleButton();
            }, 100);
        } catch (error) {
            console.error('App initialization failed:', error);
            this.showStatus('Failed to initialize app. Please refresh the page.', 'error');
        }
    }
    
    // Update frame styles based on current theme
    updateFrameStylesForTheme() {
        const availableStyles = themeConfig.getFrameStyleValues();

        // If current frame style is not available in theme, use first available
        if (!availableStyles.includes(this.currentFrameStyle)) {
            this.currentFrameStyle = availableStyles[0] || 'modern-gallery';
            console.log(`Updated frame style to ${this.currentFrameStyle} for current theme`);
        }

        // Update format buttons availability for current style
        this.updateFormatButtonsAvailability();
    }

    // iOS Safari 檢測
    isIOSSafari() {
        const userAgent = navigator.userAgent;
        const isIOS = /iPad|iPhone|iPod/.test(userAgent);
        const isSafari = /Safari/.test(userAgent) && !/Chrome|CriOS|FxiOS/.test(userAgent);
        return isIOS && isSafari;
    }
    
    // 觸發檔案輸入的方法，包含 iOS Safari 特殊處理
    triggerFileInput() {
        console.log('PhotoFrameApp: triggerFileInput 被呼叫');
        console.log('PhotoFrameApp: 檢測環境 - iOS Safari:', this.isIOSSafari());
        
        if (this.isIOSSafari()) {
            // iOS Safari 特殊處理
            console.log('PhotoFrameApp: 使用 iOS Safari 特殊處理邏輯');
            
            // 為 iOS Safari 動態設定 capture 屬性
            this.setupiOSFileInput();
        }
        
        // 確保有使用者互動的情況下觸發
        try {
            console.log('PhotoFrameApp: 嘗試觸發 fileInput.click()');
            this.fileInput.click();
            console.log('PhotoFrameApp: fileInput.click() 執行完成');
        } catch (error) {
            console.error('PhotoFrameApp: 觸發檔案選擇器失敗:', error);
            this.showStatus('無法開啟檔案選擇器，請點擊上傳按鈕', 'error');
        }
    }
    
    // iOS Safari 檔案輸入設定
    setupiOSFileInput() {
        // 移除可能干擾的屬性，確保用戶可以選擇拍照或上傳
        this.fileInput.removeAttribute('capture');
        
        // 為 iOS Safari 優化 accept 屬性
        this.fileInput.setAttribute('accept', 'image/*');
        
        // 不再自動加入 capture 屬性，讓用戶自由選擇拍照或上傳
        console.log('PhotoFrameApp: iOS Safari 檔案輸入已設定完成 - 支援拍照和上傳');
    }
    
    async loadFrame() {
        await this.loadFrameForCurrentFormat();
    }
    
    async loadFrameForCurrentFormat() {
        try {
            const formatInfo = this.renderEngine.getCurrentFormat();
            const framePath = `assets/frames/frame_${formatInfo.key}_${this.currentFrameStyle}_${formatInfo.width}x${formatInfo.height}.png`;
            
            try {
                this.frameImage = await this.imageHandler.loadImageFromUrl(framePath);
                console.log(`載入邊框成功: ${framePath}`);
            } catch {
                // Fallback to default frame
                try {
                    this.frameImage = await this.imageHandler.loadImageFromUrl('assets/frames/frame_1080.png');
                    console.log('使用預設邊框: frame_1080.png');
                } catch {
                    this.frameImage = await this.imageHandler.loadImageFromUrl('assets/frames/frame_1080.svg');
                    console.log('使用預設邊框: frame_1080.svg');
                }
            }
        } catch (error) {
            console.warn('Could not load frame image:', error);
            this.frameImage = null;
        }
    }
    
    setupEventListeners() {
        this.uploadBtn.addEventListener('click', () => {
            console.log('PhotoFrameApp: 上傳按鈕被點擊');
            this.triggerFileInput();
        });
        
        this.fileInput.addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                this.handleImageUpload(e.target.files[0]);
            }
        });
        
        this.resetBtn.addEventListener('click', () => {
            this.resetTransform();
        });
        
        this.rotateBtn.addEventListener('click', (e) => {
            this.handleRotateClick(e);
        });
        
        this.downloadBtn.addEventListener('click', () => {
            this.downloadImage();
        });
        
        this.shareBtn.addEventListener('click', () => {
            this.shareImage();
        });
        
        this.formatButtons.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const format = e.currentTarget.dataset.format;
                this.changeOutputFormat(format);
            });
        });
        
        this.styleButtons.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const style = e.currentTarget.dataset.style;
                this.changeFrameStyle(style);
            });
        });
        
        // 畫布區域智能點擊事件 - 加強 iOS Safari 支援
        this.canvas.addEventListener('click', (e) => {
            console.log('PhotoFrameApp: 畫布點擊事件觸發');
            console.log('PhotoFrameApp: currentImage:', !!this.currentImage);
            console.log('PhotoFrameApp: isInteracting:', this.isInteracting);
            
            // 只有在沒有圖片且沒有正在進行手勢操作時才觸發上傳
            if (!this.currentImage && !this.isInteracting) {
                console.log('PhotoFrameApp: 條件符合，準備開啟檔案選擇器');
                e.preventDefault();
                e.stopPropagation();
                this.triggerFileInput();
            } else {
                console.log('PhotoFrameApp: 條件不符合，忽略點擊事件');
            }
        });
        
        // 加入觸控事件支援 (iOS Safari 有時對 touch 事件響應更好)
        this.canvas.addEventListener('touchend', (e) => {
            console.log('PhotoFrameApp: 畫布 touchend 事件觸發');
            
            // 避免與手勢操作衝突
            if (!this.currentImage && !this.isInteracting && e.touches.length === 0) {
                console.log('PhotoFrameApp: touchend 條件符合，準備開啟檔案選擇器');
                e.preventDefault();
                e.stopPropagation();
                
                // 短暫延遲避免與 click 事件重複
                setTimeout(() => {
                    if (!this.currentImage && !this.isInteracting) {
                        this.triggerFileInput();
                    }
                }, 100);
            }
        });
        
        this.gestureHandler.on('transformStart', () => {
            this.isInteracting = true;
            this.startContinuousRender();
            
            // 用戶開始交互時隱藏提示
            if (this.gestureHints && this.gestureHints.isShowing) {
                this.gestureHints.stopHints();
            }
        });
        
        this.gestureHandler.on('transformUpdate', (transform) => {
            this.updateTransform(transform);
        });
        
        this.gestureHandler.on('transformEnd', () => {
            this.isInteracting = false;
            this.scheduleRenderStop();
        });
        
        this.gestureHandler.on('doubleTap', () => {
            this.centerImage();
        });
        
        // 精確模式事件監聽
        this.gestureHandler.on('precisionModeEnter', () => {
            this.enterPrecisionMode();
        });
        
        this.gestureHandler.on('precisionModeExit', () => {
            this.exitPrecisionMode();
        });
        
        // 精確調整面板事件
        this.setupPrecisionPanelEvents();
        
        // 自定義面板事件
        this.setupCustomPanelEvents();
        
        // 畫布拖拽功能 (針對自定義元素)
        this.setupCanvasDragging();
        
        // 鍵盤快捷鍵事件
        this.setupKeyboardShortcuts();
        
        window.addEventListener('resize', () => {
            this.scheduleRender();
            // 當螢幕大小改變時，重新調整面板顯示
            if (this.currentImage) {
                this.updateUI();
            }
        });
    }
    
    async handleImageUpload(file) {
        // 強化檔案驗證
        const validationResult = this.validateImageFile(file);
        if (!validationResult.isValid) {
            this.showStatus(validationResult.message, 'error');
            return;
        }
        
        this.showLoading(true);
        this.showStatus('Processing image...');
        
        try {
            console.log('開始處理圖片：', {
                name: file.name,
                type: file.type,
                size: file.size,
                lastModified: new Date(file.lastModified)
            });
            
            this.currentImage = await this.imageHandler.processImage(file);
            this.resetTransform();
            this.updateUI();
            this.scheduleRender();
            
            console.log('圖片處理成功');
            this.showStatus('圖片載入成功！可使用手勢調整位置，或點擊旋轉按鈕調整方向。', 'success');
            
            // 追蹤照片上傳成功
            analytics.trackPhotoUpload('file_select', analytics.getCurrentTheme(), file.size);
            
            // 顯示手勢提示
            if (this.gestureHints && this.gestureHints.shouldShowHints()) {
                setTimeout(() => {
                    this.gestureHints.showHints();
                }, 1500);
            }
        } catch (error) {
            console.error('圖片上傳失敗，詳細錯誤：', error);
            
            // 提供更具體的錯誤訊息
            let errorMessage = '圖片處理失敗。';
            
            if (error.message.includes('Failed to load image')) {
                errorMessage = '無法載入圖片檔案，請確認檔案格式正確。';
            } else if (error.message.includes('Failed to read file')) {
                errorMessage = '無法讀取檔案，請重新選擇圖片。';
            } else if (error.message.includes('EXIF')) {
                errorMessage = '圖片方向資訊處理失敗，但仍可繼續使用。';
            } else if (error.message.includes('Canvas')) {
                errorMessage = '圖片處理失敗，可能檔案過大或格式不支援。';
            }
            
            // 如果是 HEIC 格式問題
            if (file.name.toLowerCase().includes('.heic') || file.name.toLowerCase().includes('.heif')) {
                errorMessage = 'HEIC 格式不被支援，請在 iPhone 設定中改為 JPEG 格式拍攝，或使用其他圖片。';
            }
            
            this.showStatus(errorMessage, 'error');
            
            // 追蹤照片上傳錯誤
            analytics.trackError('photo_upload_failed', error.message, 'handleImageUpload');
        } finally {
            this.showLoading(false);
        }
    }
    
    validateImageFile(file) {
        if (!file) {
            return { isValid: false, message: '請選擇圖片檔案。' };
        }
        
        // 檢查檔案大小
        if (file.size > 50 * 1024 * 1024) {
            return { isValid: false, message: '圖片檔案過大，請選擇小於 50MB 的檔案。' };
        }
        
        // 檢查檔案類型
        const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
        const fileExtension = file.name.toLowerCase().split('.').pop();
        const validExtensions = ['jpg', 'jpeg', 'png', 'webp', 'gif'];
        
        // HEIC/HEIF 格式特殊處理
        if (fileExtension === 'heic' || fileExtension === 'heif' || file.type === 'image/heic' || file.type === 'image/heif') {
            return { 
                isValid: false, 
                message: 'HEIC 格式不被支援。請在 iPhone 相機設定中選擇「最兼容」格式，或使用其他 JPEG/PNG 圖片。' 
            };
        }
        
        // 基本類型檢查
        if (!file.type.startsWith('image/') && !validExtensions.includes(fileExtension)) {
            return { isValid: false, message: '請選擇有效的圖片檔案（支援 JPEG、PNG、WebP、GIF）。' };
        }
        
        // 進一步驗證 MIME type
        if (!validTypes.includes(file.type) && file.type !== '') {
            console.warn('未知的 MIME type：', file.type, '檔案名稱：', file.name);
            // 如果副檔名正確，仍然允許處理
            if (!validExtensions.includes(fileExtension)) {
                return { isValid: false, message: '不支援的圖片格式，請使用 JPEG、PNG、WebP 或 GIF。' };
            }
        }
        
        return { isValid: true };
    }
    
    updateTransform(deltaTransform) {
        if (!this.currentImage) return;
        
        const { dx, dy, scale, rotation } = deltaTransform;
        
        this.transform.x += dx || 0;
        this.transform.y += dy || 0;
        this.transform.scale = Math.max(0.1, Math.min(5, this.transform.scale * (scale || 1)));
        this.transform.rotation += rotation || 0;
        
        this.scheduleRender();
    }
    
    resetTransform() {
        if (!this.currentImage) return;
        
        const safeArea = this.renderEngine.getSafeArea();
        const imageAspect = this.currentImage.width / this.currentImage.height;
        const safeAspect = safeArea.width / safeArea.height;
        
        let scale;
        if (imageAspect > safeAspect) {
            scale = safeArea.width / this.currentImage.width;
        } else {
            scale = safeArea.height / this.currentImage.height;
        }
        
        this.transform = {
            x: 0,
            y: 0,
            scale: scale,
            rotation: 0
        };
        
        this.scheduleRender();
        this.showStatus('照片位置已重置', 'success');
    }
    
    centerImage() {
        if (!this.currentImage) return;
        
        this.transform.x = 0;
        this.transform.y = 0;
        
        this.scheduleRender();
        this.showStatus('Photo centered.', 'success');
    }
    
    handleRotateClick(e) {
        e.preventDefault();
        
        const currentTime = Date.now();
        
        // 防抖動：如果距離上次點擊時間太短，忽略此次點擊
        if (currentTime - this.lastClickTime < this.clickDebounceDelay) {
            console.log('PhotoFrameApp: 忽略快速重複點擊');
            return;
        }
        
        this.lastClickTime = currentTime;
        this.rotateImage();
    }
    
    rotateImage() {
        if (!this.currentImage) return;
        
        // 順時針旋轉 90 度
        this.transform.rotation += Math.PI / 2;
        
        // 保持旋轉值在 0-2π 範圍內
        if (this.transform.rotation >= Math.PI * 2) {
            this.transform.rotation -= Math.PI * 2;
        }
        
        this.scheduleRender();
        this.showStatus('照片已旋轉 90 度', 'success');
    }
    
    
    async changeOutputFormat(format) {
        const success = this.renderEngine.setOutputFormat(format);
        if (!success) return;
        
        this.formatButtons.forEach(btn => {
            const isActive = btn.dataset.format === format;
            btn.classList.toggle('active', isActive);
            btn.setAttribute('aria-checked', isActive);
        });
        
        // Load frame for new format
        await this.loadFrameForCurrentFormat();
        
        if (this.currentImage) {
            this.resetTransform();
        }
        
        // 追蹤格式選擇
        analytics.trackFormatSelected(format, analytics.getCurrentTheme());
        
        // Always render to show frame preview
        this.scheduleRender();
        
        const formatInfo = this.renderEngine.getCurrentFormat();
        this.showStatus(`已切換至${formatInfo.name}`, 'success');
    }

    /**
     * Update format buttons availability based on current frame style
     * Disables format buttons that are not available for the selected style
     */
    updateFormatButtonsAvailability() {
        const styleConfig = themeConfig.getFrameStyleConfig(this.currentFrameStyle);

        if (!styleConfig) {
            console.warn(`Style config not found for: ${this.currentFrameStyle}`);
            return;
        }

        const availableFormats = styleConfig.availableFormats || ['square', 'portrait', 'story'];
        const currentFormat = this.renderEngine.getCurrentFormat().key;
        let needsFormatSwitch = false;

        // Update each format button
        this.formatButtons.forEach(btn => {
            const format = btn.dataset.format;
            const isAvailable = availableFormats.includes(format);

            if (isAvailable) {
                // Enable button
                btn.disabled = false;
                btn.setAttribute('aria-disabled', 'false');
                btn.removeAttribute('title');
            } else {
                // Disable button
                btn.disabled = true;
                btn.setAttribute('aria-disabled', 'true');
                btn.setAttribute('title', `此風格不支援${this.getFormatDisplayName(format)}`);

                // Check if current format needs to be switched
                if (format === currentFormat) {
                    needsFormatSwitch = true;
                }
            }
        });

        // If current format is not available, switch to first available format
        if (needsFormatSwitch && availableFormats.length > 0) {
            const firstAvailableFormat = availableFormats[0];
            console.log(`當前格式不支援，自動切換至: ${firstAvailableFormat}`);
            this.changeOutputFormat(firstAvailableFormat);
        }
    }

    /**
     * Get display name for format
     * @param {string} format - Format key (square, portrait, story)
     * @returns {string} Display name
     */
    getFormatDisplayName(format) {
        const names = {
            'square': '正方形格式',
            'portrait': '直式格式',
            'story': '限時動態格式'
        };
        return names[format] || format;
    }

    async changeFrameStyle(style) {
        // Validate style is available in current theme
        const availableStyles = themeConfig.getFrameStyleValues();
        if (!availableStyles.includes(style)) {
            console.warn(`Frame style '${style}' not available in theme`);
            return;
        }

        this.currentFrameStyle = style;

        // Update button states
        this.styleButtons.forEach(btn => {
            const isActive = btn.dataset.style === style;
            btn.classList.toggle('active', isActive);
            btn.setAttribute('aria-checked', isActive);
        });

        // Scroll to active button
        this.scrollToActiveStyleButton();

        // Update format buttons availability for this style
        this.updateFormatButtonsAvailability();

        // Load frame for new style
        await this.loadFrameForCurrentFormat();

        // Always re-render to show frame preview (with or without image)
        this.scheduleRender();

        // Show style change message with theme-aware style names
        const styleNames = this.getStyleDisplayNames();
        const displayName = styleNames[style] || style;

        this.showStatus(`已切換至${displayName}風格`, 'success');

        // 追蹤邊框風格選擇
        analytics.trackFrameStyleSelected(style, analytics.getCurrentTheme(), !this.currentImage);
    }

    /**
     * Scroll to the active style button to ensure it's visible
     */
    scrollToActiveStyleButton() {
        const activeButton = document.querySelector('.format-btn[data-style].active');
        if (!activeButton) return;

        // Use scrollIntoView with smooth behavior
        activeButton.scrollIntoView({
            behavior: 'smooth',
            block: 'nearest',
            inline: 'center'
        });
    }

    // Get style display names based on current theme
    getStyleDisplayNames() {
        const currentTheme = themeConfig.getCurrentTheme();
        
        // Johnny Be Good theme style names
        const johnnyStyles = {
            'modern-gallery': '現代畫廊',
            'gradient-glow': '漸變光暈',
            'geometric-art': '幾何抽象',
            'minimal-lines': '極簡線條',
            'tech-modern': '科技現代'
        };
        
        // Christmas theme style names
        const christmasStyles = {
            'collage-christmas': '拼貼聖誕',
            'botanical-christmas': '聖誕植感',
            'joyful-christmas': '聖誕歡樂',
            'joyful-stars': '歡樂星星',
            'nativity-poster': '耶穌降生',
            'heartfelt-christmas': '聖誕真心',
            'cozy-coffee': '聖誕咖啡',
            'polaroid': '拍立得',
            'colorful-christmas': '繽紛聖誕',
            'christmas-feast': '聖誕大餐',
            'merry-christmas': '聖誕快樂',
            'christmas-fairy-tale': '聖誕童話',
            'christmas-card': '聖誕卡片'
        };
        
        if (currentTheme.name === 'Christmas Magic') {
            return christmasStyles;
        }
        
        return johnnyStyles;
    }
    
    
    startContinuousRender() {
        if (this.renderTimeout) {
            clearTimeout(this.renderTimeout);
            this.renderTimeout = null;
        }
        
        const render = () => {
            if (!this.isInteracting) return;
            
            this.render();
            requestAnimationFrame(render);
        };
        
        render();
    }
    
    scheduleRender() {
        if (this.renderTimeout) {
            clearTimeout(this.renderTimeout);
        }
        
        requestAnimationFrame(() => this.render());
    }
    
    scheduleRenderStop() {
        if (this.renderTimeout) {
            clearTimeout(this.renderTimeout);
        }
        
        this.renderTimeout = setTimeout(() => {
            this.render();
        }, 200);
    }
    
    render() {
        // 即使沒有圖片也渲染邊框以供預覽
        this.renderEngine.render(this.currentImage, this.transform, this.frameImage, this.customState);
    }
    
    updateUI() {
        const hasImage = !!this.currentImage;
        
        this.resetBtn.disabled = !hasImage;
        this.rotateBtn.disabled = !hasImage;
        this.downloadBtn.disabled = !hasImage;
        this.shareBtn.disabled = !hasImage;
        
        // 精確調整面板啟用狀態
        this.precisionToggle.disabled = !hasImage;
        this.scaleSlider.disabled = !hasImage;
        this.rotationSlider.disabled = !hasImage;
        this.moveUpBtn.disabled = !hasImage;
        this.moveDownBtn.disabled = !hasImage;
        this.moveLeftBtn.disabled = !hasImage;
        this.moveRightBtn.disabled = !hasImage;
        this.centerPositionBtn.disabled = !hasImage;
        
        this.canvas.classList.toggle('has-image', hasImage);
        this.placeholderText.classList.toggle('hidden', hasImage);
        
        if (hasImage) {
            this.gestureHandler.enable();
            // 顯示精確調整面板
            this.precisionPanel.style.display = 'block';
        } else {
            this.gestureHandler.disable();
            // 隱藏精確調整面板
            this.precisionPanel.style.display = 'none';
            this.precisionPanel.classList.remove('expanded');
        }
    }
    
    async downloadImage() {
        if (!this.currentImage) return;
        
        try {
            this.showStatus('Preparing download...');
            
            const blob = await this.renderEngine.exportImage(
                this.currentImage, 
                this.transform, 
                this.frameImage,
                this.customState
            );
            
            const formatInfo = this.renderEngine.getCurrentFormat();
            const filename = `framed-photo-${formatInfo.key}-${this.currentFrameStyle}-${formatInfo.width}x${formatInfo.height}.png`;
            
            await this.shareHandler.downloadBlob(blob, filename);
            this.showStatus('Image downloaded successfully!', 'success');
            
            // 追蹤下載成功
            analytics.trackDownload(formatInfo.key, analytics.getCurrentTheme(), true);
        } catch (error) {
            console.error('Download failed:', error);
            this.showStatus('Failed to download image. Please try again.', 'error');
            
            // 追蹤下載失敗
            analytics.trackDownload(formatInfo.key, analytics.getCurrentTheme(), false);
            analytics.trackError('download_failed', error.message, 'downloadImage');
        }
    }
    
    async shareImage() {
        if (!this.currentImage) return;
        
        try {
            this.showStatus('準備分享...');
            
            const blob = await this.renderEngine.exportImage(
                this.currentImage, 
                this.transform, 
                this.frameImage,
                this.customState
            );
            
            const formatInfo = this.renderEngine.getCurrentFormat();
            const filename = `framed-photo-${formatInfo.key}-${this.currentFrameStyle}-${formatInfo.width}x${formatInfo.height}.png`;
            const platforms = this.shareHandler.getPlatformRecommendation(formatInfo.key);
            const shareText = themeConfig.getShareMessage();
            
            console.log('開始分享圖片：', {
                filename,
                platforms,
                shareCapabilities: this.shareHandler.getShareCapabilities()
            });
            
            const result = await this.shareHandler.shareBlob(
                blob, 
                filename,
                shareText
            );
            
            if (result.success) {
                switch (result.method) {
                    case 'share':
                        this.showStatus('分享成功！', 'success');
                        break;
                    case 'download':
                        this.showStatus(`${result.message}。適合分享至：${platforms.join('、')}`, 'success');
                        break;
                }
            } else if (result.method === 'cancelled') {
                this.showStatus('分享已取消', '');
            } else {
                this.showStatus('分享遇到問題，請重試或使用下載功能', 'error');
            }
        } catch (error) {
            console.error('分享失敗:', error);
            this.showStatus('分享失敗，請重試或使用下載功能', 'error');
        }
    }
    
    showStatus(message, type = '') {
        this.statusMessage.textContent = message;
        this.statusMessage.className = 'status-message' + (type ? ' ' + type : '');
        
        if (type && type !== 'error') {
            setTimeout(() => {
                if (this.statusMessage.textContent === message) {
                    this.statusMessage.textContent = '';
                    this.statusMessage.className = 'status-message';
                }
            }, 3000);
        }
    }
    
    showLoading(show) {
        this.loadingOverlay.classList.toggle('show', show);
    }
    
    // 精確模式相關方法
    enterPrecisionMode() {
        console.log('PhotoFrameApp: 進入精確調整模式');
        this.showStatus('精確調整模式 - 更精確的縮放和旋轉', 'success');
        
        // 顯示即時數值
        this.showTransformValues();
        
        // 視覺提示
        this.canvas.classList.add('precision-mode');
    }
    
    exitPrecisionMode() {
        console.log('PhotoFrameApp: 退出精確調整模式');
        this.showStatus('', '');
        
        // 隱藏即時數值
        this.hideTransformValues();
        
        // 移除視覺提示
        this.canvas.classList.remove('precision-mode');
    }
    
    showTransformValues() {
        if (!this.currentImage) return;
        
        const scalePercent = Math.round(this.transform.scale * 100);
        const rotationDegree = Math.round((this.transform.rotation * 180 / Math.PI) % 360);
        
        // 創建或更新數值顯示元素
        let valueDisplay = document.getElementById('transformValues');
        if (!valueDisplay) {
            valueDisplay = document.createElement('div');
            valueDisplay.id = 'transformValues';
            valueDisplay.className = 'transform-values';
            document.body.appendChild(valueDisplay);
        }
        
        valueDisplay.innerHTML = `
            <div class="value-item">
                <span class="value-label">縮放</span>
                <span class="value-number">${scalePercent}%</span>
            </div>
            <div class="value-item">
                <span class="value-label">旋轉</span>
                <span class="value-number">${rotationDegree}°</span>
            </div>
        `;
        
        valueDisplay.style.display = 'flex';
    }
    
    hideTransformValues() {
        const valueDisplay = document.getElementById('transformValues');
        if (valueDisplay) {
            valueDisplay.style.display = 'none';
        }
    }
    
    // 重載 updateTransform 以支援即時數值更新
    updateTransform(deltaTransform) {
        if (!this.currentImage) return;
        
        const { dx, dy, scale, rotation } = deltaTransform;
        
        this.transform.x += dx || 0;
        this.transform.y += dy || 0;
        this.transform.scale = Math.max(0.1, Math.min(5, this.transform.scale * (scale || 1)));
        this.transform.rotation += rotation || 0;
        
        // 精確模式下即時更新數值顯示
        if (this.gestureHandler.isPrecisionMode()) {
            this.showTransformValues();
        }
        
        this.scheduleRender();
    }
    
    // 精確調整面板相關方法
    setupPrecisionPanelEvents() {
        // 面板展開/收合
        this.precisionToggle.addEventListener('click', () => {
            this.togglePrecisionPanel();
        });
        
        // 縮放滑桿
        this.scaleSlider.addEventListener('input', (e) => {
            const scale = parseFloat(e.target.value) / 100;
            this.setAbsoluteScale(scale);
            this.scaleValue.textContent = `${e.target.value}%`;
        });
        
        // 旋轉滑桿
        this.rotationSlider.addEventListener('input', (e) => {
            const rotation = parseFloat(e.target.value) * Math.PI / 180;
            this.setAbsoluteRotation(rotation);
            this.rotationValue.textContent = `${e.target.value}°`;
        });
        
        // 位置微調按鈕
        this.moveUpBtn.addEventListener('click', () => this.movePosition(0, -5));
        this.moveDownBtn.addEventListener('click', () => this.movePosition(0, 5));
        this.moveLeftBtn.addEventListener('click', () => this.movePosition(-5, 0));
        this.moveRightBtn.addEventListener('click', () => this.movePosition(5, 0));
        this.centerPositionBtn.addEventListener('click', () => this.centerImage());
    }
    
    togglePrecisionPanel() {
        const isExpanded = this.precisionPanel.classList.contains('expanded');
        
        if (isExpanded) {
            this.precisionPanel.classList.remove('expanded');
            this.precisionToggle.setAttribute('aria-label', '展開精確調整控制項');
        } else {
            this.precisionPanel.classList.add('expanded');
            this.precisionToggle.setAttribute('aria-label', '收合精確調整控制項');
            this.updatePrecisionControls();
        }
    }
    
    
    updatePrecisionControls() {
        if (!this.currentImage) return;
        
        // 更新滑桿值
        const scalePercent = Math.round(this.transform.scale * 100);
        const rotationDegree = Math.round((this.transform.rotation * 180 / Math.PI) % 360);
        
        // 更新面板
        this.scaleSlider.value = scalePercent;
        this.scaleValue.textContent = `${scalePercent}%`;
        this.rotationSlider.value = rotationDegree;
        this.rotationValue.textContent = `${rotationDegree}°`;
    }
    
    setAbsoluteScale(scale) {
        if (!this.currentImage) return;
        
        this.transform.scale = Math.max(0.1, Math.min(5, scale));
        this.scheduleRender();
    }
    
    setAbsoluteRotation(rotation) {
        if (!this.currentImage) return;
        
        this.transform.rotation = rotation;
        this.scheduleRender();
    }
    
    movePosition(dx, dy) {
        if (!this.currentImage) return;
        
        this.transform.x += dx;
        this.transform.y += dy;
        this.scheduleRender();
    }
    
    // 鍵盤快捷鍵相關方法
    setupKeyboardShortcuts() {
        document.addEventListener('keydown', (e) => {
            // 只在有圖片且沒有聚焦在輸入元素時響應
            if (!this.currentImage || this.isInputFocused()) return;
            
            const moveStep = e.shiftKey ? 10 : 1; // Shift + 方向鍵 = 快速移動
            
            switch(e.code) {
                case 'ArrowUp':
                    e.preventDefault();
                    this.movePosition(0, -moveStep);
                    break;
                    
                case 'ArrowDown':
                    e.preventDefault();
                    this.movePosition(0, moveStep);
                    break;
                    
                case 'ArrowLeft':
                    e.preventDefault();
                    this.movePosition(-moveStep, 0);
                    break;
                    
                case 'ArrowRight':
                    e.preventDefault();
                    this.movePosition(moveStep, 0);
                    break;
                    
                case 'Equal': // + 鍵
                case 'NumpadAdd':
                    e.preventDefault();
                    this.adjustScale(0.05);
                    break;
                    
                case 'Minus': // - 鍵
                case 'NumpadSubtract':
                    e.preventDefault();
                    this.adjustScale(-0.05);
                    break;
                    
                case 'KeyR':
                    e.preventDefault();
                    if (e.ctrlKey || e.metaKey) {
                        // Ctrl/Cmd + R: 重置
                        this.resetTransform();
                    } else {
                        // R: 旋轉 90 度
                        this.rotateImage();
                    }
                    break;
                    
                case 'Space':
                    e.preventDefault();
                    this.resetTransform();
                    break;
                    
                case 'Escape':
                    e.preventDefault();
                    if (this.precisionPanel.classList.contains('expanded')) {
                        this.togglePrecisionPanel();
                    }
                    break;
                    
                case 'KeyP':
                    e.preventDefault();
                    this.togglePrecisionPanel();
                    break;
            }
        });
        
        // 滾輪精確縮放（按住 Ctrl）
        document.addEventListener('wheel', (e) => {
            if (!this.currentImage || !e.ctrlKey) return;
            
            e.preventDefault();
            const scaleDelta = e.deltaY > 0 ? -0.02 : 0.02;
            this.adjustScale(scaleDelta);
        }, { passive: false });
    }
    
    isInputFocused() {
        const activeElement = document.activeElement;
        return activeElement && (
            activeElement.tagName === 'INPUT' ||
            activeElement.tagName === 'TEXTAREA' ||
            activeElement.contentEditable === 'true'
        );
    }
    
    adjustScale(delta) {
        if (!this.currentImage) return;
        
        const newScale = Math.max(0.1, Math.min(5, this.transform.scale + delta));
        this.transform.scale = newScale;
        
        // 更新精確調整面板的滑桿
        if (this.precisionPanel.classList.contains('expanded')) {
            this.updatePrecisionControls();
        }
        
        this.scheduleRender();
    }
    
    // 自定義面板事件設定
    setupCustomPanelEvents() {
        // 自定義面板開關
        if (this.customBtn) {
            this.customBtn.addEventListener('click', () => {
                this.toggleCustomPanel();
            });
        }
        
        if (this.customPanelClose) {
            this.customPanelClose.addEventListener('click', () => {
                this.closeCustomPanel();
            });
        }
        
        // 文字控制事件
        if (this.enableCustomText) {
            this.enableCustomText.addEventListener('change', (e) => {
                this.customState.text.enabled = e.target.checked;
                this.updateTextControls();
                this.scheduleRender();
            });
        }
        
        if (this.textVisibilityBtn) {
            this.textVisibilityBtn.addEventListener('click', () => {
                this.toggleTextVisibility();
            });
        }
        
        if (this.customTextInput) {
            this.customTextInput.addEventListener('input', (e) => {
                this.customState.text.content = e.target.value;
                this.scheduleRender();
            });
        }
        
        // 文字大小控制
        if (this.textFontSize) {
            this.textFontSize.addEventListener('input', (e) => {
                this.customState.text.fontSize = parseInt(e.target.value);
                if (this.textFontSizeValue) {
                    this.textFontSizeValue.textContent = e.target.value;
                }
                this.scheduleRender();
            });
        }
        
        // 文字顏色控制
        if (this.textColor) {
            this.textColor.addEventListener('change', (e) => {
                this.customState.text.color = e.target.value;
                this.scheduleRender();
            });
        }
        
        // 文字旋轉控制
        if (this.textRotation) {
            this.textRotation.addEventListener('input', (e) => {
                this.customState.text.rotation = parseInt(e.target.value);
                if (this.textRotationValue) {
                    this.textRotationValue.textContent = e.target.value + '°';
                }
                this.scheduleRender();
            });
        }
        
        // 文字位置控制
        if (this.textPositionX) {
            this.textPositionX.addEventListener('input', (e) => {
                this.customState.text.positionX = parseInt(e.target.value);
                if (this.textPositionXValue) {
                    this.textPositionXValue.textContent = e.target.value + '%';
                }
                this.scheduleRender();
            });
        }
        
        if (this.textPositionY) {
            this.textPositionY.addEventListener('input', (e) => {
                this.customState.text.positionY = parseInt(e.target.value);
                if (this.textPositionYValue) {
                    this.textPositionYValue.textContent = e.target.value + '%';
                }
                this.scheduleRender();
            });
        }
        
        // 圖片控制事件
        if (this.enableCustomImage) {
            this.enableCustomImage.addEventListener('change', (e) => {
                this.customState.image.enabled = e.target.checked;
                this.updateImageControls();
                this.scheduleRender();
            });
        }
        
        if (this.imageVisibilityBtn) {
            this.imageVisibilityBtn.addEventListener('click', () => {
                this.toggleImageVisibility();
            });
        }
        
        // 圖片上傳處理
        if (this.customImageUpload) {
            this.customImageUpload.addEventListener('click', () => {
                if (this.customImageInput) {
                    this.customImageInput.click();
                }
            });
        }
        
        if (this.customImageInput) {
            this.customImageInput.addEventListener('change', (e) => {
                if (e.target.files.length > 0) {
                    this.handleCustomImageUpload(e.target.files[0]);
                }
            });
        }
        
        // 圖片大小控制
        if (this.imageSize) {
            this.imageSize.addEventListener('input', (e) => {
                this.customState.image.size = parseInt(e.target.value);
                if (this.imageSizeValue) {
                    this.imageSizeValue.textContent = e.target.value + '%';
                }
                this.scheduleRender();
            });
        }
        
        // 圖片透明度控制
        if (this.imageOpacity) {
            this.imageOpacity.addEventListener('input', (e) => {
                this.customState.image.opacity = parseInt(e.target.value);
                if (this.imageOpacityValue) {
                    this.imageOpacityValue.textContent = e.target.value + '%';
                }
                this.scheduleRender();
            });
        }
        
        // 圖片位置控制
        if (this.imagePositionX) {
            this.imagePositionX.addEventListener('input', (e) => {
                this.customState.image.positionX = parseInt(e.target.value);
                if (this.imagePositionXValue) {
                    this.imagePositionXValue.textContent = e.target.value + '%';
                }
                this.scheduleRender();
            });
        }
        
        if (this.imagePositionY) {
            this.imagePositionY.addEventListener('input', (e) => {
                this.customState.image.positionY = parseInt(e.target.value);
                if (this.imagePositionYValue) {
                    this.imagePositionYValue.textContent = e.target.value + '%';
                }
                this.scheduleRender();
            });
        }
        
        if (this.imageBehindText) {
            this.imageBehindText.addEventListener('change', (e) => {
                this.customState.image.behindText = e.target.checked;
                this.scheduleRender();
            });
        }
        
        // 面板動作按鈕
        if (this.resetCustom) {
            this.resetCustom.addEventListener('click', () => {
                this.resetCustomElements();
            });
        }
        
        if (this.applyCustom) {
            this.applyCustom.addEventListener('click', () => {
                this.closeCustomPanel();
            });
        }
    }
    
    // 自定義面板控制方法
    toggleCustomPanel() {
        if (this.customPanel && this.appContainer) {
            const isActive = this.customPanel.classList.contains('active');
            if (isActive) {
                this.closeCustomPanel();
            } else {
                this.openCustomPanel();
            }
        }
    }
    
    openCustomPanel() {
        if (this.customPanel && this.appContainer) {
            this.customPanel.classList.add('active');
            this.appContainer.classList.add('with-custom-panel');
            this.updateCustomPanelControls();
        }
    }
    
    closeCustomPanel() {
        if (this.customPanel && this.appContainer) {
            this.customPanel.classList.remove('active');
            this.appContainer.classList.remove('with-custom-panel');
        }
    }
    
    // 更新自定義面板控制項顯示
    updateCustomPanelControls() {
        this.updateTextControls();
        this.updateImageControls();
    }
    
    updateTextControls() {
        if (!this.enableCustomText) return;
        
        const textControlsSection = document.getElementById('textSection');
        const textControls = document.getElementById('textControls');
        
        if (textControlsSection && textControls) {
            if (this.customState.text.enabled) {
                textControls.style.display = 'block';
                this.textVisibilityBtn.style.display = 'block';
            } else {
                textControls.style.display = 'none';
                this.textVisibilityBtn.style.display = 'none';
            }
        }
        
        // 同步控制項值
        if (this.customTextInput) this.customTextInput.value = this.customState.text.content;
        if (this.textFontSize) this.textFontSize.value = this.customState.text.fontSize;
        if (this.textFontSizeValue) this.textFontSizeValue.textContent = this.customState.text.fontSize;
        if (this.textColor) this.textColor.value = this.customState.text.color;
        if (this.textRotation) this.textRotation.value = this.customState.text.rotation;
        if (this.textRotationValue) this.textRotationValue.textContent = this.customState.text.rotation + '°';
        if (this.textPositionX) this.textPositionX.value = this.customState.text.positionX;
        if (this.textPositionXValue) this.textPositionXValue.textContent = this.customState.text.positionX + '%';
        if (this.textPositionY) this.textPositionY.value = this.customState.text.positionY;
        if (this.textPositionYValue) this.textPositionYValue.textContent = this.customState.text.positionY + '%';
    }
    
    updateImageControls() {
        if (!this.enableCustomImage) return;
        
        const imageControlsSection = document.getElementById('imageSection');
        const imageControls = document.getElementById('imageControls');
        
        if (imageControlsSection && imageControls) {
            if (this.customState.image.enabled) {
                imageControls.style.display = 'block';
                this.imageVisibilityBtn.style.display = 'block';
            } else {
                imageControls.style.display = 'none';
                this.imageVisibilityBtn.style.display = 'none';
            }
        }
        
        // 同步控制項值
        if (this.imageSize) this.imageSize.value = this.customState.image.size;
        if (this.imageSizeValue) this.imageSizeValue.textContent = this.customState.image.size + '%';
        if (this.imageOpacity) this.imageOpacity.value = this.customState.image.opacity;
        if (this.imageOpacityValue) this.imageOpacityValue.textContent = this.customState.image.opacity + '%';
        if (this.imagePositionX) this.imagePositionX.value = this.customState.image.positionX;
        if (this.imagePositionXValue) this.imagePositionXValue.textContent = this.customState.image.positionX + '%';
        if (this.imagePositionY) this.imagePositionY.value = this.customState.image.positionY;
        if (this.imagePositionYValue) this.imagePositionYValue.textContent = this.customState.image.positionY + '%';
        if (this.imageBehindText) this.imageBehindText.checked = this.customState.image.behindText;
    }
    
    // 隱藏/顯示控制
    toggleTextVisibility() {
        this.customState.text.visible = !this.customState.text.visible;
        this.updateVisibilityButton(this.textVisibilityBtn, this.customState.text.visible);
        this.scheduleRender();
    }
    
    toggleImageVisibility() {
        this.customState.image.visible = !this.customState.image.visible;
        this.updateVisibilityButton(this.imageVisibilityBtn, this.customState.image.visible);
        this.scheduleRender();
    }
    
    updateVisibilityButton(button, isVisible) {
        if (!button) return;
        
        if (isVisible) {
            button.classList.remove('hidden');
            button.title = '隱藏';
        } else {
            button.classList.add('hidden');
            button.title = '顯示';
        }
    }
    
    // 自定義圖片上傳處理
    async handleCustomImageUpload(file) {
        try {
            const validationResult = this.validateImageFile(file);
            if (!validationResult.isValid) {
                this.showStatus(validationResult.message, 'error');
                return;
            }
            
            this.showLoading(true);
            this.customImage = await this.imageHandler.processImage(file);
            this.customState.image.data = this.customImage;
            
            // 顯示預覽
            if (this.customImagePreview) {
                this.customImagePreview.src = URL.createObjectURL(file);
                this.customImagePreview.style.display = 'block';
            }
            
            this.scheduleRender();
            this.showStatus('自定義圖片上傳成功', 'success');
            
        } catch (error) {
            console.error('自定義圖片上傳失敗:', error);
            this.showStatus('圖片上傳失敗，請重試', 'error');
        } finally {
            this.showLoading(false);
        }
    }
    
    // 重置自定義元素
    resetCustomElements() {
        // 重置文字狀態
        this.customState.text = {
            enabled: false,
            visible: true,
            content: '',
            fontSize: 72,
            color: '#FFD700',
            rotation: 0,
            positionX: 50,
            positionY: 85
        };
        
        // 重置圖片狀態
        this.customState.image = {
            enabled: false,
            visible: true,
            data: null,
            size: 100,
            opacity: 100,
            positionX: 50,
            positionY: 20,
            behindText: false
        };
        
        this.customImage = null;
        
        // 更新UI
        if (this.enableCustomText) this.enableCustomText.checked = false;
        if (this.enableCustomImage) this.enableCustomImage.checked = false;
        if (this.customImagePreview) this.customImagePreview.style.display = 'none';
        
        this.updateCustomPanelControls();
        this.scheduleRender();
        this.showStatus('自定義設定已重置', 'success');
    }
    
    // 畫布拖拽功能設定 (針對自定義元素)
    setupCanvasDragging() {
        let isDragging = false;
        let dragTarget = null; // 'text' 或 'image'
        let dragStartX, dragStartY;
        let initialValues = {};
        
        // 取得滑鼠/觸控位置相對於畫布的座標
        const getCanvasPosition = (e) => {
            const rect = this.canvas.getBoundingClientRect();
            let clientX, clientY;
            
            // 優先處理觸控事件的座標獲取
            if (e.touches && e.touches.length > 0) {
                clientX = e.touches[0].clientX;
                clientY = e.touches[0].clientY;
            } else if (e.changedTouches && e.changedTouches.length > 0) {
                clientX = e.changedTouches[0].clientX;
                clientY = e.changedTouches[0].clientY;
            } else {
                clientX = e.clientX;
                clientY = e.clientY;
            }
            
            return {
                x: (clientX - rect.left) * (this.canvas.width / rect.width),
                y: (clientY - rect.top) * (this.canvas.height / rect.height)
            };
        };
        
        // 檢測點擊位置是否在自定義元素範圍內
        const detectDragTarget = (canvasX, canvasY) => {
            // 檢測圖片區域 (優先檢測圖片，因為通常在上層)
            if (this.customState.image.enabled && this.customState.image.visible && 
                this.customState.image.data) {
                const imageX = this.canvas.width * (this.customState.image.positionX / 100);
                const imageY = this.canvas.height * (this.customState.image.positionY / 100);
                
                const maxSize = Math.min(this.canvas.width, this.canvas.height) * 0.6;
                const scale = (maxSize * (this.customState.image.size / 100)) / 
                             Math.max(this.customState.image.data.width, this.customState.image.data.height);
                const drawWidth = this.customState.image.data.width * scale;
                const drawHeight = this.customState.image.data.height * scale;
                
                if (canvasX >= imageX - drawWidth/2 && canvasX <= imageX + drawWidth/2 &&
                    canvasY >= imageY - drawHeight/2 && canvasY <= imageY + drawHeight/2) {
                    return 'image';
                }
            }
            
            // 檢測文字區域
            if (this.customState.text.enabled && this.customState.text.visible && 
                this.customState.text.content.trim()) {
                const textX = this.canvas.width * (this.customState.text.positionX / 100);
                const textY = this.canvas.height * (this.customState.text.positionY / 100);
                const fontSize = this.customState.text.fontSize;
                
                // 簡單的矩形區域檢測 (實際應該更精確)
                const textWidth = this.customState.text.content.length * fontSize * 0.6;
                const textHeight = fontSize * 1.2;
                
                if (canvasX >= textX - textWidth/2 && canvasX <= textX + textWidth/2 &&
                    canvasY >= textY - textHeight/2 && canvasY <= textY + textHeight/2) {
                    return 'text';
                }
            }
            
            return null;
        };
        
        // 開始拖拽
        const startDragging = (e) => {
            // 只有在自定義面板關閉時才允許拖拽
            if (this.customPanel && this.customPanel.classList.contains('active')) {
                return false;
            }
            
            const pos = getCanvasPosition(e);
            const target = detectDragTarget(pos.x, pos.y);
            
            console.log('📱 拖拽檢測:', {
                eventType: e.type,
                position: pos,
                target: target,
                touchCount: e.touches ? e.touches.length : 0
            });
            
            if (target) {
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation();
                
                isDragging = true;
                dragTarget = target;
                dragStartX = pos.x;
                dragStartY = pos.y;
                
                // 暫時禁用手勢處理器以避免衝突
                if (this.gestureHandler) {
                    this.gestureHandler.disable();
                }
                
                // 保存初始值
                if (target === 'text') {
                    initialValues = {
                        positionX: this.customState.text.positionX,
                        positionY: this.customState.text.positionY
                    };
                } else if (target === 'image') {
                    initialValues = {
                        positionX: this.customState.image.positionX,
                        positionY: this.customState.image.positionY
                    };
                }
                
                this.canvas.style.cursor = 'grabbing';
                console.log('✅ 自定義元素拖拽開始:', target);
                return true; // 表示已處理事件
            }
            
            return false; // 表示未處理事件，可讓其他處理器處理
        };
        
        // 拖拽中
        const doDragging = (e) => {
            if (!isDragging || !dragTarget) return;
            
            e.preventDefault();
            const pos = getCanvasPosition(e);
            
            const deltaX = pos.x - dragStartX;
            const deltaY = pos.y - dragStartY;
            
            if (dragTarget === 'text') {
                const newX = Math.max(10, Math.min(90,
                    initialValues.positionX + (deltaX / this.canvas.width) * 100
                ));
                const newY = Math.max(10, Math.min(90,
                    initialValues.positionY + (deltaY / this.canvas.height) * 100
                ));
                
                this.customState.text.positionX = newX;
                this.customState.text.positionY = newY;
                
                // 同步更新面板控制項
                if (this.textPositionX) {
                    this.textPositionX.value = newX;
                    this.textPositionXValue.textContent = Math.round(newX) + '%';
                }
                if (this.textPositionY) {
                    this.textPositionY.value = newY;
                    this.textPositionYValue.textContent = Math.round(newY) + '%';
                }
                
            } else if (dragTarget === 'image') {
                const newX = Math.max(0, Math.min(100,
                    initialValues.positionX + (deltaX / this.canvas.width) * 100
                ));
                const newY = Math.max(0, Math.min(100,
                    initialValues.positionY + (deltaY / this.canvas.height) * 100
                ));
                
                this.customState.image.positionX = newX;
                this.customState.image.positionY = newY;
                
                // 同步更新面板控制項
                if (this.imagePositionX) {
                    this.imagePositionX.value = newX;
                    this.imagePositionXValue.textContent = Math.round(newX) + '%';
                }
                if (this.imagePositionY) {
                    this.imagePositionY.value = newY;
                    this.imagePositionYValue.textContent = Math.round(newY) + '%';
                }
            }
            
            this.scheduleRender();
        };
        
        // 結束拖拽
        const stopDragging = () => {
            if (isDragging) {
                isDragging = false;
                dragTarget = null;
                this.canvas.style.cursor = 'default';
                
                // 重新啟用手勢處理器
                if (this.gestureHandler && this.currentImage) {
                    this.gestureHandler.enable();
                }
            }
        };
        
        // 滑鼠懸停效果
        const handleMouseMove = (e) => {
            if (!isDragging && !this.customPanel.classList.contains('active')) {
                const pos = getCanvasPosition(e);
                const target = detectDragTarget(pos.x, pos.y);
                this.canvas.style.cursor = target ? 'grab' : 'default';
            }
        };
        
        // 先移除手勢處理器的觸控事件監聽器，然後重新註冊我們的優先處理器
        // 這樣確保我們的自定義元素拖拽有最高優先權
        
        // 保存原始的手勢處理器事件
        const originalTouchStart = this.gestureHandler.canvas.ontouchstart;
        const originalTouchMove = this.gestureHandler.canvas.ontouchmove;
        const originalTouchEnd = this.gestureHandler.canvas.ontouchend;
        
        // 事件監聽器 - 滑鼠事件使用 capture
        this.canvas.addEventListener('mousedown', startDragging, { capture: true });
        this.canvas.addEventListener('mousemove', handleMouseMove);
        
        // 觸控事件 - 在 pointerdown 之前處理
        this.canvas.addEventListener('pointerdown', (e) => {
            // 只處理觸控事件
            if (e.pointerType === 'touch') {
                const pos = getCanvasPosition(e);
                const target = detectDragTarget(pos.x, pos.y);
                
                console.log('🎯 Pointer 事件檢測:', {
                    pointerType: e.pointerType,
                    position: pos,
                    target: target
                });
                
                if (target) {
                    console.log('✋ 攔截 pointer 事件，啟動自定義拖拽');
                    e.preventDefault();
                    e.stopPropagation();
                    e.stopImmediatePropagation();
                    
                    // 手動觸發我們的 startDragging
                    startDragging(e);
                    return;
                }
            }
        }, { capture: true });
        
        // 其他事件正常處理
        document.addEventListener('mousemove', doDragging);
        document.addEventListener('touchmove', doDragging, { passive: false });
        document.addEventListener('pointermove', doDragging);
        document.addEventListener('mouseup', stopDragging);
        document.addEventListener('touchend', stopDragging);
        document.addEventListener('pointerup', stopDragging);
    }
    
}

document.addEventListener('DOMContentLoaded', () => {
    new PhotoFrameApp();
});
