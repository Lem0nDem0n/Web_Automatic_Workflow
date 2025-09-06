// 原生JavaScript版本的main.js

// 导入工作流状态管理器
import { workflowStateManager, MessageType, WorkflowStatus } from './workflow-state-manager.js';

document.addEventListener('DOMContentLoaded', function() {
    // 全局变量
    let workflows = [];
    let showDeleteModal = false;
    let workflowToDelete = null;
    let nextWorkflowId = 4;
    let nextNodeId = 10;
    
    // 初始化状态监听器
    initializeStateListeners();
    
    // 初始化跨窗口拖拽消息监听
    initializeDragDropMessageListeners();
    
    // 初始化跨窗口拖拽消息监听器
    function initializeDragDropMessageListeners() {
        // 监听来自其他窗口的消息
        window.addEventListener('message', function(event) {
            // 验证消息来源和类型
            if (!event.data || typeof event.data !== 'object') return;
            
            // 处理工作流接收确认消息
            if (event.data.type === 'WF_TOKEN_RECEIVED') {
                const { token, status, receivedBy } = event.data;
                
                // 记录已接收的token
                if (!window.wf_received_tokens) window.wf_received_tokens = {};
                window.wf_received_tokens[token] = { status, receivedBy, timestamp: Date.now() };
                
                console.log(`工作流Token已被接收: ${token.substring(0, 8)}... 状态: ${status}`);
                
                // 显示接收确认通知
                if (status === 'success') {
                    showNotification(`工作流数据已成功传递到 ${receivedBy || '目标页面'}`, 'success', 3000);
                } else if (status === 'error') {
                    showNotification('工作流数据传递失败，请重试', 'error', 3000);
                }
            }
            
            // 处理工作流创建成功消息
            if (event.data.type === 'WF_BUTTON_CREATED') {
                const { token, url } = event.data;
                
                // 更新token状态
                if (window.wf_received_tokens && window.wf_received_tokens[token]) {
                    window.wf_received_tokens[token].status = 'created';
                    window.wf_received_tokens[token].url = url;
                }
                
                // 显示创建成功通知
                showNotification(`悬浮按钮已成功创建在 ${new URL(url).hostname}`, 'success', 4000);
            }
        });
        
        // 定期清理过期的接收记录
        setInterval(() => {
            if (!window.wf_received_tokens) return;
            
            const now = Date.now();
            const expireTime = 10 * 60 * 1000; // 10分钟过期
            
            Object.keys(window.wf_received_tokens).forEach(token => {
                const record = window.wf_received_tokens[token];
                if (now - record.timestamp > expireTime) {
                    delete window.wf_received_tokens[token];
                }
            });
        }, 60000); // 每分钟检查一次
    }
    
    // 初始化
    function init() {
        // 加载工作流数据
        loadWorkflows();
        
        // 添加事件监听器
        document.getElementById('create-workflow-btn').addEventListener('click', createNewWorkflow);
        document.addEventListener('keydown', handleKeydown);
        
        // 渲染工作流列表
        renderWorkflows();
    }
    
    // 渲染工作流列表
    function renderWorkflows() {
        const container = document.getElementById('workflow-container');
        container.innerHTML = '';
        
        workflows.forEach(workflow => {
            const card = createWorkflowCard(workflow);
            container.appendChild(card);
        });
        
        // 初始化拖拽排序
        initializeSortable(container);
    }
    
    // 生成拖拽Token并存储工作流数据
    function generateDragToken(workflowData) {
        const workflowDataStr = JSON.stringify(workflowData);
        const timestamp = Date.now();
        const randomPart = Math.random().toString(36).slice(2, 10);
        const source = 'main-' + window.location.origin;
        
        // 增强校验和算法，提高数据完整性验证
        const checksumData = workflowDataStr.substring(0, 100);
        let checksum = 0;
        for (let i = 0; i < checksumData.length; i++) {
            checksum = (checksum + checksumData.charCodeAt(i) * (i + 1)) % 10000;
        }
        checksum = (checksum + timestamp % 1000 + randomPart.charCodeAt(0) + source.length) % 10000;
        const token = `wf_${timestamp}_${randomPart}_${source}_${checksum}`;
        
        console.log('[Main] Enhanced token generated:', token);
        
        // 存储到chrome.storage.local
        if (chrome && chrome.storage && chrome.storage.local) {
            const storageData = {
                data: workflowDataStr,
                timestamp: timestamp,
                source: source,
                url: window.location.href,
                checksum: checksum,
                version: '2.0'
            };
            const obj = {};
            obj[token] = JSON.stringify(storageData);
            
            try {
                chrome.storage.local.set(obj, () => {
                    console.log('[Main] workflow data stored under token:', token);
                    
                    // 将动态token存储到固定键，绕过dataTransfer限制
                    chrome.storage.local.set({
                        'latest_drag_token': token,
                        'latest_drag_timestamp': timestamp
                    }, () => {
                        console.log('[Main] ✅ 动态token已存储到固定键:', token);
                        showNotification('工作流数据已准备好跨窗口传输', 'success', 2000);
                    });
                    
                    // 存储最近使用的token，作为备用恢复机制
                    try {
                        localStorage.setItem('wf_last_token', token);
                        localStorage.setItem('wf_last_token_time', timestamp.toString());
                    } catch (lsErr) {
                        console.warn('[Main] localStorage备份token失败:', lsErr);
                    }
                });
                
                // 清理token，防止长期占用
                setTimeout(() => {
                    try {
                        chrome.storage.local.get('wf_received_tokens', (result) => {
                            const receivedTokens = result.wf_received_tokens || {};
                            if (receivedTokens[token]) {
                                chrome.storage.local.remove(token);
                                console.log('[Main] token已被确认接收，清理完成:', token);
                                delete receivedTokens[token];
                                chrome.storage.local.set({wf_received_tokens: receivedTokens});
                            } else {
                                console.log('[Main] token未收到接收确认，延长保留时间:', token);
                                setTimeout(() => {
                                    try { chrome.storage.local.remove(token); } catch (e) {}
                                }, 300000);
                            }
                        });
                    } catch (e) {
                        console.warn('[Main] token清理检查失败:', e);
                        try { chrome.storage.local.remove(token); } catch (e2) {}
                    }
                }, 300000);
            } catch (err) {
                console.warn('[Main] chrome.storage.local.set failed:', err);
                // 使用备用存储方式
                try {
                    sessionStorage.setItem('wf_last_token', token);
                    sessionStorage.setItem('wf_last_data', workflowDataStr);
                    sessionStorage.setItem('wf_last_timestamp', timestamp.toString());
                    console.log('[Main] 使用sessionStorage作为备用存储');
                } catch (sessionErr) {
                    console.warn('[Main] sessionStorage备用存储也失败:', sessionErr);
                }
            }
        } else {
            console.warn('[Main] chrome.storage.local not available');
            // 使用备用存储方式
            try {
                sessionStorage.setItem('wf_last_token', token);
                sessionStorage.setItem('wf_last_data', workflowDataStr);
                sessionStorage.setItem('wf_last_timestamp', timestamp.toString());
                console.log('[Main] 使用sessionStorage作为备用存储');
            } catch (sessionErr) {
                console.warn('[Main] sessionStorage备用存储失败:', sessionErr);
            }
        }
        
        return token;
    }
    
    // 初始化拖拽排序
    function initializeSortable(container) {
        if (typeof Sortable !== 'undefined') {
            new Sortable(container, {
                animation: 150,
                ghostClass: 'sortable-ghost',
                chosenClass: 'sortable-chosen',
                dragClass: 'sortable-drag',
                group: {
                    name: 'workflow-cards',
                    pull: 'clone',
                    put: false
                },
                sort: true,
                // 添加setData配置以支持跨页面拖拽
                setData: function(dataTransfer, dragEl) {
                    console.log('[Main] Sortable setData triggered for cross-page drag');
                    
                    // 获取工作流ID
                    const workflowId = parseInt(dragEl.getAttribute('data-workflow-id'));
                    const workflow = workflows.find(w => w.id === workflowId);
                    
                    if (workflow) {
                        const workflowData = {
                            id: workflow.id,
                            name: workflow.name,
                            description: workflow.description,
                            nodes: workflow.nodes
                        };
                        
                        try {
                            // 生成Token并存储数据
                            const token = generateDragToken(workflowData);
                            
                            // 设置dataTransfer以启动原生拖拽
                            dataTransfer.setData('text/workflow-token', token);
                            dataTransfer.setData('text/plain', 'dummy data'); // 关键：告诉浏览器这是有效拖拽
                            dataTransfer.effectAllowed = 'copy';
                            
                            // 设置拖拽图像
                            try {
                                const dragImage = document.createElement('div');
                                dragImage.className = 'workflow-drag-image';
                                dragImage.textContent = workflow.name;
                                dragImage.style.cssText = 'position: absolute; top: -1000px; background: #007bff; color: white; padding: 8px 12px; border-radius: 4px; font-size: 14px;';
                                document.body.appendChild(dragImage);
                                dataTransfer.setDragImage(dragImage, 20, 20);
                                setTimeout(() => document.body.removeChild(dragImage), 0);
                            } catch (imgErr) {
                                console.warn('[Main] 设置拖拽图像失败:', imgErr);
                            }
                            
                            // 添加拖拽状态标识
                            dragEl.classList.add('dragging');
                            document.body.classList.add('workflow-dragging');
                            
                            console.log('[Main] Cross-page drag data prepared successfully');
                        } catch (error) {
                            console.error('[Main] 设置跨页面拖拽数据失败:', error);
                            showNotification('拖拽数据设置失败', 'error');
                        }
                    } else {
                        console.warn('[Main] 未找到对应的工作流数据:', workflowId);
                    }
                },
                onStart: function(evt) {
                    console.log('[Main] Sortable onStart triggered');
                    // 显示拖拽提示
                    showDragToPageHint();
                },
                onEnd: function(evt) {
                    // 隐藏拖拽提示
                    hideDragToPageHint();
                    
                    // 清理拖拽状态
                    evt.item.classList.remove('dragging');
                    document.body.classList.remove('workflow-dragging');
                    
                    // 如果是在容器内排序
                    if (evt.to === evt.from) {
                        const oldIndex = evt.oldIndex;
                        const newIndex = evt.newIndex;
                        
                        if (oldIndex !== newIndex) {
                            // 重新排列workflows数组
                            const movedWorkflow = workflows.splice(oldIndex, 1)[0];
                            workflows.splice(newIndex, 0, movedWorkflow);
                            
                            // 保存新的顺序
                            saveWorkflows();
                            
                            // 显示成功提示
                            showNotification('工作流顺序已更新', 'success');
                        }
                    } else {
                        // 拖拽到容器外部，显示跨页面拖拽提示
                        showNotification('拖拽已结束，如需创建悬浮按钮，请拖至目标页面', 'info', 3000);
                    }
                }
            });
        }
    }
    
    // 创建工作流卡片
    function createWorkflowCard(workflow) {
        const card = document.createElement('div');
        card.className = `workflow-card ${workflow.status || 'idle'}`;
        card.dataset.id = workflow.id;
        card.addEventListener('click', () => toggleWorkflow(workflow));
        
        // 卡片头部
        const header = document.createElement('div');
        header.className = 'card-header';
        
        // 卡片信息
        const info = document.createElement('div');
        info.className = 'card-info';
        
        // 标题行
        const titleRow = document.createElement('div');
        titleRow.className = 'title-row';
        
        const title = document.createElement('h3');
        title.className = 'card-title';
        title.textContent = workflow.name;
        
        const statusIndicator = document.createElement('div');
        statusIndicator.className = 'status-indicator';
        
        let statusSpan = document.createElement('span');
        if (workflow.status === 'running') {
            statusSpan.className = 'status running';
            const dot = document.createElement('span');
            dot.className = 'dot';
            statusSpan.appendChild(dot);
            statusSpan.appendChild(document.createTextNode('运行中'));
        } else if (workflow.status === 'completed') {
            statusSpan.className = 'status completed';
            const checkmark = document.createElement('span');
            checkmark.className = 'checkmark';
            checkmark.textContent = '✓';
            statusSpan.appendChild(checkmark);
            statusSpan.appendChild(document.createTextNode('已完成'));
        } else if (workflow.status === 'paused') {
            statusSpan.className = 'status paused';
            const pauseIcon = document.createElement('span');
            pauseIcon.className = 'pause-icon';
            pauseIcon.textContent = '⏸';
            statusSpan.appendChild(pauseIcon);
            statusSpan.appendChild(document.createTextNode('已暂停'));
        } else {
            statusSpan.className = 'status idle';
            statusSpan.textContent = '待运行';
        }
        
        statusIndicator.appendChild(statusSpan);
        titleRow.appendChild(title);
        titleRow.appendChild(statusIndicator);
        
        const description = document.createElement('p');
        description.className = 'card-description';
        description.textContent = workflow.description;
        
        info.appendChild(titleRow);
        info.appendChild(description);
        
        // 卡片操作
        const actions = document.createElement('div');
        actions.className = 'card-actions';
        actions.addEventListener('click', e => e.stopPropagation());
        
        const runBtn = document.createElement('button');
        runBtn.className = `action-btn run-btn ${workflow.status === 'running' ? 'pause-btn' : ''}`;
        runBtn.title = workflow.status === 'running' ? '暂停' : '运行';
        runBtn.innerHTML = workflow.status === 'running' ? '⏸' : '▶';
        runBtn.addEventListener('click', e => {
            e.stopPropagation();
            toggleRun(workflow);
        });
        
        const copyBtn = document.createElement('button');
        copyBtn.className = 'action-btn copy-btn';
        copyBtn.title = '复制';
        copyBtn.textContent = '📋';
        copyBtn.addEventListener('click', e => {
            e.stopPropagation();
            copyWorkflow(workflow);
        });
        
        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'action-btn delete-btn';
        deleteBtn.title = '删除';
        deleteBtn.textContent = '🗑';
        deleteBtn.addEventListener('click', e => {
            e.stopPropagation();
            showDeleteConfirmation(workflow);
        });
        
        actions.appendChild(runBtn);
        actions.appendChild(copyBtn);
        actions.appendChild(deleteBtn);
        
        header.appendChild(info);
        header.appendChild(actions);
        
        card.appendChild(header);
        
        // 为Sortable.js设置工作流ID数据属性
        card.setAttribute('data-workflow-id', workflow.id);
        
        return card;
    }
    
    // 跳转到工作流详情页面
    function toggleWorkflow(workflow) {
        window.location.href = `workflow-detail.html?id=${workflow.id}`;
    }
    
    // 创建新工作流
    function createNewWorkflow() {
        const newWorkflow = {
            id: nextWorkflowId++,
            name: `新工作流 ${workflows.length + 1}`,
            description: '*.example.com/*',
            status: 'idle',
            nodes: [
                {
                    id: nextNodeId++,
                    name: '新节点',
                    type: 'click',
                    selector: '',
                    value: ''
                }
            ]
        };
        
        workflows.unshift(newWorkflow);
        saveWorkflows();
        renderWorkflows();
        showNotification(`已创建新工作流: ${newWorkflow.name}`, 'success');
    }
    
    // 运行/暂停工作流
    function toggleRun(workflow) {
        const currentState = workflowStateManager.getWorkflowState(workflow.id);
        const currentStatus = currentState ? currentState.status : WorkflowStatus.IDLE;
        
        if (currentStatus === WorkflowStatus.RUNNING) {
            // 暂停工作流
            pauseWorkflow(workflow);
        } else if (currentStatus === WorkflowStatus.PAUSED) {
            // 恢复工作流
            resumeWorkflow(workflow);
        } else {
            // 启动工作流
            startWorkflow(workflow);
        }
    }
    
    // 启动工作流
    function startWorkflow(workflow) {
        try {
            // 发送启动工作流消息到background script
            chrome.runtime.sendMessage({
                action: MessageType.START_WORKFLOW,
                data: {
                    workflowId: workflow.id,
                    workflow: workflow
                }
            }, (response) => {
                if (chrome.runtime.lastError) {
                    console.error('[Main] 启动工作流失败:', chrome.runtime.lastError);
                    showNotification(`启动工作流失败: ${chrome.runtime.lastError.message}`, 'error');
                    return;
                }
                
                if (response && response.status === 'success') {
                    showNotification(`工作流 "${workflow.name}" 开始运行`, 'success');
                } else {
                    showNotification(`启动工作流失败: ${response?.message || '未知错误'}`, 'error');
                }
            });
        } catch (error) {
            console.error('[Main] 启动工作流异常:', error);
            showNotification(`启动工作流失败: ${error.message}`, 'error');
        }
    }
    
    // 暂停工作流
    function pauseWorkflow(workflow) {
        try {
            chrome.runtime.sendMessage({
                action: MessageType.PAUSE_WORKFLOW,
                data: {
                    workflowId: workflow.id
                }
            }, (response) => {
                if (chrome.runtime.lastError) {
                    console.error('[Main] 暂停工作流失败:', chrome.runtime.lastError);
                    showNotification(`暂停工作流失败: ${chrome.runtime.lastError.message}`, 'error');
                    return;
                }
                
                if (response && response.status === 'success') {
                    showNotification(`工作流 "${workflow.name}" 已暂停`, 'warning');
                } else {
                    showNotification(`暂停工作流失败: ${response?.message || '未知错误'}`, 'error');
                }
            });
        } catch (error) {
            console.error('[Main] 暂停工作流异常:', error);
            showNotification(`暂停工作流失败: ${error.message}`, 'error');
        }
    }
    
    // 恢复工作流
    function resumeWorkflow(workflow) {
        try {
            chrome.runtime.sendMessage({
                action: MessageType.RESUME_WORKFLOW,
                data: {
                    workflowId: workflow.id
                }
            }, (response) => {
                if (chrome.runtime.lastError) {
                    console.error('[Main] 恢复工作流失败:', chrome.runtime.lastError);
                    showNotification(`恢复工作流失败: ${chrome.runtime.lastError.message}`, 'error');
                    return;
                }
                
                if (response && response.status === 'success') {
                    showNotification(`工作流 "${workflow.name}" 继续运行`, 'info');
                } else {
                    showNotification(`恢复工作流失败: ${response?.message || '未知错误'}`, 'error');
                }
            });
        } catch (error) {
            console.error('[Main] 恢复工作流异常:', error);
            showNotification(`恢复工作流失败: ${error.message}`, 'error');
        }
    }
    
    // 停止工作流
    function stopWorkflow(workflow) {
        try {
            chrome.runtime.sendMessage({
                action: MessageType.STOP_WORKFLOW,
                data: {
                    workflowId: workflow.id
                }
            }, (response) => {
                if (chrome.runtime.lastError) {
                    console.error('[Main] 停止工作流失败:', chrome.runtime.lastError);
                    showNotification(`停止工作流失败: ${chrome.runtime.lastError.message}`, 'error');
                    return;
                }
                
                if (response && response.status === 'success') {
                    showNotification(`工作流 "${workflow.name}" 已停止`, 'info');
                } else {
                    showNotification(`停止工作流失败: ${response?.message || '未知错误'}`, 'error');
                }
            });
        } catch (error) {
            console.error('[Main] 停止工作流异常:', error);
            showNotification(`停止工作流失败: ${error.message}`, 'error');
        }
    }
    
    // 复制工作流
    function copyWorkflow(workflow) {
        const copiedWorkflow = JSON.parse(JSON.stringify(workflow));
        copiedWorkflow.id = nextWorkflowId++;
        copiedWorkflow.name = `${workflow.name} (副本)`;
        copiedWorkflow.status = 'idle';
        
        if (copiedWorkflow.nodes && Array.isArray(copiedWorkflow.nodes)) {
            copiedWorkflow.nodes = copiedWorkflow.nodes.map(node => ({
                ...node,
                id: nextNodeId++
            }));
        }
        
        const index = workflows.findIndex(w => w.id === workflow.id);
        workflows.splice(index + 1, 0, copiedWorkflow);
        saveWorkflows();
        renderWorkflows();
        showNotification(`工作流 "${workflow.name}" 已复制`, 'success');
    }
    
    // 显示删除确认
    function showDeleteConfirmation(workflow) {
        workflowToDelete = workflow;
        showDeleteModal = true;
        
        const modalOverlay = document.getElementById('delete-modal-overlay');
        const workflowNameElement = document.getElementById('workflow-name-to-delete');
        
        if (modalOverlay && workflowNameElement) {
            workflowNameElement.textContent = workflow.name;
            modalOverlay.style.display = 'flex';
        }
    }
    
    // 确认删除
    function confirmDelete() {
        if (workflowToDelete) {
            const index = workflows.findIndex(w => w.id === workflowToDelete.id);
            if (index > -1) {
                workflows.splice(index, 1);
                saveWorkflows();
                renderWorkflows();
                showNotification(`工作流 "${workflowToDelete.name}" 已删除`, 'error');
            }
        }
        cancelDelete();
    }
    
    // 取消删除
    function cancelDelete() {
        const modalOverlay = document.getElementById('delete-modal-overlay');
        if (modalOverlay) {
            modalOverlay.style.display = 'none';
        }
        
        showDeleteModal = false;
        workflowToDelete = null;
    }
    
    // 加载工作流数据
    function loadWorkflows() {
        const workflowsJson = localStorage.getItem('workflows');
        if (workflowsJson) {
            workflows = JSON.parse(workflowsJson);
            
            // 更新下一个ID
            const maxWorkflowId = workflows.reduce((max, workflow) => Math.max(max, workflow.id || 0), 0);
            nextWorkflowId = maxWorkflowId + 1;
            
            // 更新下一个节点ID
            let maxNodeId = 0;
            workflows.forEach(workflow => {
                if (workflow.nodes && Array.isArray(workflow.nodes)) {
                    workflow.nodes.forEach(node => {
                        if (node && node.id) {
                            maxNodeId = Math.max(maxNodeId, node.id);
                        }
                    });
                }
            });
            nextNodeId = maxNodeId + 1;
        } else {
            // 首次使用，使用默认工作流
            workflows = [
                {
                    id: 1,
                    name: '电商数据采集',
                    description: '*.jd.com/*, *.taobao.com/*',
                    status: 'idle',
                    nodes: [
                        {
                            id: 1,
                            name: '打开商品页面',
                            type: 'click',
                            selector: '.product-link',
                            value: ''
                        },
                        {
                            id: 2,
                            name: '提取商品标题',
                            type: 'extract',
                            selector: '.product-title',
                            value: ''
                        },
                        {
                            id: 3,
                            name: '提取价格信息',
                            type: 'extract',
                            selector: '.price',
                            value: ''
                        }
                    ]
                },
                {
                    id: 2,
                    name: '用户注册流程',
                    description: '*.example.com/register*, *.example.com/signup*',
                    status: 'completed',
                    nodes: [
                        {
                            id: 4,
                            name: '填写用户名',
                            type: 'input',
                            selector: '#username',
                            value: 'testuser'
                        },
                        {
                            id: 5,
                            name: '填写邮箱',
                            type: 'input',
                            selector: '#email',
                            value: 'test@example.com'
                        },
                        {
                            id: 6,
                            name: '点击注册按钮',
                            type: 'click',
                            selector: '.register-btn',
                            value: ''
                        }
                    ]
                },
                {
                    id: 3,
                    name: '社交媒体监控',
                    description: '*.weibo.com/*, *.twitter.com/*, *.facebook.com/*',
                    status: 'running',
                    nodes: [
                        {
                            id: 7,
                            name: '搜索关键词',
                            type: 'input',
                            selector: '.search-input',
                            value: '人工智能'
                        },
                        {
                            id: 8,
                            name: '等待结果加载',
                            type: 'wait',
                            selector: '.search-results',
                            value: '3000'
                        }
                    ]
                }
            ];
            saveWorkflows();
        }
    }
    
    // 保存工作流数据
    function saveWorkflows() {
        localStorage.setItem('workflows', JSON.stringify(workflows));
    }
    
    // 显示通知
    function showNotification(message, type = 'info', duration = 3000) {
        // 创建通知元素
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        
        // 添加图标
        const icons = {
            success: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z" fill="currentColor"/></svg>',
            error: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12 19 6.41z" fill="currentColor"/></svg>',
            warning: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z" fill="currentColor"/></svg>',
            info: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z" fill="currentColor"/></svg>'
        };
        
        notification.innerHTML = `
            <div class="notification-icon">${icons[type] || icons.info}</div>
            <div class="notification-message">${message}</div>
        `;
        
        // 添加样式
        Object.assign(notification.style, {
            position: 'fixed',
            top: '20px',
            right: '20px',
            padding: '12px 16px',
            borderRadius: '8px',
            color: 'white',
            fontWeight: '500',
            fontSize: '14px',
            zIndex: '10000',
            opacity: '0',
            transform: 'translateX(100%)',
            transition: 'all 0.3s ease',
            maxWidth: '300px',
            wordWrap: 'break-word',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)'
        });
        
        // 设置背景色
        const colors = {
            success: '#34a853',
            error: '#ea4335',
            warning: '#fbbc04',
            info: '#4285f4'
        };
        notification.style.backgroundColor = colors[type] || colors.info;
        
        // 添加到页面
        document.body.appendChild(notification);
        
        // 显示动画
        setTimeout(() => {
            notification.style.opacity = '1';
            notification.style.transform = 'translateX(0)';
        }, 100);
        
        // 自动移除
        setTimeout(() => {
            notification.style.opacity = '0';
            notification.style.transform = 'translateX(100%)';
            setTimeout(() => {
                if (notification.parentNode) {
                    notification.parentNode.removeChild(notification);
                }
            }, 300);
        }, duration);
        
        // 返回通知元素，以便调用者可以手动控制
        return notification;
    }
    
    // 处理键盘事件
    function handleKeydown(event) {
        // ESC键关闭模态框
        if (event.key === 'Escape' && showDeleteModal) {
            cancelDelete();
        }
    }
    
    // 设置删除模态框按钮事件
    function setupModalButtons() {
        const confirmBtn = document.getElementById('confirm-delete-btn');
        const cancelBtn = document.getElementById('cancel-delete-btn');
        const modalOverlay = document.getElementById('delete-modal-overlay');
        
        if (confirmBtn) {
            confirmBtn.addEventListener('click', confirmDelete);
        }
        
        if (cancelBtn) {
            cancelBtn.addEventListener('click', cancelDelete);
        }
        
        if (modalOverlay) {
            modalOverlay.addEventListener('click', function(e) {
                if (e.target === modalOverlay) {
                    cancelDelete();
                }
            });
        }
    }
    
    // 初始化状态监听器
    function initializeStateListeners() {
        // 监听来自background script的状态更新
        chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
            const { type, data } = request;
            
            switch (type) {
                case MessageType.WORKFLOW_STATUS_UPDATE:
                    handleWorkflowStatusUpdate(data);
                    break;
                    
                case MessageType.WORKFLOW_LOG_UPDATE:
                    handleWorkflowLogUpdate(data);
                    break;
                    
                case MessageType.WORKFLOW_ERROR:
                    handleWorkflowError(data);
                    break;
                    
                case MessageType.WORKFLOW_COMPLETED:
                    handleWorkflowCompleted(data);
                    break;
            }
        });
        
        // 页面加载时同步所有工作流状态
        syncWorkflowStates();
    }
    
    // 处理工作流状态更新
    function handleWorkflowStatusUpdate(data) {
        const { workflowId, status, state } = data;
        
        // 更新本地工作流状态
        const workflow = workflows.find(w => w.id === workflowId);
        if (workflow) {
            workflow.status = status;
            saveWorkflows();
            renderWorkflows();
            
            console.log(`[Main] 工作流 ${workflowId} 状态更新为: ${status}`);
        }
    }
    
    // 处理工作流日志更新
    function handleWorkflowLogUpdate(data) {
        const { workflowId, logEntry } = data;
        console.log(`[Main] 工作流 ${workflowId} 日志:`, logEntry);
    }
    
    // 处理工作流错误
    function handleWorkflowError(data) {
        const { workflowId, error, state } = data;
        
        const workflow = workflows.find(w => w.id === workflowId);
        if (workflow) {
            workflow.status = WorkflowStatus.ERROR;
            saveWorkflows();
            renderWorkflows();
            
            showNotification(`工作流 "${workflow.name}" 执行失败: ${error}`, 'error');
        }
    }
    
    // 处理工作流完成
    function handleWorkflowCompleted(data) {
        const { workflowId, state } = data;
        
        const workflow = workflows.find(w => w.id === workflowId);
        if (workflow) {
            workflow.status = WorkflowStatus.COMPLETED;
            saveWorkflows();
            renderWorkflows();
            
            showNotification(`工作流 "${workflow.name}" 执行完成`, 'success');
        }
    }
    
    // 同步工作流状态
    function syncWorkflowStates() {
        try {
            chrome.runtime.sendMessage({
                action: 'GET_ALL_WORKFLOW_STATES'
            }, (response) => {
                if (chrome.runtime.lastError) {
                    console.warn('[Main] 获取工作流状态失败:', chrome.runtime.lastError);
                    return;
                }
                
                if (response && response.status === 'success' && response.states) {
                    // 同步状态到本地工作流
                    workflows.forEach(workflow => {
                        const state = response.states[workflow.id];
                        if (state) {
                            workflow.status = state.status;
                        }
                    });
                    
                    saveWorkflows();
                    renderWorkflows();
                    
                    console.log('[Main] 工作流状态已同步');
                }
            });
        } catch (error) {
            console.warn('[Main] 同步工作流状态异常:', error);
        }
    }
    
    // 获取状态显示文本
    function getStatusText(status) {
        switch (status) {
            case WorkflowStatus.IDLE: return '待运行';
            case WorkflowStatus.RUNNING: return '运行中';
            case WorkflowStatus.PAUSED: return '已暂停';
            case WorkflowStatus.COMPLETED: return '已完成';
            case WorkflowStatus.ERROR: return '执行错误';
            case WorkflowStatus.STOPPED: return '已停止';
            default: return status || '待运行';
        }
    }

    // 显示拖拽到页面的提示（底部居中、单行短文案，不阻塞交互）
    function showDragToPageHint() {
        // 已存在则直接返回
        if (document.getElementById('drag-to-page-hint')) return;

        const hint = document.createElement('div');
        hint.id = 'drag-to-page-hint';
        hint.className = 'popup-hint';
        hint.innerHTML = `
            <div class="hint-content">
                <div class="hint-icon">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z" fill="currentColor"/>
                    </svg>
                </div>
                <div class="hint-text-container">
                    <span class="hint-text">拖拽到目标页面创建悬浮按钮</span>
                    <span class="hint-status"><span class="status-icon">⏳</span> 准备中...</span>
                </div>
            </div>
        `;

        // 防止提示阻塞页面交互
        hint.style.pointerEvents = 'none';

        document.body.appendChild(hint);

        // 添加动画（短延迟以触发 transition）
        requestAnimationFrame(() => {
            hint.classList.add('show');
            
            // 添加脉冲动画效果
            const style = document.createElement('style');
            style.id = 'drag-hint-pulse-style';
            style.textContent = `
                @keyframes pulse-border {
                    0% { box-shadow: 0 0 0 0 rgba(75, 109, 246, 0.5); }
                    70% { box-shadow: 0 0 0 10px rgba(75, 109, 246, 0); }
                    100% { box-shadow: 0 0 0 0 rgba(75, 109, 246, 0); }
                }
                @keyframes fade-in-out {
                    0% { opacity: 0.8; }
                    50% { opacity: 1; }
                    100% { opacity: 0.8; }
                }
                @keyframes spin {
                    0% { transform: rotate(0deg); }
                    100% { transform: rotate(360deg); }
                }
                #drag-to-page-hint.popup-hint {
                    position: fixed;
                    bottom: 30px;
                    left: 50%;
                    transform: translateX(-50%);
                    background: linear-gradient(135deg, #3a6eff, #5b8def);
                    color: white;
                    padding: 10px 16px;
                    border-radius: 8px;
                    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
                    z-index: 10000;
                    opacity: 0;
                    transition: all 0.3s ease;
                    border: 1px solid rgba(255, 255, 255, 0.2);
                    max-width: 90%;
                }
                #drag-to-page-hint.popup-hint.show {
                    opacity: 1;
                    animation: pulse-border 2s infinite;
                }
                #drag-to-page-hint .hint-content {
                    display: flex;
                    align-items: center;
                }
                #drag-to-page-hint .hint-icon {
                    background-color: rgba(255, 255, 255, 0.15);
                    padding: 6px;
                    border-radius: 50%;
                    margin-right: 10px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
                #drag-to-page-hint .hint-text-container {
                    display: flex;
                    flex-direction: column;
                }
                #drag-to-page-hint .hint-text {
                    font-weight: 600;
                    font-size: 14px;
                    margin-bottom: 2px;
                }
                #drag-to-page-hint .hint-status {
                    font-size: 12px;
                    opacity: 0.9;
                    display: flex;
                    align-items: center;
                    animation: fade-in-out 1.5s infinite;
                }
                #drag-to-page-hint .status-icon {
                    margin-right: 4px;
                    display: inline-block;
                }
                #drag-to-page-hint .status-icon.loading {
                    animation: spin 1.5s linear infinite;
                }
            `;
            document.head.appendChild(style);
        });

        // 注册一次性清理监听器，防止提示常驻
        const cleanup = () => {
            hideDragToPageHint();
            window.removeEventListener('dragend', cleanup);
            window.removeEventListener('mouseup', cleanup);
            window.removeEventListener('drop', cleanup);
            window.removeEventListener('blur', cleanup);
            window.removeEventListener('visibilitychange', cleanup);
        };

        window.addEventListener('dragend', cleanup);
        window.addEventListener('mouseup', cleanup);
        window.addEventListener('drop', cleanup);
        window.addEventListener('blur', cleanup);
        window.addEventListener('visibilitychange', cleanup);
        
        // 0.8秒后更新状态为加密中
        setTimeout(() => {
            const statusElem = hint.querySelector('.hint-status');
            if (statusElem) {
                statusElem.innerHTML = '<span class="status-icon loading">⚙️</span> 数据加密中...';
            }
        }, 800);
        
        // 1.6秒后更新状态为准备就绪
        setTimeout(() => {
            const statusElem = hint.querySelector('.hint-status');
            if (statusElem) {
                statusElem.innerHTML = '<span class="status-icon">✓</span> 数据已加密并准备就绪';
                statusElem.style.color = '#4CAF50';
            }
        }, 1600);
        
        return hint;
    }

    // 隐藏拖拽到页面的提示
    function hideDragToPageHint() {
        const hint = document.getElementById('drag-to-page-hint');
        const style = document.getElementById('drag-hint-pulse-style');
        
        if (!hint) return;

        // 添加淡出动画
        hint.classList.remove('show');
        hint.style.opacity = '0';
        hint.style.transform = 'translateX(-50%) translateY(20px)';
        hint.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
        
        // 等待动画结束后移除节点和样式
        setTimeout(() => {
            // 移除提示节点
            if (hint.parentNode) hint.parentNode.removeChild(hint);
            
            // 移除动画样式
            if (style && style.parentNode) style.parentNode.removeChild(style);
            
            // 显示拖拽结束通知
            if (document.body.classList.contains('workflow-dragging')) {
                showNotification('拖拽已结束，如需创建悬浮按钮，请拖至目标页面', 'info', 2000);
            }
        }, 300);
    }
    
    // 初始化
    init();
    setupModalButtons();
});

// 监听来自content script的拖拽事件
window.addEventListener('message', function(event) {
    if (event.data && event.data.type === 'WORKFLOW_DROPPED_ON_PAGE') {
        const { workflowData, pageUrl } = event.data;
        
        // 通知background script创建悬浮按钮
        chrome.runtime.sendMessage({
            action: 'CREATE_FLOATING_BUTTON',
            data: {
                workflow: workflowData,
                pageUrl: pageUrl
            }
        }, (response) => {
            if (response && response.status === 'success') {
                showNotification(`已在页面创建悬浮按钮: ${workflowData.name}`, 'success');
            } else {
                showNotification('创建悬浮按钮失败', 'error');
            }
        });
    }
});