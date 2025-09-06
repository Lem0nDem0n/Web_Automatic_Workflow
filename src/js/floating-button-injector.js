// 悬浮按钮注入器 - 简化版本
// 专门处理工作流悬浮按钮功能，与content.js工作流执行引擎完全解耦

// 防止重复注入
if (window.__webCleanerFloatingButtonInjected) {
    console.log('[FloatingButton] floating-button-injector.js 已注入，跳过重复加载。');
} else {
    window.__webCleanerFloatingButtonInjected = true;

// 独立管理器集成
let useIndependentManager = false;

// 检查并初始化独立管理器
function initializeIndependentManager() {
    if (window.IndependentFloatingButtonManager && window.FloatingButtonAdapter) {
        useIndependentManager = true;
        console.log('[FloatingButton] 使用新的独立管理器架构');
        return true;
    }
    return false;
}

// 延迟检查独立管理器
setTimeout(() => {
    if (!initializeIndependentManager()) {
        console.log('[FloatingButton] 独立管理器未就绪，使用传统架构');
    }
}, 100);

// 简化的打印保护机制
window.FloatingButtonPrintProtection = {
    savedButtonsState: null,
    
    // 保存按钮状态
    saveButtonsState() {
        console.log('[FloatingButton] saveButtonsState被调用');
        const buttons = document.querySelectorAll('.workflow-floating-button');
        console.log('[FloatingButton] 找到的悬浮按钮数量:', buttons.length);
        
        const buttonsData = [];
        
        buttons.forEach((button, index) => {
            console.log(`[FloatingButton] 处理第${index + 1}个按钮:`, button);
            const workflowId = button.getAttribute('data-workflow-id');
            const workflowDataStr = button.getAttribute('data-workflow-data');
            const relativeX = button.getAttribute('data-relative-x');
            const relativeY = button.getAttribute('data-relative-y');
            
            console.log(`[FloatingButton] 按钮属性 - workflowId: ${workflowId}, workflowDataStr存在: ${!!workflowDataStr}`);
            
            if (workflowId && workflowDataStr) {
                try {
                    const workflowData = JSON.parse(workflowDataStr);
                    const buttonData = {
                        workflowId,
                        workflowData,
                        relativeX: parseFloat(relativeX) || 0,
                        relativeY: parseFloat(relativeY) || 0,
                        isLocked: window.FloatingButtonManager.lockedButtons.has(workflowId)
                    };
                    buttonsData.push(buttonData);
                    button.setAttribute('data-print-protected', 'true');
                    console.log(`[FloatingButton] 成功保存按钮数据:`, buttonData.workflowData?.name);
                } catch (e) {
                    console.warn('[FloatingButton] 解析按钮数据失败:', e);
                }
            } else {
                console.warn(`[FloatingButton] 按钮缺少必要属性 - workflowId: ${workflowId}, workflowDataStr: ${!!workflowDataStr}`);
            }
        });
        
        this.savedButtonsState = { buttons: buttonsData, timestamp: Date.now() };
        console.log('[FloatingButton] 保存完成，总共保存了', buttonsData.length, '个悬浮按钮状态');
        console.log('[FloatingButton] savedButtonsState设置为:', this.savedButtonsState);
    },
    
    // 恢复按钮状态
    restoreButtonsState() {
        console.log('[FloatingButton] restoreButtonsState被调用');
        console.log('[FloatingButton] savedButtonsState存在:', !!this.savedButtonsState);
        
        if (!this.savedButtonsState) {
            console.warn('[FloatingButton] 没有保存的按钮状态，跳过恢复');
            return;
        }
        
        const { buttons } = this.savedButtonsState;
        console.log('[FloatingButton] 需要恢复的按钮数量:', buttons ? buttons.length : 0);
        
        // 清除现有按钮
        const existingButtons = document.querySelectorAll('.workflow-floating-button');
        console.log('[FloatingButton] 清除现有按钮数量:', existingButtons.length);
        window.FloatingButtonManager.buttons.clear();
        window.FloatingButtonManager.lockedButtons.clear();
        existingButtons.forEach(btn => btn.remove());
        
        // 恢复按钮
        if (buttons && buttons.length > 0) {
            buttons.forEach((buttonData, index) => {
                try {
                    console.log(`[FloatingButton] 恢复第${index + 1}个按钮:`, buttonData.workflowData?.name);
                    
                    const viewportWidth = window.innerWidth;
                    const viewportHeight = window.innerHeight;
                    const x = buttonData.relativeX * viewportWidth / 100;
                    const y = buttonData.relativeY * viewportHeight / 100;
                    
                    console.log(`[FloatingButton] 按钮位置: x=${x}, y=${y}`);
                    
                    const buttonId = window.FloatingButtonManager.createFloatingButton(
                        buttonData.workflowData, x, y
                    );
                    
                    console.log(`[FloatingButton] createFloatingButton返回值:`, buttonId);
                    
                    if (buttonId && buttonData.isLocked) {
                        console.log(`[FloatingButton] 恢复按钮锁定状态:`, buttonData.workflowId);
                        window.FloatingButtonManager.lockedButtons.add(buttonData.workflowId);
                        const button = window.FloatingButtonManager.buttons.get(buttonData.workflowId);
                        if (button) {
                            button.classList.add('locked');
                            const lockBtn = button.querySelector('.lock-btn');
                            if (lockBtn) {
                                lockBtn.classList.add('locked');
                            }
                        }
                    }
                } catch (e) {
                    console.error(`[FloatingButton] 恢复第${index + 1}个按钮失败:`, e);
                }
            });
        }
        
        // 验证恢复结果
        setTimeout(() => {
            const restoredButtons = document.querySelectorAll('.workflow-floating-button');
            console.log('[FloatingButton] 实际恢复的按钮数量:', restoredButtons.length);
            console.log('[FloatingButton] FloatingButtonManager.buttons大小:', window.FloatingButtonManager.buttons.size);
        }, 10);
        
        this.savedButtonsState = null;
        console.log('[FloatingButton] 按钮状态恢复完成');
    },
    
    // 激活打印保护
    activateProtection() {
        window.addEventListener('beforeprint', () => {
            // 检查是否需要跳过这次保存（避免重复保存）
            if (this._skipNextSave) {
                console.log('[FloatingButton] 跳过beforeprint事件的保存（已在print节点中保存）');
                this._skipNextSave = false;
                return;
            }
            console.log('[FloatingButton] beforeprint事件触发，保存按钮状态');
            this.saveButtonsState();
        });
        
        window.addEventListener('afterprint', () => {
            console.log('[FloatingButton] afterprint事件触发，准备恢复按钮状态');
            setTimeout(() => this.restoreButtonsState(), 100);
        });
        
        // 监听Ctrl+P
        document.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'p') {
                console.log('[FloatingButton] 检测到Ctrl+P，保存按钮状态');
                this.saveButtonsState();
            }
        });
        
        console.log('[FloatingButton] 打印保护已激活');
    }
};

// 激活打印保护
window.FloatingButtonPrintProtection.activateProtection();

// 拖拽视觉效果清理
function resetDragVisuals() {
    document.body.classList.remove('drag-hover', 'ready');
    const hintElement = document.querySelector('.drag-hover-hint');
    if (hintElement && hintElement.parentNode) {
        hintElement.parentNode.removeChild(hintElement);
    }
}

// 悬浮按钮管理器
window.FloatingButtonManager = {
    buttons: new Map(),
    isDragging: false,
    dragOffset: { x: 0, y: 0 },
    currentDragButton: null,
    lockedButtons: new Set(),
    
    // 锁定/解锁按钮
    toggleButtonLock(workflowId) {
        if (useIndependentManager && window.IndependentFloatingButtonManager) {
            window.IndependentFloatingButtonManager.toggleButtonLock(workflowId);
            return;
        }
        
        const button = this.buttons.get(workflowId);
        if (!button) return;
        
        const lockButton = button.querySelector('.lock-btn');
        const workflowName = button.querySelector('.workflow-name')?.textContent || '未知工作流';
        
        if (this.lockedButtons.has(workflowId)) {
            this.lockedButtons.delete(workflowId);
            button.classList.remove('locked');
            if (lockButton) {
                lockButton.classList.remove('locked');
            }
            this.showFloatingNotification(`按钮 "${workflowName}" 已解锁`, 'info');
        } else {
            this.lockedButtons.add(workflowId);
            button.classList.add('locked');
            if (lockButton) {
                lockButton.classList.add('locked');
            }
            this.showFloatingNotification(`按钮 "${workflowName}" 已锁定`, 'success');
        }
    },
    
    // 初始化拖拽监听器
    initializeDragAndDropListener() {
        // 拖拽进入
        window.addEventListener('dragenter', (e) => {
            e.preventDefault();
            const hasWorkflowToken = e.dataTransfer && e.dataTransfer.types.includes('text/workflow-token');
            if (!hasWorkflowToken) return;
            
            if (!document.body.classList.contains('drag-hover')) {
                document.body.classList.add('drag-hover');
                this.showDragHint();
            }
        });
        
        // 拖拽悬停
        window.addEventListener('dragover', (e) => {
            const hasWorkflowToken = e.dataTransfer && e.dataTransfer.types.includes('text/workflow-token');
            if (!hasWorkflowToken) return;
            
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
        });
        
        // 拖拽离开
        window.addEventListener('dragleave', (e) => {
            if (e.clientX === 0 && e.clientY === 0) {
                resetDragVisuals();
            }
        });
        
        // 拖拽放下
        window.addEventListener('drop', (e) => {
            e.preventDefault();
            resetDragVisuals();
            
            const hasWorkflowToken = e.dataTransfer && e.dataTransfer.types.includes('text/workflow-token');
            if (!hasWorkflowToken) return;
            
            const token = e.dataTransfer.getData('text/workflow-token');
            if (!token) return;
            
            this.handleWorkflowDrop(token, e.clientX, e.clientY);
        });
        
        this.addDragStyles();
    },
    
    // 显示拖拽提示
    showDragHint() {
        const hintElement = document.createElement('div');
        hintElement.className = 'drag-hover-hint';
        hintElement.innerHTML = `
            <div style="display: flex; align-items: center; justify-content: center; gap: 8px;">
                <span>📋</span>
                <span>释放鼠标创建悬浮按钮</span>
            </div>
        `;
        hintElement.style.cssText = `
            position: fixed;
            bottom: 0;
            left: 0;
            right: 0;
            background: linear-gradient(90deg, rgba(66, 133, 244, 0.9), rgba(52, 168, 83, 0.9));
            color: white;
            padding: 8px 16px;
            font-size: 14px;
            font-weight: 500;
            z-index: 10000;
            text-align: center;
            animation: slideInUp 0.3s ease-out;
        `;
        document.body.appendChild(hintElement);
    },
    
    // 处理工作流拖拽放下
    handleWorkflowDrop(token, x, y) {
        // 优先从固定键获取最新的拖拽token（绕过dataTransfer限制的设计）
        if (typeof chrome !== 'undefined' && chrome.storage) {
            chrome.storage.local.get(['latest_drag_token', 'latest_drag_timestamp']).then((result) => {
                const latestToken = result.latest_drag_token;
                const latestTimestamp = result.latest_drag_timestamp;
                
                console.log('[FloatingButton] 从固定键获取最新token:', latestToken);
                
                if (latestToken) {
                    // 使用最新的token获取工作流数据
                    chrome.storage.local.get([latestToken]).then((tokenResult) => {
                        if (tokenResult[latestToken]) {
                            try {
                                const stored = tokenResult[latestToken];
                                const storageObj = JSON.parse(stored);
                                const workflowDataStr = storageObj.data || stored;
                                const workflowData = JSON.parse(workflowDataStr);
                                
                                if (workflowData && workflowData.id && workflowData.name) {
                                    this.createFloatingButton(workflowData, x, y);
                                    this.showDropSuccessNotification(workflowData.name);
                                    console.log('[FloatingButton] 使用最新token成功创建按钮:', workflowData.name);
                                }
                            } catch (e) {
                                console.error('[FloatingButton] 解析工作流数据失败:', e);
                                // 回退到传统方式
                                this.fallbackToTraditionalMethod(token, x, y);
                            }
                        } else {
                            console.warn('[FloatingButton] 最新token对应的数据不存在，回退到传统方式');
                            this.fallbackToTraditionalMethod(token, x, y);
                        }
                    }).catch(err => {
                        console.warn('[FloatingButton] 获取最新token数据失败，回退到传统方式:', err);
                        this.fallbackToTraditionalMethod(token, x, y);
                    });
                } else {
                    console.warn('[FloatingButton] 没有找到最新的拖拽token，回退到传统方式');
                    this.fallbackToTraditionalMethod(token, x, y);
                }
            }).catch(err => {
                console.warn('[FloatingButton] 获取固定键失败，回退到传统方式:', err);
                this.fallbackToTraditionalMethod(token, x, y);
            });
        } else {
            // 非Chrome扩展环境，直接尝试备用存储
            this.tryGetDataFromBackupStorage(token, x, y);
        }
    },
    
    // 回退到传统的token获取方式
    fallbackToTraditionalMethod(token, x, y) {
        if (typeof chrome !== 'undefined' && chrome.storage) {
            chrome.storage.local.get([token]).then((result) => {
                if (result[token]) {
                    try {
                        const stored = result[token];
                        const storageObj = JSON.parse(stored);
                        const workflowDataStr = storageObj.data || stored;
                        const workflowData = JSON.parse(workflowDataStr);
                        
                        if (workflowData && workflowData.id && workflowData.name) {
                            this.createFloatingButton(workflowData, x, y);
                            this.showDropSuccessNotification(workflowData.name);
                        }
                    } catch (e) {
                        console.error('[FloatingButton] 传统方式解析工作流数据失败:', e);
                    }
                } else {
                    // 如果chrome.storage中没有找到，尝试从备用存储获取
                    this.tryGetDataFromBackupStorage(token, x, y);
                }
            }).catch(err => {
                console.warn('[FloatingButton] 传统方式chrome.storage读取失败，尝试备用方案:', err);
                this.tryGetDataFromBackupStorage(token, x, y);
            });
        } else {
            this.tryGetDataFromBackupStorage(token, x, y);
        }
    },
    
    // 从备用存储获取数据
    tryGetDataFromBackupStorage(token, x, y) {
        try {
            // 尝试从sessionStorage获取
            const sessionToken = sessionStorage.getItem('wf_last_token');
            const sessionData = sessionStorage.getItem('wf_last_data');
            
            if (sessionToken === token && sessionData) {
                const workflowData = JSON.parse(sessionData);
                if (workflowData && workflowData.id && workflowData.name) {
                    this.createFloatingButton(workflowData, x, y);
                    this.showDropSuccessNotification(workflowData.name);
                    return;
                }
            }
            
            // 尝试从localStorage获取
            const localToken = localStorage.getItem('wf_last_token');
            if (localToken === token) {
                // 从localStorage获取完整的工作流数据需要通过消息请求
                this.requestDataFromContentScript(token, x, y);
                return;
            }
            
            console.warn('[FloatingButton] 无法找到token对应的工作流数据:', token);
        } catch (e) {
            console.error('[FloatingButton] 备用存储读取失败:', e);
        }
    },
    
    // 从content script请求数据（仅作为最后备用方案）
    requestDataFromContentScript(token, x, y) {
        const responseHandler = (evt) => {
            if (evt.data && evt.data.type === 'WF_TOKEN_RESPONSE' && evt.data.token === token) {
                try {
                    const stored = evt.data.data;
                    const storageObj = JSON.parse(stored);
                    const workflowDataStr = storageObj.data || stored;
                    const workflowData = JSON.parse(workflowDataStr);
                    
                    if (workflowData && workflowData.id && workflowData.name) {
                        this.createFloatingButton(workflowData, x, y);
                        this.showDropSuccessNotification(workflowData.name);
                    }
                } catch (e) {
                    console.error('[FloatingButton] 解析工作流数据失败:', e);
                }
                window.removeEventListener('message', responseHandler);
            }
        };
        
        window.addEventListener('message', responseHandler);
        window.postMessage({ type: 'WF_TOKEN_REQUEST', token: token }, '*');
        
        // 设置超时，避免无限等待
        setTimeout(() => {
            window.removeEventListener('message', responseHandler);
        }, 5000);
    },
    
    // 创建悬浮按钮
    createFloatingButton(workflowData, x, y) {
        if (useIndependentManager && window.IndependentFloatingButtonManager) {
            return window.IndependentFloatingButtonManager.createFloatingButton(workflowData, x, y);
        }
        
        const workflowId = workflowData.id;
        
        // 如果按钮已存在，移除旧的
        if (this.buttons.has(workflowId)) {
            const existingButton = this.buttons.get(workflowId);
            if (existingButton && existingButton.parentNode) {
                existingButton.parentNode.removeChild(existingButton);
            }
        }
        
        // 创建按钮元素
        const button = document.createElement('div');
        button.className = 'workflow-floating-button';
        button.setAttribute('data-workflow-id', workflowId);
        button.setAttribute('data-workflow-data', JSON.stringify(workflowData));
        
        // 计算相对位置
        const relativeX = (x / window.innerWidth) * 100;
        const relativeY = (y / window.innerHeight) * 100;
        button.setAttribute('data-relative-x', relativeX.toString());
        button.setAttribute('data-relative-y', relativeY.toString());
        
        // 设置样式
        button.style.cssText = `
            position: fixed;
            left: ${x}px;
            top: ${y}px;
            width: 180px;
            height: 40px;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            border-radius: 12px;
            padding: 0;
            box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
            z-index: 10001;
            cursor: move;
            user-select: none;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            font-size: 12px;
            display: flex;
            align-items: center;
            transition: transform 0.2s ease, box-shadow 0.2s ease;
            overflow: hidden;
            opacity: 1;
            transform: scale(1);
            visibility: visible;
        `;
        
        // 创建按钮内容 - 短横幅布局
        const nameSpan = document.createElement('div');
        nameSpan.className = 'workflow-name';
        nameSpan.textContent = workflowData.name;
        nameSpan.style.cssText = `
            flex: 1;
            padding: 0 10px;
            font-size: 12px;
            font-weight: 500;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            min-width: 0;
            max-width: 90px;
        `;
        
        const controls = document.createElement('div');
        controls.className = 'button-controls';
        controls.style.cssText = `
            display: flex;
            align-items: center;
            padding: 0 6px;
            gap: 6px;
        `;
        
        // 锁定按钮
        const lockBtn = document.createElement('button');
        lockBtn.className = 'lock-btn control-btn';
        lockBtn.innerHTML = '🔓';
        lockBtn.title = '锁定位置';
        lockBtn.style.cssText = `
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
        `;
        lockBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.toggleButtonLock(workflowId);
        });
        
        // 执行按钮
        const runBtn = document.createElement('button');
        runBtn.className = 'run-btn control-btn';
        runBtn.innerHTML = '▶';
        runBtn.title = '执行工作流';
        runBtn.style.cssText = `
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
        `;
        runBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.executeWorkflow(workflowData);
        });
        
        // 菜单按钮
        const menuBtn = document.createElement('button');
        menuBtn.className = 'menu-btn control-btn';
        menuBtn.innerHTML = '⋯';
        menuBtn.title = '更多选项';
        menuBtn.style.cssText = `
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
            font-weight: bold;
            letter-spacing: -1px;
            transition: all 0.2s ease;
        `;
        menuBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.showFloatingButtonMenu(button, workflowId, e);
        });
        
        controls.appendChild(runBtn);
        controls.appendChild(lockBtn);
        controls.appendChild(menuBtn);
        
        button.appendChild(nameSpan);
        button.appendChild(controls);
        
        // 添加拖拽事件
        this.addDragEvents(button);
        
        // 添加到页面
        document.body.appendChild(button);
        this.buttons.set(workflowId, button);
        
        // 简单的强制重绘，确保按钮立即可见
        requestAnimationFrame(() => {
            button.style.opacity = '1';
            button.style.visibility = 'visible';
        });
        
        console.log('[FloatingButton] 创建悬浮按钮:', workflowData.name);
        return workflowId;
    },
    
    // 添加拖拽事件
    addDragEvents(button) {
        button.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;
            if (e.target.closest('.button-controls')) return;
            
            const workflowId = button.getAttribute('data-workflow-id');
            if (this.lockedButtons.has(workflowId)) return;
            
            e.preventDefault();
            
            const rect = button.getBoundingClientRect();
            this.isDragging = true;
            this.currentDragButton = button;
            this.dragOffset = {
                x: e.clientX - rect.left,
                y: e.clientY - rect.top
            };
            
            button.classList.add('dragging');
            this.initializeGlobalDragEvents();
        });
    },
    
    // 初始化全局拖拽事件
    initializeGlobalDragEvents() {
        if (window.__globalDragEventsInitialized) return;
        window.__globalDragEventsInitialized = true;
        
        const mouseMoveHandler = (e) => {
            if (!this.isDragging || !this.currentDragButton) return;
            
            const newX = e.clientX - this.dragOffset.x;
            const newY = e.clientY - this.dragOffset.y;
            
            this.currentDragButton.style.left = newX + 'px';
            this.currentDragButton.style.top = newY + 'px';
            
            // 更新相对位置
            const relativeX = (newX / window.innerWidth) * 100;
            const relativeY = (newY / window.innerHeight) * 100;
            this.currentDragButton.setAttribute('data-relative-x', relativeX.toString());
            this.currentDragButton.setAttribute('data-relative-y', relativeY.toString());
        };
        
        const mouseUpHandler = () => {
            if (this.isDragging && this.currentDragButton) {
                this.currentDragButton.classList.remove('dragging');
                this.isDragging = false;
                this.currentDragButton = null;
            }
        };
        
        document.addEventListener('mousemove', mouseMoveHandler);
        document.addEventListener('mouseup', mouseUpHandler);
    },
    
    // 执行工作流
    executeWorkflow(workflowData) {
        try {
            // 构造content.js期望的消息格式
            const messageData = {
                workflowId: workflowData.id,
                nodes: workflowData.nodes
            };
            
            // 直接使用window.postMessage发送消息，因为content.js监听的是window.postMessage
            window.postMessage({
                action: 'EXECUTE_WORKFLOW',
                data: messageData,
                pageUrl: window.location.href
            }, '*');
            console.log('[FloatingButton] 通过window.postMessage发送EXECUTE_WORKFLOW消息:', messageData);
            this.showFloatingNotification(`正在执行工作流: ${workflowData.name}`, 'info');
        } catch (e) {
            console.error('[FloatingButton] 执行工作流失败:', e);
            this.showFloatingNotification('执行工作流失败', 'error');
        }
    },
    
    // 移除悬浮按钮
    removeFloatingButton(workflowId) {
        const button = this.buttons.get(workflowId);
        if (button && button.parentNode) {
            button.parentNode.removeChild(button);
            this.buttons.delete(workflowId);
            this.lockedButtons.delete(workflowId);
            console.log('[FloatingButton] 移除悬浮按钮:', workflowId);
        }
    },
    
    // 显示悬浮按钮菜单
    showFloatingButtonMenu(button, workflowId, event) {
        // 移除已存在的菜单
        const existingMenu = document.querySelector('.floating-button-menu');
        if (existingMenu) {
            existingMenu.remove();
            return;
        }
        
        // 创建菜单容器
        const menu = document.createElement('div');
        menu.className = 'floating-button-menu';
        menu.style.cssText = `
            position: fixed;
            background: rgba(0, 0, 0, 0.9);
            border-radius: 8px;
            padding: 8px 0;
            box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
            z-index: 10005;
            min-width: 120px;
            backdrop-filter: blur(10px);
            border: 1px solid rgba(255, 255, 255, 0.1);
        `;
        
        // 创建删除选项
        const deleteOption = document.createElement('div');
        deleteOption.className = 'menu-option';
        deleteOption.textContent = '删除按钮';
        deleteOption.style.cssText = `
            padding: 8px 16px;
            color: #ff4d4f;
            cursor: pointer;
            font-size: 12px;
            transition: background 0.2s ease;
        `;
        
        deleteOption.addEventListener('mouseenter', () => {
            deleteOption.style.background = 'rgba(255, 77, 79, 0.1)';
        });
        
        deleteOption.addEventListener('mouseleave', () => {
            deleteOption.style.background = 'transparent';
        });
        
        deleteOption.addEventListener('click', (e) => {
            e.stopPropagation();
            this.removeFloatingButton(workflowId);
            menu.remove();
        });
        
        menu.appendChild(deleteOption);
        
        // 计算菜单位置
        const buttonRect = button.getBoundingClientRect();
        const menuX = buttonRect.right + 5;
        const menuY = buttonRect.top;
        
        // 确保菜单不超出屏幕
        const finalX = Math.min(menuX, window.innerWidth - 130);
        const finalY = Math.min(menuY, window.innerHeight - 50);
        
        menu.style.left = finalX + 'px';
        menu.style.top = finalY + 'px';
        
        document.body.appendChild(menu);
        
        // 点击其他地方关闭菜单
        const closeMenu = (e) => {
            if (!menu.contains(e.target) && !button.contains(e.target)) {
                menu.remove();
                document.removeEventListener('click', closeMenu);
            }
        };
        
        setTimeout(() => {
            document.addEventListener('click', closeMenu);
        }, 100);
    },
    
    // 显示通知
    showFloatingNotification(message, type = 'info') {
        const notification = document.createElement('div');
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: ${type === 'error' ? '#f44336' : type === 'success' ? '#4caf50' : '#2196f3'};
            color: white;
            padding: 12px 16px;
            border-radius: 8px;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
            z-index: 10002;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            font-size: 14px;
            max-width: 300px;
            animation: slideInRight 0.3s ease-out;
        `;
        notification.textContent = message;
        
        document.body.appendChild(notification);
        
        setTimeout(() => {
            notification.style.animation = 'slideOutRight 0.3s ease-out';
            setTimeout(() => {
                if (notification.parentNode) {
                    notification.parentNode.removeChild(notification);
                }
            }, 300);
        }, 3000);
    },
    
    // 显示拖拽成功通知
    showDropSuccessNotification(workflowName) {
        this.showFloatingNotification(`悬浮按钮已创建: ${workflowName}`, 'success');
    },
    
    // 添加拖拽样式
    addDragStyles() {
        if (document.getElementById('floating-button-drag-styles')) return;
        
        const style = document.createElement('style');
        style.id = 'floating-button-drag-styles';
        style.textContent = `
            .workflow-floating-button:hover {
                transform: scale(1.05);
                box-shadow: 0 6px 25px rgba(0, 0, 0, 0.4);
            }
            
            .workflow-floating-button.dragging {
                transform: scale(1.1);
                box-shadow: 0 8px 30px rgba(0, 0, 0, 0.5);
                z-index: 10003;
            }
            
            .workflow-floating-button.locked {
                cursor: not-allowed;
                box-shadow: 0 0 0 2px #ff4d4f, 0 4px 20px rgba(0, 0, 0, 0.3);
            }
            
            .workflow-floating-button.locked:hover {
                transform: scale(1);
            }
            
            body.drag-hover {
                background: rgba(66, 133, 244, 0.1);
            }
            
            @keyframes slideInUp {
                from { opacity: 0; transform: translateY(100%); }
                to { opacity: 1; transform: translateY(0); }
            }
            
            @keyframes slideInRight {
                from { opacity: 0; transform: translateX(100%); }
                to { opacity: 1; transform: translateX(0); }
            }
            
            @keyframes slideOutRight {
                from { opacity: 1; transform: translateX(0); }
                to { opacity: 0; transform: translateX(100%); }
            }
        `;
        document.head.appendChild(style);
    }
};

// 初始化
window.FloatingButtonManager.initializeDragAndDropListener();

// 窗口大小变化时更新按钮位置
window.addEventListener('resize', () => {
    window.FloatingButtonManager.buttons.forEach((button) => {
        const relativeX = parseFloat(button.getAttribute('data-relative-x')) || 0;
        const relativeY = parseFloat(button.getAttribute('data-relative-y')) || 0;
        
        const newX = (relativeX / 100) * window.innerWidth;
        const newY = (relativeY / 100) * window.innerHeight;
        
        button.style.left = newX + 'px';
        button.style.top = newY + 'px';
    });
});

console.log('[FloatingButton] 悬浮按钮注入器已初始化 (简化版本)');

} // end of injection guard