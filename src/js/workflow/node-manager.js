/**
 * 节点管理器
 * 负责处理工作流节点的增删改查
 */
import { hasChildren } from './node-types.js';

export class NodeManager {
    /**
     * 构造函数
     * @param {Function} notifyCallback 通知回调函数
     */
    constructor(notifyCallback) {
        this.notifyCallback = notifyCallback;
    }
    
    /**
     * 创建新节点
     * @param {string} type 节点类型
     * @returns {Object} 新节点对象
     */
    createNode(type) {
        // 创建新节点
        const newNode = {
            id: `node_${Date.now()}`,
            type: type,
            isBreakpoint: false
        };
        
        // 如果是有子节点的类型，初始化子节点数组
        if (hasChildren(type)) {
            if (type === 'if_element_exists' || type === 'if_condition') {
                newNode.if_branch = [];
                newNode.else_branch = [];
            } else if (type === 'for_each_element' || type === 'for_each') {
                newNode.loop_body = [];
            }
        }
        
        return newNode;
    }
    
    /**
     * 添加节点
     * @param {Array} nodes 节点数组
     * @param {string} type 节点类型
     * @returns {Object} 新节点对象
     */
    addNode(nodes, type) {
        const newNode = this.createNode(type);
        nodes.push(newNode);
        return newNode;
    }
    
    /**
     * 添加子节点
     * @param {Array} nodes 所有节点数组
     * @param {string} parentId 父节点ID
     * @param {string} branch 分支名称 (if/else/loop)
     * @param {string} type 节点类型
     * @returns {Object} 新节点对象
     */
    addChildNode(nodes, parentId, branch, type) {
        // 查找父节点
        const findParentNode = (nodeArray) => {
            for (let i = 0; i < nodeArray.length; i++) {
                const node = nodeArray[i];
                if (node.id === parentId) {
                    return { node, array: nodeArray, index: i };
                }
                
                // 递归查找子节点
                if (hasChildren(node.type)) {
                    if (node.type === 'if_element_exists' || node.type === 'if_condition') {
                        const ifResult = findParentNode(node.if_branch || []);
                        if (ifResult) return ifResult;
                        
                        const elseResult = findParentNode(node.else_branch || []);
                        if (elseResult) return elseResult;
                    } else if (node.type === 'for_each_element' || node.type === 'for_each') {
                        const loopResult = findParentNode(node.loop_body || []);
                        if (loopResult) return loopResult;
                    }
                }
            }
            return null;
        };
        
        const parentResult = findParentNode(nodes);
        if (!parentResult) return null;
        
        const { node: parentNode } = parentResult;
        
        // 创建新节点
        const newNode = this.createNode(type);
        
        // 添加到对应分支
        if (branch === 'if' && parentNode.if_branch) {
            parentNode.if_branch.push(newNode);
        } else if (branch === 'else' && parentNode.else_branch) {
            parentNode.else_branch.push(newNode);
        } else if (branch === 'loop' && parentNode.loop_body) {
            parentNode.loop_body.push(newNode);
        }
        
        return newNode;
    }
    
    /**
     * 删除节点
     * @param {Array} nodes 节点数组
     * @param {number} index 节点索引
     * @param {string} nodeId 节点ID (可选，用于嵌套节点)
     * @param {number} depth 节点深度 (可选，用于嵌套节点)
     * @returns {boolean} 是否删除成功
     */
    deleteNode(nodes, index, nodeId, depth = 1) {
        // 如果提供了nodeId，则查找嵌套节点
        if (nodeId) {
            const findAndDeleteNode = (nodeArray) => {
                for (let i = 0; i < nodeArray.length; i++) {
                    const node = nodeArray[i];
                    
                    // 找到匹配的节点
                    if (node.id === nodeId) {
                        nodeArray.splice(i, 1);
                        return true;
                    }
                    
                    // 递归查找子节点
                    if (hasChildren(node.type)) {
                        if (node.type === 'if_element_exists' || node.type === 'if_condition') {
                            if (findAndDeleteNode(node.if_branch || [])) return true;
                            if (findAndDeleteNode(node.else_branch || [])) return true;
                        } else if (node.type === 'for_each_element' || node.type === 'for_each') {
                            if (findAndDeleteNode(node.loop_body || [])) return true;
                        }
                    }
                }
                return false;
            };
            
            return findAndDeleteNode(nodes);
        }
        
        // 直接删除顶层节点
        if (index >= 0 && index < nodes.length) {
            nodes.splice(index, 1);
            return true;
        }
        
        return false;
    }
    
    /**
     * 切换节点断点状态
     * @param {Array} nodes 节点数组
     * @param {Object} node 节点对象
     * @param {number} index 节点索引 (可选，用于嵌套节点)
     * @returns {boolean} 是否切换成功
     */
    toggleBreakpoint(nodes, node, index) {
        console.log('=== NodeManager toggleBreakpoint 开始 ===');
        console.log('查找节点ID:', node.id);
        console.log('当前nodes数组:', nodes.map(n => ({id: n.id, type: n.type})));
        
        // 递归查找并切换断点状态
        const findAndToggle = (nodeArray) => {
            for (let i = 0; i < nodeArray.length; i++) {
                const currentNode = nodeArray[i];
                if (currentNode.id === node.id) {
                    console.log('✅ 找到目标节点，切换断点状态');
                    console.log('切换前状态:', currentNode.isBreakpoint);
                    currentNode.isBreakpoint = !currentNode.isBreakpoint;
                    console.log('切换后状态:', currentNode.isBreakpoint);
                    return true;
                }
                
                // 递归查找子节点
                if (currentNode.if_branch && findAndToggle(currentNode.if_branch)) return true;
                if (currentNode.else_branch && findAndToggle(currentNode.else_branch)) return true;
                if (currentNode.loop_body && findAndToggle(currentNode.loop_body)) return true;
            }
            return false;
        };
        
        const result = findAndToggle(nodes);
        console.log('NodeManager toggleBreakpoint 结果:', result);
        console.log('=== NodeManager toggleBreakpoint 结束 ===');
        return result;
    }
    
    /**
     * 更新节点字段
     * @param {Array} nodes 节点数组
     * @param {string} nodeId 节点ID
     * @param {string} field 字段名
     * @param {*} value 字段值
     * @returns {boolean} 是否更新成功
     */
    updateNodeField(nodes, nodeId, field, value) {
        console.log('=== NodeManager.updateNodeField 开始 ===');
        console.log('参数:', { nodeId, field, value });
        console.log('节点数组:', nodes);
        console.log('节点数组长度:', nodes.length);
        
        // 查找并更新节点字段
        const findAndUpdateNode = (nodeArray) => {
            console.log('查找节点数组:', nodeArray.map(n => ({ id: n.id, type: n.type })));
            
            for (let i = 0; i < nodeArray.length; i++) {
                const node = nodeArray[i];
                console.log(`检查节点 ${i}:`, { id: node.id, type: node.type });
                
                // 找到匹配的节点
                if (node.id === nodeId) {
                    console.log('✅ 找到匹配节点，更新字段:', field, '=', value);
                    node[field] = value;
                    console.log('更新后节点:', node);
                    return true;
                }
                
                // 递归查找子节点
                if (hasChildren(node.type)) {
                    console.log('递归查找子节点:', node.type);
                    if (node.type === 'if_element_exists' || node.type === 'if_condition') {
                        if (findAndUpdateNode(node.if_branch || [])) return true;
                        if (findAndUpdateNode(node.else_branch || [])) return true;
                    } else if (node.type === 'for_each_element' || node.type === 'for_each') {
                        if (findAndUpdateNode(node.loop_body || [])) return true;
                    }
                }
            }
            console.log('❌ 在当前数组中未找到节点');
            return false;
        };
        
        const result = findAndUpdateNode(nodes);
        console.log('NodeManager.updateNodeField 结果:', result);
        console.log('=== NodeManager.updateNodeField 结束 ===');
        return result;
    }
}