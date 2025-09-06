/**
 * 悬浮按钮适配器
 * 连接独立悬浮按钮管理器与现有工作流系统
 * 提供向后兼容性和平滑过渡
 */

class FloatingButtonAdapter {
    constructor() {
        this.independentManager = null;
        this.isInitialized = false;
        this.messageHandlers = new Map();
        
        this.init();
    }
    
    /**
     * 初始化适配器
     */
    init() {
        if (this.isInitialized) return;
        
        // 等待独立管理器初始化
        this.waitForIndependentManager().then(() => {
            this.setupMessageHandlers();
            this.setupLegacyCompatibility();
            this.isInitialized = true;
            console.log('[FloatingButtonAdapter] 适配器初始化完成');
        });
    }
    
    /**
     * 等待独立管理器初始化
     */
    async waitForIndependentManager() {
        return new Promise((resolve) => {
            const checkManager = () => {
                if (window.IndependentFloatingButtonManager) {
                    this.independentManager = window.IndependentFloatingButtonManager;
                    resolve();
                } else {
                    setTimeout(checkManager, 100);
                }
            };
            checkManager();
        });
    }
    
    /**
     * 设置消息处理器
     */
    setupMessageHandlers() {
        // 监听来自工作流系统的消息
        window.addEventListener('message', (event) => {
            if (event.source !== window) return;
            
            const { type, source, data } = event.data;
            
            if (source === 'workflow-system') {
                this.handleWorkflowMessage(type, data);
            } else if (source === 'independent-floating-button') {
                this.handleFloatingButtonMessage(type, data);
            }
        });
        
        console.log('[FloatingButtonAdapter] 消息处理器已设置');
    }
    
    /**
     * 处理工作流系统消息
     */
    handleWorkflowMessage(type, data) {
        switch (type) {
            case 'CREATE_FLOATING_BUTTON':
                this.createFloatingButton(data.workflowData, data.position);
                break;
                
            case 'REMOVE_FLOATING_BUTTON':
                this.removeFloatingButton(data.buttonId);
                break;
                
            case 'UPDATE_BUTTON_STATE':
                this.updateButtonState(data.buttonId, data.state);
                break;
                
            case 'WORKFLOW_EXECUTION_START':
                this.onWorkflowExecutionStart(data.workflowId);
                break;
                
            case 'WORKFLOW_EXECUTION_END':
                this.onWorkflowExecutionEnd(data.workflowId, data.result);
                break;
                
            default:
                console.log(`[FloatingButtonAdapter] 未处理的工作流消息: ${type}`);
        }
    }
    
    /**
     * 处理悬浮按钮消息
     */
    handleFloatingButtonMessage(type, data) {
        switch (type) {
            case 'EXECUTE_WORKFLOW':
                this.executeWorkflow(data.workflowData);
                break;
                
            default:
                console.log(`[FloatingButtonAdapter] 未处理的悬浮按钮消息: ${type}`);
        }
    }
    
    /**
     * 创建悬浮按钮
     */
    createFloatingButton(workflowData, position = null) {
        if (!this.independentManager) {
            console.error('[FloatingButtonAdapter] 独立管理器未初始化');
            return null;
        }
        
        const buttonId = this.independentManager.createButton(workflowData, position);
        
        // 通知工作流系统按钮已创建
        this.sendMessageToWorkflowSystem('FLOATING_BUTTON_CREATED', {
            buttonId,
            workflowData
        });
        
        return buttonId;
    }
    
    /**
     * 移除悬浮按钮
     */
    removeFloatingButton(buttonId) {
        if (!this.independentManager) return;
        
        this.independentManager.removeButton(buttonId);
        
        // 通知工作流系统按钮已移除
        this.sendMessageToWorkflowSystem('FLOATING_BUTTON_REMOVED', {
            buttonId
        });
    }
    
    /**
     * 更新按钮状态
     */
    updateButtonState(buttonId, state) {
        if (!this.independentManager) return;
        
        this.independentManager.updateButtonState(buttonId, state);
    }
    
    /**
     * 执行工作流
     */
    executeWorkflow(workflowData) {
        // 发送消息给content script执行工作流
        this.sendMessageToWorkflowSystem('EXECUTE_WORKFLOW_REQUEST', {
            workflowData,
            source: 'floating-button'
        });
    }
    
    /**
     * 工作流执行开始
     */
    onWorkflowExecutionStart(workflowId) {
        // 查找对应的按钮并更新状态
        if (!this.independentManager) return;
        
        for (const [buttonId, buttonState] of this.independentManager.buttonStates.entries()) {
            if (buttonState.workflowData.id === workflowId) {
                this.independentManager.updateButtonRunningState(buttonId, true);
                break;
            }
        }
    }
    
    /**
     * 工作流执行结束
     */
    onWorkflowExecutionEnd(workflowId, result) {
        // 查找对应的按钮并更新状态
        if (!this.independentManager) return;
        
        for (const [buttonId, buttonState] of this.independentManager.buttonStates.entries()) {
            if (buttonState.workflowData.id === workflowId) {
                this.independentManager.updateButtonRunningState(buttonId, false);
                
                // 显示执行结果通知
                this.showExecutionResult(buttonId, result);
                break;
            }
        }
    }
    
    /**
     * 显示执行结果
     */
    showExecutionResult(buttonId, result) {
        const buttonState = this.independentManager.buttonStates.get(buttonId);
        if (!buttonState) return;
        
        const message = result.success ? 
            `工作流 "${buttonState.workflowData.name}" 执行成功` :
            `工作流 "${buttonState.workflowData.name}" 执行失败: ${result.error}`;
            
        this.showNotification(message, result.success ? 'success' : 'error');
    }
    
    /**
     * 显示通知
     */
    showNotification(message, type = 'info') {
        const notification = document.createElement('div');
        notification.className = 'floating-adapter-notification';
        
        const bgColor = type === 'success' ? '#4CAF50' : type === 'error' ? '#f44336' : '#2196F3';
        
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: ${bgColor};
            color: white;
            padding: 12px 20px;
            border-radius: 8px;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
            z-index: 10002;
            font-size: 14px;
            opacity: 0;
            transform: translateX(100%);
            transition: all 0.3s ease;
            max-width: 300px;
            word-wrap: break-word;
        `;
        
        notification.textContent = message;
        document.body.appendChild(notification);
        
        // 显示动画
        setTimeout(() => {
            notification.style.opacity = '1';
            notification.style.transform = 'translateX(0)';
        }, 10);
        
        // 自动隐藏
        setTimeout(() => {
            notification.style.opacity = '0';
            notification.style.transform = 'translateX(100%)';
            setTimeout(() => {
                if (notification.parentNode) {
                    notification.parentNode.removeChild(notification);
                }
            }, 300);
        }, 3000);
    }
    
    /**
     * 发送消息给工作流系统
     */
    sendMessageToWorkflowSystem(type, data) {
        window.postMessage({
            type,
            source: 'floating-button-adapter',
            data
        }, '*');
    }
    
    /**
     * 设置向后兼容性
     */
    setupLegacyCompatibility() {
        // 为了兼容现有代码，提供旧的API接口
        if (!window.FloatingButtonManager) {
            window.FloatingButtonManager = {
                buttons: new Map(),
                lockedButtons: new Set(),
                
                // 兼容方法
                createFloatingButton: (workflowData, position) => {
                    return this.createFloatingButton(workflowData, position);
                },
                
                removeButton: (buttonId) => {
                    this.removeFloatingButton(buttonId);
                },
                
                toggleLock: (buttonId) => {
                    if (this.independentManager) {
                        this.independentManager.toggleButtonLock(buttonId);
                    }
                },
                
                // 获取按钮列表（兼容性）
                getButtons: () => {
                    if (this.independentManager) {
                        return this.independentManager.buttons;
                    }
                    return new Map();
                },
                
                // 获取锁定按钮列表（兼容性）
                getLockedButtons: () => {
                    if (this.independentManager) {
                        return this.independentManager.lockedButtons;
                    }
                    return new Set();
                }
            };
        }
        
        console.log('[FloatingButtonAdapter] 向后兼容性已设置');
    }
    
    /**
     * 获取所有按钮状态
     */
    getAllButtonStates() {
        if (!this.independentManager) return [];
        
        return Array.from(this.independentManager.buttonStates.entries()).map(([buttonId, state]) => ({
            buttonId,
            ...state
        }));
    }
    
    /**
     * 批量创建按钮
     */
    createMultipleButtons(buttonsData) {
        const createdButtons = [];
        
        for (const buttonData of buttonsData) {
            const buttonId = this.createFloatingButton(buttonData.workflowData, buttonData.position);
            if (buttonId) {
                createdButtons.push(buttonId);
            }
        }
        
        return createdButtons;
    }
    
    /**
     * 清除所有按钮
     */
    clearAllButtons() {
        if (!this.independentManager) return;
        
        const buttonIds = Array.from(this.independentManager.buttons.keys());
        for (const buttonId of buttonIds) {
            this.removeFloatingButton(buttonId);
        }
    }
    
    /**
     * 导出按钮配置
     */
    exportButtonsConfig() {
        if (!this.independentManager) return null;
        
        const config = {
            buttons: this.getAllButtonStates(),
            timestamp: Date.now(),
            version: '1.0'
        };
        
        return JSON.stringify(config, null, 2);
    }
    
    /**
     * 导入按钮配置
     */
    importButtonsConfig(configStr) {
        try {
            const config = JSON.parse(configStr);
            
            // 清除现有按钮
            this.clearAllButtons();
            
            // 创建新按钮
            const buttonsData = config.buttons.map(buttonState => ({
                workflowData: buttonState.workflowData,
                position: buttonState.position
            }));
            
            return this.createMultipleButtons(buttonsData);
        } catch (error) {
            console.error('[FloatingButtonAdapter] 导入配置失败:', error);
            return [];
        }
    }
    
    /**
     * 获取适配器状态
     */
    getAdapterStatus() {
        return {
            isInitialized: this.isInitialized,
            independentManagerReady: !!this.independentManager,
            buttonCount: this.independentManager ? this.independentManager.buttons.size : 0,
            lockedButtonCount: this.independentManager ? this.independentManager.lockedButtons.size : 0
        };
    }
}

// 创建全局适配器实例
if (!window.FloatingButtonAdapter) {
    window.FloatingButtonAdapter = new FloatingButtonAdapter();
    console.log('[FloatingButtonAdapter] 悬浮按钮适配器已初始化');
}

// 导出适配器
window.FloatingButtonAdapter = window.FloatingButtonAdapter;