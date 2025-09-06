/**
 * 通信管理器
 * 负责处理与父页面的通信
 */
export class CommunicationManager {
    /**
     * 构造函数
     * @param {string} workflowId 工作流ID
     */
    constructor(workflowId) {
        this.workflowId = workflowId;
    }
    
    /**
     * 通知父页面
     * @param {string} type 消息类型
     * @param {Object} data 消息数据
     */
    notifyParent(type, data = {}) {
        window.parent.postMessage({
            type,
            workflowId: this.workflowId,
            ...data
        }, '*');
    }
    
    /**
     * 运行节点
     * @param {Object} node 节点对象
     */
    runNode(node) {
        this.notifyParent('RUN_NODE', { node });
    }
    
    /**
     * 选择元素
     * @param {string} type 节点类型
     * @param {string} field 字段名
     */
    pickElement(type, field) {
        this.notifyParent('PICK_ELEMENT', { type, field });
    }
    
    /**
     * 节点已更新
     * @param {Object} node 节点对象
     */
    nodeUpdated(node) {
        this.notifyParent('NODE_UPDATED', { node });
    }
    
    /**
     * 节点已添加
     * @param {Object} node 节点对象
     */
    nodeAdded(node) {
        this.notifyParent('NODE_ADDED', { node });
    }
    
    /**
     * 节点已删除
     * @param {number} index 节点索引
     */
    nodeDeleted(index) {
        this.notifyParent('NODE_DELETED', { index });
    }
    
    /**
     * 节点列表已更新
     * @param {Array} nodes 节点数组
     */
    nodesUpdated(nodes) {
        this.notifyParent('NODES_UPDATED', { nodes });
    }
    
    /**
     * 通知iframe
     * @param {HTMLIFrameElement} targetIframe 目标iframe
     * @param {Object} message 消息对象
     */
    notifyIframe(targetIframe, message) {
        if (targetIframe && targetIframe.contentWindow) {
            targetIframe.contentWindow.postMessage({
                workflowId: this.workflowId,
                ...message
            }, '*');
        }
    }
    
    /**
     * 变量已更新
     * @param {Object} variables 变量对象
     */
    variablesUpdated(variables) {
        this.notifyParent('VARIABLES_UPDATED', { variables });
    }
}