/**
 * 中央API管理器
 * 统一管理工作流的所有API和依赖注入
 */
import { CommunicationManager } from './communication.js';
import { NodeManager } from './node-manager.js';
import { VariableManager } from './variable-manager.js';
import { findNodeById, generateUniqueId, deepClone, pickElement } from './utils.js';

export class WorkflowAPIManager {
    // 静态变量，防止重复绑定事件监听器
    static eventListenersInitialized = false;
    static globalLastEventTarget = null;
    
    constructor(workflowId, options = {}) {
        this.workflowId = workflowId;
        this.options = options;
        
        // 保存容器引用以动态获取数据
        this.container = options.container;
        
        // 初始化数据（如果没有容器，使用传入的数据）
        this._nodes = options.nodes || [];
        this.variables = options.variables || {};
        
        // 初始化管理器
        this.communication = new CommunicationManager(workflowId);
        this.nodeManager = new NodeManager((type, data) => this.handleNotification(type, data));
        this.variableManager = new VariableManager((type, data) => this.handleNotification(type, data));
        
        // 只在主页面（非iframe）且第一次实例化时绑定事件监听器
        if (!WorkflowAPIManager.eventListenersInitialized && !this.isInIframe()) {
            this.initializeEventListeners();
            WorkflowAPIManager.eventListenersInitialized = true;
        }
        
        // 绑定方法到实例
        this.updateNodeField = this.updateNodeField.bind(this);
        this.addNode = this.addNode.bind(this);
        this.deleteNode = this.deleteNode.bind(this);
        this.toggleBreakpoint = this.toggleBreakpoint.bind(this);
        this.runNode = this.runNode.bind(this);
        this.addVariable = this.addVariable.bind(this);
        this.removeVariable = this.removeVariable.bind(this);
        this.updateVariableValue = this.updateVariableValue.bind(this);
        this.pickElement = this.pickElement.bind(this);
        
        // 设置向后兼容的全局函数（如果需要）
        if (options.enableGlobalCompat !== false) {
            this.setupGlobalCompatibility();
        }
    }
    
    /**
     * 检查是否在iframe中
     * @returns {boolean} 是否在iframe中
     */
    isInIframe() {
        try {
            return window.self !== window.top;
        } catch (e) {
            return true;
        }
    }
    
    /**
     * 初始化事件监听器（只在主页面执行一次）
     */
    initializeEventListeners() {
        // 只在主页面绑定事件监听器
        if (this.isInIframe()) {
            console.log('在iframe中，跳过事件监听器绑定');
            return;
        }
        
        console.log('在主页面中，初始化事件监听器');
        
        // 增强事件监听器
        document.addEventListener('focusin', (e) => {
            WorkflowAPIManager.globalLastEventTarget = e.target;
            console.log('focusin事件:', e.target);
        });
        
        document.addEventListener('input', (e) => {
            WorkflowAPIManager.globalLastEventTarget = e.target;
            console.log('input事件:', e.target);
        });
        
        document.addEventListener('change', (e) => {
            WorkflowAPIManager.globalLastEventTarget = e.target;
            console.log('change事件:', e.target);
        });
        
        // 添加点击事件监听，确保能捕获到用户交互
        document.addEventListener('click', (e) => {
            if (e.target.matches('input, select, textarea')) {
                WorkflowAPIManager.globalLastEventTarget = e.target;
                console.log('click事件:', e.target);
            }
        });
    }
    
    /**
     * 获取最近的事件目标
     */
    get lastEventTarget() {
        return WorkflowAPIManager.globalLastEventTarget;
    }
    
    /**
     * 处理通知
     * @param {string} type 通知类型
     * @param {Object} data 通知数据
     */
    handleNotification(type, data) {
        switch (type) {
            case 'NODE_UPDATED':
                this.communication.nodeUpdated(data.node);
                break;
            case 'NODE_ADDED':
                this.communication.nodeAdded(data.node);
                break;
            case 'NODE_DELETED':
                this.communication.nodeDeleted(data.index);
                break;
            case 'NODES_UPDATED':
                this.communication.nodesUpdated(this.nodes);
                break;
            case 'VARIABLES_UPDATED':
                this.communication.variablesUpdated(this.variables);
                break;
        }
    }
    
    /**
     * 更新节点字段
     * @param {string} field 字段名
     * @param {*} value 字段值
     * @param {Object} node 节点对象（可选，用于向后兼容）
     */
    updateNodeField(field, value, node = null) {
        console.log('=== updateNodeField 开始 ===');
        console.log('参数:', { field, value, node });
        
        let targetField, targetValue, targetNode;
        
        if (typeof field === 'object' && field !== null) {
            // 旧的调用方式：updateNodeField(node, field, value)
            targetNode = field;
            targetField = value;
            targetValue = node;
            console.log('使用旧的调用方式');
        } else if (node !== null && typeof node === 'object') {
            // 新的三参数调用方式：updateNodeField(field, value, node)
            targetField = field;
            targetValue = value;
            targetNode = node;
            console.log('使用三参数调用方式');
        } else {
            // 新的两参数调用方式：updateNodeField(field, value)
            targetField = field;
            targetValue = value;
            targetNode = this.getCurrentNode();
            console.log('使用两参数调用方式，推断节点:', targetNode);
        }
        
        console.log('目标参数:', { targetField, targetValue, targetNode });
        
        if (!targetNode || !targetNode.id) {
            console.warn('无法更新节点字段：节点未找到');
            console.log('当前可用节点:', this.nodes.map(n => ({ id: n.id, type: n.type })));
            return false;
        }
        
        console.log('更新前节点数据:', JSON.stringify(targetNode, null, 2));
        
        const success = this.nodeManager.updateNodeField(this.nodes, targetNode.id, targetField, targetValue);
        
        console.log('nodeManager.updateNodeField 返回:', success);
        
        if (success) {
            // 获取更新后的节点数据
            const updatedNode = this.findNodeById(targetNode.id);
            console.log('更新后节点数据:', JSON.stringify(updatedNode, null, 2));
            
            console.log('发送 NODE_UPDATED 通知到父页面');
            this.handleNotification('NODE_UPDATED', { node: updatedNode });
            
            // 验证数据是否真的更新了
            if (updatedNode && updatedNode[targetField] === targetValue) {
                console.log('✅ 节点字段更新成功:', targetField, '=', targetValue);
            } else {
                console.error('❌ 节点字段更新失败，期望值:', targetValue, '实际值:', updatedNode ? updatedNode[targetField] : 'undefined');
            }
        } else {
            console.error('❌ nodeManager.updateNodeField 失败');
        }
        
        console.log('=== updateNodeField 结束 ===');
        return success;
    }
    
    /**
     * 获取当前节点（用于上下文推断）
     * @returns {Object|null} 当前节点
     */
    getCurrentNode() {
        console.log('=== getCurrentNode 开始调试 ===');
        
        // 方法1：尝试从当前活动的输入元素推断节点
        const activeElement = document.activeElement;
        console.log('activeElement:', activeElement, activeElement?.tagName, activeElement?.className);
        
        if (activeElement && activeElement.closest) {
            // 向上查找包含节点ID的父元素，使用更精确的选择器
            const nodeItem = activeElement.closest('.node-item[data-id]');
            console.log('通过activeElement找到的nodeItem:', nodeItem, nodeItem?.dataset?.id);
            
            if (nodeItem && nodeItem.dataset.id) {
                const foundNode = this.findNodeById(nodeItem.dataset.id);
                if (foundNode) {
                    console.log('✅ 通过activeElement找到节点:', foundNode.id, foundNode.type);
                    return foundNode;
                }
            }
        }
        
        // 方法2：尝试从最近的事件目标推断
        console.log('lastEventTarget:', this.lastEventTarget, this.lastEventTarget?.tagName, this.lastEventTarget?.className);
        
        if (this.lastEventTarget && this.lastEventTarget.closest) {
            const nodeItem = this.lastEventTarget.closest('.node-item[data-id]');
            console.log('通过lastEventTarget找到的nodeItem:', nodeItem, nodeItem?.dataset?.id);
            
            if (nodeItem && nodeItem.dataset.id) {
                const foundNode = this.findNodeById(nodeItem.dataset.id);
                if (foundNode) {
                    console.log('✅ 通过lastEventTarget找到节点:', foundNode.id, foundNode.type);
                    return foundNode;
                }
            }
        }
        
        // 方法3：尝试从所有输入元素中查找最近获得焦点的
        const allInputs = document.querySelectorAll('input, select, textarea');
        console.log('找到的所有输入元素数量:', allInputs.length);
        
        for (let input of allInputs) {
            if (input === document.activeElement || input === this.lastEventTarget) {
                const nodeItem = input.closest('.node-item[data-id]');
                console.log('通过输入元素遍历找到的nodeItem:', nodeItem, nodeItem?.dataset?.id);
                
                if (nodeItem && nodeItem.dataset.id) {
                    const foundNode = this.findNodeById(nodeItem.dataset.id);
                    if (foundNode) {
                        console.log('✅ 通过输入元素遍历找到节点:', foundNode.id, foundNode.type);
                        return foundNode;
                    }
                }
            }
        }
        
        // 方法4：作为最后手段，查找所有节点项并尝试匹配
        const allNodeItems = document.querySelectorAll('.node-item[data-id]');
        console.log('找到的所有节点项数量:', allNodeItems.length);
        
        for (let nodeItem of allNodeItems) {
            console.log('检查节点项:', nodeItem.dataset.id);
            // 检查这个节点项是否包含当前活动元素或最近事件目标
            if ((activeElement && nodeItem.contains(activeElement)) || 
                (this.lastEventTarget && nodeItem.contains(this.lastEventTarget))) {
                const foundNode = this.findNodeById(nodeItem.dataset.id);
                if (foundNode) {
                    console.log('✅ 通过包含关系找到节点:', foundNode.id, foundNode.type);
                    return foundNode;
                }
            }
        }
        
        console.warn('❌ 无法推断当前节点');
        console.log('调试信息:');
        console.log('- activeElement:', activeElement);
        console.log('- lastEventTarget:', this.lastEventTarget);
        console.log('- 可用节点:', this.nodes.map(n => ({ id: n.id, type: n.type })));
        console.log('- DOM中的节点项:', Array.from(allNodeItems).map(item => item.dataset.id));
        console.log('=== getCurrentNode 结束调试 ===');
        
        return null;
    }
    
    /**
     * 添加节点
     * @param {string} type 节点类型
     * @returns {Object} 新节点
     */
    addNode(type) {
        const newNode = this.nodeManager.addNode(this.nodes, type);
        this.handleNotification('NODE_ADDED', { node: newNode });
        return newNode;
    }
    
    /**
     * 删除节点
     * @param {number} index 节点索引
     * @param {string} nodeId 节点ID（可选）
     * @returns {boolean} 是否删除成功
     */
    deleteNode(index, nodeId = null) {
        const success = this.nodeManager.deleteNode(this.nodes, index, nodeId);
        if (success) {
            this.handleNotification('NODE_DELETED', { index });
        }
        return success;
    }
    
    /**
     * 切换断点
     * @param {Object} node 节点对象
     * @param {number} index 节点索引
     * @returns {boolean} 是否切换成功
     */
    toggleBreakpoint(node, index) {
        console.log('=== API Manager toggleBreakpoint 开始 ===');
        console.log('节点ID:', node.id, '当前断点状态:', node.isBreakpoint);
        console.log('nodes数组长度:', this.nodes.length);
        
        const success = this.nodeManager.toggleBreakpoint(this.nodes, node, index);
        console.log('NodeManager更新结果:', success);
        
        if (success) {
            console.log('✅ 断点切换成功，发送通知');
            this.handleNotification('NODE_UPDATED', { node });
            this.handleNotification('NODES_UPDATED', { nodes: this.nodes });
        } else {
            console.error('❌ 断点切换失败，可能的原因：');
            console.error('1. 节点ID不匹配');
            console.error('2. 节点不在当前nodes数组中');
            console.error('3. 递归查找逻辑有问题');
            
            // 提供调试信息
            console.log('当前nodes数组中的节点ID:', this.nodes.map(n => n.id));
            console.log('要查找的节点ID:', node.id);
        }
        
        console.log('=== API Manager toggleBreakpoint 结束 ===');
        return success;
    }
    
    /**
     * 运行节点
     * @param {Object} node 节点对象
     */
    runNode(node) {
        this.communication.runNode(node);
    }
    
    /**
     * 添加变量
     * @returns {Object} 更新后的变量对象
     */
    addVariable() {
        this.variables = this.variableManager.addVariable(this.variables);
        this.handleNotification('VARIABLES_UPDATED', { variables: this.variables });
        return this.variables;
    }
    
    /**
     * 删除变量
     * @param {string} name 变量名
     * @returns {Object} 更新后的变量对象
     */
    removeVariable(name) {
        this.variables = this.variableManager.removeVariable(this.variables, name);
        this.handleNotification('VARIABLES_UPDATED', { variables: this.variables });
        return this.variables;
    }
    
    /**
     * 更新变量值
     * @param {string} name 变量名
     * @param {string} value 变量值
     * @returns {Object} 更新后的变量对象
     */
    updateVariableValue(name, value) {
        this.variables = this.variableManager.updateVariableValue(this.variables, name, value);
        this.handleNotification('VARIABLES_UPDATED', { variables: this.variables });
        return this.variables;
    }
    
    /**
     * 选择元素
     * @param {string} nodeType 节点类型
     * @param {string} fieldName 字段名
     */
    pickElement(nodeType, fieldName) {
        this.communication.pickElement(nodeType, fieldName);
        // 调用工具函数显示选择提示
        pickElement(nodeType, fieldName);
    }
    
    /**
     * 根据ID查找节点
     * @param {string} id 节点ID
     * @returns {Object|null} 找到的节点
     */
    findNodeById(id) {
        return findNodeById(this.nodes, id);
    }
    
    /**
     * 获取API接口
     * @returns {Object} API接口对象
     */
    getAPI() {
        return {
            // 节点操作 - 使用bind保持this上下文
            updateNodeField: this.updateNodeField.bind(this),
            addNode: this.addNode.bind(this),
            deleteNode: this.deleteNode.bind(this),
            toggleBreakpoint: this.toggleBreakpoint.bind(this),
            runNode: this.runNode.bind(this),
            findNodeById: this.findNodeById.bind(this),
            
            // 变量操作
            addVariable: this.addVariable.bind(this),
            removeVariable: this.removeVariable.bind(this),
            updateVariableValue: this.updateVariableValue.bind(this),
            
            // 工具函数
            pickElement: this.pickElement.bind(this),
            
            // 数据访问
            get nodes() { return this.nodes; },
            get variables() { return this.variables; },
            
            // 管理器访问
            communication: this.communication,
            nodeManager: this.nodeManager,
            variableManager: this.variableManager
        };
    }
    
    /**
     * 设置向后兼容的全局函数
     */
    setupGlobalCompatibility() {
        // 保持向后兼容性，但添加警告
        const deprecationWarning = (funcName) => {
            console.warn(`使用全局函数 ${funcName} 已过时，请使用 WorkflowAPIManager 实例`);
        };
        
        window.updateNodeField = (...args) => {
            deprecationWarning('updateNodeField');
            return this.updateNodeField(...args);
        };
        
        window.toggleBreakpoint = (...args) => {
            deprecationWarning('toggleBreakpoint');
            return this.toggleBreakpoint(...args);
        };
        
        window.runNode = (...args) => {
            deprecationWarning('runNode');
            return this.runNode(...args);
        };
        
        // 暴露数据（只读）
        Object.defineProperty(window, 'nodes', {
            get: () => {
                deprecationWarning('nodes');
                return this.nodes;
            },
            configurable: true
        });
        
        Object.defineProperty(window, 'variables', {
            get: () => {
                deprecationWarning('variables');
                return this.variables;
            },
            configurable: true
        });
    }
    
    /**
     * 销毁API管理器
     */
    destroy() {
        // 清理全局函数
        if (window.updateNodeField) delete window.updateNodeField;
        if (window.toggleBreakpoint) delete window.toggleBreakpoint;
        if (window.runNode) delete window.runNode;
        
        // 清理数据引用
        this.nodes = null;
        this.variables = null;
        this.communication = null;
        this.nodeManager = null;
        this.variableManager = null;
    }
    
    // 添加动态获取节点的 getter
    get nodes() {
        // 如果有容器，从容器获取最新数据
        if (this.container && this.container.has('nodes')) {
            return this.container.resolve('nodes');
        }
        // 否则使用静态数据
        return this._nodes;
    }

    set nodes(value) {
        this._nodes = value;
        // 如果有容器，也更新容器中的数据
        if (this.container) {
            this.container.registerInstance('nodes', value);
        }
    }
}
