/**
 * 等待选择器输入组件
 */
import { pickElement } from '../utils.js';

/**
 * 创建等待选择器输入
 * @param {Object} node 节点对象
 * @param {Function} updateNodeField 更新节点字段的回调函数
 * @returns {HTMLElement} 输入元素
 */
export function createWaitForSelectorInput(node, updateNodeField) {
    const container = document.createElement('div');
    container.className = 'node-form';
    
    const selectorContainer = document.createElement('div');
    selectorContainer.className = 'input-with-picker';
    
    const selectorInput = document.createElement('input');
    selectorInput.dataset.key = 'selector';
    selectorInput.value = node.selector || '';
    selectorInput.placeholder = 'CSS 选择器';
    selectorInput.addEventListener('input', (e) => updateNodeField('selector', e.target.value)); // 修复：移除node参数
    
    const button = document.createElement('button');
    button.className = 'pick-element-btn';
    button.textContent = '选择';
    button.addEventListener('click', () => pickElement(node.type, 'selector', false, null, node.id));
    
    selectorContainer.appendChild(selectorInput);
    selectorContainer.appendChild(button);
    
    const timeoutInput = document.createElement('input');
    timeoutInput.dataset.key = 'timeout';
    timeoutInput.type = 'number';
    timeoutInput.value = node.timeout || '5000';
    timeoutInput.placeholder = '超时 (毫秒)';
    timeoutInput.addEventListener('input', (e) => updateNodeField('timeout', e.target.value)); // 修复：移除node参数
    
    const pollIntervalInput = document.createElement('input');
    pollIntervalInput.dataset.key = 'pollInterval';
    pollIntervalInput.type = 'number';
    pollIntervalInput.value = node.pollInterval || '300';
    pollIntervalInput.placeholder = '轮询间隔 (毫秒)';
    pollIntervalInput.addEventListener('input', (e) => updateNodeField('pollInterval', e.target.value)); // 修复：移除node参数
    
    container.appendChild(selectorContainer);
    container.appendChild(timeoutInput);
    container.appendChild(pollIntervalInput);
    
    return container;
}