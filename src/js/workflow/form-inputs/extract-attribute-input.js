/**
 * 提取属性输入组件
 */
import { pickElement } from '../utils.js';

/**
 * 创建提取属性输入
 * @param {Object} node 节点对象
 * @param {Function} updateNodeField 更新节点字段的回调函数
 * @returns {HTMLElement} 输入元素
 */
export function createExtractAttributeInput(node, updateNodeField) {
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
    
    const attributeInput = document.createElement('input');
    attributeInput.dataset.key = 'attribute';
    attributeInput.value = node.attribute || '';
    attributeInput.placeholder = '属性名 (例如: href)';
    attributeInput.addEventListener('input', (e) => updateNodeField('attribute', e.target.value)); // 修复：移除node参数
    
    const variableNameInput = document.createElement('input');
    variableNameInput.dataset.key = 'variableName';
    variableNameInput.value = node.variableName || '';
    variableNameInput.placeholder = '变量名';
    variableNameInput.addEventListener('input', (e) => updateNodeField('variableName', e.target.value)); // 修复：移除node参数
    
    container.appendChild(selectorContainer);
    container.appendChild(attributeInput);
    container.appendChild(variableNameInput);
    
    return container;
}