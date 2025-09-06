/**
 * 分支管理器
 */
import { createNodeItem } from './node-renderer.js';

/**
 * 创建分支容器
 * @param {Object} node 节点对象
 * @param {number} depth 嵌套深度
 * @param {Object} callbacks 回调函数对象
 * @returns {HTMLElement} 分支容器元素
 */
export function createBranchContainer(node, depth = 1, callbacks = {}) {
    const { showAddNodeModal, updateNodeField, toggleBreakpoint, runNode, deleteNode } = callbacks;
    
    const container = document.createElement('div');
    container.className = 'branch-container';
    container.dataset.depth = depth;
    
    if (node.type === 'if_element_exists' || node.type === 'if_condition') {
        // 创建if分支
        const ifBranch = document.createElement('div');
        ifBranch.className = 'branch if-branch';
        
        const ifTitle = document.createElement('h4');
        ifTitle.textContent = '如果存在';
        
        const ifList = document.createElement('ul');
        ifList.className = 'node-list sortable-list if-container';
        ifList.dataset.branch = 'if';
        ifList.dataset.parentId = node.id;
        ifList.dataset.acceptsNodes = 'true'; // 明确标记可以接收节点
        
        if (node.if_branch && Array.isArray(node.if_branch)) {
            node.if_branch.forEach((childNode, childIndex) => {
                // 传递所有回调函数给子节点
                const childItem = createNodeItem(childNode, childIndex, depth + 1, {
                    updateNodeField,
                    toggleBreakpoint,
                    runNode,
                    deleteNode,
                    showAddNodeModal
                });
                ifList.appendChild(childItem);
            });
        }
        
        // 添加"添加节点"按钮
        const addNodeBtn = document.createElement('button');
        addNodeBtn.className = 'add-nested-node-btn';
        addNodeBtn.textContent = '+ 添加节点';
        addNodeBtn.addEventListener('click', () => {
            if (typeof showAddNodeModal === 'function') {
                showAddNodeModal(node.id, 'if');
            }
        });
        
        ifBranch.appendChild(ifTitle);
        ifBranch.appendChild(ifList);
        ifBranch.appendChild(addNodeBtn);
        
        // 创建else分支
        const elseBranch = document.createElement('div');
        elseBranch.className = 'branch else-branch';
        
        const elseTitle = document.createElement('h4');
        elseTitle.textContent = '否则';
        
        const elseList = document.createElement('ul');
        elseList.className = 'node-list sortable-list else-container';
        elseList.dataset.branch = 'else';
        elseList.dataset.parentId = node.id;
        elseList.dataset.acceptsNodes = 'true'; // 明确标记可以接收节点
        
        if (node.else_branch && Array.isArray(node.else_branch)) {
            node.else_branch.forEach((childNode, childIndex) => {
                // 传递所有回调函数给子节点
                const childItem = createNodeItem(childNode, childIndex, depth + 1, {
                    updateNodeField,
                    toggleBreakpoint,
                    runNode,
                    deleteNode,
                    showAddNodeModal
                });
                elseList.appendChild(childItem);
            });
        }
        
        // 添加"添加节点"按钮
        const addElseNodeBtn = document.createElement('button');
        addElseNodeBtn.className = 'add-nested-node-btn';
        addElseNodeBtn.textContent = '+ 添加节点';
        addElseNodeBtn.addEventListener('click', () => {
            if (typeof showAddNodeModal === 'function') {
                showAddNodeModal(node.id, 'else');
            }
        });
        
        elseBranch.appendChild(elseTitle);
        elseBranch.appendChild(elseList);
        elseBranch.appendChild(addElseNodeBtn);
        
        container.appendChild(ifBranch);
        container.appendChild(elseBranch);
    } else if (node.type === 'for_each_element' || node.type === 'for_each') {
        // 创建循环体
        const loopBranch = document.createElement('div');
        loopBranch.className = 'branch loop-branch';
        
        const loopTitle = document.createElement('h4');
        loopTitle.textContent = '循环体';
        
        const loopList = document.createElement('ul');
        loopList.className = 'node-list sortable-list loop-container';
        loopList.dataset.branch = 'loop';
        loopList.dataset.parentId = node.id;
        loopList.dataset.acceptsNodes = 'true'; // 明确标记可以接收节点
        
        if (node.loop_body && Array.isArray(node.loop_body)) {
            node.loop_body.forEach((childNode, childIndex) => {
                // 传递所有回调函数给子节点
                const childItem = createNodeItem(childNode, childIndex, depth + 1, {
                    updateNodeField,
                    toggleBreakpoint,
                    runNode,
                    deleteNode,
                    showAddNodeModal
                });
                loopList.appendChild(childItem);
            });
        }
        
        // 添加"添加节点"按钮
        const addLoopNodeBtn = document.createElement('button');
        addLoopNodeBtn.className = 'add-nested-node-btn';
        addLoopNodeBtn.textContent = '+ 添加节点';
        addLoopNodeBtn.addEventListener('click', () => {
            if (typeof showAddNodeModal === 'function') {
                showAddNodeModal(node.id, 'loop');
            }
        });
        
        loopBranch.appendChild(loopTitle);
        loopBranch.appendChild(loopList);
        loopBranch.appendChild(addLoopNodeBtn);
        
        container.appendChild(loopBranch);
    }
    
    return container;
}