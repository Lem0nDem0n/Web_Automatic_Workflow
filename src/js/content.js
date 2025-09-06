// content.js - Robust Automation Engine

// 注入保护：防止同一页面内重复注入导致的重复声明错误
if (window.__webCleanerContentScriptInjected) {
    console.log('[Cleaner] content.js 已注入，跳过重复加载。');
} else {
    window.__webCleanerContentScriptInjected = true;

    // 顶层变量和常量
// 避免重复声明（脚本可能被注入多次），把共享状态挂载到 window
window.elementPicker = window.elementPicker || null;
window.WORKFLOW_STATE_KEY = window.WORKFLOW_STATE_KEY || 'webCleanerWorkflowState';

// chrome.storage.local 持久化相关（返回 Promise 以便 await 使用）
function saveWorkflowState(state) {
    return new Promise(resolve => {
        try {
            if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
                chrome.storage.local.set({ workflowState: state }, () => {
                    console.log('[Cleaner] workflowState 已保存到 chrome.storage.local', state);
                    resolve();
                });
            } else {
                console.log('[Cleaner] 非Chrome扩展环境，跳过chrome.storage保存');
                resolve();
            }
        } catch (e) {
            console.error('[Cleaner] saveWorkflowState error', e);
            resolve();
        }
    });
}

function loadWorkflowState() {
    return new Promise(resolve => {
        try {
            if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
                chrome.storage.local.get(['workflowState'], (result) => {
                    console.log('[Cleaner] workflowState 从 chrome.storage.local 恢复', result && result.workflowState);
                    resolve(result && result.workflowState);
                });
            } else {
                console.log('[Cleaner] 非Chrome扩展环境，跳过chrome.storage读取');
                resolve(null);
            }
        } catch (e) {
            console.error('[Cleaner] loadWorkflowState error', e);
            resolve(null);
        }
    });
}

function clearWorkflowState() {
    try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
            chrome.storage.local.remove(['workflowState'], () => {
                console.log('[Cleaner] workflowState 已清除');
            });
        } else {
            console.log('[Cleaner] 非Chrome扩展环境，跳过chrome.storage清除');
        }
    } catch (e) {
        console.error('[Cleaner] clearWorkflowState error', e);
    }
}

// 工作流调试器对象（挂载到 window 防止重复声明）
window.workflowDebugger = window.workflowDebugger || {
    isPaused: false,
    resumePromise: null,
    resolveResume: null,
    mode: 'run', // 'run' 或 'step'

    pause() {
        this.isPaused = true;
        this.resumePromise = new Promise(resolve => { this.resolveResume = resolve; });
        return this.resumePromise;
    },

    continueWorkflow() {
        if (this.isPaused && this.resolveResume) {
            this.isPaused = false;
            this.mode = 'run';
            this.resolveResume();
            this.resumePromise = null;
            this.resolveResume = null;
        }
    },

    stepWorkflow() {
        if (this.isPaused && this.resolveResume) {
            this.isPaused = false;
            this.mode = 'step';
            this.resolveResume();
            this.resumePromise = null;
            this.resolveResume = null;
        }
    },
};

// 主消息监听器（window 单例，避免重复声明/注册）
window.__webCleaner_messageListener = window.__webCleaner_messageListener || ((request, sender, sendResponse) => {
    const { action, data } = request || {};
    
    // 添加调试日志
    console.log('[Content] 收到消息:', { action, data, sender });

    if (action === 'startPicker') {
        if (window.elementPicker) {
            window.elementPicker.start().then(sendResponse).catch(err => console.error(err));
        } else {
            console.error('Element picker is not available yet.');
            sendResponse(null);
        }
        return true;
    }

    // 新增：处理PICK_ELEMENT消息
    if (action === 'PICK_ELEMENT') {
        console.log('[Content] 收到PICK_ELEMENT消息:', data);
        console.log('[Content] window.elementPicker状态:', window.elementPicker);
        
        if (window.elementPicker) {
            const { nodeType, fieldName, multiSelect = false } = data || {};
            
            // 根据节点类型决定是否使用多选模式
            const shouldUseMultiSelect = multiSelect || 
                nodeType === 'for_each_element' || 
                nodeType === 'for_each_advanced' ||
                nodeType === 'remove_element';
            
            console.log('[Content] 准备启动element-picker，多选模式:', shouldUseMultiSelect);
            
            window.elementPicker.start(shouldUseMultiSelect)
                .then(selector => {
                    console.log('[Content] element-picker返回结果:', selector);
                    if (selector) {
                        console.log('[Content] 准备发送ELEMENT_SELECTED消息');
                        // 发送选择结果回UI
                        chrome.runtime.sendMessage({
                            action: 'ELEMENT_SELECTED',
                            data: {
                                nodeType,
                                fieldName,
                                selector,
                                multiSelect: shouldUseMultiSelect,
                                workflowId: data.workflowId,
                                nodeId: data.nodeId
                            }
                        });
                        sendResponse({ status: 'success', selector });
                    } else {
                        console.log('[Content] 用户取消了选择');
                        sendResponse({ status: 'cancelled' });
                    }
                })
                .catch(err => {
                    console.error('[Content] Element picker error:', err);
                    sendResponse({ status: 'error', message: err.message });
                });
        } else {
            console.error('[Content] Element picker is not available yet.');
            sendResponse({ status: 'error', message: 'Element picker not available' });
        }
        return true;
    }

    if (action === 'startWorkflow') {
        // 正确提取工作流节点数据
        const { workflowId, workflow } = request;
        const nodes = workflow && workflow.nodes ? workflow.nodes : (data && data.nodes ? data.nodes : data);
        
        if (!nodes || !Array.isArray(nodes) || nodes.length === 0) {
            console.error('[Cleaner] startWorkflow: 无效的工作流节点数据', { workflowId, workflow, data });
            sendResponse({ status: 'error', message: '无效的工作流节点数据' });
            return true;
        }
        
        const state = { 
            workflowId: workflowId,
            nodes: nodes, 
            currentIndex: -1, 
            context: { variables: {} } 
        };
        
        console.log('[Cleaner] messageListener - startWorkflow: 准备写入 sessionStorage, state:', state);
        sessionStorage.setItem(window.WORKFLOW_STATE_KEY, JSON.stringify(state));
        saveWorkflowState(state);
        console.log('[Cleaner] messageListener - startWorkflow: 写入 sessionStorage 完成, 读取验证:', sessionStorage.getItem(window.WORKFLOW_STATE_KEY));
        
        // 重置调试器状态
        window.workflowDebugger.isPaused = false;
        window.workflowDebugger.mode = 'run';
        
        // 启动工作流执行
        setTimeout(() => { resumeWorkflow(); }, 100);
        sendResponse({ status: 'started' });
        return true;
    }

    // 处理悬浮按钮发送的EXECUTE_WORKFLOW消息
    if (action === 'EXECUTE_WORKFLOW') {
        console.log('[Content] 收到悬浮按钮EXECUTE_WORKFLOW消息:', data);
        
        // 从悬浮按钮数据中提取工作流信息
        const { workflowId, nodes } = data || {};
        
        if (!nodes || !Array.isArray(nodes) || nodes.length === 0) {
            console.error('[Cleaner] EXECUTE_WORKFLOW: 无效的工作流节点数据', data);
            sendResponse({ status: 'error', message: '无效的工作流节点数据' });
            return true;
        }
        
        const state = { 
            workflowId: workflowId || 'floating-button-workflow',
            nodes: nodes, 
            currentIndex: -1, 
            context: { variables: {} } 
        };
        
        console.log('[Cleaner] messageListener - EXECUTE_WORKFLOW: 准备写入 sessionStorage, state:', state);
        sessionStorage.setItem(window.WORKFLOW_STATE_KEY, JSON.stringify(state));
        saveWorkflowState(state);
        
        // 重置调试器状态
        window.workflowDebugger.isPaused = false;
        window.workflowDebugger.mode = 'run';
        
        // 启动工作流执行
        setTimeout(() => { resumeWorkflow(); }, 100);
        sendResponse({ status: 'started' });
        return true;
    }

    if (action === 'executeNode') {
        executeNode(data, { variables: {} })
            .then(() => sendResponse({ status: 'completed' }))
            .catch(err => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (action === 'debugControl') {
        if (data.action === 'continue') window.workflowDebugger.continueWorkflow();
        else if (data.action === 'step') window.workflowDebugger.stepWorkflow();
        sendResponse({ status: 'received' });
        return true;
    }
    
    if (action === 'pauseWorkflow') {
        console.log('[Cleaner] 收到暂停工作流消息');
        if (!window.workflowDebugger.isPaused) {
            window.workflowDebugger.isPaused = true;
            console.log('[Cleaner] 工作流已暂停');
        }
        sendResponse({ status: 'paused' });
        return true;
    }
    
    if (action === 'resumeWorkflow') {
        console.log('[Cleaner] 收到恢复工作流消息');
        if (window.workflowDebugger.isPaused) {
            window.workflowDebugger.continueWorkflow();
            console.log('[Cleaner] 工作流已恢复');
        } else {
            // 如果没有暂停，尝试重新启动工作流
            console.log('[Cleaner] 工作流未暂停，尝试重新启动');
            setTimeout(() => { resumeWorkflow(); }, 100);
        }
        sendResponse({ status: 'resumed' });
        return true;
    }

    if (action === 'tryResumeWorkflow') {
        // background 在 tab 加载完成时触发此消息，尝试恢复 workflow
        try {
            console.log('[Cleaner] 收到 tryResumeWorkflow，尝试恢复');
            setTimeout(() => { if (typeof resumeWorkflow === 'function') resumeWorkflow(); }, 50);
        } catch (e) { console.warn('[Cleaner] tryResumeWorkflow 处理失败', e); }
        sendResponse({ status: 'attempted' });
        return true;
    }
    
    // 处理自动注入悬浮按钮
    if (action === 'INJECT_FLOATING_BUTTON') {
        console.log('[Content] 收到自动注入悬浮按钮消息:', data);
        
        try {
            const { workflowId, workflow, isAuto } = data;
            
            // 确保悬浮按钮管理器已加载
            if (typeof window.FloatingButtonManager !== 'undefined') {
                // 创建工作流数据对象
                const workflowData = {
                    id: workflowId,
                    name: workflow.name || `工作流 ${workflowId}`,
                    nodes: workflow.nodes || [],
                    isAuto: isAuto || false
                };
                
                // 设置自动注入的默认位置（右下角）
                const defaultX = window.innerWidth - 200;
                const defaultY = window.innerHeight - 60;
                
                // 注入悬浮按钮
                window.FloatingButtonManager.createFloatingButton(workflowData, defaultX, defaultY);
                console.log('[Content] 自动注入悬浮按钮成功:', workflowId);
                
                sendResponse({ status: 'success' });
            } else {
                console.warn('[Content] FloatingButtonManager 未加载，延迟注入');
                // 延迟重试
                setTimeout(() => {
                    if (typeof window.FloatingButtonManager !== 'undefined') {
                        const workflowData = {
                            id: workflowId,
                            name: workflow.name || `工作流 ${workflowId}`,
                            nodes: workflow.nodes || [],
                            isAuto: isAuto || false
                        };
                        
                        // 设置自动注入的默认位置（右下角）
                        const defaultX = window.innerWidth - 200;
                        const defaultY = window.innerHeight - 60;
                        
                        window.FloatingButtonManager.createFloatingButton(workflowData, defaultX, defaultY);
                        console.log('[Content] 延迟自动注入悬浮按钮成功:', workflowId);
                    }
                }, 1000);
                
                sendResponse({ status: 'delayed' });
            }
        } catch (error) {
            console.error('[Content] 自动注入悬浮按钮失败:', error);
            sendResponse({ status: 'error', message: error.message });
        }
        
        return true;
    }
    
    // 处理移除自动注入的悬浮按钮
    if (action === 'REMOVE_AUTO_INJECTED_BUTTON') {
        console.log('[Content] 收到移除自动注入悬浮按钮消息:', data);
        
        try {
            const { workflowId } = data;
            
            // 确保悬浮按钮管理器已加载
            if (typeof window.FloatingButtonManager !== 'undefined') {
                // 移除指定的自动注入悬浮按钮
                window.FloatingButtonManager.removeFloatingButton(workflowId);
                console.log('[Content] 移除自动注入悬浮按钮成功:', workflowId);
                
                sendResponse({ status: 'success' });
            } else {
                console.warn('[Content] FloatingButtonManager 未加载，无法移除按钮');
                sendResponse({ status: 'error', message: 'FloatingButtonManager not available' });
            }
        } catch (error) {
            console.error('[Content] 移除自动注入悬浮按钮失败:', error);
            sendResponse({ status: 'error', message: error.message });
        }
        
        return true;
    }

    return false;
});

if (!window.__webCleaner_messageListenerRegistered) {
    // 只在Chrome扩展环境中注册chrome.runtime.onMessage监听器
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
        chrome.runtime.onMessage.addListener(window.__webCleaner_messageListener);
        console.log('[Content] chrome.runtime.onMessage监听器已注册');
    } else {
        console.log('[Content] 非Chrome扩展环境，跳过chrome.runtime.onMessage监听器注册');
    }
    window.__webCleaner_messageListenerRegistered = true;
}

// 异步加载依赖并尝试自动恢复
(async () => {
    // 先尝试加载 element-picker，但不应阻止后续的恢复流程
    try {
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) {
            const src = chrome.runtime.getURL('src/js/element-picker.js');
            const pickerModule = await import(src);
            window.elementPicker = pickerModule.default;
            console.log('[Cleaner] element-picker 加载成功:', window.elementPicker);
        } else {
            console.log('[Cleaner] 非Chrome扩展环境，跳过element-picker加载');
        }
    } catch (e) {
        console.warn('[Cleaner] element-picker 加载失败（可选），稍后可能可用：', e);
        // 尝试备用加载方式
        setTimeout(async () => {
            try {
                if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) {
                    const src = chrome.runtime.getURL('src/js/element-picker.js');
                    const pickerModule = await import(src);
                    window.elementPicker = pickerModule.default;
                    console.log('[Cleaner] element-picker 延迟加载成功:', window.elementPicker);
                } else {
                    console.log('[Cleaner] 非Chrome扩展环境，跳过element-picker延迟加载');
                }
            } catch (retryError) {
                console.error('[Cleaner] element-picker 延迟加载也失败:', retryError);
            }
        }, 1000);
    }

    // 尝试恢复 workflow state（即便 picker 未加载也要恢复）
    try {
        // 检查是否有工作流状态需要恢复
        let hasWorkflowState = false;
        const sessionState = sessionStorage.getItem(window.WORKFLOW_STATE_KEY);
        
        if (sessionState) {
            // 如果sessionStorage中有状态，直接恢复
            hasWorkflowState = true;
            console.log('[Cleaner] 从 sessionStorage 恢复 workflowState 并 resumeWorkflow');
        } else {
            // 如果sessionStorage中没有状态，尝试从chrome.storage.local恢复
            const recovered = await loadWorkflowState();
            if (recovered && Array.isArray(recovered.nodes) && recovered.nodes.length > 0) {
                sessionStorage.setItem(window.WORKFLOW_STATE_KEY, JSON.stringify(recovered));
                hasWorkflowState = true;
                console.log('[Cleaner] 从 chrome.storage.local 恢复 workflowState 并 resumeWorkflow');
            }
        }
        
        if (hasWorkflowState) {
            setTimeout(() => resumeWorkflow(), 100);
        }
    } catch (e) {
        console.error('[Cleaner] 恢复 workflowState 时发生错误:', e);
    }
})();

// 循环版 resumeWorkflow：在单个 content script 生命周期内连续执行节点
async function resumeWorkflow() {
    console.log('[Cleaner] resumeWorkflow 被调用（loop）');

    let storedStateJSON = sessionStorage.getItem(window.WORKFLOW_STATE_KEY);
    console.log('[Cleaner] resumeWorkflow: 初始 storedStateJSON:', storedStateJSON);
    if (!storedStateJSON) {
        const recovered = await loadWorkflowState();
        if (recovered && Array.isArray(recovered.nodes) && recovered.nodes.length > 0) {
            sessionStorage.setItem(window.WORKFLOW_STATE_KEY, JSON.stringify(recovered));
            storedStateJSON = sessionStorage.getItem(window.WORKFLOW_STATE_KEY);
            console.log('[Cleaner] resumeWorkflow: 从 chrome.storage.local 恢复 state');
        } else {
            console.log('[Cleaner] resumeWorkflow: 无可恢复状态，退出。');
            return;
        }
    }

    let state;
    try { state = JSON.parse(storedStateJSON); } catch (e) {
        console.error('[Cleaner] 解析 state 失败，清除并退出', e);
        sessionStorage.removeItem(window.WORKFLOW_STATE_KEY);
        return;
    }

    while (true) {
        if (window.workflowDebugger.isPaused) {
            console.log('[Cleaner] 工作流已暂停，等待恢复...');
            await window.workflowDebugger.resumePromise;
            console.log('[Cleaner] 工作流已恢复。');
        }

        const nextIndex = state.currentIndex + 1;
        console.log('[Cleaner] resumeWorkflow loop: nextIndex=', nextIndex, 'total=', state.nodes.length);

            if (nextIndex >= state.nodes.length) {
            console.log('[Cleaner] Workflow finished. 清理状态');
            
            // 发送工作流完成消息，包含workflowId
            try {
                chrome.runtime.sendMessage({ 
                    action: 'workflowEnded', 
                    data: { workflowId: state.workflowId } 
                });
            } catch (msgError) {
                console.error('[Cleaner] 发送工作流完成消息失败:', msgError);
            }
            
            sessionStorage.removeItem(window.WORKFLOW_STATE_KEY);
            clearWorkflowState();
            window.workflowDebugger.isPaused = false;
            window.workflowDebugger.mode = 'run';
            return;
        }

    state.currentIndex = nextIndex;
    console.log('[Cleaner] 保存 state（即将执行节点）：', state);
    sessionStorage.setItem(window.WORKFLOW_STATE_KEY, JSON.stringify(state));
        await saveWorkflowState(state);

        const nodeToExecute = state.nodes[nextIndex];
        console.log('[Cleaner] loop: 执行节点', nextIndex, nodeToExecute.type, nodeToExecute);

        try {
            await executeNode(nodeToExecute, state.context);
            console.log('[Cleaner] loop: 节点执行完成', nodeToExecute.type);

            // 在节点执行后立即保存 state（确保变量等变更被持久化）
            try {
                sessionStorage.setItem(window.WORKFLOW_STATE_KEY, JSON.stringify(state));
                await saveWorkflowState(state);
                console.log('[Cleaner] loop: 节点执行后已保存 state', state);
            } catch (saveErr) { console.warn('[Cleaner] loop: 节点执行后保存 state 失败', saveErr); }

            if (nodeToExecute.type === 'redirect') {
                // 检查是否真的发生了跳转
                const redirectHappened = nodeToExecute.from && nodeToExecute.to && new RegExp(nodeToExecute.from).test(window.location.href);
                if (redirectHappened) {
                    console.log('[Cleaner] loop: redirect - 导航将卸载脚本，检查是否为最后一个节点');
                    
                    // 如果这是最后一个节点，发送工作流完成消息
                    if (nextIndex >= state.nodes.length - 1) {
                        console.log('[Cleaner] redirect节点是最后一个节点，发送工作流完成消息');
                        try {
                            chrome.runtime.sendMessage({ 
                                action: 'workflowEnded', 
                                data: { workflowId: state.workflowId } 
                            });
                        } catch (msgError) {
                            console.error('[Cleaner] 发送工作流完成消息失败:', msgError);
                        }
                        
                        sessionStorage.removeItem(window.WORKFLOW_STATE_KEY);
                        clearWorkflowState();
                        window.workflowDebugger.isPaused = false;
                        window.workflowDebugger.mode = 'run';
                    }
                    
                    return;
                } else {
                    console.log('[Cleaner] loop: redirect - 跳转条件不匹配，继续执行下一个节点');
                }
            }

            if (window.workflowDebugger.mode === 'step' || nodeToExecute.isBreakpoint) {
                console.log('[Cleaner] loop: 触发断点/单步，暂停');
                window.workflowDebugger.isPaused = true;
                chrome.runtime.sendMessage({ action: 'workflowPaused', data: { id: nodeToExecute.id, type: nodeToExecute.type, context: state.context } });
                await window.workflowDebugger.pause();
            }

            // 继续下一轮循环
        } catch (err) {
            console.error('[Cleaner] loop: 节点执行出错', err);
            
            // 发送错误信息到background script
            try {
                chrome.runtime.sendMessage({
                    type: 'WORKFLOW_NODE_ERROR',
                    workflowId: state.workflowId,
                    nodeIndex: state.currentNodeIndex,
                    error: err.message || '节点执行失败'
                });
            } catch (msgError) {
                console.error('[Cleaner] 发送错误消息失败:', msgError);
            }
            
            // 清理状态
            sessionStorage.removeItem(window.WORKFLOW_STATE_KEY);
            clearWorkflowState();
            window.workflowDebugger.isPaused = false;
            window.workflowDebugger.mode = 'run';
            
            // 发送工作流结束消息
            try {
                chrome.runtime.sendMessage({ 
                    action: 'workflowEnded', 
                    data: { workflowId: state.workflowId } 
                });
            } catch (msgError) {
                console.error('[Cleaner] 发送工作流结束消息失败:', msgError);
            }
            return;
        }
    }
}

// 基本执行函数
async function executeWorkflow(nodes, context) {
    console.log('[Cleaner] executeWorkflow 开始执行，节点数量:', nodes ? nodes.length : 0);
    console.log('[Cleaner] executeWorkflow 节点数据:', nodes);
    
    if (!nodes || nodes.length === 0) {
        console.log('[Cleaner] executeWorkflow 没有节点需要执行，立即完成');
        return;
    }
    
    for (const node of nodes) {
        console.log('[Cleaner] executeWorkflow 开始执行节点:', node);
        await executeNode(node, context);
        console.log('[Cleaner] executeWorkflow 节点执行完成:', node.type);
    }
    
    console.log('[Cleaner] executeWorkflow 所有节点执行完成');
}

async function executeNode(node, context) {
    console.log('[Cleaner] Executing:', node.type, node);
    const substitute = (text) => (typeof text === 'string' ? text.replace(/\{\{(\w+)\}\}/g, (m, v) => context.variables[v] || m) : text);
    
    try {

    switch (node.type) {
        case 'redirect':
            if (node.from && node.to) {
                const regex = new RegExp(node.from);
                if (regex.test(window.location.href)) {
                    try {
                        // 再次从 sessionStorage 读取并确保写入 chrome.storage.local 完成
                        const s = sessionStorage.getItem(window.WORKFLOW_STATE_KEY);
                        if (s) {
                            try {
                                const parsed = JSON.parse(s);
                                await saveWorkflowState(parsed);
                            } catch (innerErr) { console.warn('[Cleaner] redirect 前保存 state 失败', innerErr); }
                        }
                    } catch (e) { console.warn('[Cleaner] redirect 前确保保存 state 时出错', e); }

                    // 给浏览器短暂时间确保写入和卸载前的 I/O 完成
                    setTimeout(() => { window.location.href = window.location.href.replace(regex, node.to); }, 300);
                    return Promise.resolve();
                }
            }
            return Promise.resolve();
        case 'set_variable':
            // 设置变量：node.name, node.value (支持变量替换)
            if (node.name) {
                const val = substitute(node.value);
                context.variables[node.name] = val;
                console.log('[Cleaner] set_variable:', node.name, '=', val);
            }
            break;
        case 'wait_for_selector':
            // 等待 selector 出现，timeout 毫秒
            if (node.selector) {
                const timeout = parseInt(node.timeout, 10) || 5000;
                const poll = parseInt(node.pollInterval, 10) || 300;
                let elapsed = 0;
                await new Promise((resolve, reject) => {
                    const iv = setInterval(() => {
                        if (document.querySelector(node.selector)) { clearInterval(iv); resolve(); }
                        elapsed += poll;
                        if (elapsed >= timeout) { clearInterval(iv); reject(new Error('wait_for_selector timeout')); }
                    }, poll);
                });
            }
            break;
        case 'ajax_request':
            // 简单的 AJAX 请求：node.method, node.url, node.body, node.resultVariable
            try {
                const method = (node.method || 'GET').toUpperCase();
                const url = substitute(node.url || '');
                const headers = node.headers || {};
                const body = node.body ? substitute(node.body) : undefined;
                const resp = await fetch(url, { method, headers, body });
                const text = await resp.text();
                // 尝试解析为 JSON
                let parsed = text;
                try { parsed = JSON.parse(text); } catch (e) { /* keep text */ }
                if (node.resultVariable) context.variables[node.resultVariable] = parsed;
                console.log('[Cleaner] ajax_request result ->', node.resultVariable);
            } catch (e) { console.warn('[Cleaner] ajax_request failed', e); }
            break;
        case 'focus_element':
            if (node.selector) {
                const elf = document.querySelector(node.selector);
                if (elf && typeof elf.focus === 'function') { elf.focus(); }
            }
            break;
        case 'hover_element':
            if (node.selector) {
                const elh = document.querySelector(node.selector);
                if (elh) {
                    try { elh.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, cancelable: true })); }
                    catch (e) { console.warn('[Cleaner] hover_element failed', e); }
                }
            }
            break;
        case 'extract_attribute':
            // node.selector, node.attribute, node.variableName
            if (node.selector && node.attribute && node.variableName) {
                const ele = document.querySelector(node.selector);
                context.variables[node.variableName] = ele ? ele.getAttribute(node.attribute) : null;
                console.log('[Cleaner] extract_attribute:', node.variableName, '=', context.variables[node.variableName]);
            }
            break; // 修复：添加缺失的break语句
            
        case 'if_condition_advanced':
            // 高级判断：支持多种条件类型
            // node.conditionType: 'variable_equals', 'variable_contains', 'url_matches', 'element_count'
            // node.leftValue, node.operator, node.rightValue
            // node.if_branch, node.else_branch
            let conditionMet = false;
            
            try {
                const leftVal = substitute(node.leftValue || '');
                const rightVal = substitute(node.rightValue || '');
                const operator = node.operator || 'equals';
                
                switch (node.conditionType) {
                    case 'variable_equals':
                        conditionMet = leftVal === rightVal;
                        break;
                    case 'variable_contains':
                        conditionMet = leftVal && leftVal.toString().includes(rightVal);
                        break;
                    case 'url_matches':
                        const urlRegex = new RegExp(rightVal);
                        conditionMet = urlRegex.test(window.location.href);
                        break;
                    case 'element_count':
                        const elements = document.querySelectorAll(leftVal);
                        const count = elements.length;
                        const expectedCount = parseInt(rightVal, 10) || 0;
                        switch (operator) {
                            case 'equals': conditionMet = count === expectedCount; break;
                            case 'greater': conditionMet = count > expectedCount; break;
                            case 'less': conditionMet = count < expectedCount; break;
                            case 'greater_equal': conditionMet = count >= expectedCount; break;
                            case 'less_equal': conditionMet = count <= expectedCount; break;
                            default: conditionMet = count === expectedCount;
                        }
                        break;
                    default:
                        console.warn('[Cleaner] Unknown condition type:', node.conditionType);
                }
                
                console.log('[Cleaner] if_condition_advanced:', conditionMet, 'leftVal:', leftVal, 'operator:', operator, 'rightVal:', rightVal);
                
                if (conditionMet && node.if_branch) {
                    await executeWorkflow(node.if_branch, context);
                } else if (!conditionMet && node.else_branch) {
                    await executeWorkflow(node.else_branch, context);
                }
            } catch (e) {
                console.warn('[Cleaner] if_condition_advanced failed:', e);
            }
            break;
            
        case 'for_each_advanced':
            // 高级循环：支持多种循环类型
            // node.loopType: 'elements', 'count', 'array', 'condition'
            // node.selector (for elements), node.count (for count), node.arrayVariable (for array)
            // node.conditionVariable, node.conditionOperator, node.conditionValue (for condition)
            // node.loop_body
            try {
                switch (node.loopType) {
                    case 'elements':
                        // 循环处理元素集合
                        if (node.selector && node.loop_body) {
                            const elements = document.querySelectorAll(node.selector);
                            console.log('[Cleaner] for_each_advanced (elements):', elements.length, 'elements');
                            for (let i = 0; i < elements.length; i++) {
                                const el = elements[i];
                                const loopContext = { 
                                    ...context, 
                                    currentElement: el,
                                    loopIndex: i,
                                    loopCount: elements.length
                                };
                                await executeWorkflow(node.loop_body, loopContext);
                            }
                        }
                        break;
                        
                    case 'count':
                        // 固定次数循环
                        const loopCount = parseInt(substitute(node.count || '1'), 10);
                        console.log('[Cleaner] for_each_advanced (count):', loopCount, 'times');
                        for (let i = 0; i < loopCount; i++) {
                            const loopContext = { 
                                ...context, 
                                loopIndex: i,
                                loopCount: loopCount
                            };
                            await executeWorkflow(node.loop_body, loopContext);
                        }
                        break;
                        
                    case 'array':
                        // 数组变量循环
                        if (node.arrayVariable && context.variables[node.arrayVariable]) {
                            const arrayData = context.variables[node.arrayVariable];
                            if (Array.isArray(arrayData)) {
                                console.log('[Cleaner] for_each_advanced (array):', arrayData.length, 'items');
                                for (let i = 0; i < arrayData.length; i++) {
                                    const item = arrayData[i];
                                    const loopContext = { 
                                        ...context, 
                                        currentItem: item,
                                        loopIndex: i,
                                        loopCount: arrayData.length
                                    };
                                    await executeWorkflow(node.loop_body, loopContext);
                                }
                            }
                        }
                        break;
                        
                    case 'condition':
                        // 条件循环
                        let loopIndex = 0;
                        const maxIterations = 1000; // 防止无限循环
                        console.log('[Cleaner] for_each_advanced (condition): starting');
                        
                        while (loopIndex < maxIterations) {
                            // 检查循环条件
                            const conditionVar = context.variables[node.conditionVariable];
                            const conditionValue = substitute(node.conditionValue || '');
                            const operator = node.conditionOperator || 'not_equals';
                            
                            let shouldContinue = false;
                            switch (operator) {
                                case 'equals': shouldContinue = conditionVar === conditionValue; break;
                                case 'not_equals': shouldContinue = conditionVar !== conditionValue; break;
                                case 'contains': shouldContinue = conditionVar && conditionVar.toString().includes(conditionValue); break;
                                case 'not_contains': shouldContinue = !conditionVar || !conditionVar.toString().includes(conditionValue); break;
                                default: shouldContinue = conditionVar !== conditionValue;
                            }
                            
                            if (!shouldContinue) break;
                            
                            const loopContext = { 
                                ...context, 
                                loopIndex: loopIndex,
                                maxIterations: maxIterations
                            };
                            await executeWorkflow(node.loop_body, loopContext);
                            loopIndex++;
                        }
                        
                        if (loopIndex >= maxIterations) {
                            console.warn('[Cleaner] for_each_advanced (condition): reached max iterations');
                        }
                        break;
                        
                    default:
                        console.warn('[Cleaner] Unknown loop type:', node.loopType);
                }
            } catch (e) {
                console.warn('[Cleaner] for_each_advanced failed:', e);
            }
            break;
            
        case 'remove_element':
            if (node.selector) {
                // 支持逗号分隔和换行符分隔的选择器
                const selectors = node.selector.includes(',') 
                    ? node.selector.split(',').map(s => s.trim()).filter(Boolean)
                    : node.selector.split('\n').filter(Boolean);
                
                selectors.forEach(s => {
                    const elements = document.querySelectorAll(s);
                    elements.forEach(el => el.remove());
                    console.log(`[Cleaner] 删除了 ${elements.length} 个元素: ${s}`);
                });
            }
            break;
        case 'click_element':
            if (node.selector) { const el = document.querySelector(node.selector); if (el) el.click(); else console.warn('Click failed', node.selector); }
            break;
        case 'enter_text':
            if (node.selector && node.text) { const el = document.querySelector(node.selector); if (el) el.value = substitute(node.text); else console.warn('Enter text failed', node.selector); }
            break;
        case 'wait':
            await new Promise(r => setTimeout(r, parseInt(node.duration, 10) || 500));
            break;
        case 'extract_data':
            if (node.selector && node.variableName) { const el = document.querySelector(node.selector); context.variables[node.variableName] = el ? el.innerText : null; }
            break;
        case 'if_element_exists':
            if (node.selector) { const exists = !!document.querySelector(node.selector); if (exists && node.if_branch) await executeWorkflow(node.if_branch, context); else if (!exists && node.else_branch) await executeWorkflow(node.else_branch, context); }
            break;
        case 'for_each_element':
            if (node.selector && node.loop_body) { const nodes = document.querySelectorAll(node.selector); for (const el of nodes) await executeWorkflow(node.loop_body, { ...context, currentElement: el }); }
            break;
        case 'scroll_load':
            if (node.selector) {
                const scroller = document.querySelector(node.selector) || window; const isWindow = scroller === window;
                await new Promise(resolve => {
                    const interval = setInterval(() => {
                        const current = isWindow ? window.scrollY + window.innerHeight : scroller.scrollTop + scroller.clientHeight;
                        const total = isWindow ? document.body.scrollHeight : scroller.scrollHeight;
                        if (current >= total - 50) { clearInterval(interval); if (isWindow) window.scrollTo(0, 0); else scroller.scrollTop = 0; setTimeout(resolve, 1500); }
                        else { if (isWindow) window.scrollBy(0, window.innerHeight); else scroller.scrollBy(0, scroller.clientHeight); }
                    }, 800);
                });
            }
            break;
        case 'print':
            if (!node.selector) throw new Error('Print failed: No selector provided.');
            const printElements = document.querySelectorAll(node.selector);
            if (printElements.length === 0) throw new Error(`Print failed: No elements found for "${node.selector}".`);
            
            // 在修改DOM前保存悬浮按钮状态
            console.log('[Cleaner] 准备执行print节点，先保存悬浮按钮状态');
            if (window.FloatingButtonPrintProtection && typeof window.FloatingButtonPrintProtection.saveButtonsState === 'function') {
                // 临时禁用beforeprint事件的保存，避免重复保存
                window.FloatingButtonPrintProtection._skipNextSave = true;
                window.FloatingButtonPrintProtection.saveButtonsState();
                console.log('[Cleaner] 已保存悬浮按钮状态用于打印保护');
            }
            
            const originalBodyHTML = document.body.innerHTML; 
            const originalTitle = document.title; 
            const printContainer = document.createElement('div');
            printElements.forEach(el => printContainer.appendChild(el.cloneNode(true)));
            document.body.innerHTML = ''; 
            document.body.appendChild(printContainer); 
            document.title = originalTitle + ' - 打印预览';
            
            // 创建恢复函数
            const restorePageState = () => {
                document.title = originalTitle;
                
                // 使用更安全的DOM操作方式恢复页面内容
                try {
                    // 清空当前内容
                    while (document.body.firstChild) {
                        document.body.removeChild(document.body.firstChild);
                    }
                    
                    // 使用DOMParser来安全解析HTML，避免innerHTML警告
                    const parser = new DOMParser();
                    const doc = parser.parseFromString(`<body>${originalBodyHTML}</body>`, 'text/html');
                    const parsedBody = doc.body;
                    
                    // 逐个添加解析后的子元素
                    while (parsedBody.firstChild) {
                        document.body.appendChild(parsedBody.firstChild);
                    }
                } catch (e) {
                    // 如果DOMParser失败，回退到innerHTML方式
                    try {
                        document.body.innerHTML = originalBodyHTML;
                    } catch (innerE) {
                        // 最后的回退方案：重新加载页面
                        window.location.reload();
                    }
                }
                
                // 在恢复DOM后恢复悬浮按钮状态
                setTimeout(() => {
                    
                    if (window.FloatingButtonPrintProtection && typeof window.FloatingButtonPrintProtection.restoreButtonsState === 'function') {
                        console.log('[Cleaner] 调用restoreButtonsState方法');
                        window.FloatingButtonPrintProtection.restoreButtonsState();
                        
                        // 检查恢复后的按钮数量
                        setTimeout(() => {
                            const buttonCount = document.querySelectorAll('.workflow-floating-button').length;
                            console.log('[Cleaner] 恢复后页面中的悬浮按钮数量:', buttonCount);
                            if (buttonCount === 0) {
                                console.warn('[Cleaner] 警告：恢复后没有找到悬浮按钮，可能恢复失败');
                            }
                        }, 50);
                    } else {
                        console.error('[Cleaner] 无法恢复悬浮按钮：FloatingButtonPrintProtection或restoreButtonsState方法不存在');
                    }
                }, 100);
            };
            
            // 设置多重恢复机制
            let timeoutRestore;
            let focusHandler;
            
            // 创建统一的恢复处理函数
            const executeRestore = () => {
                if (timeoutRestore) {
                    clearTimeout(timeoutRestore);
                    timeoutRestore = null;
                }
                if (focusHandler) {
                    window.removeEventListener('focus', focusHandler);
                    focusHandler = null;
                }
                restorePageState();
            };
            
            // 设置afterprint事件监听
            window.onafterprint = executeRestore;
            window.onbeforeunload = null; // 清除可能的冲突
            
            // 监听焦点变化作为备用恢复机制
            focusHandler = () => {
                if (document.title.includes('- 打印预览')) {
                    console.log('[Cleaner] 检测到焦点返回，可能打印已完成，执行恢复');
                    executeRestore();
                }
            };
            
            // 延迟添加焦点监听器，避免立即触发
            setTimeout(() => {
                if (focusHandler) {
                    window.addEventListener('focus', focusHandler);
                }
            }, 1000);
            
            // 设置超时恢复机制（30秒后强制恢复）
            timeoutRestore = setTimeout(() => {
                if (document.title.includes('- 打印预览')) {
                    console.log('[Cleaner] 打印超时，强制恢复页面状态');
                    executeRestore();
                }
            }, 30000);
            
            window.print();
            break;
        default:
            console.warn('[Cleaner] Unknown node type:', node.type);
    }
    
    } catch (error) {
        console.error(`[Cleaner] 执行节点 "${node.type}" 时发生错误:`, error);
        throw new Error(`节点 "${node.type}" 执行失败: ${error.message || '未知错误'}`);
    }
}

// 工作流执行引擎专用 - 悬浮按钮功能已迁移到 floating-button-injector.js

// 悬浮按钮创建功能已迁移到 floating-button-injector.js

// 悬浮按钮执行功能已迁移到 floating-button-injector.js

// 通知功能已迁移到 floating-button-injector.js

// 通知功能已迁移到 floating-button-injector.js

// 样式和初始化功能已迁移到 floating-button-injector.js

// 如果页面内有其他脚本通过 window.postMessage 请求 token（例如 injected script 无法访问 chrome.storage），在 content script 中响应并返回存储的数据
if (!window.__webCleaner_tokenRequestRegistered) {
    window.__webCleaner_tokenRequestRegistered = true;
    window.addEventListener('message', function (evt) {
        try {
            if (!evt.data || typeof evt.data !== 'object') return;
            if (evt.source !== window) return; // 仅处理同源页面内的 postMessage

            // 处理悬浮按钮通过postMessage发送的EXECUTE_WORKFLOW消息
            if (evt.data.action === 'EXECUTE_WORKFLOW') {
                console.log('[Content] 收到悬浮按钮postMessage EXECUTE_WORKFLOW消息:', evt.data);
                
                const { workflowId, nodes } = evt.data.data || {};
                
                if (!nodes || !Array.isArray(nodes) || nodes.length === 0) {
                    console.error('[Cleaner] postMessage EXECUTE_WORKFLOW: 无效的工作流节点数据', evt.data);
                    return;
                }
                
                const state = { 
                    workflowId: workflowId || 'floating-button-workflow',
                    nodes: nodes, 
                    currentIndex: -1, 
                    context: { variables: {} } 
                };
                
                console.log('[Cleaner] postMessage - EXECUTE_WORKFLOW: 准备写入 sessionStorage, state:', state);
                sessionStorage.setItem(window.WORKFLOW_STATE_KEY, JSON.stringify(state));
                saveWorkflowState(state);
                
                // 重置调试器状态
                window.workflowDebugger.isPaused = false;
                window.workflowDebugger.mode = 'run';
                
                // 启动工作流执行
                setTimeout(() => { resumeWorkflow(); }, 100);
                return;
            }

            if (evt.data.type === 'WF_TOKEN_REQUEST') {
                // token 可能为空（注入器检测到 types 列表但 getData 返回空），此时我们尝试扫描 storage 查找最新的 wf_* token
                const token = evt.data.token;
                const requestSource = {
                    reason: evt.data.reason || 'unknown',
                    timestamp: evt.data.timestamp || Date.now(),
                    url: evt.data.url || window.location.href
                };
                console.log('[Content] 收到 WF_TOKEN_REQUEST, token =', token, '请求来源:', requestSource);
                try {
                    if (chrome && chrome.storage && chrome.storage.local) {
                        if (token) {
                            chrome.storage.local.get([token], (result) => {
                                try {
                                    const stored = result && result[token];
                                    console.log('[Content] WF_TOKEN_REQUEST - chrome.storage.get result =', stored);
                                    
                                    if (stored) {
                                        // 检查是否为新格式（包含data、timestamp和source字段的对象）
                                        let responseData = stored;
                                        let sourceInfo = null;
                                        
                                        try {
                                            const parsedStored = JSON.parse(stored);
                                            if (parsedStored && typeof parsedStored === 'object' && parsedStored.data) {
                                                console.log('[Content] WF_TOKEN_REQUEST - 检测到新格式token数据');
                                                console.log('[Content] WF_TOKEN_REQUEST - token来源:', parsedStored.source, '时间戳:', new Date(parsedStored.timestamp).toLocaleString());
                                                sourceInfo = {
                                                    source: parsedStored.source,
                                                    timestamp: parsedStored.timestamp
                                                };
                                            }
                                        } catch (parseErr) {
                                            console.log('[Content] WF_TOKEN_REQUEST - 检测到旧格式token数据');
                                        }
                                        
                                        window.postMessage({
                                            type: 'WF_TOKEN_RESPONSE',
                                            token: token,
                                            data: responseData,
                                            source: sourceInfo ? sourceInfo.source : 'direct-token',
                                            timestamp: sourceInfo ? sourceInfo.timestamp : Date.now(),
                                            requestInfo: requestSource
                                        }, '*');
                                    } else {
                                        console.warn('[Content] WF_TOKEN_REQUEST - token未找到数据');
                                        window.postMessage({
                                            type: 'WF_TOKEN_RESPONSE',
                                            token: token,
                                            data: null,
                                            error: 'token_not_found',
                                            requestInfo: requestSource
                                        }, '*');
                                    }
                                } catch (err) {
                                    console.warn('[Content] 处理 WF_TOKEN_REQUEST 时解析结果失败', err);
                                    window.postMessage({
                                        type: 'WF_TOKEN_RESPONSE',
                                        token: token,
                                        data: null,
                                        error: String(err),
                                        requestInfo: requestSource
                                    }, '*');
                                }
                            });
                        } else {
                            // 未提供 token：扫描所有 storage key，寻找 wf_ 前缀并选择最新时间戳的 token
                            chrome.storage.local.get(null, (items) => {
                                try {
                                    const keys = Object.keys(items || {});
                                    const wfKeys = keys.filter(k => /^wf_\d+_/.test(k));
                                    if (wfKeys.length === 0) {
                                        console.log('[Content] WF_TOKEN_REQUEST - 未发现 wf_ token');
                                        window.postMessage({
                                            type: 'WF_TOKEN_RESPONSE',
                                            token: null,
                                            data: null,
                                            error: 'no_tokens_found',
                                            requestInfo: requestSource
                                        }, '*');
                                        return;
                                    }
                                    // 解析 token 中的时间戳部分 wf_<ts>_...
                                    let bestKey = null;
                                    let bestTs = 0;
                                    for (const k of wfKeys) {
                                        const m = k.match(/^wf_(\d+)_/);
                                        if (m && m[1]) {
                                            const ts = parseInt(m[1], 10) || 0;
                                            if (ts > bestTs) { bestTs = ts; bestKey = k; }
                                        }
                                    }
                                    const stored = bestKey ? items[bestKey] : null;
                                    console.log('[Content] WF_TOKEN_REQUEST - scanned best token =', bestKey, stored ? '(has data)' : '(no data)');
                                    
                                    if (stored) {
                                        // 检查是否为新格式（包含data、timestamp和source字段的对象）
                                        let sourceInfo = null;
                                        
                                        try {
                                            const parsedStored = JSON.parse(stored);
                                            if (parsedStored && typeof parsedStored === 'object' && parsedStored.data) {
                                                console.log('[Content] WF_TOKEN_REQUEST - 扫描到的token是新格式');
                                                console.log('[Content] WF_TOKEN_REQUEST - token来源:', parsedStored.source, '时间戳:', new Date(parsedStored.timestamp).toLocaleString());
                                                sourceInfo = {
                                                    source: parsedStored.source,
                                                    timestamp: parsedStored.timestamp
                                                };
                                            }
                                        } catch (parseErr) {
                                            console.log('[Content] WF_TOKEN_REQUEST - 扫描到的token是旧格式');
                                        }
                                        
                                        window.postMessage({
                                            type: 'WF_TOKEN_RESPONSE',
                                            token: bestKey,
                                            data: stored,
                                            source: sourceInfo ? sourceInfo.source : 'scanned-token',
                                            timestamp: sourceInfo ? sourceInfo.timestamp : bestTs,
                                            requestInfo: requestSource
                                        }, '*');
                                    } else {
                                        window.postMessage({
                                            type: 'WF_TOKEN_RESPONSE',
                                            token: bestKey,
                                            data: null,
                                            error: 'token_data_empty',
                                            requestInfo: requestSource
                                        }, '*');
                                    }
                                } catch (err) {
                                    console.warn('[Content] WF_TOKEN_REQUEST scan failed:', err);
                                    window.postMessage({
                                        type: 'WF_TOKEN_RESPONSE',
                                        token: null,
                                        data: null,
                                        error: String(err),
                                        requestInfo: requestSource
                                    }, '*');
                                }
                            });
                        }
                    } else {
                        console.warn('[Content] WF_TOKEN_REQUEST: chrome.storage.local 不可用');
                        window.postMessage({
                            type: 'WF_TOKEN_RESPONSE',
                            token: token || null,
                            data: null,
                            error: 'no_storage',
                            requestInfo: requestSource
                        }, '*');
                    }
                } catch (err) {
                    console.error('[Content] WF_TOKEN_REQUEST 处理失败:', err);
                    window.postMessage({
                        type: 'WF_TOKEN_RESPONSE',
                        token: token || null,
                        data: null,
                        error: String(err),
                        requestInfo: requestSource
                    }, '*');
                }
            }
        } catch (e) {
            // 忽略意外错误
        }
    });
}

// 暴露executeWorkflow函数到window对象，供floating-button-injector.js使用
window.executeWorkflow = executeWorkflow;
console.log('[Cleaner] executeWorkflow函数已暴露到window对象');

// 页面加载完成后，主动请求检查自动注入
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', requestAutoInjectCheck);
} else {
    // 如果页面已经加载完成，立即检查
    requestAutoInjectCheck();
}

function requestAutoInjectCheck() {
    try {
        if (typeof chrome !== 'undefined' && chrome.runtime) {
            // 向background script发送消息，请求检查自动注入
            chrome.runtime.sendMessage({
                action: 'CHECK_AUTO_INJECT',
                url: window.location.href
            }).catch(err => {
                console.log('[Content] 请求自动注入检查失败:', err);
            });
        }
    } catch (error) {
        console.log('[Content] 请求自动注入检查时出错:', error);
    }
}

} // end of injection guard
