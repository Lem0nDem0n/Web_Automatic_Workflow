/**
 * 选择器输入组件
 */
import { pickElement } from '../utils.js';
import { createAutoExpandTextarea } from './auto-expand-utils.js';

/**
 * 创建选择器输入
 * @param {Object} node 节点对象
 * @param {Function} updateNodeField 更新节点字段的回调函数
 * @param {Object} communicationManager 通信管理器实例（可选）
 * @returns {HTMLElement} 输入元素
 */
export function createSelectorInput(node, updateNodeField, communicationManager = null) {
    const container = document.createElement('div');
    container.className = 'input-with-picker';
    
    // 使用自动扩展的textarea替代普通input
    const input = createAutoExpandTextarea({
        placeholder: 'CSS 选择器',
        value: node.selector || '',
        dataKey: 'selector',
        minRows: 1,
        maxRows: 5
    });
    input.className = 'auto-expand-textarea';
    
    // 添加错误处理和回退机制
    input.addEventListener('input', (e) => {
        const value = e.target.value;
        
        try {
            // 首先尝试使用传入的updateNodeField函数
            if (typeof updateNodeField === 'function') {
                updateNodeField('selector', value);
            } else {
                // 回退到全局函数
                if (typeof window.updateNodeField === 'function') {
                    window.updateNodeField('selector', value);
                } else {
                    // 最后的回退：直接更新节点数据并通知父窗口
                    console.warn('updateNodeField function not available, using fallback');
                    node.selector = value;
                    
                    // 优先使用CommunicationManager进行通信
                    if (communicationManager && typeof communicationManager.nodeUpdated === 'function') {
                        communicationManager.nodeUpdated(node);
                    } else if (window.parent && window.parent.postMessage) {
                        // 回退到直接postMessage
                        window.parent.postMessage({
                            type: 'NODE_FIELD_UPDATED',
                            nodeId: node.id,
                            field: 'selector',
                            value: value
                        }, '*');
                    }
                }
            }
        } catch (error) {
            console.error('Error updating selector field:', error);
            // 即使出错也要更新本地数据
            node.selector = value;
        }
    });
    
    const button = document.createElement('button');
    button.className = 'pick-element-btn';
    button.textContent = '选择';
    button.addEventListener('click', () => {
        try {
            if (communicationManager && typeof communicationManager.pickElement === 'function') {
                communicationManager.pickElement(node.type, 'selector', false, null, node.id);
            } else {
                // 传递node.id用于精确匹配
                pickElement(node.type, 'selector', false, null, node.id);
            }
        } catch (error) {
            console.error('Error picking element:', error);
        }
    });
    
    container.appendChild(input);
    container.appendChild(button);
    
    return container;
}