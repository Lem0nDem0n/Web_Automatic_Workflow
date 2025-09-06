/**
 * 工作流日志管理
 * 使用依赖注入容器管理依赖关系
 */
import { DependencyContainer, WorkflowDIConfig } from './workflow/dependency-container.js';

// 应用状态
let workflowId = null;
let logs = [];

// 依赖注入容器
let container = null;

// 当DOM加载完成后初始化应用
document.addEventListener('DOMContentLoaded', function() {
    init();
});

// 初始化
function init() {
    // 获取工作流ID
    workflowId = new URLSearchParams(window.location.search).get('id');
    
    // 配置依赖注入容器
    container = new DependencyContainer();
    WorkflowDIConfig.configure(container, {
        workflowId,
        logs,
        notifyCallback: notifyParent
    });
    
    // 添加事件监听器
    document.getElementById('clear-logs-btn').addEventListener('click', clearLogs);
    
    // 监听来自父页面的消息
    window.addEventListener('message', handleMessage);
    
    // 通知父页面已加载完成
    notifyParent({
        type: 'LOGS_PAGE_LOADED',
        workflowId: workflowId
    });
}

// 统一的父页面通知函数
function notifyParent(message) {
    try {
        const communicationManager = container.resolve('CommunicationManager');
        communicationManager.notifyParent(message);
    } catch (error) {
        // 向后兼容：如果容器不可用，使用直接的 postMessage
        console.warn('CommunicationManager not available, falling back to direct postMessage:', error);
        window.parent.postMessage(message, '*');
    }
}

// 处理来自父页面的消息
function handleMessage(event) {
    const message = event.data;
    
    if (message.type === 'UPDATE_LOGS' && String(message.workflowId) === String(workflowId)) {
        logs = message.logs || [];
        renderLogs();
    }
}

// 渲染日志列表
function renderLogs() {
    const logsList = document.getElementById('logs-list');
    logsList.innerHTML = '';
    
    if (logs.length === 0) {
        const emptyLogs = document.createElement('div');
        emptyLogs.className = 'empty-logs';
        
        const icon = document.createElement('div');
        icon.className = 'empty-logs-icon';
        icon.textContent = '📋';
        
        const text = document.createElement('div');
        text.textContent = '暂无日志记录';
        
        emptyLogs.appendChild(icon);
        emptyLogs.appendChild(text);
        
        logsList.appendChild(emptyLogs);
        return;
    }
    
    logs.forEach(log => {
        const logItem = createLogItem(log);
        logsList.appendChild(logItem);
    });
}

// 创建日志项
function createLogItem(log) {
    const item = document.createElement('div');
    item.className = 'log-item';
    
    const time = document.createElement('div');
    time.className = 'log-time';
    time.textContent = log.time;
    
    const message = document.createElement('div');
    message.className = 'log-message';
    
    const type = document.createElement('span');
    type.className = `log-type ${log.type}`;
    
    switch (log.type) {
        case 'info':
            type.textContent = '信息';
            break;
        case 'success':
            type.textContent = '成功';
            break;
        case 'warning':
            type.textContent = '警告';
            break;
        case 'error':
            type.textContent = '错误';
            break;
        default:
            type.textContent = log.type;
    }
    
    const text = document.createTextNode(log.message);
    
    message.appendChild(type);
    message.appendChild(text);
    
    item.appendChild(time);
    item.appendChild(message);
    
    return item;
}

// 清除日志
function clearLogs() {
    // 通知父页面清除日志
    notifyParent({
        type: 'LOGS_CLEARED',
        workflowId: workflowId
    });
}

// 清理资源
window.addEventListener('beforeunload', function() {
    if (container) {
        container.dispose(); // 修复：将 clear() 改为 dispose()
    }
});