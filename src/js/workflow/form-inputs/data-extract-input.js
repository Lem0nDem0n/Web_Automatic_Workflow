/**
 * 数据提取输入组件
 */
import { pickElement } from '../utils.js';
import { createSafeInputHandler } from './input-utils.js';

/**
 * 创建数据提取输入
 * @param {Object} node 节点对象
 * @param {Function} updateNodeField 更新节点字段的回调函数
 * @returns {HTMLElement} 输入元素
 */
export function createDataExtractInput(node, updateNodeField) {
    const container = document.createElement('div');
    container.className = 'node-form';
    
    const selectorContainer = document.createElement('div');
    selectorContainer.className = 'input-with-picker';
    
    const selectorInput = document.createElement('input');
    selectorInput.dataset.key = 'selector';
    selectorInput.value = node.selector || '';
    selectorInput.placeholder = '要提取数据的元素选择器';
    selectorInput.addEventListener('input', createSafeInputHandler(node, 'selector', updateNodeField));
    
    const button = document.createElement('button');
    button.className = 'pick-element-btn';
    button.textContent = '选择';
    button.addEventListener('click', () => pickElement(node.type, 'selector', false, null, node.id));
    
    selectorContainer.appendChild(selectorInput);
    selectorContainer.appendChild(button);
    
    const variableNameInput = document.createElement('input');
    variableNameInput.dataset.key = 'variableName';
    variableNameInput.value = node.variableName || '';
    variableNameInput.placeholder = '存入变量名 (例如: price)';
    variableNameInput.addEventListener('input', createSafeInputHandler(node, 'variableName', updateNodeField));
    
    container.appendChild(selectorContainer);
    container.appendChild(variableNameInput);
    
    return container;
}