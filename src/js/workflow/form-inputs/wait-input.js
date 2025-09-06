/**
 * 等待输入组件
 */
import { createSafeInputHandler } from './input-utils.js';

/**
 * 创建等待输入
 * @param {Object} node 节点对象
 * @param {Function} updateNodeField 更新节点字段的回调函数
 * @returns {HTMLElement} 输入元素
 */
export function createWaitInput(node, updateNodeField) {
    const input = document.createElement('input');
    input.dataset.key = 'duration';
    input.type = 'number';
    input.value = node.duration || '500';
    input.placeholder = '等待时间 (毫秒)';
    input.addEventListener('input', createSafeInputHandler(node, 'duration', updateNodeField));
    
    return input;
}