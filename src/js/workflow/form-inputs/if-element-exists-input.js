/**
 * 条件判断节点输入组件
 */
import { pickElement } from '../utils.js';

/**
 * 创建条件判断节点输入
 * @param {Object} node 节点对象
 * @param {Function} updateNodeField 更新节点字段的回调函数
 * @returns {HTMLElement} 输入元素
 */
export function createIfElementExistsInput(node, updateNodeField) {
    const container = document.createElement('div');
    container.className = 'node-form';
    
    // 元素选择器
    const selectorContainer = document.createElement('div');
    selectorContainer.className = 'input-with-picker';
    
    const selectorInput = document.createElement('input');
    selectorInput.dataset.key = 'selector';
    selectorInput.value = node.selector || '';
    selectorInput.placeholder = '要检查的元素 (CSS 选择器)';
    selectorInput.addEventListener('input', (e) => updateNodeField('selector', e.target.value)); // 修复：移除node参数
    
    const button = document.createElement('button');
    button.className = 'pick-element-btn';
    button.textContent = '选择';
    button.addEventListener('click', () => pickElement(node.type, 'selector', false, null, node.id));
    
    selectorContainer.appendChild(selectorInput);
    selectorContainer.appendChild(button);
    container.appendChild(selectorContainer);
    
    return container;
}