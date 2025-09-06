/**
 * 工作流详情页面
 * 使用依赖注入容器管理依赖关系
 */
import { DependencyContainer, WorkflowDIConfig } from './workflow/dependency-container.js';
import { workflowStateManager, MessageType, WorkflowStatus } from './workflow-state-manager.js';

// 应用状态
let workflowId = null;
let workflow = {
    id: 0,
    name: '',
    description: '',
    status: 'idle',
    nodes: []
};
let logs = [];
let nodesIframeLoaded = false;
let variablesIframeLoaded = false;
let logsIframeLoaded = false;
let activeTab = 'nodes';
let variables = {};

// 依赖注入容器
let container = null;

// 调试状态管理
const debugState = {
    isDebugging: false,
    isPaused: false,
    currentNode: null,
    breakpoints: new Set(),
    variables: new Map(),
    executionStack: []
};

// 当DOM加载完成后初始化应用
document.addEventListener('DOMContentLoaded', function() {
    init();
    initializeStateListeners();
    initializeDebugPanel();
});

// 初始化
function init() {
    // 从URL参数获取工作流ID
    const urlParams = new URLSearchParams(window.location.search);
    workflowId = parseInt(urlParams.get('id'));
    
    if (!workflowId) {
        alert('未找到工作流ID，将返回主页');
        goBack();
        return;
    }
    
    // 配置依赖注入容器
    container = new DependencyContainer();
    WorkflowDIConfig.configure(container, {
        workflowId,
        workflow,
        variables,
        logs,
        notifyCallback: notifyIframe
    });
    
    // 加载工作流数据
    loadWorkflow();
    
    // 加载日志数据
    loadLogs();
    
    // 设置iframe的src属性
    setupIframes();
    
    // 添加事件监听器
    setupEventListeners();
    
    // 加载自动注入设置
    loadAutoInjectSetting();
    
    // 添加消息监听器，用于与嵌套页面通信
    window.addEventListener('message', handleMessage);
}

// 统一的iframe通知函数
function notifyIframe(targetIframe, message) {
    try {
        const communicationManager = container.resolve('CommunicationManager');
        communicationManager.notifyIframe(targetIframe, message);
    } catch (error) {
        // 向后兼容：如果容器不可用，使用直接的 postMessage
        console.warn('CommunicationManager not available, falling back to direct postMessage:', error);
        if (targetIframe && targetIframe.contentWindow) {
            targetIframe.contentWindow.postMessage(message, '*');
        }
    }
}

// 设置iframe的src属性
function setupIframes() {
    const nodesIframe = document.getElementById('nodes-iframe');
    const variablesIframe = document.getElementById('variables-iframe');
    const logsIframe = document.getElementById('logs-iframe');
    
    if (nodesIframe) {
        nodesIframe.src = `./workflow-nodes.html?id=${workflowId}`;
    }
    
    if (variablesIframe) {
        variablesIframe.src = `./workflow-variables.html?id=${workflowId}`;
    }
    
    if (logsIframe) {
        logsIframe.src = `./workflow-logs.html?id=${workflowId}`;
    }
}

// 设置事件监听器
function setupEventListeners() {
    // 返回按钮
    const backBtn = document.getElementById('btn-back');
    if (backBtn) {
        backBtn.addEventListener('click', goBack);
    }
    
    // 停止按钮
    const stopBtn = document.getElementById('btn-stop');
    if (stopBtn) {
        stopBtn.addEventListener('click', forceStopWorkflow);
    }
    
    // 运行按钮
    const runBtn = document.getElementById('btn-run');
    if (runBtn) {
        runBtn.addEventListener('click', runWorkflow);
    }
    

    
    // 工作流名称输入框
    const titleInput = document.getElementById('workflow-title');
    if (titleInput) {
        titleInput.addEventListener('input', function(e) {
            workflow.name = e.target.value;
            saveWorkflow();
        });
    }
    
    // 匹配网址输入框
    const descriptionInput = document.getElementById('workflow-description');
    if (descriptionInput) {
        descriptionInput.addEventListener('input', function(e) {
            workflow.description = e.target.value;
            saveWorkflow();
        });
    }
    
    // 标签页切换按钮
    const nodeTabBtn = document.getElementById('tab-nodes');
    const variablesTabBtn = document.getElementById('tab-variables');
    const logsTabBtn = document.getElementById('tab-logs');
    
    if (nodeTabBtn) {
        nodeTabBtn.addEventListener('click', () => switchTab('nodes'));
    }
    
    if (variablesTabBtn) {
        variablesTabBtn.addEventListener('click', () => switchTab('variables'));
    }
    
    if (logsTabBtn) {
        logsTabBtn.addEventListener('click', () => switchTab('logs'));
    }
    
    // 自动注入悬浮按钮开关
    const autoInjectSwitch = document.getElementById('auto-inject-switch');
    if (autoInjectSwitch) {
        autoInjectSwitch.addEventListener('change', function(e) {
            const isEnabled = e.target.checked;
            saveAutoInjectSetting(isEnabled);
            if (isEnabled) {
                enableAutoInject();
            } else {
                disableAutoInject();
            }
        });
        
        // 加载保存的设置
        loadAutoInjectSetting();
    }
}

// 处理来自嵌套页面的消息
function handleMessage(event) {
    const message = event.data;
    
    // 确保消息与当前工作流相关
    if (message.workflowId && parseInt(message.workflowId) !== workflowId) {
        return;
    }
    
    switch (message.type) {
        case 'NODES_PAGE_LOADED':
            nodesIframeLoaded = true;
            sendNodesToIframe();
            break;
            
        case 'VARIABLES_PAGE_LOADED':
            variablesIframeLoaded = true;
            sendVariablesToIframe();
            break;
            
        case 'LOGS_PAGE_LOADED':
            logsIframeLoaded = true;
            sendLogsToIframe();
            break;
            
        case 'NODE_DELETED':
            if (message.index !== undefined) {
                handleNodeDeleted(message.index, message.nodeName);
            }
            break;
            
        case 'NODE_DELETE_FAILED':
            // 增强错误处理，显示更详细的错误信息
            if (message.error) {
                addLog('error', `删除节点失败: ${message.error}`);
            } else if (message.nodeName) {
                addLog('warning', `删除节点失败: ${message.nodeName} (索引: ${message.index})`);
            } else {
                addLog('error', `删除节点失败: 无效的节点索引 ${message.index}`);
            }
            break;
            
        case 'NODE_UPDATED':
            handleNodeUpdated(message.node);
            break;
            
        case 'NODES_UPDATED':
            if (message.nodes) {
                workflow.nodes = message.nodes;
                saveWorkflowToStorage(); // 只保存到localStorage，不触发iframe更新
                // 立即发送更新后的数据到iframe
                sendNodesToIframe();
            }
            break;
            
        case 'VARIABLE_ADDED':
            handleVariableAdded(message.name, message.value);
            break;
            
        case 'VARIABLE_RENAMED':
            handleVariableRenamed(message.oldName, message.newName);
            break;
            
        case 'VARIABLE_UPDATED':
            handleVariableUpdated(message.name, message.value);
            break;
            
        case 'VARIABLE_REMOVED':
            handleVariableRemoved(message.name);
            break;
            
        case 'VARIABLES_UPDATED':
            if (message.variables) {
                variables = message.variables;
                saveVariables();
            }
            break;
            
        case 'LOGS_CLEARED':
            clearLogs();
            break;
            
        case 'REQUEST_WORKFLOW_LIST':
            // 获取所有工作流列表并发送回iframe
            const workflowsJson = localStorage.getItem('workflows');
            if (workflowsJson) {
                const workflows = JSON.parse(workflowsJson);
                const nodesIframe = document.getElementById('nodes-iframe');
                if (nodesIframe) {
                    notifyIframe(nodesIframe, {
                        type: 'WORKFLOW_LIST_RESPONSE',
                        workflows: workflows.filter(w => w.id !== workflowId)
                    });
                }
            }
            break;
            
        case 'CREATE_SUB_WORKFLOW':
            // 创建新的工作流
            if (message.name) {
                createNewWorkflow(message.name, message.matchUrl, message.nodeId);
            }
            break;
            
        case 'SELECT_SUBWORKFLOW':
            // 选择现有工作流作为子工作流
            if (message.selectedWorkflowId && message.parentNodeId) {
                linkSubWorkflow(message.selectedWorkflowId, message.parentNodeId, message.branch);
            }
            break;
    
        case 'RUN_NODE':
            // 运行单个节点
            if (message.node) {
                runSingleNode(message.node);
            }
            break;

        case 'PICK_ELEMENT':
            // 修复：通过background.js转发元素选择请求
            if (message.data) {
                chrome.runtime.sendMessage({
                    action: 'PICK_ELEMENT',
                    data: message.data
                }).catch(err => {
                    console.log('Could not send PICK_ELEMENT message:', err);
                });
            }
            break;

        case 'ELEMENT_SELECTED':
            // 直接转发到 nodes iframe，移除错误的监听器嵌套
            if (message.data) {
                const nodesIframe = document.getElementById('nodes-iframe');
                if (nodesIframe) {
                    notifyIframe(nodesIframe, {
                        type: 'ELEMENT_SELECTED',
                        data: message.data,
                        workflowId: workflowId
                    });
                }
            }
            break;
    }
}

// 创建子工作流
function createSubWorkflow(name, parentNodeId, branch) {
    const workflowsJson = localStorage.getItem('workflows');
    if (workflowsJson) {
        const workflows = JSON.parse(workflowsJson);
        
        // 创建新工作流
        const newWorkflow = {
            id: Date.now(),
            name: name,
            description: '子工作流',
            status: 'idle',
            nodes: [],
            isSubWorkflow: true,
            parentWorkflowId: workflowId
        };
        
        // 添加到工作流列表
        workflows.push(newWorkflow);
        
        // 保存工作流列表
        localStorage.setItem('workflows', JSON.stringify(workflows));
        
        // 通知iframe子工作流创建成功
        const nodesIframe = document.getElementById('nodes-iframe');
        if (nodesIframe) {
            notifyIframe(nodesIframe, {
                type: 'SUBWORKFLOW_CREATED',
                workflowId: workflowId,
                subWorkflowId: newWorkflow.id,
                parentNodeId: parentNodeId,
                branch: branch
            });
        }
        
        // 添加日志
        addLog('success', `创建了子工作流: ${name}`);
    }
}

// 链接现有工作流作为子工作流
function linkSubWorkflow(selectedWorkflowId, parentNodeId, branch) {
    // 通知iframe子工作流选择成功
    const nodesIframe = document.getElementById('nodes-iframe');
    if (nodesIframe) {
        notifyIframe(nodesIframe, {
            type: 'SUBWORKFLOW_SELECTED',
            workflowId: workflowId,
            subWorkflowId: selectedWorkflowId,
            parentNodeId: parentNodeId,
            branch: branch
        });
    }
    
    // 添加日志
    addLog('info', `选择了子工作流 ID: ${selectedWorkflowId}`);
}

// 发送节点数据到iframe
function sendNodesToIframe() {
    console.log('=== 开始发送节点数据到iframe ===');
    console.log('nodesIframeLoaded状态:', nodesIframeLoaded);
    
    if (!nodesIframeLoaded) {
        console.log('iframe未加载，跳过发送');
        return;
    }
    
    const nodesIframe = document.getElementById('nodes-iframe');
    console.log('找到iframe元素:', !!nodesIframe);
    
    if (nodesIframe) {
        console.log('当前工作流数据:', workflow);
        console.log('节点数组:', workflow.nodes);
        console.log('节点数量:', workflow.nodes ? workflow.nodes.length : 0);
        console.log('workflowId:', workflowId, '类型:', typeof workflowId);
        
        const messageData = {
            type: 'UPDATE_NODES',
            workflowId: workflowId,
            nodes: JSON.parse(JSON.stringify(workflow.nodes))
        };
        
        console.log('准备发送的完整消息:', JSON.stringify(messageData, null, 2));
        
        notifyIframe(nodesIframe, messageData);
        console.log('=== 消息已发送到iframe ===');
    } else {
        console.log('iframe不可用');
    }
}

// 发送变量数据到iframe
function sendVariablesToIframe() {
    if (!variablesIframeLoaded) return;
    
    const variablesIframe = document.getElementById('variables-iframe');
    if (variablesIframe) {
        notifyIframe(variablesIframe, {
            type: 'UPDATE_VARIABLES',
            workflowId: workflowId,
            variables: JSON.parse(JSON.stringify(variables))
        });
    }
}

// 发送日志数据到iframe
function sendLogsToIframe() {
    if (!logsIframeLoaded) return;
    
    const logsIframe = document.getElementById('logs-iframe');
    if (logsIframe) {
        notifyIframe(logsIframe, {
            type: 'UPDATE_LOGS',
            workflowId: workflowId,
            logs: JSON.parse(JSON.stringify(logs))
        });
    }
}

// 处理节点删除消息
function handleNodeDeleted(index, nodeName) {
    try {
        // 使用传入的节点名称，如果不存在则使用默认值
        const displayName = nodeName || '未命名节点';
        
        // 检查索引是否有效且节点存在
        if (index >= 0 && index < workflow.nodes.length) {
            workflow.nodes.splice(index, 1);
            saveWorkflow();
            addLog('warning', `已删除节点: ${displayName}`);
        } else {
            // 如果节点不在数组中，可能是新添加但未保存的节点
            // 不需要从数组中删除，只需记录日志
            console.log(`节点索引 ${index} 不在工作流节点数组中，可能是未保存的节点`);
            addLog('info', `已删除未保存的节点: ${displayName}`);
            
            // 确保节点iframe知道这个操作已经成功处理
            const nodesIframe = document.getElementById('nodes-iframe');
            if (nodesIframe) {
                notifyIframe(nodesIframe, {
                    type: 'NODE_DELETE_CONFIRMED',
                    index: index,
                    workflowId: workflowId
                });
            }
        }
    } catch (error) {
        // 捕获任何可能的错误
        console.error('删除节点时出错:', error);
        addLog('error', '删除节点时出错: ' + error.message);
    }
}

// 处理节点更新消息
function handleNodeUpdated(updatedNode) {
    const index = workflow.nodes.findIndex(node => node.id === updatedNode.id);
    if (index !== -1) {
        workflow.nodes[index] = updatedNode;
        // 只保存到localStorage，不重新发送到iframe
        saveWorkflowToStorage();
    }
}

// 保存工作流数据到localStorage（不触发iframe更新）
function saveWorkflowToStorage() {
    const workflowsJson = localStorage.getItem('workflows');
    if (workflowsJson) {
        const workflows = JSON.parse(workflowsJson);
        const index = workflows.findIndex(w => w.id === workflowId);
        
        if (index !== -1) {
            workflows[index] = workflow;
            localStorage.setItem('workflows', JSON.stringify(workflows));
            
            // 更新页面上的工作流信息
            updateWorkflowInfo();
            // 不调用 sendNodesToIframe()，避免重新渲染
        }
    }
}

// 保存工作流数据（完整版本，用于手动保存等场景）
function saveWorkflow() {
    saveWorkflowToStorage();
    // 只在需要时才重新发送到iframe
    sendNodesToIframe();
}

// 处理变量添加消息
function handleVariableAdded(name, value) {
    variables[name] = value;
    saveVariables();
    addLog('info', `添加了变量: ${name}`);
}

// 处理变量重命名消息
function handleVariableRenamed(oldName, newName) {
    const value = variables[oldName];
    delete variables[oldName];
    variables[newName] = value;
    saveVariables();
    addLog('info', `重命名变量: ${oldName} -> ${newName}`);
}

// 处理变量更新消息
function handleVariableUpdated(name, value) {
    variables[name] = value;
    saveVariables();
}

// 处理变量删除消息
function handleVariableRemoved(name) {
    delete variables[name];
    saveVariables();
    addLog('warning', `删除了变量: ${name}`);
}

// 加载工作流数据
function loadWorkflow() {
    console.log('开始加载工作流数据');
    // 从localStorage获取工作流数据
    const workflowsJson = localStorage.getItem('workflows');
    if (workflowsJson) {
        const workflows = JSON.parse(workflowsJson);
        const foundWorkflow = workflows.find(w => w.id === workflowId);
        
        if (foundWorkflow) {
            workflow = foundWorkflow;
            console.log('工作流数据加载成功:', workflow);
            console.log('节点数量:', workflow.nodes ? workflow.nodes.length : 0);
            
            // 确保nodes数组存在
            if (!workflow.nodes) {
                workflow.nodes = [];
                console.log('初始化空的nodes数组');
            }
            
            // 加载变量数据
            variables = workflow.variables || {};
            
            // 更新页面上的工作流信息
            updateWorkflowInfo();
            
            // 如果节点iframe已加载，则发送节点数据
            sendNodesToIframe();
        } else {
            console.log('未找到指定工作流');
            alert('未找到指定工作流，将返回主页');
            goBack();
        }
    } else {
        console.log('localStorage中没有工作流数据');
        alert('未找到工作流数据，将返回主页');
        goBack();
    }
}

// 更新页面上的工作流信息
function updateWorkflowInfo() {
    const titleElement = document.getElementById('workflow-title');
    const descriptionElement = document.getElementById('workflow-description');
    const statusElement = document.getElementById('workflow-status');
    
    if (titleElement) {
        titleElement.value = workflow.name || '';
    }
    
    if (descriptionElement) {
        descriptionElement.value = workflow.description || '';
    }
    
    if (statusElement) {
        statusElement.textContent = getStatusText(workflow.status);
        statusElement.className = `status-badge ${workflow.status}`;
    }
}

// 加载日志数据
function loadLogs() {
    // 从localStorage获取日志数据
    const logsKey = `workflow_logs_${workflowId}`;
    const logsJson = localStorage.getItem(logsKey);
    
    if (logsJson) {
        logs = JSON.parse(logsJson);
    }
    
    // 如果日志iframe已加载，则发送日志数据
    sendLogsToIframe();
}

// 保存所有工作流数据（包括节点和变量）
function saveAllWorkflowData() {
    // 防止重复点击或与其他操作冲突
    const saveBtn = document.getElementById('btn-save');
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = '保存中...';
    }
    
    // 请求各个iframe发送最新数据
    requestLatestData();
    
    // 延迟足够时间确保数据已更新（增加到500毫秒）
    setTimeout(() => {
        // 保存工作流数据
        saveWorkflow();
        
        // 保存变量数据
        saveVariables();
        
        // 添加保存日志
        addLog('success', '已保存所有工作流配置');
        
        // 显示保存成功提示
        showSaveSuccessMessage();
        
        // 恢复按钮状态
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = '保存';
        }
    }, 500); // 增加等待时间，确保iframe有足够时间响应
}

// 请求各个iframe发送最新数据
function requestLatestData() {
    // 请求节点iframe发送最新数据
    const nodesIframe = document.getElementById('nodes-iframe');
    if (nodesIframe) {
        notifyIframe(nodesIframe, {
            type: 'REQUEST_LATEST_NODES',
            workflowId: workflowId
        });
    }
    
    // 请求变量iframe发送最新数据
    const variablesIframe = document.getElementById('variables-iframe');
    if (variablesIframe) {
        notifyIframe(variablesIframe, {
            type: 'REQUEST_LATEST_VARIABLES',
            workflowId: workflowId
        });
    }
}

// 显示保存成功提示
function showSaveSuccessMessage() {
    // 创建提示元素
    const message = document.createElement('div');
    message.className = 'save-success-message';
    message.textContent = '保存成功！';
    message.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: #4CAF50;
        color: white;
        padding: 10px 20px;
        border-radius: 4px;
        z-index: 1000;
        font-size: 14px;
        box-shadow: 0 2px 8px rgba(0,0,0,0.2);
    `;
    
    document.body.appendChild(message);
    
    // 3秒后自动移除
    setTimeout(() => {
        if (message.parentNode) {
            message.parentNode.removeChild(message);
        }
    }, 3000);
}

// 保存变量数据
function saveVariables() {
    // 将变量保存到工作流对象中
    workflow.variables = variables;
    saveWorkflow();
    
    // 更新变量iframe
    sendVariablesToIframe();
}

// 保存日志数据
function saveLogs() {
    const logsKey = `workflow_logs_${workflowId}`;
    localStorage.setItem(logsKey, JSON.stringify(logs));
}

// 添加日志
function addLog(type, message) {
    const log = {
        time: new Date().toLocaleString(),
        type: type,
        message: message
    };
    
    logs.push(log);
    saveLogs();
    
    // 更新日志iframe
    sendLogsToIframe();
}

// 清除日志
function clearLogs() {
    logs = [];
    saveLogs();
    
    // 更新日志iframe
    sendLogsToIframe();
}

// 运行工作流
function runWorkflow() {
    if (workflow.nodes.length === 0) {
        alert('工作流没有节点，无法运行');
        return;
    }
    
    // 检查是否有断点设置
    const hasBreakpoints = debugState.breakpoints.size > 0;
    
    // 如果有断点，自动进入调试模式
    if (hasBreakpoints && !debugState.isDebugging) {
        // 展开调试面板
        const debugPanel = document.getElementById('debug-panel');
        if (debugPanel) {
            debugPanel.style.display = 'block';
        }
        
        // 启动调试模式
        startDebugMode();
        addLog('info', '检测到断点，自动进入调试模式');
        return;
    }
    
    // 如果已经在调试模式，则继续调试执行
    if (debugState.isDebugging) {
        if (debugState.isPaused) {
            resumeDebugExecution();
        } else {
            addLog('warning', '工作流已在调试模式运行中');
        }
        return;
    }
    
    // 正常运行模式
    chrome.runtime.sendMessage({
        action: MessageType.START_WORKFLOW,
        data: {
            workflowId: workflowId,
            workflow: workflow,
            debugMode: false
        }
    }, (response) => {
        if (chrome.runtime.lastError) {
            console.error('Failed to start workflow:', chrome.runtime.lastError);
            addLog('error', `启动工作流失败: ${chrome.runtime.lastError.message}`);
            return;
        }
        
        if (response && response.status === 'success') {
            addLog('info', `工作流 "${workflow.name}" 开始运行`);
        } else {
            addLog('error', `启动工作流失败: ${response?.message || '未知错误'}`);
        }
    }).catch(error => {
        console.error('Failed to start workflow:', error);
        addLog('error', `启动工作流失败: ${error.message}`);
    });
    
    addLog('info', '工作流开始运行（正常模式）');
}

// 停止工作流
function stopWorkflow() {
    chrome.runtime.sendMessage({
        action: MessageType.STOP_WORKFLOW,
        data: {
            workflowId: workflowId
        }
    }, (response) => {
        if (chrome.runtime.lastError) {
            console.error('Failed to stop workflow:', chrome.runtime.lastError);
            addLog('error', `停止工作流失败: ${chrome.runtime.lastError.message}`);
            return;
        }
        
        if (response && response.status === 'success') {
            addLog('info', '工作流已停止');
        } else {
            addLog('error', `停止工作流失败: ${response?.message || '未知错误'}`);
        }
    }).catch(error => {
        console.error('Failed to stop workflow:', error);
        addLog('error', `停止工作流失败: ${error.message}`);
    });
}

// 强制停止工作流并重置状态
function forceStopWorkflow() {
    // 发送停止消息
    chrome.runtime.sendMessage({
        type: MessageType.STOP_WORKFLOW,
        data: {
            workflowId: workflowId
        }
    }).then(() => {
        // 强制重置工作流状态
        resetWorkflow();
        addLog('warning', '工作流已强制停止并重置');
    }).catch(error => {
        console.error('Failed to force stop workflow:', error);
        // 即使停止失败，也要重置本地状态
        resetWorkflow();
        addLog('error', `强制停止工作流失败，但已重置本地状态: ${error.message}`);
    });
}

// 重置工作流
function resetWorkflow() {
    // 清除工作流状态
    workflowStateManager.clearWorkflowState(workflowId);
    workflow.status = 'idle';
    saveWorkflow();
    addLog('info', '工作流已重置');
}

// 获取状态文本
function getStatusText(status) {
    switch (status) {
        case 'idle': return '空闲';
        case 'running': return '运行中';
        case 'completed': return '已完成';
        case 'stopped': return '已停止';
        case 'error': return '错误';
        default: return status;
    }
}

// 切换标签页
function switchTab(tab) {
    activeTab = tab;
    
    // 更新标签页按钮状态
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    
    const activeBtn = document.getElementById(`tab-${tab}`);
    if (activeBtn) {
        activeBtn.classList.add('active');
    }
    
    // 显示对应的iframe - 修复类名
    document.querySelectorAll('.content-container').forEach(container => {
        container.style.display = 'none';
    });
    
    const activeContainer = document.getElementById(`${tab}-container`);
    if (activeContainer) {
        activeContainer.style.display = 'block';
    }
}

// 返回主页
function goBack() {
    window.location.href = 'main.html';
}

// 创建新工作流
function createNewWorkflow(name, matchUrl, nodeId) {
    const workflowsJson = localStorage.getItem('workflows');
    if (workflowsJson) {
        const workflows = JSON.parse(workflowsJson);
        
        // 创建新工作流
        const newWorkflow = {
            id: Date.now(),
            name: name,
            description: '子工作流',
            status: 'idle',
            nodes: [],
            matchUrl: matchUrl || '',
            isSubWorkflow: true,
            parentWorkflowId: workflowId
        };
        
        // 添加到工作流列表
        workflows.push(newWorkflow);
        
        // 保存工作流列表
        localStorage.setItem('workflows', JSON.stringify(workflows));
        
        // 通知iframe子工作流创建成功
        const nodesIframe = document.getElementById('nodes-iframe');
        if (nodesIframe) {
            notifyIframe(nodesIframe, {
                type: 'SUBWORKFLOW_CREATED',
                workflowId: workflowId,
                subWorkflowId: newWorkflow.id,
                parentNodeId: nodeId
            });
        }
        
        // 添加日志
        addLog('success', `创建了子工作流: ${name}`);
    }
}

// 清理资源
window.addEventListener('beforeunload', function() {
    if (container) {
        container.dispose(); // 修复：将 clear() 改为 dispose()
    }
});

// 初始化状态监听器
function initializeStateListeners() {
    // 监听来自background script的消息
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
        switch (message.type) {
            case MessageType.WORKFLOW_STATUS_UPDATE:
                if (message.workflowId === workflowId) {
                    handleWorkflowStatusUpdate(message.status, message.currentNode);
                }
                break;
            case MessageType.WORKFLOW_LOG_UPDATE:
                if (message.workflowId === workflowId) {
                    handleWorkflowLogUpdate(message.log);
                }
                break;
            case MessageType.WORKFLOW_ERROR:
                if (message.workflowId === workflowId) {
                    handleWorkflowError(message.error);
                }
                break;
            case MessageType.WORKFLOW_COMPLETED:
                if (message.workflowId === workflowId) {
                    handleWorkflowCompleted();
                }
                break;
        }
    });
    
    // 页面加载时同步工作流状态
    syncWorkflowState();
}

// 同步工作流状态
function syncWorkflowState() {
    chrome.runtime.sendMessage({
        type: MessageType.GET_WORKFLOW_STATE,
        workflowId: workflowId
    }).then(response => {
        if (response && response.state) {
            const state = response.state;
            workflow.status = state.status;
            
            // 同步日志
            if (state.logs && state.logs.length > 0) {
                state.logs.forEach(log => {
                    addLog(log.level.toLowerCase(), log.message);
                });
            }
            
            // 更新UI
            updateWorkflowInfo();
        }
    }).catch(error => {
        console.error('Failed to sync workflow state:', error);
    });
}

// 处理工作流状态更新
function handleWorkflowStatusUpdate(status, currentNode) {
    workflow.status = status;
    saveWorkflow();
    updateWorkflowInfo();
    
    // 如果有当前执行节点信息，可以在这里处理
    if (currentNode) {
        console.log('Current executing node:', currentNode);
    }
}

// 处理工作流日志更新
function handleWorkflowLogUpdate(log) {
    addLog(log.level.toLowerCase(), log.message);
}

// 处理工作流错误
function handleWorkflowError(error) {
    workflow.status = 'error';
    saveWorkflow();
    updateWorkflowInfo();
    addLog('error', `工作流执行错误: ${error}`);
}

// 处理工作流完成
function handleWorkflowCompleted() {
    workflow.status = 'completed';
    saveWorkflow();
    updateWorkflowInfo();
    addLog('success', '工作流执行完成');
}

// 运行单个节点
async function runSingleNode(node) {
    try {
        // 添加执行开始日志
        addLog('info', `开始执行节点: ${node.type} (${node.id})`);
        
        // 重试机制：尝试多次发送消息
        let lastError = null;
        for (let attempt = 1; attempt <= 3; attempt++) {
            try {
                addLog('info', `尝试执行节点 (第${attempt}次)`);
                
                // 通过background.js发送执行节点的消息
                const response = await chrome.runtime.sendMessage({
                    action: 'EXECUTE_NODE',
                    data: node
                });
                
                // 处理响应
                if (response && response.status === 'success') {
                    const nodeResponse = response.data;
                    if (nodeResponse && nodeResponse.status === 'completed') {
                        addLog('success', `节点执行成功: ${node.type} (${node.id})`);
                        return;
                    } else if (nodeResponse && nodeResponse.status === 'error') {
                        addLog('error', `节点执行失败: ${nodeResponse.message}`);
                        return;
                    } else {
                        addLog('warning', `节点执行状态未知: ${node.type} (${node.id})`);
                        return;
                    }
                } else if (response && response.status === 'error') {
                    throw new Error(response.message);
                } else {
                    throw new Error('未收到有效响应');
                }
                
            } catch (error) {
                lastError = error;
                console.log(`第${attempt}次尝试失败:`, error.message);
                
                if (attempt < 3) {
                    // 等待一段时间后重试
                    await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
                } else {
                    // 最后一次尝试失败，抛出错误
                    throw error;
                }
            }
        }
        
    } catch (error) {
        console.error('运行节点时出错:', error);
        
        // 根据错误类型提供更具体的错误信息
        let errorMessage = error.message;
        if (error.message.includes('Could not establish connection')) {
            errorMessage = '无法连接到页面脚本，请确保页面已完全加载后再试';
        } else if (error.message.includes('Cannot access')) {
            errorMessage = '无法访问此页面，可能是受保护的页面（如Chrome设置页）';
        }
        
        addLog('error', `运行节点失败: ${errorMessage}`);
    }
}

// 自动注入悬浮按钮相关功能

// 保存自动注入设置
function saveAutoInjectSetting(isEnabled) {
    try {
        const settings = {
            workflowId: workflowId,
            autoInject: isEnabled,
            matchUrl: workflow.description || '',
            workflowName: workflow.name || '',
            timestamp: Date.now()
        };
        
        // 保存到localStorage
        const key = `auto_inject_${workflowId}`;
        localStorage.setItem(key, JSON.stringify(settings));
        
        // 同时保存到chrome.storage（如果可用）
        if (typeof chrome !== 'undefined' && chrome.storage) {
            chrome.storage.local.set({ [key]: settings });
        }
        
        console.log('[AutoInject] 保存设置:', settings);
    } catch (error) {
        console.error('[AutoInject] 保存设置失败:', error);
    }
}

// 加载自动注入设置
function loadAutoInjectSetting() {
    try {
        const autoInjectSwitch = document.getElementById('auto-inject-switch');
        if (!autoInjectSwitch) {
            console.warn('[AutoInject] 找不到自动注入开关元素');
            return;
        }
        
        // 优先使用chrome.storage
        if (typeof chrome !== 'undefined' && chrome.storage) {
            chrome.storage.local.get([`autoInject_${workflowId}`], (result) => {
                const autoInjectData = result[`autoInject_${workflowId}`];
                const isEnabled = autoInjectData && autoInjectData.enabled || false;
                autoInjectSwitch.checked = isEnabled;
                console.log('[AutoInject] 从chrome.storage加载设置:', autoInjectData);
                
                // 如果开关是开启状态，启用自动注入
                if (isEnabled) {
                    enableAutoInject();
                }
            });
        } else {
            // 降级到localStorage
            const key = `auto_inject_${workflowId}`;
            const stored = localStorage.getItem(key);
            
            if (stored) {
                const settings = JSON.parse(stored);
                autoInjectSwitch.checked = settings.autoInject || false;
                
                // 如果开关是开启状态，启用自动注入
                if (settings.autoInject) {
                    enableAutoInject();
                }
                console.log('[AutoInject] 从localStorage加载设置:', settings);
            } else {
                autoInjectSwitch.checked = false;
                console.log('[AutoInject] 未找到保存的设置，默认关闭');
            }
        }
    } catch (error) {
        console.error('[AutoInject] 加载设置失败:', error);
    }
}

// 启用自动注入
function enableAutoInject() {
    try {
        // 向background script发送消息，注册自动注入规则
        const message = {
            action: 'ENABLE_AUTO_INJECT',
            workflowId: workflowId,
            matchUrl: workflow.description || '',
            workflowData: {
                id: workflowId,
                name: workflow.name || '',
                description: workflow.description || '',
                nodes: workflow.nodes || []
            }
        };
        
        if (typeof chrome !== 'undefined' && chrome.runtime) {
            chrome.runtime.sendMessage(message, (response) => {
                if (chrome.runtime.lastError) {
                    console.error('[AutoInject] 启用失败:', chrome.runtime.lastError);
                } else {
                    console.log('[AutoInject] 启用成功:', response);
                }
            });
        } else {
            console.warn('[AutoInject] Chrome API不可用，无法启用自动注入');
        }
    } catch (error) {
        console.error('[AutoInject] 启用自动注入失败:', error);
    }
}

// 禁用自动注入
function disableAutoInject() {
    try {
        // 向background script发送消息，移除自动注入规则
        const message = {
            action: 'DISABLE_AUTO_INJECT',
            workflowId: workflowId
        };
        
        if (typeof chrome !== 'undefined' && chrome.runtime) {
            chrome.runtime.sendMessage(message, (response) => {
                if (chrome.runtime.lastError) {
                    console.error('[AutoInject] 禁用失败:', chrome.runtime.lastError);
                } else {
                    console.log('[AutoInject] 禁用成功:', response);
                }
            });
        } else {
            console.warn('[AutoInject] Chrome API不可用，无法禁用自动注入');
        }
    } catch (error) {
        console.error('[AutoInject] 禁用自动注入失败:', error);
    }
}

// 调试面板相关功能

// 初始化调试面板
function initializeDebugPanel() {
    const debugPanel = document.getElementById('debug-panel');
    const debugStart = document.getElementById('debug-start');
    const debugPause = document.getElementById('debug-pause');
    const debugResume = document.getElementById('debug-resume');
    const debugStop = document.getElementById('debug-stop');
    const debugStepOver = document.getElementById('debug-step-over');
    const debugStepInto = document.getElementById('debug-step-into');
    const debugStepOut = document.getElementById('debug-step-out');
    
    // 初始化调试面板为隐藏状态
    if (debugPanel) {
        debugPanel.style.display = 'none';
    }
    
    // 调试控制按钮事件
    if (debugStart) {
        debugStart.addEventListener('click', startDebugMode);
    }
    
    if (debugPause) {
        debugPause.addEventListener('click', pauseDebugExecution);
    }
    
    if (debugResume) {
        debugResume.addEventListener('click', resumeDebugExecution);
    }
    
    if (debugStop) {
        debugStop.addEventListener('click', stopDebugMode);
    }
    
    if (debugStepOver) {
        debugStepOver.addEventListener('click', stepOverNode);
    }
    
    if (debugStepInto) {
        debugStepInto.addEventListener('click', stepIntoNode);
    }
    
    if (debugStepOut) {
        debugStepOut.addEventListener('click', stepOutNode);
    }
    
    // 初始化调试面板状态
     updateDebugPanelState();
     
     // 初始化断点管理
     initializeBreakpointManagement();
 }
 
 // 初始化断点管理
 function initializeBreakpointManagement() {
     const addBreakpointBtn = document.querySelector('.debug-section:first-child .debug-btn-small');
     const clearBreakpointsBtn = document.querySelector('.debug-section:first-child .debug-btn-small:last-child');
     
     if (addBreakpointBtn) {
         addBreakpointBtn.addEventListener('click', showAddBreakpointDialog);
     }
     
     if (clearBreakpointsBtn) {
         clearBreakpointsBtn.addEventListener('click', clearAllBreakpoints);
     }
     
     // 初始化断点列表
     updateBreakpointsList();
 }
 
 // 显示添加断点对话框
 function showAddBreakpointDialog() {
     if (workflow.nodes.length === 0) {
         alert('工作流没有节点，无法添加断点');
         return;
     }
     
     const nodeOptions = workflow.nodes.map(node => 
         `${node.id}: ${node.type} - ${node.name || '未命名'}`
     ).join('\n');
     
     const nodeId = prompt(`请选择要添加断点的节点ID:\n\n${nodeOptions}\n\n请输入节点ID:`);
     
     if (nodeId && workflow.nodes.find(n => n.id === nodeId)) {
         toggleBreakpoint(nodeId);
     } else if (nodeId) {
         alert('无效的节点ID');
     }
 }
 
 // 清除所有断点
 function clearAllBreakpoints() {
     if (debugState.breakpoints.size === 0) {
         alert('没有断点需要清除');
         return;
     }
     
     if (confirm(`确定要清除所有 ${debugState.breakpoints.size} 个断点吗？`)) {
         debugState.breakpoints.clear();
         updateBreakpointsList();
         
         // 通知nodes iframe更新断点显示
         const nodesIframe = document.getElementById('nodes-iframe');
         if (nodesIframe) {
             notifyIframe(nodesIframe, {
                 type: 'UPDATE_BREAKPOINTS',
                 workflowId: workflowId,
                 breakpoints: []
             });
         }
         
         addLog('info', '已清除所有断点');
     }
 }
 
 // 更新断点列表显示
 function updateBreakpointsList() {
     const breakpointsList = document.querySelector('.breakpoints-list');
     if (!breakpointsList) return;
     
     breakpointsList.innerHTML = '';
     
     if (debugState.breakpoints.size === 0) {
         const emptyState = document.createElement('div');
         emptyState.className = 'empty-state';
         emptyState.textContent = '暂无断点';
         breakpointsList.appendChild(emptyState);
         return;
     }
     
     debugState.breakpoints.forEach(nodeId => {
         const node = workflow.nodes.find(n => n.id === nodeId);
         if (!node) return;
         
         const breakpointItem = document.createElement('div');
         breakpointItem.className = 'breakpoint-item';
         if (debugState.currentNode && debugState.currentNode.id === nodeId) {
             breakpointItem.classList.add('active');
         }
         
         breakpointItem.innerHTML = `
             <div class="breakpoint-info">
                 <div class="breakpoint-node">${node.name || node.type}</div>
                 <div class="breakpoint-type">节点ID: ${nodeId}</div>
             </div>
             <div class="breakpoint-actions">
                 <button class="breakpoint-toggle" title="启用/禁用断点" data-node-id="${nodeId}"></button>
                 <button class="breakpoint-remove" title="删除断点" data-node-id="${nodeId}">×</button>
             </div>
         `;
         
         // 添加断点操作事件
         const toggleBtn = breakpointItem.querySelector('.breakpoint-toggle');
         const removeBtn = breakpointItem.querySelector('.breakpoint-remove');
         
         toggleBtn.addEventListener('click', () => {
             // 这里可以实现断点的启用/禁用功能
             toggleBtn.classList.toggle('disabled');
             const isDisabled = toggleBtn.classList.contains('disabled');
             addLog('info', `${isDisabled ? '禁用' : '启用'}断点: 节点 ${nodeId}`);
         });
         
         removeBtn.addEventListener('click', () => {
             if (confirm(`确定要删除节点 ${nodeId} 的断点吗？`)) {
                 toggleBreakpoint(nodeId);
             }
         });
         
         breakpointsList.appendChild(breakpointItem);
      });
  }
  
  // 更新变量监视列表
  function updateVariablesWatch() {
      const variablesWatch = document.querySelector('.variables-watch');
      if (!variablesWatch) return;
      
      variablesWatch.innerHTML = '';
      
      if (debugState.variables.size === 0) {
          const emptyState = document.createElement('div');
          emptyState.className = 'empty-state';
          emptyState.textContent = '暂无变量';
          variablesWatch.appendChild(emptyState);
          return;
      }
      
      debugState.variables.forEach((value, name) => {
          const variableItem = document.createElement('div');
          variableItem.className = 'variable-item';
          
          const variableName = document.createElement('div');
          variableName.className = 'variable-name';
          variableName.textContent = name;
          
          const variableValue = document.createElement('div');
          variableValue.className = 'variable-value';
          variableValue.title = JSON.stringify(value, null, 2);
          
          // 格式化变量值显示
          let displayValue;
          if (typeof value === 'string') {
              displayValue = `"${value}"`;
          } else if (typeof value === 'object' && value !== null) {
              if (Array.isArray(value)) {
                  displayValue = `Array(${value.length})`;
              } else {
                  displayValue = `Object{${Object.keys(value).length}}`;
              }
          } else {
              displayValue = String(value);
          }
          
          variableValue.textContent = displayValue;
          
          variableItem.appendChild(variableName);
          variableItem.appendChild(variableValue);
          variablesWatch.appendChild(variableItem);
      });
  }

// 开始调试模式
function startDebugMode() {
    if (workflow.nodes.length === 0) {
        alert('工作流没有节点，无法开始调试');
        return;
    }
    
    debugState.isDebugging = true;
    debugState.isPaused = false;
    debugState.currentNode = null;
    debugState.executionStack = [];
    
    // 发送调试开始消息到background script
    chrome.runtime.sendMessage({
        type: 'START_DEBUG_WORKFLOW',
        workflowId: workflowId,
        workflow: workflow,
        breakpoints: Array.from(debugState.breakpoints)
    }).catch(error => {
        console.error('Failed to start debug mode:', error);
        addLog('error', `启动调试模式失败: ${error.message}`);
        debugState.isDebugging = false;
    });
    
    updateDebugPanelState();
    addLog('info', '调试模式已启动');
}

// 暂停调试执行
function pauseDebugExecution() {
    if (!debugState.isDebugging) return;
    
    debugState.isPaused = true;
    
    chrome.runtime.sendMessage({
        type: 'PAUSE_DEBUG_WORKFLOW',
        workflowId: workflowId
    }).catch(error => {
        console.error('Failed to pause debug execution:', error);
        addLog('error', `暂停调试失败: ${error.message}`);
    });
    
    updateDebugPanelState();
    addLog('info', '调试执行已暂停');
}

// 恢复调试执行
function resumeDebugExecution() {
    if (!debugState.isDebugging || !debugState.isPaused) return;
    
    debugState.isPaused = false;
    
    chrome.runtime.sendMessage({
        type: 'RESUME_DEBUG_WORKFLOW',
        workflowId: workflowId
    }).catch(error => {
        console.error('Failed to resume debug execution:', error);
        addLog('error', `恢复调试失败: ${error.message}`);
    });
    
    updateDebugPanelState();
    addLog('info', '调试执行已恢复');
}

// 停止调试模式
function stopDebugMode() {
    debugState.isDebugging = false;
    debugState.isPaused = false;
    debugState.currentNode = null;
    debugState.executionStack = [];
    
    // 隐藏调试面板
    const debugPanel = document.getElementById('debug-panel');
    if (debugPanel) {
        debugPanel.style.display = 'none';
    }
    
    chrome.runtime.sendMessage({
        type: 'STOP_DEBUG_WORKFLOW',
        workflowId: workflowId
    }).catch(error => {
        console.error('Failed to stop debug mode:', error);
        addLog('error', `停止调试模式失败: ${error.message}`);
    });
    
    updateDebugPanelState();
    updateDebugInfo();
    addLog('info', '调试模式已停止');
}

// 单步执行（跳过）
function stepOverNode() {
    if (!debugState.isDebugging) return;
    
    chrome.runtime.sendMessage({
        type: 'DEBUG_STEP_OVER',
        workflowId: workflowId
    }).catch(error => {
        console.error('Failed to step over:', error);
        addLog('error', `单步跳过失败: ${error.message}`);
    });
    
    addLog('info', '执行单步跳过');
}

// 单步执行（进入）
function stepIntoNode() {
    if (!debugState.isDebugging) return;
    
    chrome.runtime.sendMessage({
        type: 'DEBUG_STEP_INTO',
        workflowId: workflowId
    }).catch(error => {
        console.error('Failed to step into:', error);
        addLog('error', `单步进入失败: ${error.message}`);
    });
    
    addLog('info', '执行单步进入');
}

// 单步执行（跳出）
function stepOutNode() {
    if (!debugState.isDebugging) return;
    
    chrome.runtime.sendMessage({
        type: 'DEBUG_STEP_OUT',
        workflowId: workflowId
    }).catch(error => {
        console.error('Failed to step out:', error);
        addLog('error', `单步跳出失败: ${error.message}`);
    });
    
    addLog('info', '执行单步跳出');
}

// 切换断点
 function toggleBreakpoint(nodeId) {
     if (debugState.breakpoints.has(nodeId)) {
         debugState.breakpoints.delete(nodeId);
         addLog('info', `移除断点: 节点 ${nodeId}`);
     } else {
         debugState.breakpoints.add(nodeId);
         addLog('info', `添加断点: 节点 ${nodeId}`);
     }
     
     // 通知nodes iframe更新断点显示
     const nodesIframe = document.getElementById('nodes-iframe');
     if (nodesIframe) {
         notifyIframe(nodesIframe, {
             type: 'UPDATE_BREAKPOINTS',
             workflowId: workflowId,
             breakpoints: Array.from(debugState.breakpoints)
         });
     }
     
     // 更新断点列表和调试信息
     updateBreakpointsList();
     updateDebugInfo();
 }

// 更新调试面板状态
function updateDebugPanelState() {
    const debugStart = document.getElementById('debug-start');
    const debugPause = document.getElementById('debug-pause');
    const debugResume = document.getElementById('debug-resume');
    const debugStop = document.getElementById('debug-stop');
    const debugStepOver = document.getElementById('debug-step-over');
    const debugStepInto = document.getElementById('debug-step-into');
    const debugStepOut = document.getElementById('debug-step-out');
    
    if (debugStart) debugStart.disabled = debugState.isDebugging;
    if (debugPause) debugPause.disabled = !debugState.isDebugging || debugState.isPaused;
    if (debugResume) debugResume.disabled = !debugState.isDebugging || !debugState.isPaused;
    if (debugStop) debugStop.disabled = !debugState.isDebugging;
    if (debugStepOver) debugStepOver.disabled = !debugState.isDebugging;
    if (debugStepInto) debugStepInto.disabled = !debugState.isDebugging;
    if (debugStepOut) debugStepOut.disabled = !debugState.isDebugging || debugState.executionStack.length === 0;
}

// 更新调试信息显示
function updateDebugInfo() {
    const currentNodeElement = document.getElementById('debug-current-node');
    const breakpointsElement = document.getElementById('debug-breakpoints');
    const variablesElement = document.getElementById('debug-variables');
    const stackElement = document.getElementById('debug-stack');
    
    // 更新当前节点信息
    if (currentNodeElement) {
        if (debugState.currentNode) {
            currentNodeElement.textContent = `${debugState.currentNode.type} (${debugState.currentNode.id})`;
        } else {
            currentNodeElement.textContent = '无';
        }
    }
    
    // 更新断点列表
    if (breakpointsElement) {
        if (debugState.breakpoints.size > 0) {
            const breakpointList = Array.from(debugState.breakpoints).map(nodeId => {
                const node = workflow.nodes.find(n => n.id === nodeId);
                return node ? `${node.type} (${nodeId})` : nodeId;
            }).join(', ');
            breakpointsElement.textContent = breakpointList;
        } else {
            breakpointsElement.textContent = '无断点';
        }
    }
    
    // 更新变量监视列表
     updateVariablesWatch();
    
    // 更新执行栈
    if (stackElement) {
        if (debugState.executionStack.length > 0) {
            const stackList = debugState.executionStack
                .map((item, index) => `${index}: ${item.type} (${item.id})`)
                .join('\n');
            stackElement.textContent = stackList;
        } else {
            stackElement.textContent = '空';
        }
    }
}

// 处理调试相关消息
function handleDebugMessage(message) {
    switch (message.type) {
        case 'DEBUG_NODE_ENTER':
            debugState.currentNode = message.node;
            debugState.executionStack.push(message.node);
            updateDebugInfo();
            addLog('debug', `进入节点: ${message.node.type} (${message.node.id})`);
            break;
            
        case 'DEBUG_NODE_EXIT':
            if (debugState.executionStack.length > 0) {
                debugState.executionStack.pop();
            }
            debugState.currentNode = debugState.executionStack.length > 0 
                ? debugState.executionStack[debugState.executionStack.length - 1] 
                : null;
            updateDebugInfo();
            addLog('debug', `退出节点: ${message.node.type} (${message.node.id})`);
            break;
            
        case 'DEBUG_BREAKPOINT_HIT':
            debugState.isPaused = true;
            debugState.currentNode = message.node;
            updateDebugPanelState();
            updateDebugInfo();
            addLog('warning', `命中断点: ${message.node.type} (${message.node.id})`);
            break;
            
        case 'DEBUG_VARIABLE_UPDATE':
            debugState.variables.set(message.name, message.value);
            updateDebugInfo();
            break;
            
        case 'DEBUG_EXECUTION_COMPLETE':
            debugState.isDebugging = false;
            debugState.isPaused = false;
            debugState.currentNode = null;
            debugState.executionStack = [];
            updateDebugPanelState();
            updateDebugInfo();
            addLog('success', '调试执行完成');
            break;
            
        case 'DEBUG_EXECUTION_ERROR':
            debugState.isPaused = true;
            updateDebugPanelState();
            addLog('error', `调试执行错误: ${message.error}`);
            break;
    }
}
