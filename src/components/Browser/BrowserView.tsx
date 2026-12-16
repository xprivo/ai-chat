import React, { useState, useEffect, useRef, useCallback } from 'react';
import { InAppBrowser, ToolBarType, BackgroundColor } from '@capgo/inappbrowser';
import { Browser as CapacitorBrowser } from '@capacitor/browser';
import { Clipboard } from '@capacitor/clipboard';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { capacitorStorage } from '../../utils/capacitorStorage';
import { useTranslation } from '../../hooks/useTranslation';

import { BrowserHeader } from './BrowserHeader';
import { BrowserFooter } from './BrowserFooter';
import { TabGrid } from './TabGrid';
import { BookmarksList } from './BookmarksList';
import { BrowserSettingsPanel, BrowserButtonVisibility } from './BrowserSettingsPanel';
import { Flame, Ghost } from 'lucide-react';
import {
  BrowserTab,
  getBrowserTabs,
  addBrowserTab,
  removeBrowserTab,
  updateBrowserTab,
  deleteAllBrowserTabs,
  getFaviconForUrl,
  isValidUrl,
  normalizeUrl,
  getBookmarks,
  addBookmark,
  removeBookmark,
  saveBookmarks
} from '../../utils/browserTabStorage';
import { syncBookmarks } from '../../utils/cloudSync';
import { trackVisitedDomain, getVisitedDomains, deleteAllVisitedDomains, sortVisitedDomains, VisitedDomain } from '../../utils/visitedDomainsStorage';

export interface WebViewCleanerPlugin {
  clearWebStorage(): Promise<void>;
}
 
const WebViewCleaner = registerPlugin<WebViewCleanerPlugin>('WebViewCleaner');

const BROWSER_INJECTION = {
  floatingMenu: true,
  backButton: true,
  adblock: false,              
  clickIntercept: true,       
  iframeSandboxStrip: false,  
  windowOpenOverride: true, 
  viewportPatch: true,   
  metadataScrape: true,   
  visitedTracking: true,
} as const;

const BROWSER_NATIVE = {
  closeEventListener: true,
  urlChangeListener: true, 
  messageFromWebviewListener: true, 
  pageLoadErrorListener: true, 
  browserPageLoadedListener: true,
  activeNativeNavigation: true,
  preventDeeplink: true,       
  customUserAgent: true,         
  nativeToolbar: true,           
  showReloadButton: true,        
  visibleTitle: true, 
  androidSafeArea: true,          
} as const;

const getFloatingControlsScript = (isBookmarked: boolean, showBackButton: boolean, showFloatingButtons: boolean, backVerticalPercent: number, rightVerticalPercent: number) => `
(function() {
    function bringToFront(el) {
        if (el && el.parentNode === document.body && document.body.lastChild !== el) {
            document.body.appendChild(el);
        }
    }
    function getShadow(host) {
        if (!host.shadowRoot) {
            try { host.attachShadow({ mode: 'open' }); } catch(e) { return null; }
        }
        return host.shadowRoot;
    }

    if (!document.getElementById('xprivo-back-btn')) {
        var btnBack = document.createElement('div');
        btnBack.id = 'xprivo-back-btn';
        var backShadow = getShadow(btnBack);
        var backSvg = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#333333" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>';
        if (backShadow) { backShadow.innerHTML = backSvg; } else { btnBack.innerHTML = backSvg; }
        var backTopPct = ${backVerticalPercent};
        btnBack.style.cssText = 'position: fixed !important; top: ' + backTopPct + '% !important; left: -4px !important; transform: translateY(-50%) translateX(-100%) !important; width: 42px !important; height: 42px !important; background: rgba(255, 255, 255, 0.92) !important; border: 1px solid rgba(220, 220, 220, 0.8) !important; border-radius: 0 16px 16px 0 !important; display: ' + (${showBackButton} ? 'flex' : 'none') + ' !important; align-items: center !important; justify-content: center !important; padding-left: 4px !important; z-index: 2147483647 !important; cursor: pointer !important; touch-action: none !important;';
        
        btnBack.onclick = function(e) {
            e.stopPropagation();
            btnBack.style.background = 'rgba(255, 255, 255, 0.95) !important';
            setTimeout(function(){ btnBack.style.background = 'rgba(255, 255, 255, 0.75) !important'; }, 200);
            window.history.back();
        };
        document.body.appendChild(btnBack);

        (function(){
            var pressTimer = null;
            var dragging = false;
            var startY = 0;
            var startTopPct = 0;
            var winH = window.innerHeight;
            btnBack.addEventListener('touchstart', function(e){
                pressTimer = setTimeout(function(){
                    dragging = true;
                    startY = e.touches[0].clientY;
                    startTopPct = backTopPct;
                    btnBack.style.transition = 'none';
                    btnBack.style.background = 'rgba(220, 230, 255, 0.95) !important';
                }, 450);
            }, {passive: true});
            btnBack.addEventListener('touchmove', function(e){
                if(!dragging) return;
                var dy = e.touches[0].clientY - startY;
                var newPct = startTopPct + (dy / winH) * 100;
                if(newPct < 8) newPct = 8;
                if(newPct > 92) newPct = 92;
                backTopPct = newPct;
                btnBack.style.top = newPct + '%';
            }, {passive: true});
            btnBack.addEventListener('touchend', function(){
                if(pressTimer) clearTimeout(pressTimer);
                if(dragging){
                    dragging = false;
                    btnBack.style.transition = '';
                    btnBack.style.background = 'rgba(255, 255, 255, 0.75) !important';
                    postMsg('back_position:' + Math.round(backTopPct));
                }
            }, {passive: true});
        })();

        window.__xprivoCheckBack = function() {
            var bb = document.getElementById('xprivo-back-btn');
            if(bb) {
                bb.style.transform = window.history.length > 1 ? 'translateY(-50%) translateX(0)' : 'translateY(-50%) translateX(-100%)';
            }
        };

        window.__xprivoReportUrl = function() {
            try {
                var href = window.location.href;
                if (href === window.__xprivoLastReportedUrl) return;
                window.__xprivoLastReportedUrl = href;
                postMsg('url_changed:' + href);
            } catch(e) {}
        };

        if (!window.__xprivoHistoryPatched) {
            var _pushState = history.pushState;
            history.pushState = function() { var r = _pushState.apply(this, arguments); window.__xprivoCheckBack(); window.__xprivoReportUrl(); return r; };
            var _replaceState = history.replaceState;
            history.replaceState = function() { var r = _replaceState.apply(this, arguments); window.__xprivoCheckBack(); window.__xprivoReportUrl(); return r; };
            window.addEventListener('popstate', function(){ window.__xprivoCheckBack(); window.__xprivoReportUrl(); });
            window.__xprivoHistoryPatched = true;
        }
    }
    if(window.__xprivoCheckBack) window.__xprivoCheckBack();
    if(window.__xprivoReportUrl) window.__xprivoReportUrl();

    window.__xprivoShowToast = function(message) {
        var existing = document.getElementById('xprivo-toast');
        if(existing) existing.remove();
        var toast = document.createElement('div');
        toast.id = 'xprivo-toast';
        toast.innerHTML = message;
        toast.style.cssText = 'position: fixed !important; top: -60px !important; left: 50% !important; transform: translateX(-50%) !important; background: rgba(25, 25, 25, 0.92) !important; color: #fff !important; padding: 12px 24px !important; border-radius: 100px !important; font-family: system-ui, -apple-system, sans-serif !important; font-size: 14px !important; font-weight: 600 !important; z-index: 2147483647 !important; transition: top 0.4s ease-out !important; white-space: nowrap !important; pointer-events: none !important;';
        document.body.appendChild(toast);
        
        requestAnimationFrame(function(){
            setTimeout(function() { toast.style.top = 'calc(env(safe-area-inset-top, 24px) + 20px)'; }, 10);
        });
        
        setTimeout(function() {
            toast.style.top = '-60px';
            setTimeout(function() { toast.remove(); }, 500);
        }, 2500);
    };

    var iconBookmarkOutlined = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#333333" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg>';
    var iconBookmarkFilled = '<svg width="18" height="18" viewBox="0 0 24 24" fill="#333333" stroke="#333333" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg>';

    var existingContainer = document.getElementById('xprivo-floating-controls');
    if (existingContainer) {
        var bmBtn = null;
        if (existingContainer.shadowRoot) {
            bmBtn = existingContainer.shadowRoot.getElementById('xprivo-bm-btn');
        } else {
            bmBtn = existingContainer.querySelector('#xprivo-bm-btn');
        }
        if (bmBtn) {
            bmBtn.dataset.bookmarked = '${isBookmarked}';
            bmBtn.innerHTML = ${isBookmarked} ? iconBookmarkFilled : iconBookmarkOutlined;
        }
        existingContainer.style.display = ${showFloatingButtons} ? 'flex' : 'none';
        var existingBack = document.getElementById('xprivo-back-btn');
        if (existingBack) {
            existingBack.style.display = ${showBackButton} ? 'flex' : 'none';
        }
        bringToFront(existingContainer);
        bringToFront(existingBack);
        return;
    }

    var container = document.createElement('div');
    container.id = 'xprivo-floating-controls';

    var shadow = getShadow(container);
    var mount = shadow || container;

    var rightTopPct = ${rightVerticalPercent};
    container.style.cssText = 'position: fixed !important; ' +
        'top: ' + rightTopPct + '% !important; ' +
        'right: 12px !important; ' +
        'transform: translateY(-50%) !important; ' +
        'display: ' + (${showFloatingButtons} ? 'flex' : 'none') + ' !important; ' +
        'flex-direction: column !important; ' +
        'gap: 12px !important; ' +
        'z-index: 2147483647 !important;';
 
    var baseCss = 'width: 42px !important; height: 42px !important; background: rgba(255, 255, 255, 0.92) !important; border: 1px solid rgba(220, 220, 220, 0.7) !important; border-radius: 14px !important; align-items: center !important; justify-content: center !important; cursor: pointer !important; -webkit-tap-highlight-color: transparent !important;';

    var iconClose = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#333333" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
    var iconMore = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#333333" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="1.5"></circle><circle cx="12" cy="12" r="1.5"></circle><circle cx="12" cy="19" r="1.5"></circle></svg>';
    var iconExternal = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#333333" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>';
    var iconCopy = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#333333" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>';
    var iconCheck = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>';
    var iconCollapse = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#333333" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>';
    var iconHideAll = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#333333" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>';

    function createBtn(icon, isHidden) {
        var btn = document.createElement('div');
        btn.style.cssText = baseCss;
        btn.style.display = isHidden ? 'none' : 'flex'; 
        btn.innerHTML = icon;
        btn.addEventListener('touchstart', function() { btn.style.transform = 'scale(0.9)'; }, {passive: true});
        btn.addEventListener('touchend', function() { btn.style.transform = ''; }, {passive: true});
        return btn;
    }

    function postMsg(type) {
        var msg = { detail: { type: type } };
        if (window.mobileApp && window.mobileApp.postMessage) {
            window.mobileApp.postMessage(msg);
        } else if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.mobileApp) {
            window.webkit.messageHandlers.mobileApp.postMessage(msg);
        }
    }

    var btnClose = createBtn(iconClose, false);
    var btnMore = createBtn(iconMore, false);
    
    var btnBookmark = createBtn(${isBookmarked} ? iconBookmarkFilled : iconBookmarkOutlined, true);
    btnBookmark.id = 'xprivo-bm-btn';
    btnBookmark.dataset.bookmarked = '${isBookmarked}';

    var btnExternal = createBtn(iconExternal, true);
    var btnCopy = createBtn(iconCopy, true);
    var btnHideAll = createBtn(iconHideAll, true);
    var btnCollapse = createBtn(iconCollapse, true);

    btnClose.onclick = function(e) { e.stopPropagation(); postMsg('close_inapp_browser'); };
    btnExternal.onclick = function(e) { e.stopPropagation(); postMsg('open_external_browser'); };

    btnBookmark.onclick = function(e) {
        e.stopPropagation();
        var currentlyBookmarked = btnBookmark.dataset.bookmarked === 'true';
        currentlyBookmarked = !currentlyBookmarked; 
        btnBookmark.dataset.bookmarked = currentlyBookmarked.toString();
        btnBookmark.innerHTML = currentlyBookmarked ? iconBookmarkFilled : iconBookmarkOutlined;
        btnBookmark.style.transform = 'scale(1.15)';
        setTimeout(function() { btnBookmark.style.transform = ''; }, 150);
        postMsg('toggle_bookmark');
    };

    var isCopied = false;
    btnCopy.onclick = function(e) {
        e.stopPropagation();
        if(isCopied) return;
        isCopied = true;
        btnCopy.innerHTML = iconCheck;
        btnCopy.style.transform = 'scale(1.15)';
        setTimeout(function() { btnCopy.style.transform = ''; }, 150);
        postMsg('copy_current_link');
        setTimeout(function() {
            btnCopy.style.transform = 'scale(0.9)';
            setTimeout(function() {
                btnCopy.innerHTML = iconCopy;
                btnCopy.style.transform = '';
                isCopied = false;
            }, 150);
        }, 2000);
    };

    btnMore.onclick = function(e) {
        e.stopPropagation();
        btnMore.style.display = 'none';
        btnBookmark.style.display = 'flex';
        btnExternal.style.display = 'flex';
        btnCopy.style.display = 'flex';
        btnHideAll.style.display = 'flex';
        btnCollapse.style.display = 'flex';
    };

    btnCollapse.onclick = function(e) {
        e.stopPropagation();
        btnBookmark.style.display = 'none';
        btnExternal.style.display = 'none';
        btnCopy.style.display = 'none';
        btnHideAll.style.display = 'none';
        btnCollapse.style.display = 'none';
        btnMore.style.display = 'flex';
    };

    btnHideAll.onclick = function(e) {
        e.stopPropagation();
        container.style.display = 'none';
        container.remove();
    };

    mount.appendChild(btnClose);
    mount.appendChild(btnMore);
    mount.appendChild(btnBookmark);
    mount.appendChild(btnExternal);
    mount.appendChild(btnCopy);
    mount.appendChild(btnHideAll);
    mount.appendChild(btnCollapse);

    document.body.appendChild(container);

    (function(){
        var pressTimer = null;
        var dragging = false;
        var startY = 0;
        var startTopPct = 0;
        var winH = window.innerHeight;
        function attachDrag(el){
            el.addEventListener('touchstart', function(e){
                pressTimer = setTimeout(function(){
                    dragging = true;
                    startY = e.touches[0].clientY;
                    startTopPct = rightTopPct;
                    container.style.transform = 'translateY(-50%) scale(1.05)';
                }, 450);
            }, {passive: true});
        }
        attachDrag(btnClose);
        attachDrag(btnMore);
        container.addEventListener('touchmove', function(e){
            if(!dragging) return;
            var dy = e.touches[0].clientY - startY;
            var newPct = startTopPct + (dy / winH) * 100;
            if(newPct < 8) newPct = 8;
            if(newPct > 92) newPct = 92;
            rightTopPct = newPct;
            container.style.top = newPct + '%';
        }, {passive: true});
        container.addEventListener('touchend', function(){
            if(pressTimer) clearTimeout(pressTimer);
            if(dragging){
                dragging = false;
                container.style.transform = 'translateY(-50%)';
                postMsg('right_position:' + Math.round(rightTopPct));
            }
        }, {passive: true});
    })();

    var reappendTimer = null;
    function scheduleReappend() {
        if (reappendTimer) clearTimeout(reappendTimer);
        reappendTimer = setTimeout(function() {
            bringToFront(document.getElementById('xprivo-floating-controls'));
            bringToFront(document.getElementById('xprivo-back-btn'));
        }, 50);
    }

    if (!window.__xprivoMutationObserver) {
        try {
            var observer = new MutationObserver(function(mutations) {
                for (var i = 0; i < mutations.length; i++) {
                    if (mutations[i].addedNodes.length > 0) {
                        scheduleReappend();
                        break;
                    }
                }
            });
            observer.observe(document.body, { childList: true });
            window.__xprivoMutationObserver = observer;
        } catch(e) {}
    }

    setTimeout(function() { bringToFront(container); bringToFront(document.getElementById('xprivo-back-btn')); }, 1000);
    setTimeout(function() { bringToFront(container); bringToFront(document.getElementById('xprivo-back-btn')); }, 2500);
    setTimeout(function() { bringToFront(container); bringToFront(document.getElementById('xprivo-back-btn')); }, 5000);
})();
`;

const INJECT_ADBLOCK_SCRIPT = `
(function() {
    if (!document.getElementById('xprivo-adblock-style')) {
        var css = \`
            .adsbygoogle, .ad-slot, .ad-banner, .advertisement, 
            .taboola, .outbrain, .sponsored-post, [data-ad-client], 
            .ad-container, .ad-wrapper, .banner-ad, .ad-space { 
                display: none !important; 
                opacity: 0 !important; 
                pointer-events: none !important; 
                height: 0px !important; 
                width: 0px !important; 
                visibility: hidden !important; 
                z-index: -2147483647 !important;
            }
        \`;
        
        var style = document.createElement('style');
        style.id = 'xprivo-adblock-style';
        style.type = 'text/css';
        style.appendChild(document.createTextNode(css));
        (document.head || document.documentElement).appendChild(style);
    }

    function sweepAds() {
        var f = document.getElementsByTagName('iframe');
        for (var i = f.length - 1; i >= 0; i--) {
            var src = f[i].src || '';
            var name = f[i].name || '';
            var id = f[i].id || '';
            if (src.includes('doubleclick.net') ||
                src.includes('googlesyndication.com') ||
                src.includes('adsafeprotected.com') ||
                src.includes('taboola.com') ||
                name.startsWith('google_ads_iframe') ||
                id.startsWith('google_ads_iframe') ||
                id.startsWith('div-gpt-ad')) {
                f[i].style.display = 'none';
                if (f[i].parentNode) f[i].parentNode.removeChild(f[i]);
            }
        }
    }
    setTimeout(sweepAds, 1500);
    setTimeout(sweepAds, 4000);
})();
`;

const getYoutubeThumbnail = (url: string): string | null => {
    try {
        const u = new URL(url);
        const host = u.hostname.replace('www.', '');
        if (host !== 'youtube.com' && host !== 'm.youtube.com' && host !== 'youtu.be') return null;
        let videoId = '';
        if (host === 'youtu.be') {
            videoId = u.pathname.substring(1);
        } else if (u.pathname === '/watch') {
            videoId = u.searchParams.get('v') || '';
        } else {
            const match = u.pathname.match(/\/embed\/([^/?]+)/);
            if (match) videoId = match[1];
        }
        if (videoId) return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
    } catch {}
    return null;
};

const mergeScrapedMetadata = (
    tabs: BrowserTab[],
    tabId: string,
    url: string,
    scraped: { title?: string; description?: string; image_url?: string }
): { title?: string; description?: string; image_url?: string } => {
    const existingTab = tabs.find(t => t.id === tabId);
    const existingTitle = (existingTab?.title || '').trim();
    const existingDesc = (existingTab?.description || '').trim();
    const existingUrl = existingTab?.url || '';

    let hostname = '';
    try { hostname = new URL(url).hostname.replace('www.', ''); } catch {}
    const isPlaceholderTitle = !existingTitle || existingTitle === hostname;
    const urlChanged = !existingUrl || existingUrl !== url;

    const update: { title?: string; description?: string; image_url?: string } = {};

    const scrapedTitle = (scraped.title || '').trim();
    const scrapedIsPlaceholder = !scrapedTitle ||
        scrapedTitle.toLowerCase() === hostname.toLowerCase() ||
        scrapedTitle.toLowerCase() === hostname.split('.')[0].toLowerCase();
    const hasGoodExistingTitle = !!existingTitle && !isPlaceholderTitle;
    if (scrapedTitle && !scrapedIsPlaceholder && (urlChanged || isPlaceholderTitle)) {
        update.title = scrapedTitle;
    }

    const scrapedDesc = (scraped.description || '').trim();
    const hasGoodExistingDesc = !!existingDesc;
    if (scrapedDesc && (urlChanged || !hasGoodExistingDesc)) {
        update.description = scrapedDesc;
    }

    const ytThumb = getYoutubeThumbnail(url);
    const scrapedImage = (ytThumb || scraped.image_url || '').trim();
    if (scrapedImage) {
        update.image_url = scrapedImage;
    }

    return update;
};

interface BrowserViewProps {
  onClose: () => void;
  onSearchQuery: (query: string, isGhostMode: boolean) => void;
  initialUrl?: string;
  initialTitle?: string;
  initialDescription?: string;
  initialFavicon?: string;
  initialGhostMode?: boolean;
}

type ViewMode = 'browsing' | 'tabs' | 'bookmarks' | 'ghost_active';
type ConfirmDialogType = 'burnTabs' | 'deleteBookmarks' | null;

export function BrowserView({
  onClose,
  onSearchQuery,
  initialUrl,
  initialTitle,
  initialDescription,
  initialFavicon,
  initialGhostMode = false,
}: BrowserViewProps) {
  const { t } = useTranslation();
  const [tabs, setTabs] = useState<BrowserTab[]>([]);
  const [bookmarks, setBookmarks] = useState<BrowserTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [currentUrl, setCurrentUrl] = useState(initialUrl || '');
  
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    if (initialUrl) return 'browsing';
    if (initialGhostMode) return 'ghost_active';
    return 'tabs';
  });
  
  const [canGoBack, setCanGoBack] = useState(false);
  
  const [isBurning, setIsBurning] = useState(false);
  const [isGhosting, setIsGhosting] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogType>(null);
  
  const [isLoading, setIsLoading] = useState(false);
  const [isGhostMode, setIsGhostMode] = useState(initialGhostMode);

  const [showBackButton, setShowBackButtonState] = useState<BrowserButtonVisibility>('show');
  const [showFloatingButtons, setShowFloatingButtonsState] = useState<BrowserButtonVisibility>('show');
  const [backVerticalPercent, setBackVerticalPercentState] = useState<number>(50);
  const [rightVerticalPercent, setRightVerticalPercentState] = useState<number>(50);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [suggestVisited, setSuggestVisitedState] = useState<BrowserButtonVisibility>('show');
  const [visitedDomains, setVisitedDomains] = useState<VisitedDomain[]>([]);

  const showBackButtonRef = useRef<BrowserButtonVisibility>('show');
  const showFloatingButtonsRef = useRef<BrowserButtonVisibility>('show');
  const backVerticalPercentRef = useRef<number>(50);
  const rightVerticalPercentRef = useRef<number>(50);
  const suggestVisitedRef = useRef<BrowserButtonVisibility>('show');

  const setShowBackButton = useCallback((v: BrowserButtonVisibility) => {
    setShowBackButtonState(v);
    showBackButtonRef.current = v;
    capacitorStorage.setItem('browser_show_back_button', v);
    injectFloatingControls();
  }, []);

  const setShowFloatingButtons = useCallback((v: BrowserButtonVisibility) => {
    setShowFloatingButtonsState(v);
    showFloatingButtonsRef.current = v;
    capacitorStorage.setItem('browser_show_floating_buttons', v);
    injectFloatingControls();
  }, []);

  const setSuggestVisited = useCallback((v: BrowserButtonVisibility) => {
    setSuggestVisitedState(v);
    suggestVisitedRef.current = v;
    capacitorStorage.setItem('browser_suggest_visited', v);
  }, []);

  const handleDeleteSuggestions = useCallback(async () => {
    await deleteAllVisitedDomains();
    setVisitedDomains([]);
  }, []);

  const setBackVerticalPercent = useCallback((pct: number) => {
    setBackVerticalPercentState(pct);
    backVerticalPercentRef.current = pct;
    capacitorStorage.setItem('browser_back_vertical_percent', String(pct));
  }, []);

  const setRightVerticalPercent = useCallback((pct: number) => {
    setRightVerticalPercentState(pct);
    rightVerticalPercentRef.current = pct;
    capacitorStorage.setItem('browser_right_vertical_percent', String(pct));
  }, []);

  const webViewOpenRef = useRef(false);
  const activeTabIdRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  const busyRef = useRef(false);
  const startUrlRef = useRef<string | null>(null);
  const currentUrlRef = useRef(currentUrl);
  const canGoBackRef = useRef(false);
  const ghostModeRef = useRef(initialGhostMode);
  
  const urlUiUpdateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const urlSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrapeTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const visitedDomainTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const metadataWriteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bookmarkRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  
  const pendingMetadataRef = useRef<{ title?: string; description?: string; image_url?: string } | null>(null);
  const lastScrapedUrlRef = useRef<string>('');
  const lastTrackedDomainRef = useRef<string>('');
  const lastPageLoadInjectionRef = useRef<number>(0);
  const lastScrapeTimeRef = useRef<number>(0);

  const bookmarksRef = useRef<BrowserTab[]>(bookmarks);
  const tabsRef = useRef<BrowserTab[]>(tabs);

  useEffect(() => {
    bookmarksRef.current = bookmarks;
  }, [bookmarks]);

  useEffect(() => {
    tabsRef.current = tabs;
  }, [tabs]);

  useEffect(() => {
    currentUrlRef.current = currentUrl;
  }, [currentUrl]);

  useEffect(() => {
    mountedRef.current = true;
    loadTabs();
    loadBookmarks();
    loadBrowserSettings();
    
    if (initialUrl) {
        closeWebView().then(() => {
            openUrlInWebView(initialUrl, initialTitle, initialDescription, initialFavicon);
        });
    }

    return () => {
      mountedRef.current = false;
      clearAllScrapeTimers();
      if (urlUiUpdateTimerRef.current) clearTimeout(urlUiUpdateTimerRef.current);
      if (urlSaveTimerRef.current) clearTimeout(urlSaveTimerRef.current);
      closeWebView();
    };
  }, []);

  useEffect(() => {
    activeTabIdRef.current = activeTabId;
  }, [activeTabId]);

  useEffect(() => {
    ghostModeRef.current = isGhostMode;
  }, [isGhostMode]);

  const loadTabs = async () => {
    const stored = await getBrowserTabs();
    if (mountedRef.current && !webViewOpenRef.current) setTabs(stored);
    else tabsRef.current = stored;
  };

  const loadBookmarks = async () => {
    const stored = await getBookmarks();
    if (mountedRef.current && !webViewOpenRef.current) setBookmarks(stored);
    else bookmarksRef.current = stored;
  };

  const loadBrowserSettings = async () => {
    const sb = await capacitorStorage.getItem('browser_show_back_button');
    const sf = await capacitorStorage.getItem('browser_show_floating_buttons');
    const bp = await capacitorStorage.getItem('browser_back_vertical_percent');
    const rp = await capacitorStorage.getItem('browser_right_vertical_percent');
    const sv = await capacitorStorage.getItem('browser_suggest_visited');
    if (sb === 'show' || sb === 'hide') { setShowBackButtonState(sb); showBackButtonRef.current = sb; }
    if (sf === 'show' || sf === 'hide') { setShowFloatingButtonsState(sf); showFloatingButtonsRef.current = sf; }
    const bpNum = bp ? parseInt(bp, 10) : 50;
    if (!isNaN(bpNum)) { setBackVerticalPercentState(bpNum); backVerticalPercentRef.current = bpNum; }
    const rpNum = rp ? parseInt(rp, 10) : 50;
    if (!isNaN(rpNum)) { setRightVerticalPercentState(rpNum); rightVerticalPercentRef.current = rpNum; }
    if (sv === 'show' || sv === 'hide') { setSuggestVisitedState(sv); suggestVisitedRef.current = sv; }
    else { setSuggestVisitedState('show'); suggestVisitedRef.current = 'show'; }
    const domains = await getVisitedDomains();
    if (mountedRef.current && !webViewOpenRef.current) setVisitedDomains(domains);
  };

  const clearAllScrapeTimers = () => {
    scrapeTimersRef.current.forEach(timer => clearTimeout(timer));
    scrapeTimersRef.current = [];
  };

  const trackVisitedDomainDebounced = (url: string) => {
    if (!url) return;
    if (ghostModeRef.current) return;
    if (visitedDomainTimerRef.current) clearTimeout(visitedDomainTimerRef.current);
    visitedDomainTimerRef.current = setTimeout(() => {
      let domain = '';
      try { domain = new URL(url).hostname.replace(/^www\./, ''); } catch {}
      if (!domain || domain === lastTrackedDomainRef.current) return;
      lastTrackedDomainRef.current = domain;
      trackVisitedDomain(url).then(d => { if (mountedRef.current) setVisitedDomains(d); });
    }, 1500);
  };

  const closeWebView = async () => {
    if (webViewOpenRef.current && !ghostModeRef.current) {
      const tabId = activeTabIdRef.current;
      const finalUrl = currentUrlRef.current;
      if (tabId && finalUrl && finalUrl !== 'about:blank' && !finalUrl.startsWith('cap://') && finalUrl !== lastSavedUrlRef.current) {
        try {
          lastSavedUrlRef.current = finalUrl;
          const pm = pendingMetadataRef.current;
          const merged = mergeScrapedMetadata(tabsRef.current, tabId, finalUrl, pm || {});
          const tabUpdate: { url: string; title?: string; description?: string; image_url?: string; favicon_url?: string } = { url: finalUrl };
          Object.assign(tabUpdate, merged);
          const existingTab = tabsRef.current.find(t => t.id === tabId);
          if (existingTab) {
            try {
              const oldHost = new URL(existingTab.url).hostname;
              const newHost = new URL(finalUrl).hostname;
              if (oldHost !== newHost) tabUpdate.favicon_url = getFaviconForUrl(finalUrl);
            } catch {}
          }
          const updated = await updateBrowserTab(tabId, tabUpdate);
          tabsRef.current = updated;
        } catch (e) {}
      }
    }
    try {
      await InAppBrowser.removeAllListeners();
      await InAppBrowser.close();
    } catch (e) {}
    webViewOpenRef.current = false;
    clearAllScrapeTimers();
    if (metadataWriteTimerRef.current) {
      clearTimeout(metadataWriteTimerRef.current);
      metadataWriteTimerRef.current = null;
    }
    pendingMetadataRef.current = null;
    if (visitedDomainTimerRef.current) {
      clearTimeout(visitedDomainTimerRef.current);
      visitedDomainTimerRef.current = null;
    }
    if (bookmarkRefreshTimerRef.current) {
      clearTimeout(bookmarkRefreshTimerRef.current);
      bookmarkRefreshTimerRef.current = null;
    }
    lastBookmarkRefreshUrlRef.current = '';
    if (mountedRef.current) {
        setIsLoading(false);
    }
  };

  const handleToggleGhostMode = () => {
      if (!isGhostMode) {
          setIsGhosting(true);
          setTimeout(() => {
              setIsGhostMode(true);
              setViewMode('ghost_active');
              setIsGhosting(false); 
          }, 800);
      } else {
          setIsGhostMode(false);
          setActiveTabId(null);
          setCurrentUrl('');
          setViewMode('tabs');
      }
  };

  const handleReorderBookmarks = async (newOrder: BrowserTab[]) => {
      const updatedOrder = newOrder.map((b, index) => ({
          ...b,
          position: index
      }));
      setBookmarks(updatedOrder);
      await saveBookmarks(updatedOrder);
      syncBookmarks();
  };

  const handleBack = useCallback(async () => {
    if (viewMode === 'bookmarks') {
        setViewMode(isGhostMode ? 'ghost_active' : 'tabs');
        return;
    }
    if (!webViewOpenRef.current) return;
    try {
        await InAppBrowser.executeScript({ code: 'history.back(); true;' });
    } catch (e) {}
  }, [viewMode, isGhostMode]);

  const handleToggleBookmark = async (tab: BrowserTab) => {
    const isBookmarked = bookmarksRef.current.some(b => b.url === tab.url);
    if (isBookmarked) {
        const updated = await removeBookmark(tab.url);
        bookmarksRef.current = updated;
        if(mountedRef.current) setBookmarks(updated);
    } else {
        const updated = await addBookmark(tab);
        bookmarksRef.current = updated;
        if(mountedRef.current) setBookmarks(updated);
    }
    syncBookmarks();
  };

  const handleDeleteBookmark = async (url: string) => {
    const updated = await removeBookmark(url);
    setBookmarks(updated);
    syncBookmarks();
  };

  const handleDeleteAllBookmarks = async () => {
    if (bookmarks.length === 0) return;
    setConfirmDialog('deleteBookmarks');
  };

  const handleConfirmDeleteAllBookmarks = async () => {
    setConfirmDialog(null);
    await saveBookmarks([]);
    setBookmarks([]);
    syncBookmarks();
  };

  const handleOpenBookmarks = async () => {
    await closeWebView();
    loadTabs();
    getBookmarks().then(b => { bookmarksRef.current = b; if (mountedRef.current) setBookmarks(b); });
    setViewMode('bookmarks');
  };

  const handleShowTabs = async () => {
    await closeWebView();
    loadTabs();
    setViewMode(isGhostMode ? 'ghost_active' : 'tabs');
  };

  const handleClose = useCallback(async () => {
    await closeWebView();
    loadTabs();
    if (isGhostMode && viewMode === 'browsing') {
        setViewMode('ghost_active');
        setCurrentUrl('');
        setActiveTabId(null);
    } else {
        onClose();
    }
  }, [onClose, isGhostMode, viewMode, closeWebView, loadTabs]); 

  const scrapePageMetadata = async () => {
    if (!webViewOpenRef.current) return;
    if (!BROWSER_INJECTION.metadataScrape) return;
    const jsCode = `(function(){try{var m={url:window.location.href,title:document.title||window.location.hostname,description:"",image_url:""},g=function(n){var e=document.querySelector('meta[name="'+n+'"]')||document.querySelector('meta[property="'+n+'"]');return e?e.getAttribute('content'):null};m.description=g('description')||g('og:description')||g('twitter:description')||"";m.image_url=g('og:image')||g('twitter:image')||"";if(m.image_url&&!m.image_url.startsWith('http')){if(m.image_url.startsWith('//')){m.image_url='https:'+m.image_url}else{m.image_url=window.location.origin+(m.image_url.startsWith('/')?'':'/')+m.image_url}}if(window.mobileApp&&window.mobileApp.postMessage){window.mobileApp.postMessage({detail:{type:'metadata',data:m}})}else if(window.webkit&&window.webkit.messageHandlers&&window.webkit.messageHandlers.mobileApp){window.webkit.messageHandlers.mobileApp.postMessage({detail:{type:'metadata',data:m}})}}catch(e){}})(); true;`;
    try { await InAppBrowser.executeScript({ code: jsCode }); } catch (e) {}
  };

  const injectFloatingControls = async () => {
    if (!webViewOpenRef.current) return;
    if (!BROWSER_INJECTION.floatingMenu && !BROWSER_INJECTION.backButton) return;
    try {
        const url = currentUrlRef.current;
        const isBookmarked = bookmarksRef.current.some(b => b.url === url);
        
        await InAppBrowser.executeScript({ 
            code: getFloatingControlsScript(
              isBookmarked,
              BROWSER_INJECTION.backButton && showBackButtonRef.current === 'show',
              BROWSER_INJECTION.floatingMenu && showFloatingButtonsRef.current === 'show',
              backVerticalPercentRef.current,
              rightVerticalPercentRef.current
            ) 
        });
    } catch (e) {
        console.error("Failed to inject floating controls", e);
    }
  };

  const lastBookmarkRefreshUrlRef = useRef<string>('');
  const debouncedRefreshBookmarkIcon = () => {
    if (!webViewOpenRef.current) return;
    const url = currentUrlRef.current;
    if (!url || url === lastBookmarkRefreshUrlRef.current) return;
    if (bookmarkRefreshTimerRef.current) clearTimeout(bookmarkRefreshTimerRef.current);
    bookmarkRefreshTimerRef.current = setTimeout(() => {
      lastBookmarkRefreshUrlRef.current = url;
      injectFloatingControls();
    }, 500);
  };

  const lastSavedUrlRef = useRef<string>('');
  const debouncedSaveUrl = (tabId: string, url: string) => {
    if (ghostModeRef.current) return; 
    if (!url || url === 'about:blank' || url.startsWith('cap://') || url.trim() === '') return;
    if (url === lastSavedUrlRef.current) return;
    
    if (urlSaveTimerRef.current) clearTimeout(urlSaveTimerRef.current);
    urlSaveTimerRef.current = setTimeout(() => {
      lastSavedUrlRef.current = url;
      updateBrowserTab(tabId, { url }).then((updated) => {
        tabsRef.current = updated;
        if (mountedRef.current && viewMode !== 'browsing') {
           setTabs(updated);
        }
      });
    }, 2500);
  };

  const getInitialTitle = (url: string, providedTitle?: string) => {
    if (providedTitle && providedTitle !== t('browser_loadingFallbackTitle') && providedTitle !== t('browser_defaultTitle')) return providedTitle;
    try { return new URL(url).hostname.replace('www.', ''); } catch { return t('browser_defaultTitle'); }
  };

  const handleDeadTab = async (tabId: string) => {
    await closeWebView();
    const updated = await removeBrowserTab(tabId);
    if (mountedRef.current) {
        setTabs(updated);
        setActiveTabId(null);
        setCurrentUrl('');
        setViewMode('tabs');
    }
  };

  const openUrlInWebView = async (
    url: string,
    title?: string,
    description?: string,
    favicon?: string,
    existingTabId?: string
  ) => {
    if (url.includes('x.com') || url.includes('twitter.com')) {
        await CapacitorBrowser.open({ url });
        return;
    }

    if (busyRef.current) return;
    busyRef.current = true;
    setIsLoading(true);

    if (webViewOpenRef.current) {
      await closeWebView();
      await new Promise(resolve => setTimeout(resolve, 150));
    } else {
      try { await InAppBrowser.removeAllListeners(); } catch (e) {}
    }

    const tabId = existingTabId || (isGhostMode ? 'ghost-' + Date.now() : Date.now().toString());
    const displayTitle = getInitialTitle(url, title);

    if (!existingTabId && !isGhostMode) {
      const newTab: BrowserTab = {
        id: tabId,
        url,
        title: displayTitle, 
        description: description || '',
        favicon_url: favicon || getFaviconForUrl(url),
      };
      const updated = await addBrowserTab(newTab);
      if (mountedRef.current) setTabs(updated);
    }

    if (mountedRef.current) {
      setActiveTabId(tabId);
      setCurrentUrl(url);
      currentUrlRef.current = url; 
      startUrlRef.current = url; 
      setCanGoBack(false);
      canGoBackRef.current = false;
      setViewMode('browsing');
    }

   if (BROWSER_NATIVE.urlChangeListener) {
     await InAppBrowser.addListener('urlChangeEvent', (event) => {
        if (!event.url) return;
        if (activeTabIdRef.current && activeTabIdRef.current !== tabId) return;
        currentUrlRef.current = event.url;
        canGoBackRef.current = event.url !== startUrlRef.current;
        if (BROWSER_INJECTION.visitedTracking) trackVisitedDomainDebounced(event.url);
        if (BROWSER_INJECTION.floatingMenu) debouncedRefreshBookmarkIcon();
      });
   }

    if (BROWSER_NATIVE.closeEventListener) {
    await InAppBrowser.addListener('closeEvent', () => {
      if (activeTabIdRef.current && activeTabIdRef.current !== tabId) return;
      webViewOpenRef.current = false;
      clearAllScrapeTimers();

      const finalUrl = currentUrlRef.current;
      const pendingMeta = pendingMetadataRef.current;
      if (
        !ghostModeRef.current &&
        finalUrl &&
        finalUrl !== 'about:blank' &&
        !finalUrl.startsWith('cap://') &&
        finalUrl !== lastSavedUrlRef.current
      ) {
        lastSavedUrlRef.current = finalUrl;
        const merged = mergeScrapedMetadata(tabsRef.current, tabId, finalUrl, pendingMeta || {});
        const tabUpdate: { url: string; title?: string; description?: string; image_url?: string; favicon_url?: string } = { url: finalUrl };
        Object.assign(tabUpdate, merged);
        const existingTab = tabsRef.current.find(t => t.id === tabId);
        if (existingTab) {
          try {
            const oldHost = new URL(existingTab.url).hostname;
            const newHost = new URL(finalUrl).hostname;
            if (oldHost !== newHost) tabUpdate.favicon_url = getFaviconForUrl(finalUrl);
          } catch {}
        }
        updateBrowserTab(tabId, tabUpdate).then((updated) => {
          tabsRef.current = updated;
          if (mountedRef.current) setTabs(updated);
        });
      } else if (pendingMeta && !ghostModeRef.current) {
        const merged = mergeScrapedMetadata(tabsRef.current, tabId, currentUrlRef.current, pendingMeta);
        if (Object.keys(merged).length > 0) {
          updateBrowserTab(tabId, merged).then((updated) => {
            tabsRef.current = updated;
            if (mountedRef.current) setTabs(updated);
          });
        }
      }

      if (mountedRef.current) {
        setViewMode(isGhostMode ? 'ghost_active' : 'tabs');
        setCurrentUrl('');
        setActiveTabId(null);
        loadTabs();
        getBookmarks().then(b => { bookmarksRef.current = b; if (mountedRef.current) setBookmarks(b); });
        getVisitedDomains().then(d => { if (mountedRef.current) setVisitedDomains(d); });
        setCanGoBack(false);
        setBackVerticalPercentState(backVerticalPercentRef.current);
        setRightVerticalPercentState(rightVerticalPercentRef.current);
      }
    });
    }

    if (BROWSER_NATIVE.messageFromWebviewListener) {
      await InAppBrowser.addListener('messageFromWebview', async (event) => {
        const isStale = !!activeTabIdRef.current && activeTabIdRef.current !== tabId;
        if (event.detail && typeof event.detail.type === 'string' && event.detail.type.indexOf('url_changed:') === 0) {
            if (isStale) return;
            const reportedUrl = event.detail.type.substring('url_changed:'.length);
            if (reportedUrl && reportedUrl !== 'about:blank' && !reportedUrl.startsWith('cap://')) {
                currentUrlRef.current = reportedUrl;
                canGoBackRef.current = reportedUrl !== startUrlRef.current;
                if (BROWSER_INJECTION.visitedTracking) trackVisitedDomainDebounced(reportedUrl);
                if (!ghostModeRef.current) debouncedSaveUrl(tabId, reportedUrl);
                if (BROWSER_INJECTION.floatingMenu) debouncedRefreshBookmarkIcon();
                setTimeout(() => { scrapePageMetadata(); }, 800);
            }
        }

        if (event.detail && event.detail.type === 'metadata' && event.detail.data) {
            if (activeTabIdRef.current && activeTabIdRef.current !== tabId) return;
            const data = event.detail.data;
            if (data.url && data.url !== 'about:blank' && !String(data.url).startsWith('cap://')) {
                currentUrlRef.current = data.url;
            }
            if (data.title && !ghostModeRef.current) {
                const realUrl = (data.url && data.url !== 'about:blank' && !String(data.url).startsWith('cap://')) ? data.url : currentUrlRef.current;
                const ytThumb = getYoutubeThumbnail(realUrl);
                pendingMetadataRef.current = {
                    title: data.title,
                    description: data.description || '',
                    image_url: ytThumb || data.image_url || ''
                };
                if (metadataWriteTimerRef.current) clearTimeout(metadataWriteTimerRef.current);
                metadataWriteTimerRef.current = setTimeout(() => {
                    const pending = pendingMetadataRef.current;
                    pendingMetadataRef.current = null;
                    metadataWriteTimerRef.current = null;
                    if (!pending || !mountedRef.current) return;
                    const merged = mergeScrapedMetadata(tabsRef.current, tabId, realUrl, pending);
                    const update: { url?: string; title?: string; description?: string; image_url?: string; favicon_url?: string } = { ...merged };
                    if (realUrl && realUrl !== 'about:blank' && !String(realUrl).startsWith('cap://')) {
                        update.url = realUrl;
                        lastSavedUrlRef.current = realUrl;
                        const existingTab = tabsRef.current.find(t => t.id === tabId);
                        if (existingTab) {
                            try {
                                const oldHost = new URL(existingTab.url).hostname;
                                const newHost = new URL(realUrl).hostname;
                                if (oldHost !== newHost) {
                                    update.favicon_url = getFaviconForUrl(realUrl);
                                }
                            } catch {}
                        }
                    }
                    if (Object.keys(update).length > 0) {
                        updateBrowserTab(tabId, update).then((updated) => {
                            tabsRef.current = updated;
                            if (mountedRef.current && viewMode !== 'browsing') {
                                setTabs(updated);
                            }
                        });
                    }
                }, 1500);
            }
        }

        if (event.detail && event.detail.type === 'copy_current_link') {
            if (isStale) return;
            const urlToCopy = currentUrlRef.current;
            if (urlToCopy) {
                await Clipboard.write({ string: urlToCopy });
            }
        }

        if (event.detail && event.detail.type === 'open_external_browser') {
            if (isStale) return;
            const urlToOpen = currentUrlRef.current;
            if (urlToOpen) {
                await CapacitorBrowser.open({ url: urlToOpen, windowName: '_system' });
            }
        }

        if (event.detail && event.detail.type === 'toggle_bookmark') {
            if (isStale) return;
            const url = currentUrlRef.current;
            const currentTabId = activeTabIdRef.current;
            let activeTab = tabsRef.current.find(t => t.id === currentTabId);

            let pm = pendingMetadataRef.current;
            if (!pm || !pm.title || pm.title === url) {
                await scrapePageMetadata();
                await new Promise(resolve => setTimeout(resolve, 600));
                pm = pendingMetadataRef.current;
            }

            if (activeTab) {
                activeTab = { ...activeTab, url: url || activeTab.url };
                if (pm) {
                    activeTab = { ...activeTab, title: pm.title || activeTab.title, description: pm.description || activeTab.description, image_url: pm.image_url || activeTab.image_url };
                }
            } else if (url) {
                activeTab = {
                    id: currentTabId || Date.now().toString(),
                    url: url,
                    title: (pm && pm.title) || getInitialTitle(url),
                    description: (pm && pm.description) || '',
                    image_url: (pm && pm.image_url) || '',
                    favicon_url: getFaviconForUrl(url)
                };
            }
            if (activeTab) {
                await handleToggleBookmark(activeTab);
                injectFloatingControls();
            }
        }

        if (event.detail && event.detail.type === 'close_inapp_browser') {
            if (isStale) return;
            handleClose();
        }

        if (event.detail && typeof event.detail.type === 'string' && event.detail.type.indexOf('back_position:') === 0) {
            const pct = parseInt(event.detail.type.split(':')[1], 10);
            if (!isNaN(pct)) {
                backVerticalPercentRef.current = pct;
                capacitorStorage.setItem('browser_back_vertical_percent', String(pct));
            }
        }

        if (event.detail && typeof event.detail.type === 'string' && event.detail.type.indexOf('right_position:') === 0) {
            const pct = parseInt(event.detail.type.split(':')[1], 10);
            if (!isNaN(pct)) {
                rightVerticalPercentRef.current = pct;
                capacitorStorage.setItem('browser_right_vertical_percent', String(pct));
            }
        }
      });
    }

    if (BROWSER_NATIVE.pageLoadErrorListener) {
      await InAppBrowser.addListener('pageLoadError', async () => {});
    }

    if (BROWSER_NATIVE.browserPageLoadedListener) {
      await InAppBrowser.addListener('browserPageLoaded', () => {
      if(mountedRef.current && !webViewOpenRef.current) setIsLoading(false);
      if (!webViewOpenRef.current) return;
      if (activeTabIdRef.current && activeTabIdRef.current !== tabId) return;

      const now = Date.now();
      if (now - lastPageLoadInjectionRef.current < 3000) return;
      lastPageLoadInjectionRef.current = now;

      const url = currentUrlRef.current;
      const isBookmarked = bookmarksRef.current.some(b => b.url === url);

      const viewportPatch = BROWSER_INJECTION.viewportPatch
        ? `var vp=document.querySelector('meta[name="viewport"]');if(!vp){vp=document.createElement('meta');vp.name='viewport';vp.content='width=device-width, initial-scale=1.0, maximum-scale=5.0';document.head.appendChild(vp)}`
        : '';
      const clickIntercept = BROWSER_INJECTION.clickIntercept
        ? `document.addEventListener('click',function(e){var t=e.target.closest('a');if(t&&(t.target==='_blank'||t.getAttribute('target')==='_blank')){t.removeAttribute('target');t.target='_self'}},true);`
        : '';
      const iframeSandboxStrip = BROWSER_INJECTION.iframeSandboxStrip
        ? `function s(){var f=document.querySelectorAll('iframe');for(var i=0;i<f.length;i++){var x=f[i];if(x.hasAttribute('sandbox')){var b=x.getAttribute('sandbox'),n=b.replace('allow-popups-to-escape-sandbox','').replace('allow-popups','').replace('allow-top-navigation-by-user-activation','').replace('allow-top-navigation','');if(b!==n)x.setAttribute('sandbox',n.trim())}}}setTimeout(s,1500);setTimeout(s,4000);`
        : '';
      const windowOpenOverride = BROWSER_INJECTION.windowOpenOverride
        ? `var o2=window.open;window.open=function(u,t){if(u&&(t==='_blank'||!t)){var a=document.createElement('a');a.href=u;a.target='_self';a.style.display='none';document.body.appendChild(a);a.click();a.remove();return null}return o2.apply(window,arguments)}`
        : '';
      const adblock = BROWSER_INJECTION.adblock ? INJECT_ADBLOCK_SCRIPT : '';
      const floating = (BROWSER_INJECTION.floatingMenu || BROWSER_INJECTION.backButton)
        ? getFloatingControlsScript(
            isBookmarked,
            BROWSER_INJECTION.backButton && showBackButtonRef.current === 'show',
            BROWSER_INJECTION.floatingMenu && showFloatingButtonsRef.current === 'show',
            backVerticalPercentRef.current,
            rightVerticalPercentRef.current
          )
        : '';

      if (!viewportPatch && !clickIntercept && !iframeSandboxStrip && !windowOpenOverride && !adblock && !floating) {
        return;
      }

      const combined = `(function(){
        if(!window.__xprivoScriptsInjected) {
            window.__xprivoScriptsInjected=true;
            ${viewportPatch}
            ${clickIntercept}
            ${iframeSandboxStrip}
            ${windowOpenOverride}
        }
        ${adblock}
        ${floating}
      })(); true;`;
      
      InAppBrowser.executeScript({ code: combined }).catch(() => {});
      scrapePageMetadata();
      const scrapeNow = Date.now();
      if (scrapeNow - lastScrapeTimeRef.current > 2000) {
          lastScrapeTimeRef.current = scrapeNow;
          setTimeout(() => { scrapePageMetadata(); }, 1500);
      }
      });
    }

    const isAndroid = Capacitor.getPlatform() === 'android';
    const userAgent = isAndroid
      ? "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36"
      : "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

    const androidDimensions: Record<string, number> = {};
    if (isAndroid) {
      const el = document.createElement('div');
      el.style.cssText = 'position:fixed;top:0;left:0;height:env(safe-area-inset-top,24px);visibility:hidden;pointer-events:none';
      document.body.appendChild(el);
      const safeTopPx = el.getBoundingClientRect().height;
      document.body.removeChild(el);
      const statusBarDp = Math.max(Math.round(safeTopPx / window.devicePixelRatio), 24);
      const screenHeightDp = Math.round(window.screen.height);
      androidDimensions.y = statusBarDp;
      androidDimensions.height = screenHeightDp - statusBarDp;
    }

    const openWebViewOptions: Record<string, unknown> = {
      url: url,
    };
    if (BROWSER_NATIVE.nativeToolbar) {
      openWebViewOptions.toolbarType = ToolBarType.NAVIGATION;
      openWebViewOptions.title = displayTitle;
      openWebViewOptions.backgroundColor = BackgroundColor.WHITE;
      openWebViewOptions.enabledSafeTopMargin = true;
      openWebViewOptions.useTopInset = false;
      if (BROWSER_NATIVE.visibleTitle) openWebViewOptions.visibleTitle = true;
      if (BROWSER_NATIVE.showReloadButton) openWebViewOptions.showReloadButton = true;
    }
    if (BROWSER_NATIVE.activeNativeNavigation) {
      openWebViewOptions.activeNativeNavigationForWebview = true;
    }
    if (BROWSER_NATIVE.preventDeeplink) {
      openWebViewOptions.preventDeeplink = true;
    }
    if (BROWSER_NATIVE.customUserAgent) {
      openWebViewOptions.userAgent = userAgent;
    }
    if (isAndroid && BROWSER_NATIVE.androidSafeArea) {
      openWebViewOptions.y = androidDimensions.y;
      openWebViewOptions.height = androidDimensions.height;
    }

    try {
      await InAppBrowser.openWebView(openWebViewOptions);
      webViewOpenRef.current = true;
    } catch (e) {
      if (mountedRef.current) setViewMode('tabs');
    }
    busyRef.current = false;
  };

  const handleNavigate = useCallback((input: string) => {
      if (isValidUrl(input)) {
        const url = normalizeUrl(input);
        openUrlInWebView(url);
      } else {
        onSearchQuery(input, isGhostMode);
      }
    }, [onSearchQuery, isGhostMode]);

  const handleSelectTab = useCallback(async (tab: BrowserTab) => {
    if(!tab.url) return;
    let cleanUrl = tab.url.trim();
    if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://') && !cleanUrl.startsWith('file://')) {
      cleanUrl = 'https://' + cleanUrl;
    }
    await openUrlInWebView(cleanUrl, tab.title, tab.description, tab.favicon_url, tab.id);
  }, []);

  const handleCloseTab = useCallback(async (tabId: string) => {
    const tabToRemove = tabs.find(t => t.id === tabId);
    const updated = await removeBrowserTab(tabId);
    if (mountedRef.current) {
      setTabs(updated);
      if (activeTabIdRef.current === tabId) {
        await closeWebView();
        setActiveTabId(null);
        setCurrentUrl('');
      }
      if (tabToRemove && tabToRemove.url) {
          try { await InAppBrowser.clearCookies({ url: tabToRemove.url }); } catch(e) {}
      }
    }
  }, [tabs]);

  const handleBurnTabs = useCallback(async () => {
    if (tabs.length === 0 && bookmarks.length === 0) return;
    setConfirmDialog('burnTabs');
  }, [tabs.length, bookmarks.length]);

  const handleConfirmBurnTabs = useCallback(async () => {
    setConfirmDialog(null);
    setIsBurning(true);

    const savedAssistantIcon = await capacitorStorage.getItem('assistantIcon');

    if (webViewOpenRef.current) {
        try {
            await InAppBrowser.executeScript({ code: 'try{localStorage.clear();sessionStorage.clear();}catch(e){}; true;' });
        } catch (e) {}
    }

    await closeWebView();
    await new Promise(resolve => setTimeout(resolve, 500));

    try {
        await InAppBrowser.clearAllCookies();
        await InAppBrowser.clearCache();

        const platform = Capacitor.getPlatform();

        if (platform === 'ios') {
            try { await Filesystem.rmdir({ path: 'WebKit', directory: Directory.Library, recursive: true }); } catch (e) {}
            try { await Filesystem.rmdir({ path: 'Caches', directory: Directory.Library, recursive: true }); } catch(e) {}
        } else if (platform === 'android') {
            try {
                await WebViewCleaner.clearWebStorage();
            } catch (e) {
                console.error('Failed to clear Android WebStorage natively', e);
                try { await Filesystem.rmdir({ path: 'app_webview', directory: Directory.Data, recursive: true }); } catch (err) {}
            }
        }
    } catch (e) {
        console.error('Error during burn process:', e);
    }

    if (savedAssistantIcon) {
        await capacitorStorage.setItem('assistantIcon', savedAssistantIcon);
    }

    webViewOpenRef.current = false;

    setTimeout(async () => {
        await deleteAllBrowserTabs();
        if (mountedRef.current) {
            setTabs([]);
            setTimeout(() => { setIsBurning(false); }, 500);
        }
    }, 300);
}, [tabs.length, bookmarks.length, deleteAllBrowserTabs, closeWebView]);

  if (viewMode === 'browsing') {
    return (
      <div className="fixed inset-0 z-[100] bg-white dark:bg-gray-900 flex flex-col">
        <div className="flex-1 flex items-center justify-center">
          {isGhostMode && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-black/80 text-white px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1 z-10 pointer-events-none">
              <Ghost size={12} /> GHOST
            </div>
          )}
          <div className="text-center px-8">
            <div className="w-12 h-12 rounded-xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center mx-auto mb-3">
              <img src="/assets/logo/xprivo-app.png" alt="xPrivo" className="w-7 h-7 rounded" />
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">{t('browser_loadingWebsite')}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] bg-white dark:bg-gray-900 flex flex-col">
      <BrowserHeader
        currentUrl={viewMode === 'bookmarks' ? 'Bookmarks' : currentUrl}
        viewMode={viewMode}
        isGhostMode={isGhostMode}
        onToggleGhostMode={handleToggleGhostMode}
        bookmarks={bookmarks}
        onClose={handleClose}
        onNavigate={handleNavigate}
        onBack={handleBack} 
        tabCount={tabs.length}
        onShowTabs={handleShowTabs}
        visitedDomains={visitedDomains}
        suggestVisited={suggestVisited}
      />

      <div className="flex-1 flex flex-col overflow-hidden relative">
        {viewMode === 'tabs' && (
          <TabGrid
            tabs={tabs}
            activeTabId={activeTabId}
            bookmarkedUrls={bookmarks.map(b => b.url)}
            onSelectTab={handleSelectTab}
            onCloseTab={handleCloseTab}
            onToggleBookmark={handleToggleBookmark}
          />
        )}
        
        {viewMode === 'bookmarks' && (
           <BookmarksList 
             bookmarks={bookmarks}
             onSelectBookmark={handleSelectTab} 
             onDeleteBookmark={handleDeleteBookmark}
             onReorderBookmarks={handleReorderBookmarks}
           />
        )}

        {viewMode === 'ghost_active' && (
            <div className="flex-1 flex flex-col items-center justify-center bg-black">
                <Ghost size={80} className="text-white mb-6" />
                <h2 className="text-white text-2xl font-bold mb-2">{t('browser_ghostModeActivated')}</h2>
                <p className="text-gray-400 text-sm">{t('browser_ghostModeDescription')}</p>
            </div>
        )}

      </div>

      {viewMode !== 'ghost_active' && (
        <BrowserFooter 
            viewMode={viewMode}
            onBurn={handleBurnTabs} 
            onOpenBookmarks={handleOpenBookmarks}
            onDeleteAllBookmarks={handleDeleteAllBookmarks}
            onOpenSettings={() => setIsSettingsOpen(true)}
        />
      )}

      {isSettingsOpen && (
        <BrowserSettingsPanel
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          showBackButton={showBackButton}
          setShowBackButton={setShowBackButton}
          showFloatingButtons={showFloatingButtons}
          setShowFloatingButtons={setShowFloatingButtons}
          suggestVisited={suggestVisited}
          setSuggestVisited={setSuggestVisited}
          onDeleteSuggestions={handleDeleteSuggestions}
          suggestionsCount={visitedDomains.length}
        />
      )}

      {isBurning && (
        <div className="fixed inset-0 z-[200] pointer-events-none flex items-center justify-center overflow-hidden bg-red-600">
          <div className="absolute bg-red-600 rounded-full scale-[50]" style={{ width: '50px', height: '50px' }} />
          <div className="relative z-10 scale-125">
             <Flame size={120} className="text-white" fill="currentColor" />
          </div>
        </div>
      )}

      {isGhosting && (
        <div className="fixed inset-0 z-[200] pointer-events-none flex items-center justify-center overflow-hidden bg-black">
          <div className="absolute bg-black rounded-full scale-[50]" style={{ width: '50px', height: '50px' }} />
          <div className="relative z-10 scale-125">
             <Ghost size={120} className="text-white" fill="currentColor" />
          </div>
        </div>
      )}

      {confirmDialog && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/50 px-6">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-sm p-6 flex flex-col gap-4">
            <p className="text-gray-900 dark:text-white text-base font-medium text-center leading-snug">
              {confirmDialog === 'burnTabs'
                ? t('browser_confirmDeleteAllTabsAndCookies')
                : t('browser_confirmDeleteAllBookmarks')}
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setConfirmDialog(null)}
                className="flex-1 py-2.5 rounded-xl border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 text-sm font-medium hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
              >
                {t('cancel')}
              </button>
              <button
                onClick={confirmDialog === 'burnTabs' ? handleConfirmBurnTabs : handleConfirmDeleteAllBookmarks}
                className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-sm font-medium hover:bg-red-700 transition-colors"
              >
                {t('delete')}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}