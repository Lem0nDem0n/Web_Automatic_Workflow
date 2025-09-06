/**
 * 文本输入组件
 */
import { pickElement } from '../utils.js';
import { createSafeInputHandler } from './input-utils.js';
import { createAutoExpandTextarea } from './auto-expand-utils.js';

/**
 * 创建文本输入
 * @param {Object} node 节点对象
 * @param {Function} updateNodeField 更新节点字段的回调函数
 * @returns {HTMLElement} 输入元素
 */
export function createTextInput(node, updateNodeField) {
    const container = document.createElement('div');
    container.className = 'node-form';
    
    const selectorContainer = document.createElement('div');
    selectorContainer.className = 'input-with-picker';
    
    // 使用自动扩展的textarea替代普通input
    const selectorInput = createAutoExpandTextarea({
        placeholder: '输入框的CSS选择器',
        value: node.selector || '',
        dataKey: 'selector',
        minRows: 1,
        maxRows: 3
    });
    selectorInput.className = 'auto-expand-textarea';
    selectorInput.addEventListener('input', createSafeInputHandler(node, 'selector', updateNodeField));
    
    const button = document.createElement('button');
    button.className = 'pick-element-btn';
    button.textContent = '选择';
    button.addEventListener('click', () => pickElement(node.type, 'selector', false, null, node.id));
    
    selectorContainer.appendChild(selectorInput);
    selectorContainer.appendChild(button);
    
    // 使用自动扩展的textarea替代普通input
    const textInput = createAutoExpandTextarea({
        placeholder: '要输入的文本 (可用 {{变量}} )',
        value: node.text || '',
        dataKey: 'text',
        minRows: 1,
        maxRows: 8
    });
    textInput.className = 'auto-expand-textarea';
    textInput.addEventListener('input', createSafeInputHandler(node, 'text', updateNodeField));
    
    container.appendChild(selectorContainer);
    container.appendChild(textInput);
    
    return container;
}