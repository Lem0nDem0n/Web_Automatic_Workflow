/**
 * 设置变量输入组件
 */
import { createSafeInputHandler } from './input-utils.js';

/**
 * 创建设置变量输入
 * @param {Object} node 节点对象
 * @param {Function} updateNodeField 更新节点字段的回调函数
 * @returns {HTMLElement} 输入元素
 */
export function createSetVariableInput(node, updateNodeField) {
    const container = document.createElement('div');
    container.className = 'node-form';
    
    const nameInput = document.createElement('input');
    nameInput.dataset.key = 'name';
    nameInput.value = node.name || '';
    nameInput.placeholder = '变量名 (例如: token)';
    nameInput.addEventListener('input', createSafeInputHandler(node, 'name', updateNodeField));
    
    const valueInput = document.createElement('input');
    valueInput.dataset.key = 'value';
    valueInput.value = node.value || '';
    valueInput.placeholder = '变量值 (支持 {{变量}} )';
    valueInput.addEventListener('input', createSafeInputHandler(node, 'value', updateNodeField));
    
    container.appendChild(nameInput);
    container.appendChild(valueInput);
    
    return container;
}