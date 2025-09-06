// element-picker.js - 支持多元素选择的元素选择器模块
// 集成css-selector-generator库提供高精度选择器生成

// 导入css-selector-generator（使用本地lib目录中的文件）
let getCssSelector = null;

// 动态加载css-selector-generator
async function loadCssSelectorGenerator() {
    if (getCssSelector) return getCssSelector;
    
    try {
        // 加载本地的css-selector-generator.js文件
        const script = document.createElement('script');
        script.src = chrome.runtime.getURL('src/lib/css-selector-generator.js');
        document.head.appendChild(script);
        
        await new Promise((resolve, reject) => {
            script.onload = resolve;
            script.onerror = reject;
        });
        
        // 等待一小段时间确保库完全加载
        await new Promise(resolve => setTimeout(resolve, 100));
        
        // 检查多种可能的全局对象
        if (window.CssSelectorGenerator) {
            // 检查是否有getCssSelector方法
            if (typeof window.CssSelectorGenerator.getCssSelector === 'function') {
                getCssSelector = window.CssSelectorGenerator.getCssSelector;
            } else if (typeof window.CssSelectorGenerator === 'function') {
                // 如果CssSelectorGenerator本身就是函数
                getCssSelector = window.CssSelectorGenerator;
            } else if (window.CssSelectorGenerator.default) {
                // 检查default导出
                getCssSelector = window.CssSelectorGenerator.default;
            }
        }
        
        // 如果还是没找到，尝试其他可能的全局变量名
        if (!getCssSelector && window.getCssSelector) {
            getCssSelector = window.getCssSelector;
        }
        
        if (!getCssSelector) {
            throw new Error('CssSelectorGenerator function not found');
        }
        
        console.log('css-selector-generator loaded successfully');
        
    } catch (error) {
        console.warn('Failed to load css-selector-generator from local file, using fallback:', error);
        // 如果本地文件加载失败，使用简化的fallback实现
        getCssSelector = fallbackSelectorGenerator;
    }
    
    return getCssSelector;
}

// 增强的fallback选择器生成器
function fallbackSelectorGenerator(element, options = {}) {
    if (!element || !element.tagName) return null;
    
    // 优先使用ID
    if (element.id && /^[a-zA-Z][\w-]*$/.test(element.id)) {
        const selector = `#${element.id}`;
        if (document.querySelectorAll(selector).length === 1) {
            return selector;
        }
    }
    
    // 使用有意义的class
    const classes = Array.from(element.classList)
        .filter(cls => {
            return cls.length > 1 && 
                   /^[a-zA-Z][\w-]*$/.test(cls) &&
                   !/(^[0-9]|active|selected|hover|focus|disabled|loading)$/i.test(cls);
        })
        .slice(0, 2);
    
    if (classes.length > 0) {
        const selector = element.tagName.toLowerCase() + '.' + classes.join('.');
        if (document.querySelectorAll(selector).length === 1) {
            return selector;
        }
    }
    
    // 使用data属性
    const dataAttrs = Array.from(element.attributes)
        .filter(attr => attr.name.startsWith('data-') && attr.value)
        .slice(0, 1);
    
    if (dataAttrs.length > 0) {
        const selector = `${element.tagName.toLowerCase()}[${dataAttrs[0].name}="${dataAttrs[0].value}"]`;
        if (document.querySelectorAll(selector).length === 1) {
            return selector;
        }
    }
    
    // 使用nth-child作为最后手段
    const parent = element.parentElement;
    if (parent) {
        const index = Array.from(parent.children).indexOf(element) + 1;
        return `${element.tagName.toLowerCase()}:nth-child(${index})`;
    }
    
    return element.tagName.toLowerCase();
}

class ElementPicker {
    constructor() {
        this.active = false;
        this.multiSelectMode = false;
        this.selectedElements = [];
        this.highlightElements = [];
        this.resolvePromise = null;
        this.instructionElement = null;
        this.selectorGenerator = null;
        this.animationFrameId = null;
        this.validationCache = new Map(); // 添加缓存
        
        // 初始化选择器生成器
        this.initializeSelectorGenerator();
    }

    async initializeSelectorGenerator() {
        this.selectorGenerator = await loadCssSelectorGenerator();
    }

    start(multiSelect = false) {
        if (this.active) return Promise.reject("Picker is already active.");
        this.active = true;
        this.multiSelectMode = multiSelect;
        this.selectedElements = [];
        this.highlightElements = [];
        
        return new Promise((resolve) => {
            this.resolvePromise = resolve;
            document.body.style.cursor = 'crosshair';

            // 创建操作说明
            this.createInstructionElement();

            document.addEventListener('mouseover', this.onMouseOver, true);
            document.addEventListener('click', this.onClick, true);
            document.addEventListener('keydown', this.onKeyDown, true);
        });
    }

    createInstructionElement() {
        this.instructionElement = document.createElement('div');
        this.instructionElement.style.cssText = `
            position: fixed;
            top: 20px;
            left: 50%;
            transform: translateX(-50%);
            background: rgba(0, 0, 0, 0.9);
            color: white;
            padding: 12px 20px;
            border-radius: 8px;
            font-family: Arial, sans-serif;
            font-size: 14px;
            z-index: 1000000000;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
            pointer-events: none;
        `;
        
        if (this.multiSelectMode) {
            this.instructionElement.innerHTML = `
                <div style="text-align: center;">
                    <div style="margin-bottom: 8px;">🎯 多元素选择模式</div>
                    <div style="font-size: 12px; opacity: 0.9;">
                        点击选择元素 | Ctrl+点击继续选择 | Enter完成 | Esc取消
                    </div>
                    <div id="selected-count" style="margin-top: 8px; font-size: 12px; color: #4CAF50;">
                        已选择: 0 个元素
                    </div>
                </div>
            `;
        } else {
            this.instructionElement.innerHTML = `
                <div style="text-align: center;">
                    <div style="margin-bottom: 8px;">🎯 单元素选择模式</div>
                    <div style="font-size: 12px; opacity: 0.9;">
                        点击选择元素 | Esc取消
                    </div>
                </div>
            `;
        }
        
        document.body.appendChild(this.instructionElement);
    }

    updateSelectedCount() {
        if (this.multiSelectMode && this.instructionElement) {
            const countElement = this.instructionElement.querySelector('#selected-count');
            if (countElement) {
                countElement.textContent = `已选择: ${this.selectedElements.length} 个元素`;
            }
        }
    }

    stop(selectors = null) {
        if (!this.active) return;
        this.active = false;
        this.multiSelectMode = false;

        // 取消待处理的动画帧
        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = null;
        }

        document.body.style.cursor = 'default';
        
        // 清理高亮元素
        this.highlightElements.forEach(el => {
            if (el && el.parentNode) {
                el.parentNode.removeChild(el);
            }
        });
        this.highlightElements = [];
        
        // 清理说明元素
        if (this.instructionElement && this.instructionElement.parentNode) {
            this.instructionElement.parentNode.removeChild(this.instructionElement);
            this.instructionElement = null;
        }

        // 清理缓存
        this.validationCache.clear();

        document.removeEventListener('mouseover', this.onMouseOver, true);
        document.removeEventListener('click', this.onClick, true);
        document.removeEventListener('keydown', this.onKeyDown, true);

        if (this.resolvePromise) {
            this.resolvePromise(selectors);
            this.resolvePromise = null;
        }
        
        this.selectedElements = [];
    }

    createHighlightElement(isSelected = false) {
        const highlight = document.createElement('div');
        const color = isSelected ? '#4CAF50' : '#007bff';
        const bgColor = isSelected ? 'rgba(76, 175, 80, 0.3)' : 'rgba(0, 123, 255, 0.4)';
        
        highlight.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            background-color: ${bgColor};
            border: 2px solid ${color};
            border-radius: 3px;
            z-index: 999999999;
            pointer-events: none;
            will-change: transform;
            transform: translate3d(0, 0, 0);
            transition: transform 0.1s ease-out;
        `;
        
        if (isSelected) {
            // 为已选择的元素添加标记
            const badge = document.createElement('div');
            badge.style.cssText = `
                position: absolute;
                top: -8px;
                right: -8px;
                background: #4CAF50;
                color: white;
                border-radius: 50%;
                width: 20px;
                height: 20px;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 12px;
                font-weight: bold;
            `;
            badge.textContent = '✓';
            highlight.appendChild(badge);
        }
        
        document.body.appendChild(highlight);
        return highlight;
    }

    // 新增：优化的悬停高亮更新方法
    updateHighlight(target) {
        if (this.shouldIgnoreElement(target)) return;

        // 清理当前悬停高亮
        const currentHover = this.highlightElements.find(el => !el.dataset.selected);
        if (currentHover) {
            currentHover.style.display = 'none';
        }

        // 如果元素已被选择，不显示悬停效果
        if (this.selectedElements.includes(target)) return;

        // 创建或重用悬停高亮元素
        let hoverHighlight = this.highlightElements.find(el => !el.dataset.selected);
        if (!hoverHighlight) {
            hoverHighlight = this.createHighlightElement(false);
            this.highlightElements.push(hoverHighlight);
        }

        const rect = target.getBoundingClientRect();
        
        // 使用 transform 而不是 top/left 来避免重排
        hoverHighlight.style.width = `${rect.width}px`;
        hoverHighlight.style.height = `${rect.height}px`;
        hoverHighlight.style.transform = `translate3d(${rect.left}px, ${rect.top}px, 0)`;
        hoverHighlight.style.display = 'block';
    }

    onMouseOver = (e) => {
        if (!this.active) return;
        
        // 使用 requestAnimationFrame 节流，避免频繁更新
        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId);
        }
        
        this.animationFrameId = requestAnimationFrame(() => {
            this.updateHighlight(e.target);
            this.animationFrameId = null;
        });
    }

    addElementHighlight(element) {
        // 先检查是否已经有高亮元素
        this.removeElementHighlight(element);
        
        const highlight = this.createHighlightElement(true);
        highlight.dataset.selected = 'true';
        highlight.dataset.targetElement = this.getElementId(element);
        
        const rect = element.getBoundingClientRect();
        highlight.style.width = `${rect.width}px`;
        highlight.style.height = `${rect.height}px`;
        highlight.style.transform = `translate3d(${rect.left}px, ${rect.top}px, 0)`;
        highlight.style.display = 'block';
        
        this.highlightElements.push(highlight);
    }

    // 优化选择器验证缓存
    validateSelector(selector, targetElement) {
        const cacheKey = selector + '_' + this.getElementId(targetElement);
        
        // 检查缓存
        if (this.validationCache.has(cacheKey)) {
            return this.validationCache.get(cacheKey);
        }
        
        if (!selector || typeof selector !== 'string') {
            this.validationCache.set(cacheKey, false);
            return false;
        }
        
        try {
            const elements = document.querySelectorAll(selector);
            const isValid = elements.length === 1 && elements[0] === targetElement;
            
            // 缓存结果（限制缓存大小）
            if (this.validationCache.size > 100) {
                const firstKey = this.validationCache.keys().next().value;
                this.validationCache.delete(firstKey);
            }
            this.validationCache.set(cacheKey, isValid);
            
            return isValid;
        } catch (error) {
            console.warn('Selector validation error:', error);
            this.validationCache.set(cacheKey, false);
            return false;
        }
    }

    stop(selectors = null) {
        if (!this.active) return;
        this.active = false;
        this.multiSelectMode = false;

        // 取消待处理的动画帧
        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = null;
        }

        document.body.style.cursor = 'default';
        
        // 清理高亮元素
        this.highlightElements.forEach(el => {
            if (el && el.parentNode) {
                el.parentNode.removeChild(el);
            }
        });
        this.highlightElements = [];
        
        // 清理说明元素
        if (this.instructionElement && this.instructionElement.parentNode) {
            this.instructionElement.parentNode.removeChild(this.instructionElement);
            this.instructionElement = null;
        }

        // 清理缓存
        this.validationCache.clear();

        document.removeEventListener('mouseover', this.onMouseOver, true);
        document.removeEventListener('click', this.onClick, true);
        document.removeEventListener('keydown', this.onKeyDown, true);

        if (this.resolvePromise) {
            this.resolvePromise(selectors);
            this.resolvePromise = null;
        }
        
        this.selectedElements = [];
    }

    onClick = (e) => {
        if (!this.active) return;
        e.preventDefault();
        e.stopPropagation();

        const target = e.target;
        if (this.shouldIgnoreElement(target)) return;

        if (this.multiSelectMode) {
            // 多选模式
            const index = this.selectedElements.indexOf(target);
            if (index > -1) {
                // 取消选择
                this.selectedElements.splice(index, 1);
                this.removeElementHighlight(target);
            } else {
                // 添加选择
                this.selectedElements.push(target);
                this.addElementHighlight(target);
            }
            this.updateSelectedCount();
        } else {
            // 单选模式
            const selector = this.generateSelector(target);
            this.stop(selector);
        }
    }

    addElementHighlight(element) {
        // 先检查是否已经有高亮元素
        this.removeElementHighlight(element);
        
        const highlight = this.createHighlightElement(true);
        highlight.dataset.selected = 'true';
        highlight.dataset.targetElement = this.getElementId(element); // 添加关联标识
        
        const rect = element.getBoundingClientRect();
        highlight.style.width = `${rect.width}px`;
        highlight.style.height = `${rect.height}px`;
        highlight.style.top = `${rect.top + window.scrollY}px`;
        highlight.style.left = `${rect.left + window.scrollX}px`;
        highlight.style.display = 'block';
        
        this.highlightElements.push(highlight);
    }

    removeElementHighlight(element) {
        const elementId = this.getElementId(element);
        
        // 找到所有与该元素关联的高亮元素并移除
        const highlightsToRemove = this.highlightElements.filter(highlight => 
            highlight.dataset.selected && highlight.dataset.targetElement === elementId
        );
        
        highlightsToRemove.forEach(highlight => {
            if (highlight.parentNode) {
                highlight.parentNode.removeChild(highlight);
            }
            const index = this.highlightElements.indexOf(highlight);
            if (index > -1) {
                this.highlightElements.splice(index, 1);
            }
        });
    }

    getElementId(element) {
        // 为元素生成唯一标识
        if (!element._pickerId) {
            element._pickerId = 'picker_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        }
        return element._pickerId;
    }

    shouldIgnoreElement(target) {
        return target.closest('#web-cleaner-sidebar-container') ||
               this.highlightElements.includes(target) ||
               target === this.instructionElement ||
               target.closest('[style*="z-index: 999999999"]') ||
               target.closest('[style*="z-index: 1000000000"]') ||
               target.closest('.workflow-floating-button');
    }

    onKeyDown = (e) => {
        if (!this.active) return;
        
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            this.stop(); // 取消选择
        } else if (e.key === 'Enter' && this.multiSelectMode) {
            e.preventDefault();
            e.stopPropagation();
            // 完成多选
            const selectors = this.generateMultiSelector(this.selectedElements);
            this.stop(selectors);
        }
    }

    // 使用css-selector-generator生成高精度选择器
    generateSelector(element) {
        if (!(element instanceof Element)) return null;
        
        // 确保选择器生成器已加载
        if (!this.selectorGenerator) {
            console.warn('Selector generator not loaded, using fallback');
            return fallbackSelectorGenerator(element);
        }
        
        try {
            // 使用css-selector-generator的高级配置
            const selector = this.selectorGenerator(element, {
                // 选择器类型优先级：ID > class > tag > attribute > nth-child
                selectors: ['id', 'class', 'tag', 'attribute', 'nthchild'],
                
                // 黑名单：过滤不稳定的选择器
                blacklist: [
                    // 过滤框架生成的class
                    /^(ng-|ui-|v-|data-v-|jsx-)/,
                    // 过滤纯数字或hash类名
                    /^[0-9]+$/,
                    /^[a-f0-9]{6,}$/i,
                    // 过滤临时状态class
                    /^(active|selected|hover|focus|disabled|loading|temp|tmp)$/i,
                    // 过滤CSS-in-JS生成的类名
                    /^(css-|jss-|makeStyles-|emotion-)/,
                    // 过滤动态生成的ID
                    /^(react-|vue-|angular-)/,
                    // 自定义过滤函数
                    (selector) => {
                        // 过滤包含时间戳的选择器
                        return /\d{10,}/.test(selector);
                    }
                ],
                
                // 包含标签名以提高精确度
                includeTag: true,
                
                // 限制组合数量以避免过于复杂的选择器
                maxCombinations: 50,
                
                // 限制候选选择器数量
                maxCandidates: 100
            });
            
            // 验证生成的选择器
            if (selector && this.validateSelector(selector, element)) {
                return selector;
            } else {
                console.warn('Generated selector failed validation, using fallback');
                return fallbackSelectorGenerator(element);
            }
            
        } catch (error) {
            console.error('Error generating selector:', error);
            return fallbackSelectorGenerator(element);
        }
    }

    // 验证选择器的有效性和唯一性
    validateSelector(selector, targetElement) {
        // 添加缓存逻辑
        const cacheKey = selector + '_' + this.getElementId(targetElement);
        if (this.validationCache && this.validationCache[cacheKey] !== undefined) {
            return this.validationCache[cacheKey];
        }
        
        if (!selector || typeof selector !== 'string') return false;
        
        try {
            const elements = document.querySelectorAll(selector);
            return elements.length === 1 && elements[0] === targetElement;
        } catch (error) {
            console.warn('Selector validation error:', error);
            return false;
        }
    }

    // 生成多元素选择器
    generateMultiSelector(elements) {
        if (!elements || elements.length === 0) return null;
        
        if (elements.length === 1) {
            return this.generateSelector(elements[0]);
        }
        
        // 尝试使用css-selector-generator的多元素功能
        if (this.selectorGenerator) {
            try {
                // 检查是否支持数组输入
                const multiSelector = this.selectorGenerator(elements, {
                    selectors: ['id', 'class', 'tag', 'attribute'],
                    blacklist: [
                        /^(ng-|ui-|v-|data-v-|jsx-)/,
                        /^[0-9]+$/,
                        /^[a-f0-9]{6,}$/i,
                        /^(active|selected|hover|focus|disabled|loading|temp|tmp)$/i
                    ],
                    includeTag: true
                });
                
                if (multiSelector && typeof multiSelector === 'string') {
                    return multiSelector;
                }
            } catch (error) {
                console.warn('Multi-selector generation failed:', error);
            }
        }
        
        // 回退到单独生成每个元素的选择器
        const selectors = elements
            .map(el => this.generateSelector(el))
            .filter(selector => selector && typeof selector === 'string');
        
        return selectors.length > 0 ? selectors.join(', ') : null;
    }

    // 查找通用选择器（用于多元素选择的优化）
    findCommonSelector(elements) {
        if (!elements || elements.length < 2) return null;
        
        // 查找共同的类名
        const commonClasses = this.findCommonClasses(elements);
        if (commonClasses.length > 0) {
            const selector = '.' + commonClasses.join('.');
            const matchedElements = document.querySelectorAll(selector);
            if (matchedElements.length === elements.length && 
                elements.every(el => Array.from(matchedElements).includes(el))) {
                return selector;
            }
        }
        
        // 查找共同的标签名
        const tagNames = [...new Set(elements.map(el => el.tagName.toLowerCase()))];
        if (tagNames.length === 1) {
            const selector = tagNames[0];
            // 检查是否需要添加更多限定符
            const matchedElements = document.querySelectorAll(selector);
            if (matchedElements.length === elements.length) {
                return selector;
            }
        }
        
        return null;
    }

    // 查找元素间的共同类名
    findCommonClasses(elements) {
        if (!elements || elements.length === 0) return [];
        
        const firstElementClasses = Array.from(elements[0].classList);
        return firstElementClasses.filter(className => {
            return elements.every(el => el.classList.contains(className)) &&
                   // 过滤掉状态类和动态类
                   !/^(active|selected|hover|focus|disabled|loading)$/i.test(className) &&
                   !/^[a-f0-9]{6,}$/i.test(className);
        });
    }

    // 新增：启动多选模式的便捷方法
    startMultiSelect() {
        return this.start(true);
    }

    // 新增：启动单选模式的便捷方法
    startSingleSelect() {
        return this.start(false);
    }
}

export default new ElementPicker();
