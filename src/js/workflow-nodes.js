/**
 * 工作流节点管理主文件
 * 这个文件是工作流节点管理的入口点，负责初始化应用并协调各个模块
 */
import { nodeInfo, basicNodeTypes, logicNodeTypes, advancedNodeTypes } from './workflow/node-types.js';
import { createNodeItem } from './workflow/node-renderer.js';
import { findNodeById, pickElement } from './workflow/utils.js'; // 添加 pickElement 导入
import { DependencyContainer, WorkflowDIConfig } from './workflow/dependency-container.js';

// 应用状态
let workflowId = null;
let nodes = [];
let variables = {};
let showNodeModal = false;
let showRenameModal = false;
let renameData = {
    oldName: '',
    newName: '',
    occurrences: []
};
let renameOccurrences = [];
let selectAllRenames = true;
let replaceHistory = [];
let canUndo = false;

// 依赖注入容器
let container = null;

// 当DOM加载完成后初始化应用
document.addEventListener('DOMContentLoaded', function() {
    initNodes();
});

// 初始化应用
function initNodes() {
    // 获取工作流ID
    workflowId = new URLSearchParams(window.location.search).get('id');
    
    // 初始化依赖注入容器
    container = new DependencyContainer();
    WorkflowDIConfig.configure(container, {
        workflowId,
        nodes,
        variables,
        updateNodesFromDOM  // 传递updateNodesFromDOM函数
    });
    
    // 监听来自父页面的消息
    window.addEventListener('message', handleMessage);
    
    // 新增：监听来自 chrome.runtime 的消息
    if (chrome && chrome.runtime && chrome.runtime.onMessage) {
        chrome.runtime.onMessage.addListener(handleRuntimeMessage);
        console.log('✅ chrome.runtime.onMessage 监听器已注册');
    }
    
    // 通知父页面已加载完成
    const communicationManager = container.resolve('CommunicationManager');
    communicationManager.notifyParent('NODES_PAGE_LOADED');
    
    // 加载替换历史
    loadReplaceHistory();
    
    // 添加事件监听器
    setupEventListeners();
    
    // 渲染节点类型选择器
    renderNodeTypeSelectors();
    
    // 设置向后兼容的全局函数
    setupGlobalCompatibility();
}

// 设置事件监听器
function setupEventListeners() {
    document.getElementById('add-node-btn').addEventListener('click', showAddNodeModal);
    document.getElementById('cancel-add-node-btn').addEventListener('click', cancelAddNode);
    document.getElementById('cancel-rename-btn').addEventListener('click', cancelRename);
    document.getElementById('confirm-rename-btn').addEventListener('click', confirmRename);
    document.getElementById('select-all-renames').addEventListener('change', toggleSelectAllRenames);
    
    // 添加撤销按钮事件监听
    if (document.getElementById('undo-btn')) {
        document.getElementById('undo-btn').addEventListener('click', undoRename);
    }
}

// 设置向后兼容的全局函数
function setupGlobalCompatibility() {
    const apiManager = container.resolve('apiManager');
    const api = apiManager.getAPI();
    
    // 暴露必要的全局函数以保持向后兼容性
    window.updateNodeField = api.updateNodeField;
    window.toggleBreakpoint = api.toggleBreakpoint;
    window.runNode = api.runNode;
    window.pickElement = pickElement; // 添加 pickElement 函数
    
    // 修复：使用Object.defineProperty来安全地设置属性
    try {
        Object.defineProperty(window, 'nodes', {
            get: () => nodes,
            configurable: true
        });
        Object.defineProperty(window, 'variables', {
            get: () => variables,
            configurable: true
        });
    } catch (e) {
        console.warn('Cannot set window properties:', e);
    }
    
    console.log('Global compatibility functions exposed');
}

// 处理来自父页面的消息
function handleMessage(event) {
    const message = event.data;
    
    if (message.type === 'UPDATE_NODES' && String(message.workflowId) === String(workflowId)) {
        nodes = message.nodes || [];
        // 更新容器中的节点数据
        container.registerInstance('nodes', nodes);
        renderNodes();
    }
    
    if (message.type === 'UPDATE_VARIABLES' && String(message.workflowId) === String(workflowId)) {
        variables = message.variables || {};
        // 更新容器中的变量数据
        container.registerInstance('variables', variables);
        renderVariables();
    }
}

// 处理来自 chrome.runtime 的消息（从 background.js 转发的消息）
function handleRuntimeMessage(message, sender, sendResponse) {
    console.log('[WorkflowNodes] 收到runtime消息:', message, sender);
    console.log('[WorkflowNodes] 当前workflowId:', workflowId, '类型:', typeof workflowId);
    console.log('[WorkflowNodes] 消息workflowId:', message.workflowId, '类型:', typeof message.workflowId);
    console.log('[WorkflowNodes] workflowId匹配结果:', String(message.workflowId) === String(workflowId));
    
    // 修复：正确处理 ELEMENT_SELECTED 消息
    if (message.type === 'ELEMENT_SELECTED') {
        console.log('[WorkflowNodes] 检测到ELEMENT_SELECTED消息');
        
        if (String(message.workflowId) === String(workflowId)) {
            console.log('[WorkflowNodes] 🔍 ELEMENT_SELECTED 消息已接收，workflowId匹配成功:', message.data);
            const { nodeType, fieldName, selector, nodeId } = message.data;  // 添加nodeId
            
            setTimeout(() => {
                let targetInput = null;
                
                if (nodeId) {
                    // 精确匹配：根据nodeId查找特定节点的输入框
                    const nodeItem = document.querySelector(`.node-item[data-id="${nodeId}"]`);
                    if (nodeItem) {
                        targetInput = nodeItem.querySelector(`input[data-key="${fieldName}"], textarea[data-key="${fieldName}"]`);
                        console.log('🎯 通过nodeId精确匹配到输入框:', targetInput);
                    }
                }
                
                if (!targetInput) {
                    // 回退到原来的查找方式
                    const inputs = document.querySelectorAll(`input[data-key="${fieldName}"], textarea[data-key="${fieldName}"]`);
                    targetInput = inputs[0];
                    console.log('📋 回退查找到输入框:', targetInput);
                }
                
                if (targetInput) {
                    console.log('🎯 准备更新输入框值:', selector);
                    // 更新输入框值
                    targetInput.value = selector;
                    targetInput.dispatchEvent(new Event('input', { bubbles: true }));
                    targetInput.dispatchEvent(new Event('change', { bubbles: true }));
                    console.log('✅ 输入框值已更新');
                    
                    // 🔧 关键修复：直接调用updateNodeField保存数据
                    // 查找对应的节点并更新字段
                    const nodeItem = targetInput.closest('.node-item');
                    if (nodeItem) {
                        const nodeId = nodeItem.dataset.id;
                        const node = findNodeById(nodes, nodeId);
                        if (node) {
                            console.log('💾 直接保存选择器数据到节点:', nodeId, fieldName, selector);
                            
                            // 获取API管理器并调用updateNodeField
                            const apiManager = container.resolve('apiManager');
                            if (apiManager) {
                                const api = apiManager.getAPI();
                                if (api && typeof api.updateNodeField === 'function') {
                                    api.updateNodeField(fieldName, selector, node);
                                    console.log('✅ 节点数据已保存');
                                } else {
                                    console.warn('⚠️ API updateNodeField 不可用，使用回退方案');
                                    // 回退方案：直接更新节点数据
                                    node[fieldName] = selector;
                                    // 通知父页面节点已更新
                                    const communicationManager = container.resolve('CommunicationManager');
                                    if (communicationManager) {
                                        communicationManager.nodeUpdated(node);
                                    }
                                }
                            }
                        } else {
                            console.error('❌ 未找到对应的节点:', nodeId);
                        }
                    } else {
                        console.error('❌ 未找到输入框所属的节点项');
                    }
                } else {
                    console.error('❌ 未找到目标输入框');
                }
                
                // 移除选择提示
                const pickerInfo = document.querySelector('.picker-info');
                if (pickerInfo) {
                    pickerInfo.remove();
                    console.log('✅ 选择提示已移除');
                }
                
                console.log('✅ ELEMENT_SELECTED 消息处理完成');
            }, 100); // 延迟100ms确保DOM已更新
        } else {
            console.warn('[WorkflowNodes] ⚠️ workflowId不匹配，忽略消息');
            console.warn('期望的workflowId:', workflowId, '实际的workflowId:', message.workflowId);
        }
    } else {
        console.log('[WorkflowNodes] 非ELEMENT_SELECTED消息，类型:', message.type);
    }
    
    return false;
}

// 渲染节点类型选择器
function renderNodeTypeSelectors() {
    const basicContainer = document.getElementById('basic-node-types');
    const logicContainer = document.getElementById('logic-node-types');
    const advancedContainer = document.getElementById('advanced-node-types');
    
    // 清空容器
    basicContainer.innerHTML = '';
    logicContainer.innerHTML = '';
    advancedContainer.innerHTML = '';
    
    // 渲染基础节点类型
    basicNodeTypes.forEach(type => {
        const item = createNodeTypeItem(type);
        basicContainer.appendChild(item);
    });
    
    // 渲染逻辑节点类型
    logicNodeTypes.forEach(type => {
        const item = createNodeTypeItem(type);
        logicContainer.appendChild(item);
    });
    
    // 渲染高级节点类型
    advancedNodeTypes.forEach(type => {
        const item = createNodeTypeItem(type);
        advancedContainer.appendChild(item);
    });
}

// 创建节点类型选择项
function createNodeTypeItem(type) {
    const item = document.createElement('div');
    item.className = 'node-type-item';
    item.dataset.type = type.value;
    
    const icon = document.createElement('span');
    icon.className = 'node-type-icon';
    icon.textContent = type.icon;
    
    const label = document.createElement('span');
    label.className = 'node-type-label';
    label.textContent = type.label;
    
    item.appendChild(icon);
    item.appendChild(label);
    
    item.addEventListener('click', () => selectNodeType(type.value));
    
    return item;
}

// 渲染节点列表
function renderNodes() {
    const nodesList = document.getElementById('nodes-list');
    nodesList.innerHTML = '';
    
    const apiManager = container.resolve('apiManager');
    const api = apiManager.getAPI();
    
    nodes.forEach((node, index) => {
        const nodeItem = createNodeItem(node, index, 1, {
            updateNodeField: api.updateNodeField,
            toggleBreakpoint: api.toggleBreakpoint,
            runNode: api.runNode,
            deleteNode: (index, nodeId, depth) => deleteNode(index, nodeId, depth),
            showAddNodeModal
        });
        nodesList.appendChild(nodeItem);
    });
    
    // 初始化排序功能
    setTimeout(() => {
        const sortableManager = container.resolve('sortableManager');
        sortableManager.initSortable();
    }, 100);
}

// 渲染变量列表
function renderVariables() {
    const variablesList = document.getElementById('variables-list');
    if (!variablesList) return;
    
    variablesList.innerHTML = '';
    
    Object.entries(variables).forEach(([name, value]) => {
        const row = document.createElement('div');
        row.className = 'variable-row';
        row.dataset.originalName = name;
        
        const nameInput = document.createElement('input');
        nameInput.className = 'var-name';
        nameInput.value = name;
        nameInput.addEventListener('blur', (e) => renameVariable(e, name));
        
        const valueInput = document.createElement('input');
        valueInput.className = 'var-value';
        valueInput.value = value;
        valueInput.addEventListener('input', (e) => updateVariableValue(e, name));
        
        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'delete-var-btn';
        deleteBtn.textContent = '×';
        deleteBtn.addEventListener('click', () => removeVariable(name));
        
        row.appendChild(nameInput);
        row.appendChild(valueInput);
        row.appendChild(deleteBtn);
        
        variablesList.appendChild(row);
    });
    
    // 添加"添加变量"按钮
    const addBtn = document.createElement('button');
    addBtn.id = 'add-variable-btn';
    addBtn.textContent = '+ 添加变量';
    addBtn.addEventListener('click', addVariable);
    
    variablesList.appendChild(addBtn);
}

// 从DOM更新节点数据
function updateNodesFromDOM() {
    console.log('Updating nodes from DOM...');
    console.log('Current nodes array before update:', nodes);
    
    // 递归函数：从DOM节点列表重新构建节点数组
    function rebuildNodesFromList(listElement) {
        const rebuiltNodes = [];
        
        Array.from(listElement.children).forEach(nodeItem => {
            const nodeId = nodeItem.dataset.id;
            console.log('Processing DOM node with ID:', nodeId);
            if (nodeId) {
                // 在原始nodes数组中找到对应的节点
                const originalNode = findNodeById(nodes, nodeId);
                console.log('Found original node:', originalNode);
                if (originalNode) {
                    // 创建节点的副本
                    const updatedNode = { ...originalNode };
                    
                    // 处理嵌套的分支节点
                    const branchContainer = nodeItem.querySelector('.branch-container');
                    if (branchContainer) {
                        // 处理if分支
                        const ifBranch = branchContainer.querySelector('.if-branch .node-list');
                        if (ifBranch) {
                            updatedNode.if_branch = rebuildNodesFromList(ifBranch);
                        }
                        
                        // 处理else分支
                        const elseBranch = branchContainer.querySelector('.else-branch .node-list');
                        if (elseBranch) {
                            updatedNode.else_branch = rebuildNodesFromList(elseBranch);
                        }
                        
                        // 处理循环体
                        const loopBranch = branchContainer.querySelector('.loop-branch .node-list');
                        if (loopBranch) {
                            updatedNode.loop_body = rebuildNodesFromList(loopBranch);
                        }
                    }
                    
                    rebuiltNodes.push(updatedNode);
                }
            }
        });
        
        return rebuiltNodes;
    }
    
    // 从根节点列表开始重新构建
    const nodesList = document.getElementById('nodes-list');
    const newNodes = rebuildNodesFromList(nodesList);
    
    // 更新全局nodes数组
    nodes = newNodes;
    
    console.log('Updated nodes array:', nodes);
    
    // 通知父页面节点已更新
    const communicationManager = container.resolve('CommunicationManager');
    communicationManager.notifyParent('NODES_UPDATED', { nodes });
}

// 显示添加节点模态框
function showAddNodeModal(parentId, branch) {
    const modal = document.getElementById('node-modal');
    
    // 保存当前的父节点ID和分支信息
    if (parentId) {
        if (typeof parentId === 'object' && parentId.currentTarget) {
            // 这是一个事件对象，说明是通过按钮点击触发的
            const button = parentId.currentTarget;
            const parentNodeId = button.dataset.parentId;
            const parentBranch = button.dataset.branch;
            
            if (parentNodeId && parentBranch) {
                modal.dataset.parentId = parentNodeId;
                modal.dataset.branch = parentBranch;
            } else {
                delete modal.dataset.parentId;
                delete modal.dataset.branch;
            }
        } else {
            // 这是直接传递的ID和分支
            modal.dataset.parentId = parentId;
            modal.dataset.branch = branch || '';
        }
    } else {
        delete modal.dataset.parentId;
        delete modal.dataset.branch;
    }
    
    // 显示模态框
    modal.style.display = 'flex';
}

// 取消添加节点
function cancelAddNode() {
    document.getElementById('node-modal').style.display = 'none';
}

// 选择节点类型
function selectNodeType(type) {
    const modal = document.getElementById('node-modal');
    const parentId = modal.dataset.parentId;
    const branch = modal.dataset.branch;
    
    console.log('Adding new node:', type, 'parentId:', parentId, 'branch:', branch);
    console.log('Current nodes before adding:', nodes);
    
    // 使用依赖注入的NodeManager创建新节点
    const nodeManager = container.resolve('nodeManager');
    const newNode = nodeManager.createNode(type);
    console.log('Created new node:', newNode);
    
    // 如果有父节点ID和分支，添加到对应的分支中
    if (parentId && branch) {
        const parentNode = findNodeById(nodes, parentId);
        if (parentNode) {
            if (branch === 'if' && parentNode.if_branch) {
                parentNode.if_branch.push(newNode);
            } else if (branch === 'else' && parentNode.else_branch) {
                parentNode.else_branch.push(newNode);
            } else if (branch === 'loop' && parentNode.loop_body) {
                parentNode.loop_body.push(newNode);
            }
        }
    } else {
        // 添加到根节点列表
        nodes.push(newNode);
    }
    
    console.log('Nodes after adding:', nodes);
    
    // 关闭模态框
    modal.style.display = 'none';
    
    // 重新渲染节点列表
    renderNodes();
    
    // 通知父页面节点已更新
    const communicationManager = container.resolve('CommunicationManager');
    communicationManager.notifyParent('NODES_UPDATED', { nodes });
}

// 删除节点
// 第385行 - deleteNode函数
function deleteNode(index, nodeId, depth) {
    const nodeManager = container.resolve('nodeManager');
    const communicationManager = container.resolve('CommunicationManager'); // 修复
    
    // 如果提供了nodeId和depth，说明是嵌套节点
    if (nodeId && depth > 1) {
        // 使用NodeManager的deleteNode方法删除嵌套节点
        const deleted = nodeManager.deleteNode(nodes, index, nodeId, depth);
        if (deleted) {
            communicationManager.notifyParent('NODES_UPDATED', { nodes });
            renderNodes();
        }
    } else {
        // 删除顶层节点
        const node = nodes[index];
        nodes.splice(index, 1);
        communicationManager.notifyParent('NODE_DELETED', { index });
        renderNodes();
    }
}

// 切换断点
function toggleBreakpoint(node, index) {
    console.log('=== 断点切换开始 ===');
    console.log('节点ID:', node.id, '当前断点状态:', node.isBreakpoint);
    console.log('传入的节点对象:', node);
    console.log('当前nodes数组:', nodes);
    console.log('nodes数组长度:', nodes.length);
    console.log('nodes数组中的节点ID列表:', nodes.map(n => n.id));
    
    const nodeManager = container.resolve('nodeManager');
    const communicationManager = container.resolve('CommunicationManager');
    
    // 先直接在本地数组中查找并更新节点
    let found = false;
    const findAndUpdateLocal = (nodeArray) => {
        for (let i = 0; i < nodeArray.length; i++) {
            const currentNode = nodeArray[i];
            if (currentNode.id === node.id) {
                console.log('✅ 在本地找到节点，直接更新:', currentNode.id);
                currentNode.isBreakpoint = !currentNode.isBreakpoint;
                console.log('本地更新后状态:', currentNode.isBreakpoint);
                found = true;
                return true;
            }
            
            // 递归查找子节点
            if (currentNode.if_branch && findAndUpdateLocal(currentNode.if_branch)) return true;
            if (currentNode.else_branch && findAndUpdateLocal(currentNode.else_branch)) return true;
            if (currentNode.loop_body && findAndUpdateLocal(currentNode.loop_body)) return true;
        }
        return false;
    };
    
    // 先尝试本地更新
    findAndUpdateLocal(nodes);
    
    // 使用NodeManager的toggleBreakpoint方法切换断点状态
    const updated = nodeManager.toggleBreakpoint(nodes, node, index);
    console.log('NodeManager更新结果:', updated);
    console.log('本地查找结果:', found);
    console.log('更新后节点状态:', node.isBreakpoint);
    
    // 无论NodeManager是否成功，只要本地找到了节点就继续
    if (updated || found) {
        // 立即更新DOM中的断点按钮状态
        const nodeElement = document.querySelector(`.node-item[data-id="${node.id}"]`);
        if (nodeElement) {
            const breakpointBtn = nodeElement.querySelector('.breakpoint-btn');
            if (breakpointBtn) {
                if (node.isBreakpoint) {
                    breakpointBtn.classList.add('breakpoint-active');
                } else {
                    breakpointBtn.classList.remove('breakpoint-active');
                }
                console.log('DOM断点按钮状态已立即更新:', node.isBreakpoint);
            }
        }
        
        // 发送数据更新通知
        console.log('准备发送NODES_UPDATED消息...');
        communicationManager.notifyParent('NODES_UPDATED', { nodes });
        console.log('NODES_UPDATED消息已发送');
        
        // 延迟重新渲染以避免覆盖立即更新
        setTimeout(() => {
            renderNodes();
            console.log('节点重新渲染完成');
        }, 50);
    } else {
        console.error('❌ 节点更新失败，未找到对应节点');
    }
    
    console.log('=== 断点切换结束 ===');
}

// 添加变量
function addVariable() {
    const variableManager = container.resolve('variableManager');
    const communicationManager = container.resolve('CommunicationManager'); // 修复
    
    variables = variableManager.addVariable(variables);
    communicationManager.notifyParent('VARIABLES_UPDATED', { variables });
    renderVariables();
}

// 删除变量
function removeVariable(name) {
    const variableManager = container.resolve('variableManager');
    const communicationManager = container.resolve('CommunicationManager'); // 修复
    
    variables = variableManager.removeVariable(variables, name);
    communicationManager.notifyParent('VARIABLES_UPDATED', { variables });
    renderVariables();
}

// 重命名变量
function renameVariable(event, oldName) {
    const variableManager = container.resolve('variableManager');
    
    const result = variableManager.prepareRename(
        event, 
        oldName, 
        variables, 
        nodes
    );
    
    if (result.directRename) {
        performRename();
        return;
    }
    
    if (result.error) {
        alert(result.error);
        event.target.value = oldName;
        return;
    }
    
    // 显示预览模态框
    renameData = result.renameData;
    showRenamePreview();
}

// 更新变量值
function updateVariableValue(event, name) {
    const communicationManager = container.resolve('CommunicationManager'); // 修复
    
    variables[name] = event.target.value;
    communicationManager.notifyParent('VARIABLES_UPDATED', { variables });
}

// 执行重命名
function performRename() {
    const variableManager = container.resolve('variableManager');
    const communicationManager = container.resolve('CommunicationManager'); // 修复
    
    const result = variableManager.performRename(
        renameData,
        renameOccurrences,
        variables,
        nodes
    );
    
    if (result.error) {
        alert(result.error);
        return;
    }
    
    // 更新变量和节点
    variables = result.variables;
    nodes = result.nodes;
    
    // 保存替换历史
    saveReplaceHistory(result.history);
    
    // 更新撤销按钮状态
    updateUndoButton();
    
    // 通知父页面更新
    communicationManager.notifyParent('VARIABLES_UPDATED', { variables });
    communicationManager.notifyParent('NODES_UPDATED', { nodes });
    
    // 重新渲染
    renderVariables();
    renderNodes();
}

// 显示重命名预览
function showRenamePreview() {
    const modal = document.getElementById('rename-modal');
    const oldNameEl = document.getElementById('old-name');
    const newNameEl = document.getElementById('new-name');
    const occurrencesEl = document.getElementById('rename-occurrences');
    const selectAllEl = document.getElementById('select-all-renames');
    
    // 设置变量名
    oldNameEl.textContent = renameData.oldName;
    newNameEl.textContent = renameData.newName;
    
    // 清空并填充出现列表
    occurrencesEl.innerHTML = '';
    renameOccurrences = [];
    
    renameData.occurrences.forEach((occurrence, index) => {
        const item = document.createElement('div');
        item.className = 'rename-occurrence-item';
        
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.id = `rename-occurrence-${index}`;
        checkbox.checked = true;
        checkbox.addEventListener('change', () => updateRenameSelection(index, checkbox.checked));
        
        const label = document.createElement('label');
        label.htmlFor = `rename-occurrence-${index}`;
        label.innerHTML = occurrence.preview;
        
        item.appendChild(checkbox);
        item.appendChild(label);
        occurrencesEl.appendChild(item);
        
        renameOccurrences.push({
            ...occurrence,
            selected: true
        });
    });
    
    // 设置全选状态
    selectAllEl.checked = true;
    selectAllRenames = true;
    
    // 显示模态框
    modal.style.display = 'flex';
}

// 更新重命名选择
function updateRenameSelection(index, selected) {
    renameOccurrences[index].selected = selected;
    
    // 更新全选状态
    const allSelected = renameOccurrences.every(o => o.selected);
    document.getElementById('select-all-renames').checked = allSelected;
    selectAllRenames = allSelected;
}

// 切换全选
function toggleSelectAllRenames(event) {
    selectAllRenames = event.target.checked;
    
    // 更新所有选择框
    renameOccurrences.forEach((occurrence, index) => {
        occurrence.selected = selectAllRenames;
        document.getElementById(`rename-occurrence-${index}`).checked = selectAllRenames;
    });
}

// 取消重命名
function cancelRename() {
    document.getElementById('rename-modal').style.display = 'none';
    
    // 恢复原始变量名
    const row = document.querySelector(`.variable-row[data-original-name="${renameData.oldName}"]`);
    if (row) {
        const nameInput = row.querySelector('.var-name');
        nameInput.value = renameData.oldName;
    }
}

// 确认重命名
function confirmRename() {
    // 执行重命名
    performRename();
    
    // 关闭模态框
    document.getElementById('rename-modal').style.display = 'none';
}

// 保存替换历史
function saveReplaceHistory(history) {
    if (history) {
        replaceHistory.push(history);
        localStorage.setItem('replaceHistory', JSON.stringify(replaceHistory));
    }
}

// 加载替换历史
function loadReplaceHistory() {
    const history = localStorage.getItem('replaceHistory');
    if (history) {
        try {
            replaceHistory = JSON.parse(history);
            updateUndoButton();
        } catch (e) {
            console.error('Failed to parse replace history:', e);
            replaceHistory = [];
        }
    }
}

// 更新撤销按钮状态
function updateUndoButton() {
    const undoBtn = document.getElementById('undo-btn');
    if (undoBtn) {
        canUndo = replaceHistory.length > 0;
        undoBtn.disabled = !canUndo;
    }
}

// 撤销重命名
function undoRename() {
    if (!canUndo) return;
    
    const lastHistory = replaceHistory.pop();
    if (!lastHistory) return;
    
    // 恢复变量和节点
    variables = lastHistory.variables;
    nodes = lastHistory.nodes;
    
    // 更新撤销按钮状态
    updateUndoButton();
    
    // 保存更新后的历史
    localStorage.setItem('replaceHistory', JSON.stringify(replaceHistory));
    
    // 通知父页面更新
    const communicationManager = container.resolve('CommunicationManager');
    communicationManager.notifyParent('VARIABLES_UPDATED', { variables });
    communicationManager.notifyParent('NODES_UPDATED', { nodes });
    
    // 重新渲染
    renderVariables();
    renderNodes();
}

// 应用销毁时清理依赖注入容器
window.addEventListener('beforeunload', () => {
    if (container) {
        container.dispose();
    }
});
