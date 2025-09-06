/**
 * 节点渲染器
 */
import { getNodeTitle, hasChildren } from './node-types.js';
import { createNodeForm } from './node-form-builder.js';
import { createBranchContainer } from './branch-manager.js';

/**
 * 创建节点项
 * @param {Object} node 节点对象
 * @param {number} index 节点索引
 * @param {number} depth 嵌套深度
 * @param {Object} callbacks 回调函数对象
 * @returns {HTMLElement} 节点项元素
 */
export function createNodeItem(node, index, depth = 1, callbacks = {}) {
    const {
        updateNodeField,
        toggleBreakpoint,
        runNode,
        deleteNode,
        showAddNodeModal
    } = callbacks;
    
    const li = document.createElement('li');
    li.className = 'node-item';
    li.dataset.id = node.id;
    li.dataset.depth = depth;
    
    // 添加嵌套深度指示器
    if (depth > 1) {
        li.style.borderLeftColor = `hsl(${210 + (depth * 30) % 360}, 70%, 60%)`;
    }
    
    const nodeHeader = document.createElement('div');
    nodeHeader.className = 'node-header';
    
    const dragHandle = document.createElement('span');
    dragHandle.className = 'node-drag-handle';
    dragHandle.textContent = '≡';
    
    const nodeTitle = document.createElement('span');
    nodeTitle.className = 'node-title';
    nodeTitle.textContent = getNodeTitle(node.type);
    
    // 添加嵌套深度指示
    if (depth > 1) {
        const depthIndicator = document.createElement('span');
        depthIndicator.className = 'depth-indicator';
        depthIndicator.textContent = `[层级 ${depth}]`;
        depthIndicator.style.fontSize = '0.8em';
        depthIndicator.style.color = '#888';
        depthIndicator.style.marginLeft = '8px';
        nodeTitle.appendChild(depthIndicator);
    }
    
    const nodeActions = document.createElement('div');
    nodeActions.className = 'node-actions';
    
    const breakpointBtn = document.createElement('button');
    breakpointBtn.className = 'breakpoint-btn';
    breakpointBtn.title = '设置断点';
    breakpointBtn.textContent = '●';
    if (node.isBreakpoint) {
        breakpointBtn.classList.add('breakpoint-active');
    }
    // 确保toggleBreakpoint函数存在并传递正确的参数
    breakpointBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (typeof toggleBreakpoint === 'function') {
            toggleBreakpoint(node, index);
        }
    });
    
    const runNodeBtn = document.createElement('button');
    runNodeBtn.className = 'run-node-btn';
    runNodeBtn.title = '运行此节点';
    runNodeBtn.textContent = '▶';
    runNodeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (typeof runNode === 'function') {
            runNode(node, index);
        }
    });
    
    const deleteNodeBtn = document.createElement('button');
    deleteNodeBtn.className = 'delete-node-btn';
    deleteNodeBtn.title = '删除节点';
    deleteNodeBtn.textContent = '×';
    // 确保deleteNode函数存在并传递正确的参数
    deleteNodeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (typeof deleteNode === 'function') {
            deleteNode(index, node.id, depth);
        }
    });
    
    nodeActions.appendChild(breakpointBtn);
    nodeActions.appendChild(runNodeBtn);
    nodeActions.appendChild(deleteNodeBtn);
    
    nodeHeader.appendChild(dragHandle);
    nodeHeader.appendChild(nodeTitle);
    nodeHeader.appendChild(nodeActions);
    
    const nodeContent = document.createElement('div');
    nodeContent.className = 'node-content';
    
    // 添加节点表单
    const nodeForm = createNodeForm(node, updateNodeField);
    nodeContent.appendChild(nodeForm);
    
    // 如果是有子节点的类型，添加子节点列表
    if (hasChildren(node.type)) {
        const branchContainer = createBranchContainer(node, depth, callbacks);
        nodeContent.appendChild(branchContainer);
    }
    
    li.appendChild(nodeHeader);
    li.appendChild(nodeContent);
    
    return li;
}