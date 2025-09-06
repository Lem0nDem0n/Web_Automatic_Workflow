/**
 * 独立悬浮按钮状态管理器
 * 完全与工作流执行解耦，独立维护悬浮按钮的状态和生命周期
 */

class IndependentFloatingButtonManager {
    constructor() {
        this.buttons = new Map(); // 按钮实例映射
        this.buttonStates = new Map(); // 按钮状态映射
        this.lockedButtons = new Set(); // 锁定的按钮ID
        this.isInitialized = false;
        this.recoveryInterval = null;
        this.stateBackup = null;
        
        // 配置参数
        this.config = {
            recoveryIntervalMs: 2000, // 恢复检查间隔
            maxRecoveryAttempts: 5,
            buttonZIndex: 10000,
            stateBackupIntervalMs: 5000 // 状态备份间隔
        };
        
        this.init();
    }
    
    /**
     * 初始化管理器
     */
    init() {
        if (this.isInitialized) return;
        
        console.log('[IndependentFloatingButton] 初始化独立悬浮按钮管理器');
        
        // 启动状态恢复机制
        this.startRecoveryMechanism();
        
        // 启动状态备份机制
        this.startStateBackup();
        
        // 监听页面卸载，保存状态
        window.addEventListener('beforeunload', () => {
            this.saveStateToStorage();
        });
        
        // 页面加载完成后尝试恢复状态
        if (document.readyState === 'complete') {
            this.restoreStateFromStorage();
        } else {
            window.addEventListener('load', () => {
                this.restoreStateFromStorage();
            });
        }
        
        this.isInitialized = true;
    }
    
    /**
     * 创建悬浮按钮
     */
    createButton(workflowData, position = null) {
        const buttonId = this.generateButtonId(workflowData);
        
        // 如果按钮已存在，先移除
        if (this.buttons.has(buttonId)) {
            this.removeButton(buttonId);
        }
        
        const button = this.createButtonElement(workflowData, buttonId);
        
        // 设置位置
        if (position) {
            this.setButtonPosition(button, position);
        } else {
            this.setDefaultPosition(button);
        }
        
        // 添加到DOM
        this.insertButtonToDOM(button);
        
        // 保存状态
        const buttonState = {
            workflowData: JSON.parse(JSON.stringify(workflowData)),
            position: this.getButtonPosition(button),
            isLocked: false,
            isVisible: true,
            createdAt: Date.now(),
            lastUpdated: Date.now()
        };
        
        this.buttons.set(buttonId, button);
        this.buttonStates.set(buttonId, buttonState);
        
        console.log(`[IndependentFloatingButton] 创建按钮: ${workflowData.name}`);
        
        return buttonId;
    }
    
    /**
     * 创建按钮DOM元素
     */
    createButtonElement(workflowData, buttonId) {
        const button = document.createElement('div');
        button.className = 'workflow-floating-button independent-floating-button';
        button.id = `floating-button-${buttonId}`;
        
        // 设置数据属性
        button.setAttribute('data-workflow-id', buttonId);
        button.setAttribute('data-workflow-data', JSON.stringify(workflowData));
        button.setAttribute('data-independent-managed', 'true');
        
        // 基础样式
        button.style.cssText = `
            position: fixed;
            width: 200px;
            height: 40px;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            border-radius: 12px;
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
            cursor: move;
            z-index: ${this.config.buttonZIndex};
            display: flex;
            align-items: center;
            color: white;
            transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
            user-select: none;
            border: 1px solid rgba(255, 255, 255, 0.1);
            opacity: 1;
            transform: scale(1);
            padding: 0;
            overflow: hidden;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        `;
        
        // 创建内容
        this.createButtonContent(button, workflowData);
        
        // 添加事件监听器
        this.attachButtonEvents(button, buttonId);
        
        return button;
    }
    
    /**
     * 创建按钮内容
     */
    createButtonContent(button, workflowData) {
        // 工作流名称区域
        const nameDiv = document.createElement('div');
        nameDiv.className = 'workflow-name';
        nameDiv.style.cssText = `
            flex: 1;
            padding: 0 12px;
            font-size: 13px;
            font-weight: 500;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            min-width: 0;
            max-width: 110px;
        `;
        nameDiv.textContent = workflowData.name || '未命名工作流';
        
        // 按钮控制区域
        const controlsDiv = document.createElement('div');
        controlsDiv.className = 'button-controls';
        controlsDiv.style.cssText = `
            display: flex;
            align-items: center;
            padding: 0 6px;
            gap: 6px;
        `;
        
        // 运行按钮
        const runBtn = this.createControlButton('▶', '运行工作流', 'run-btn');
        
        // 锁定按钮
        const lockBtn = this.createControlButton('📌', '锁定位置', 'lock-btn');
        
        // 菜单按钮
        const menuBtn = this.createControlButton('⋯', '更多选项', 'menu-btn');
        
        controlsDiv.appendChild(runBtn);
        controlsDiv.appendChild(lockBtn);
        controlsDiv.appendChild(menuBtn);
        
        button.appendChild(nameDiv);
        button.appendChild(controlsDiv);
    }
    
    /**
     * 创建控制按钮
     */
    createControlButton(text, title, className) {
        const btn = document.createElement('button');
        btn.className = `control-btn ${className}`;
        btn.title = title;
        btn.textContent = text;
        btn.style.cssText = `
            width: 28px;
            height: 28px;
            border-radius: 6px;
            background: rgba(255, 255, 255, 0.1);
            border: 1px solid rgba(255, 255, 255, 0.1);
            color: white;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 12px;
            transition: all 0.2s ease;
            backdrop-filter: blur(4px);
        `;
        
        // 悬停效果
        btn.addEventListener('mouseenter', () => {
            btn.style.background = 'rgba(255, 255, 255, 0.2)';
            btn.style.transform = 'scale(1.05)';
        });
        
        btn.addEventListener('mouseleave', () => {
            btn.style.background = 'rgba(255, 255, 255, 0.1)';
            btn.style.transform = 'scale(1)';
        });
        
        return btn;
    }
    
    /**
     * 附加按钮事件
     */
    attachButtonEvents(button, buttonId) {
        let isDragging = false;
        let dragOffset = { x: 0, y: 0 };
        
        // 鼠标按下事件
        button.addEventListener('mousedown', (e) => {
            // 如果点击的是控制按钮，不启动拖拽
            if (e.target.classList.contains('control-btn')) {
                this.handleControlButtonClick(e.target, buttonId);
                return;
            }
            
            // 检查是否锁定
            if (this.lockedButtons.has(buttonId)) {
                return;
            }
            
            isDragging = true;
            const rect = button.getBoundingClientRect();
            dragOffset.x = e.clientX - rect.left;
            dragOffset.y = e.clientY - rect.top;
            
            button.style.cursor = 'grabbing';
            button.style.zIndex = this.config.buttonZIndex + 1;
            
            e.preventDefault();
        });
        
        // 鼠标移动事件
        document.addEventListener('mousemove', (e) => {
            if (!isDragging) return;
            
            const x = e.clientX - dragOffset.x;
            const y = e.clientY - dragOffset.y;
            
            this.setButtonPosition(button, { x, y });
            this.updateButtonState(buttonId, { position: { x, y } });
        });
        
        // 鼠标释放事件
        document.addEventListener('mouseup', () => {
            if (isDragging) {
                isDragging = false;
                button.style.cursor = 'move';
                button.style.zIndex = this.config.buttonZIndex;
            }
        });
    }
    
    /**
     * 处理控制按钮点击
     */
    handleControlButtonClick(controlBtn, buttonId) {
        const className = controlBtn.className;
        
        if (className.includes('run-btn')) {
            this.executeWorkflow(buttonId);
        } else if (className.includes('lock-btn')) {
            this.toggleButtonLock(buttonId);
        } else if (className.includes('menu-btn')) {
            this.showButtonMenu(buttonId);
        }
    }
    
    /**
     * 执行工作流
     */
    executeWorkflow(buttonId) {
        const buttonState = this.buttonStates.get(buttonId);
        if (!buttonState) return;
        
        console.log(`[IndependentFloatingButton] 执行工作流: ${buttonState.workflowData.name}`);
        
        // 发送消息给content script执行工作流
        if (window.postMessage) {
            window.postMessage({
                type: 'EXECUTE_WORKFLOW',
                source: 'independent-floating-button',
                workflowData: buttonState.workflowData
            }, '*');
        }
        
        // 更新按钮状态为运行中
        this.updateButtonRunningState(buttonId, true);
    }
    
    /**
     * 切换按钮锁定状态
     */
    toggleButtonLock(buttonId) {
        const button = this.buttons.get(buttonId);
        if (!button) return;
        
        const isLocked = this.lockedButtons.has(buttonId);
        
        if (isLocked) {
            this.lockedButtons.delete(buttonId);
            button.style.cursor = 'move';
        } else {
            this.lockedButtons.add(buttonId);
            button.style.cursor = 'default';
        }
        
        // 更新锁定按钮样式
        const lockBtn = button.querySelector('.lock-btn');
        if (lockBtn) {
            lockBtn.textContent = isLocked ? '📌' : '🔒';
            lockBtn.style.background = isLocked ? 'rgba(255, 255, 255, 0.1)' : 'rgba(255, 193, 7, 0.8)';
        }
        
        this.updateButtonState(buttonId, { isLocked: !isLocked });
    }
    
    /**
     * 显示按钮菜单
     */
    showButtonMenu(buttonId) {
        // 简化版菜单，可以后续扩展
        const options = [
            '删除按钮',
            '复制工作流',
            '编辑样式'
        ];
        
        const choice = prompt('选择操作:\n' + options.map((opt, i) => `${i + 1}. ${opt}`).join('\n'));
        const index = parseInt(choice) - 1;
        
        if (index >= 0 && index < options.length) {
            switch (index) {
                case 0:
                    this.removeButton(buttonId);
                    break;
                case 1:
                    this.copyWorkflowData(buttonId);
                    break;
                case 2:
                    this.editButtonStyle(buttonId);
                    break;
            }
        }
    }
    
    /**
     * 更新按钮运行状态
     */
    updateButtonRunningState(buttonId, isRunning) {
        const button = this.buttons.get(buttonId);
        if (!button) return;
        
        const runBtn = button.querySelector('.run-btn');
        if (runBtn) {
            runBtn.textContent = isRunning ? '⏳' : '▶';
            runBtn.title = isRunning ? '工作流运行中...' : '运行工作流';
        }
    }
    
    /**
     * 启动恢复机制
     */
    startRecoveryMechanism() {
        if (this.recoveryInterval) {
            clearInterval(this.recoveryInterval);
        }
        
        this.recoveryInterval = setInterval(() => {
            this.performRecoveryCheck();
        }, this.config.recoveryIntervalMs);
        
        // 同时启动DOM变化监听
        this.startDOMObserver();
        
        console.log('[IndependentFloatingButton] 启动自动恢复机制');
    }
    
    /**
     * 启动DOM变化监听器
     */
    startDOMObserver() {
        if (this.domObserver) {
            this.domObserver.disconnect();
        }
        
        this.domObserver = new MutationObserver((mutations) => {
            let needsRecovery = false;
            
            mutations.forEach((mutation) => {
                // 检查是否有按钮被移除
                if (mutation.type === 'childList' && mutation.removedNodes.length > 0) {
                    mutation.removedNodes.forEach((node) => {
                        if (node.nodeType === Node.ELEMENT_NODE && 
                            node.hasAttribute && 
                            node.hasAttribute('data-independent-managed')) {
                            needsRecovery = true;
                        }
                    });
                }
                
                // 检查样式变化
                if (mutation.type === 'attributes' && 
                    mutation.attributeName === 'style' &&
                    mutation.target.hasAttribute('data-independent-managed')) {
                    this.checkAndFixButtonStyle(mutation.target);
                }
            });
            
            if (needsRecovery) {
                setTimeout(() => this.performRecoveryCheck(), 100);
            }
        });
        
        this.domObserver.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['style', 'class']
        });
        
        console.log('[IndependentFloatingButton] DOM监听器已启动');
    }
    
    /**
     * 检查并修复按钮样式
     */
    checkAndFixButtonStyle(button) {
        const computedStyle = window.getComputedStyle(button);
        const buttonId = button.getAttribute('data-workflow-id');
        
        // 检查关键样式属性
        const criticalStyles = {
            position: 'fixed',
            display: 'flex',
            visibility: 'visible',
            opacity: '1'
        };
        
        let needsFix = false;
        for (const [property, expectedValue] of Object.entries(criticalStyles)) {
            if (computedStyle[property] !== expectedValue) {
                button.style[property] = expectedValue;
                needsFix = true;
            }
        }
        
        // 确保z-index足够高
        const zIndex = parseInt(computedStyle.zIndex) || 0;
        if (zIndex < this.config.buttonZIndex) {
            button.style.zIndex = this.config.buttonZIndex;
            needsFix = true;
        }
        
        if (needsFix && buttonId) {
            console.log(`[IndependentFloatingButton] 修复按钮样式: ${buttonId}`);
        }
    }
    
    /**
     * 执行恢复检查
     */
    performRecoveryCheck() {
        let recoveredCount = 0;
        
        // 检查每个按钮是否还在DOM中
        for (const [buttonId, button] of this.buttons.entries()) {
            let needsRecovery = false;
            
            // 检查按钮是否在DOM中
            if (!document.contains(button)) {
                console.log(`[IndependentFloatingButton] 检测到按钮丢失: ${buttonId}`);
                needsRecovery = true;
            } else {
                // 检查按钮是否可见
                const computedStyle = window.getComputedStyle(button);
                if (computedStyle.display === 'none' || 
                    computedStyle.visibility === 'hidden' ||
                    computedStyle.opacity === '0') {
                    
                    // 检查是否是打印保护状态
                    if (!button.hasAttribute('data-print-protected')) {
                        console.log(`[IndependentFloatingButton] 检测到按钮被隐藏: ${buttonId}`);
                        this.restoreButtonVisibility(button, buttonId);
                        recoveredCount++;
                    }
                }
                
                // 检查按钮位置是否合理
                const rect = button.getBoundingClientRect();
                if (rect.left < -100 || rect.top < -100 || 
                    rect.left > window.innerWidth + 100 || 
                    rect.top > window.innerHeight + 100) {
                    console.log(`[IndependentFloatingButton] 检测到按钮位置异常: ${buttonId}`);
                    this.fixButtonPosition(button, buttonId);
                    recoveredCount++;
                }
                
                // 检查按钮事件监听器
                if (!button.hasAttribute('data-events-bound')) {
                    console.log(`[IndependentFloatingButton] 检测到按钮事件丢失: ${buttonId}`);
                    this.rebindButtonEvents(button, buttonId);
                    recoveredCount++;
                }
                
                // 检查按钮是否被意外隐藏
                this.checkButtonVisibility(buttonId, button);
            }
            
            if (needsRecovery) {
                this.recoverButton(buttonId);
                recoveredCount++;
            }
        }
        
        // 检查状态一致性
        this.validateStateConsistency();
        
        if (recoveredCount > 0) {
            console.log(`[IndependentFloatingButton] 恢复检查完成，修复了 ${recoveredCount} 个问题`);
        }
    }
    
    /**
     * 恢复丢失的按钮
     */
    recoverButton(buttonId) {
        const buttonState = this.buttonStates.get(buttonId);
        if (!buttonState) {
            console.warn(`[IndependentFloatingButton] 无法恢复按钮，状态丢失: ${buttonId}`);
            return;
        }
        
        // 重新创建按钮
        const newButton = this.createButtonElement(buttonState.workflowData, buttonId);
        this.setButtonPosition(newButton, buttonState.position);
        this.insertButtonToDOM(newButton);
        
        // 恢复锁定状态
        if (buttonState.isLocked) {
            this.lockedButtons.add(buttonId);
            const lockBtn = newButton.querySelector('.lock-btn');
            if (lockBtn) {
                lockBtn.textContent = '🔒';
                lockBtn.style.background = 'rgba(255, 193, 7, 0.8)';
            }
            newButton.style.cursor = 'default';
        }
        
        this.buttons.set(buttonId, newButton);
        
        console.log(`[IndependentFloatingButton] 按钮恢复成功: ${buttonState.workflowData.name}`);
    }
    
    /**
     * 恢复按钮可见性
     */
    restoreButtonVisibility(button, buttonId) {
        button.style.display = 'flex';
        button.style.visibility = 'visible';
        button.style.opacity = '1';
        
        console.log(`[IndependentFloatingButton] 按钮可见性已恢复: ${buttonId}`);
    }
    
    /**
     * 修复按钮位置
     */
    fixButtonPosition(button, buttonId) {
        const buttonState = this.buttonStates.get(buttonId);
        if (buttonState && buttonState.position) {
            this.setButtonPosition(button, buttonState.position);
        } else {
            // 使用默认位置
            this.setDefaultPosition(button);
        }
        
        console.log(`[IndependentFloatingButton] 按钮位置已修复: ${buttonId}`);
    }
    
    /**
     * 重新绑定按钮事件
     */
    rebindButtonEvents(button, buttonId) {
        this.attachButtonEvents(button, buttonId);
        button.setAttribute('data-events-bound', 'true');
        console.log(`[IndependentFloatingButton] 按钮事件已重新绑定: ${buttonId}`);
    }
    
    /**
     * 验证状态一致性
     */
    validateStateConsistency() {
        // 检查buttons和buttonStates的一致性
        for (const buttonId of this.buttons.keys()) {
            if (!this.buttonStates.has(buttonId)) {
                console.warn(`[IndependentFloatingButton] 发现孤立按钮: ${buttonId}`);
                this.removeButton(buttonId);
            }
        }
        
        for (const buttonId of this.buttonStates.keys()) {
            if (!this.buttons.has(buttonId)) {
                console.warn(`[IndependentFloatingButton] 发现孤立状态: ${buttonId}`);
                this.buttonStates.delete(buttonId);
            }
        }
        
        // 检查锁定状态一致性
        for (const buttonId of this.lockedButtons) {
            if (!this.buttons.has(buttonId)) {
                console.warn(`[IndependentFloatingButton] 清理孤立锁定状态: ${buttonId}`);
                this.lockedButtons.delete(buttonId);
            }
        }
    }
    
    /**
     * 检查按钮可见性
     */
    checkButtonVisibility(buttonId, button) {
        const computedStyle = window.getComputedStyle(button);
        const isHidden = computedStyle.display === 'none' || 
                        computedStyle.visibility === 'hidden' || 
                        computedStyle.opacity === '0';
        
        if (isHidden && !button.hasAttribute('data-print-protected')) {
            console.log(`[IndependentFloatingButton] 检测到按钮被隐藏，正在恢复: ${buttonId}`);
            button.style.display = 'flex';
            button.style.visibility = 'visible';
            button.style.opacity = '1';
        }
    }
    
    /**
     * 启动状态备份
     */
    startStateBackup() {
        setInterval(() => {
            this.createStateBackup();
        }, this.config.stateBackupIntervalMs);
    }
    
    /**
     * 创建状态备份
     */
    createStateBackup() {
        this.stateBackup = {
            buttons: Array.from(this.buttonStates.entries()),
            lockedButtons: Array.from(this.lockedButtons),
            timestamp: Date.now()
        };
    }
    
    /**
     * 保存状态到本地存储
     */
    saveStateToStorage() {
        try {
            const state = {
                buttons: Array.from(this.buttonStates.entries()),
                lockedButtons: Array.from(this.lockedButtons),
                timestamp: Date.now()
            };
            
            localStorage.setItem('independentFloatingButtonState', JSON.stringify(state));
            console.log('[IndependentFloatingButton] 状态已保存到本地存储');
        } catch (error) {
            console.error('[IndependentFloatingButton] 保存状态失败:', error);
        }
    }
    
    /**
     * 从本地存储恢复状态
     */
    restoreStateFromStorage() {
        try {
            const stateStr = localStorage.getItem('independentFloatingButtonState');
            if (!stateStr) return;
            
            const state = JSON.parse(stateStr);
            
            // 恢复按钮状态
            for (const [buttonId, buttonState] of state.buttons) {
                this.createButton(buttonState.workflowData, buttonState.position);
                
                if (buttonState.isLocked) {
                    this.toggleButtonLock(buttonId);
                }
            }
            
            console.log(`[IndependentFloatingButton] 从本地存储恢复了 ${state.buttons.length} 个按钮`);
        } catch (error) {
            console.error('[IndependentFloatingButton] 恢复状态失败:', error);
        }
    }
    
    /**
     * 工具方法
     */
    generateButtonId(workflowData) {
        return `${workflowData.name || 'unnamed'}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
    
    setButtonPosition(button, position) {
        button.style.left = `${position.x}px`;
        button.style.top = `${position.y}px`;
    }
    
    getButtonPosition(button) {
        return {
            x: parseInt(button.style.left) || 0,
            y: parseInt(button.style.top) || 0
        };
    }
    
    setDefaultPosition(button) {
        const x = Math.min(window.innerWidth - 220, Math.max(20, Math.random() * (window.innerWidth - 240)));
        const y = Math.min(window.innerHeight - 60, Math.max(20, Math.random() * (window.innerHeight - 80)));
        this.setButtonPosition(button, { x, y });
    }
    
    insertButtonToDOM(button) {
        // 确保按钮有独立管理标记
        button.setAttribute('data-independent-managed', 'true');
        button.setAttribute('data-events-bound', 'true');
        
        // 创建保护容器
        const container = this.createProtectedContainer();
        container.appendChild(button);
        
        // 使用多重插入策略确保稳定性
        this.safeInsertToDOM(container);
        
        console.log('[IndependentFloatingButton] 按钮已安全插入DOM');
    }
    
    /**
     * 创建保护容器
     */
    createProtectedContainer() {
        const container = document.createElement('div');
        container.className = 'independent-floating-container';
        container.setAttribute('data-independent-container', 'true');
        
        // 设置保护样式
        container.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 0;
            height: 0;
            pointer-events: none;
            z-index: ${this.config.buttonZIndex + 1000};
            overflow: visible;
        `;
        
        // 添加保护属性
        container.setAttribute('data-no-remove', 'true');
        container.setAttribute('data-critical-ui', 'true');
        
        return container;
    }
    
    /**
     * 安全插入DOM
     */
    safeInsertToDOM(container) {
        const insertStrategies = [
            () => document.body.appendChild(container),
            () => document.documentElement.appendChild(container),
            () => {
                const head = document.head || document.getElementsByTagName('head')[0];
                head.appendChild(container);
            }
        ];
        
        for (const strategy of insertStrategies) {
            try {
                strategy();
                console.log('[IndependentFloatingButton] DOM插入成功');
                return;
            } catch (error) {
                console.warn('[IndependentFloatingButton] DOM插入策略失败:', error);
            }
        }
        
        console.error('[IndependentFloatingButton] 所有DOM插入策略都失败了');
    }
    
    updateButtonState(buttonId, updates) {
        const currentState = this.buttonStates.get(buttonId);
        if (currentState) {
            Object.assign(currentState, updates, { lastUpdated: Date.now() });
        }
    }
    
    removeButton(buttonId) {
        const button = this.buttons.get(buttonId);
        if (button && button.parentNode) {
            button.parentNode.removeChild(button);
        }
        
        this.buttons.delete(buttonId);
        this.buttonStates.delete(buttonId);
        this.lockedButtons.delete(buttonId);
        
        console.log(`[IndependentFloatingButton] 按钮已删除: ${buttonId}`);
    }
    
    copyWorkflowData(buttonId) {
        const buttonState = this.buttonStates.get(buttonId);
        if (!buttonState) return;
        
        try {
            const textArea = document.createElement('textarea');
            textArea.value = JSON.stringify(buttonState.workflowData, null, 2);
            document.body.appendChild(textArea);
            textArea.select();
            document.execCommand('copy');
            document.body.removeChild(textArea);
            
            console.log('[IndependentFloatingButton] 工作流数据已复制到剪贴板');
        } catch (error) {
            console.error('[IndependentFloatingButton] 复制失败:', error);
        }
    }
    
    editButtonStyle(buttonId) {
        const button = this.buttons.get(buttonId);
        if (!button) return;
        
        const styles = [
            { name: '默认蓝紫', gradient: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' },
            { name: '橙红渐变', gradient: 'linear-gradient(135deg, #ff9a9e 0%, #fecfef 100%)' },
            { name: '绿色清新', gradient: 'linear-gradient(135deg, #a8edea 0%, #fed6e3 100%)' },
            { name: '紫色梦幻', gradient: 'linear-gradient(135deg, #d299c2 0%, #fef9d7 100%)' },
            { name: '蓝色海洋', gradient: 'linear-gradient(135deg, #89f7fe 0%, #66a6ff 100%)' }
        ];
        
        const styleNames = styles.map(s => s.name).join('\n');
        const choice = prompt(`选择按钮样式 (输入数字 1-${styles.length}):\n${styleNames}`);
        
        const index = parseInt(choice) - 1;
        if (index >= 0 && index < styles.length) {
            button.style.background = styles[index].gradient;
            console.log(`[IndependentFloatingButton] 样式已更改为 "${styles[index].name}"`);
        }
    }
    
    /**
     * 销毁管理器
     */
    destroy() {
        if (this.recoveryInterval) {
            clearInterval(this.recoveryInterval);
        }
        
        // 移除所有按钮
        for (const buttonId of this.buttons.keys()) {
            this.removeButton(buttonId);
        }
        
        this.saveStateToStorage();
        
        console.log('[IndependentFloatingButton] 管理器已销毁');
    }
}

// 创建全局实例
if (!window.IndependentFloatingButtonManager) {
    window.IndependentFloatingButtonManager = new IndependentFloatingButtonManager();
    console.log('[IndependentFloatingButton] 独立悬浮按钮管理器已初始化');
}

// 导出管理器
window.IndependentFloatingButtonManager = window.IndependentFloatingButtonManager;