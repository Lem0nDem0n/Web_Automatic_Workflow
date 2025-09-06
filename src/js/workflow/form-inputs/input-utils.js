/**
 * 输入处理工具函数
 */

/**
 * 安全的字段更新函数
 * @param {Object} node 节点对象
 * @param {string} field 字段名
 * @param {*} value 字段值
 * @param {Function} updateNodeField 更新函数
 * @param {Object} communicationManager 通信管理器实例（可选）
 */
// 第23行 - safeUpdateField函数中
function safeUpdateField(node, field, value, updateNodeField, communicationManager) {
    try {
        // 首先尝试使用传入的updateNodeField函数
        if (typeof updateNodeField === 'function') {
            updateNodeField(field, value); // 修复：移除node参数，改为新的调用方式
            return true;
        }
        
        // 回退到全局函数
        if (typeof window.updateNodeField === 'function') {
            window.updateNodeField(node, field, value);
            return true;
        }
        
        // 最后的回退：直接更新节点数据
        console.warn('updateNodeField function not available, using direct update');
        node[field] = value;
        
        // 优先使用CommunicationManager进行通信
        if (communicationManager && typeof communicationManager.nodeUpdated === 'function') {
            communicationManager.nodeUpdated(node);
        } else if (window.parent && window.parent.postMessage) {
            // 回退到直接postMessage
            window.parent.postMessage({
                type: 'NODE_FIELD_UPDATED',
                nodeId: node.id,
                field: field,
                value: value
            }, '*');
        }
        
        return true;
    } catch (error) {
        console.error('Error updating field:', field, error);
        // 即使出错也要更新本地数据
        node[field] = value;
        return false;
    }
}

/**
 * 创建安全的输入事件处理器
 * @param {Object} node 节点对象
 * @param {string} field 字段名
 * @param {Function} updateNodeField 更新函数
 * @param {Object} communicationManager 通信管理器实例（可选）
 * @returns {Function} 事件处理器
 */
export function createSafeInputHandler(node, field, updateNodeField, communicationManager = null) {
    return (e) => {
        const value = e.target.value;
        safeUpdateField(node, field, value, updateNodeField, communicationManager);
    };
}