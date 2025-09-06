/**
 * 工作流变量管理
 * 使用依赖注入容器管理依赖关系
 */
import { DependencyContainer, WorkflowDIConfig } from './workflow/dependency-container.js';

// 应用状态
let workflowId = null;
let variables = {};

// 依赖注入容器
let container = null;

// 当DOM加载完成后初始化应用
document.addEventListener('DOMContentLoaded', function() {
    initVariablesPage();
});

// 初始化变量页面
function initVariablesPage() {
    // 获取工作流ID
    workflowId = new URLSearchParams(window.location.search).get('id');
    
    // 配置依赖注入容器
    container = new DependencyContainer();
    WorkflowDIConfig.configure(container, {
        workflowId,
        variables,
        notifyCallback: notifyParent
    });
    
    // 添加事件监听器
    document.getElementById('add-variable-btn').addEventListener('click', addVariableUI);
    
    // 监听来自父页面的消息
    window.addEventListener('message', handleMessage);
    
    // 通知父页面已加载完成
    notifyParent({
        type: 'VARIABLES_PAGE_LOADED',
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
    
    if (message.type === 'UPDATE_VARIABLES' && String(message.workflowId) === String(workflowId)) {
        variables = message.variables || {};
        renderVariables();
    }
}

// 渲染变量列表
function renderVariables() {
    const variablesList = document.getElementById('variables-list');
    variablesList.innerHTML = '';
    
    if (Object.keys(variables).length === 0) {
        const emptyVariables = document.createElement('div');
        emptyVariables.className = 'empty-variables';
        
        const icon = document.createElement('div');
        icon.className = 'empty-variables-icon';
        icon.textContent = '🔠';
        
        const text = document.createElement('div');
        text.textContent = '暂无变量';
        
        emptyVariables.appendChild(icon);
        emptyVariables.appendChild(text);
        
        variablesList.appendChild(emptyVariables);
        return;
    }
    
    for (const [name, value] of Object.entries(variables)) {
        const variableItem = createVariableItem(name, value);
        variablesList.appendChild(variableItem);
    }
}

// 创建变量项
function createVariableItem(name, value) {
    const item = document.createElement('div');
    item.className = 'variable-item';
    
    const nameInput = document.createElement('input');
    nameInput.className = 'variable-name';
    nameInput.value = name;
    nameInput.placeholder = '变量名';
    nameInput.addEventListener('change', (e) => renameVariableUI(name, e.target.value));
    
    const valueInput = document.createElement('input');
    valueInput.className = 'variable-value';
    valueInput.value = value;
    valueInput.placeholder = '变量值';
    valueInput.addEventListener('input', (e) => updateVariableValueUI(name, e.target.value));
    
    const removeBtn = document.createElement('button');
    removeBtn.className = 'remove-variable-btn';
    removeBtn.textContent = '×';
    removeBtn.title = '删除变量';
    removeBtn.addEventListener('click', () => removeVariableUI(name));
    
    item.appendChild(nameInput);
    item.appendChild(valueInput);
    item.appendChild(removeBtn);
    
    return item;
}

// 添加变量 - UI版本
function addVariableUI() {
    // 生成唯一变量名
    let i = 1;
    while (variables[`var${i}`]) i++;
    const newName = `var${i}`;
    
    // 通知父页面添加变量
    notifyParent({
        type: 'VARIABLE_ADDED',
        workflowId: workflowId,
        name: newName,
        value: ''
    });
}

// 重命名变量 - UI版本
function renameVariableUI(oldName, newName) {
    // 检查是否为空
    if (!newName) {
        alert('变量名不能为空');
        renderVariables(); // 重新渲染以恢复原名
        return;
    }
    
    // 检查是否相同
    if (newName === oldName) {
        return;
    }
    
    // 检查是否已存在
    if (variables[newName]) {
        alert('变量名已存在');
        renderVariables(); // 重新渲染以恢复原名
        return;
    }
    
    // 通知父页面重命名变量
    notifyParent({
        type: 'VARIABLE_RENAMED',
        workflowId: workflowId,
        oldName: oldName,
        newName: newName
    });
}

// 更新变量值 - UI版本
function updateVariableValueUI(name, value) {
    // 通知父页面更新变量值
    notifyParent({
        type: 'VARIABLE_UPDATED',
        workflowId: workflowId,
        name: name,
        value: value
    });
}

// 删除变量 - UI版本
function removeVariableUI(name) {
    if (confirm(`确定要删除变量 "${name}" 吗？`)) {
        // 通知父页面删除变量
        notifyParent({
            type: 'VARIABLE_REMOVED',
            workflowId: workflowId,
            name: name
        });
    }
}

// 清理资源
window.addEventListener('beforeunload', function() {
    if (container) {
        container.dispose(); // 修复：将 clear() 改为 dispose()
    }
});