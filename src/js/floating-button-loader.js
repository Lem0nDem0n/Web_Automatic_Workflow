/**
 * 悬浮按钮加载器
 * 负责按正确顺序加载独立管理器、适配器和注入器
 * 确保新架构的平滑集成
 */

(function() {
    'use strict';
    
    // 防止重复加载
    if (window.__floatingButtonLoaderInitialized) {
        console.log('[FloatingButtonLoader] 加载器已初始化，跳过重复加载');
        return;
    }
    window.__floatingButtonLoaderInitialized = true;
    
    console.log('[FloatingButtonLoader] 开始初始化悬浮按钮系统');
    
    // 加载状态跟踪
    const loadState = {
        independentManager: false,
        adapter: false,
        injector: false,
        css: false
    };
    
    // 加载完成回调队列
    const onLoadCallbacks = [];
    
    /**
     * 动态加载脚本
     */
    function loadScript(src, onLoad, onError) {
        const script = document.createElement('script');
        script.src = src;
        script.onload = onLoad;
        script.onerror = onError || function() {
            console.error(`[FloatingButtonLoader] 加载脚本失败: ${src}`);
        };
        document.head.appendChild(script);
    }
    
    /**
     * 动态加载CSS
     */
    function loadCSS(href, onLoad, onError) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        link.onload = onLoad;
        link.onerror = onError || function() {
            console.error(`[FloatingButtonLoader] 加载CSS失败: ${href}`);
        };
        document.head.appendChild(link);
    }
    
    /**
     * 检查所有组件是否加载完成
     */
    function checkLoadComplete() {
        const allLoaded = Object.values(loadState).every(loaded => loaded);
        if (allLoaded) {
            console.log('[FloatingButtonLoader] 所有组件加载完成');
            onLoadCallbacks.forEach(callback => {
                try {
                    callback();
                } catch (error) {
                    console.error('[FloatingButtonLoader] 回调执行失败:', error);
                }
            });
            onLoadCallbacks.length = 0; // 清空回调队列
        }
    }
    
    /**
     * 标记组件加载完成
     */
    function markLoaded(component) {
        loadState[component] = true;
        console.log(`[FloatingButtonLoader] ${component} 加载完成`);
        checkLoadComplete();
    }
    
    /**
     * 获取脚本基础路径
     */
    function getBasePath() {
        // 尝试从当前脚本标签获取路径
        const scripts = document.querySelectorAll('script[src]');
        for (const script of scripts) {
            if (script.src.includes('floating-button-loader.js')) {
                return script.src.replace(/\/[^/]*$/, '/');
            }
        }
        
        // 回退到扩展路径
        if (typeof chrome !== 'undefined' && chrome.runtime) {
            return chrome.runtime.getURL('src/js/');
        }
        
        // 默认相对路径
        return './src/js/';
    }
    
    /**
     * 开始加载流程
     */
    function startLoading() {
        const basePath = getBasePath();
        console.log(`[FloatingButtonLoader] 使用基础路径: ${basePath}`);
        
        // 1. 首先加载CSS
        loadCSS(
            basePath.replace('/js/', '/css/') + 'floating-button.css',
            () => markLoaded('css'),
            () => {
                console.warn('[FloatingButtonLoader] CSS加载失败，继续加载其他组件');
                markLoaded('css');
            }
        );
        
        // 2. 加载独立管理器
        loadScript(
            basePath + 'independent-floating-button-manager.js',
            () => {
                markLoaded('independentManager');
                
                // 3. 独立管理器加载完成后，加载适配器
                loadScript(
                    basePath + 'floating-button-adapter.js',
                    () => {
                        markLoaded('adapter');
                        
                        // 4. 适配器加载完成后，加载注入器
                        loadScript(
                            basePath + 'floating-button-injector.js',
                            () => markLoaded('injector')
                        );
                    }
                );
            }
        );
    }
    
    /**
     * 添加加载完成回调
     */
    function onLoad(callback) {
        if (typeof callback === 'function') {
            onLoadCallbacks.push(callback);
        }
    }
    
    /**
     * 获取加载状态
     */
    function getLoadState() {
        return { ...loadState };
    }
    
    /**
     * 等待加载完成
     */
    function waitForLoad() {
        return new Promise((resolve) => {
            const allLoaded = Object.values(loadState).every(loaded => loaded);
            if (allLoaded) {
                resolve();
            } else {
                onLoad(resolve);
            }
        });
    }
    
    // 暴露API
    window.FloatingButtonLoader = {
        onLoad,
        getLoadState,
        waitForLoad,
        startLoading
    };
    
    // 自动开始加载（延迟一点确保DOM准备就绪）
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', startLoading);
    } else {
        setTimeout(startLoading, 10);
    }
    
    console.log('[FloatingButtonLoader] 加载器已初始化');
})();

// 兼容性检查和回退机制
window.FloatingButtonLoader.onLoad(() => {
    console.log('[FloatingButtonLoader] 执行兼容性检查');
    
    // 检查独立管理器是否正常工作
    if (window.IndependentFloatingButtonManager) {
        try {
            // 测试基本功能
            const testResult = window.IndependentFloatingButtonManager.isInitialized;
            console.log('[FloatingButtonLoader] 独立管理器状态:', testResult);
        } catch (error) {
            console.error('[FloatingButtonLoader] 独立管理器测试失败:', error);
        }
    }
    
    // 检查适配器是否正常工作
    if (window.FloatingButtonAdapter) {
        try {
            const adapterStatus = window.FloatingButtonAdapter.getAdapterStatus();
            console.log('[FloatingButtonLoader] 适配器状态:', adapterStatus);
        } catch (error) {
            console.error('[FloatingButtonLoader] 适配器测试失败:', error);
        }
    }
    
    // 检查传统管理器是否可用
    if (window.FloatingButtonManager) {
        console.log('[FloatingButtonLoader] 传统管理器可用');
    }
    
    console.log('[FloatingButtonLoader] ✅ 悬浮按钮系统初始化完成');
});