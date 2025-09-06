/**
 * 自动扩展输入组件
 */
import { pickElement } from '../utils.js';
import { createSafeInputHandler } from './input-utils.js';
import { createAutoExpandTextarea } from './auto-expand-utils.js';

/**
 * 创建自动扩展选择器输入
 * @param {Object} node 节点对象
 * @param {Function} updateNodeField 更新节点字段的回调函数
 * @param {Object} communicationManager 通信管理器实例（可选）
 * @returns {HTMLElement} 输入元素
 */
export function createAutoExpandSelectorInput(node, updateNodeField, communicationManager = null) {
    const container = document.createElement('div');
    container.className = 'input-with-picker';
    
    const textarea = createAutoExpandTextarea({
        placeholder: 'CSS 选择器',
        value: node.selector || '',
        dataKey: 'selector',
        minRows: 1,
        maxRows: 5
    });
    
    textarea.className = 'auto-expand-textarea';
    textarea.addEventListener('input', createSafeInputHandler(node, 'selector', updateNodeField, communicationManager));
    
    const button = document.createElement('button');
    button.className = 'pick-element-btn';
    button.textContent = '选择';
    button.addEventListener('click', () => {
        try {
            if (communicationManager && typeof communicationManager.pickElement === 'function') {
                communicationManager.pickElement(node.type, 'selector', false, null, node.id);
            } else {
                pickElement(node.type, 'selector', false, null, node.id);
            }
        } catch (error) {
            console.error('Error picking element:', error);
        }
    });
    
    container.appendChild(textarea);
    container.appendChild(button);
    
    return container;
}

/**
 * 创建自动扩展文本输入
 * @param {Object} node 节点对象
 * @param {Function} updateNodeField 更新节点字段的回调函数
 * @returns {HTMLElement} 输入元素
 */
export function createAutoExpandTextInput(node, updateNodeField) {
    const container = document.createElement('div');
    container.className = 'node-form';
    
    // 选择器输入
    const selectorContainer = document.createElement('div');
    selectorContainer.className = 'input-with-picker';
    
    const selectorTextarea = createAutoExpandTextarea({
        placeholder: '输入框的CSS选择器',
        value: node.selector || '',
        dataKey: 'selector',
        minRows: 1,
        maxRows: 3
    });
    selectorTextarea.className = 'auto-expand-textarea';
    selectorTextarea.addEventListener('input', createSafeInputHandler(node, 'selector', updateNodeField));
    
    const button = document.createElement('button');
    button.className = 'pick-element-btn';
    button.textContent = '选择';
    button.addEventListener('click', () => pickElement(node.type, 'selector', false, null, node.id));
    
    selectorContainer.appendChild(selectorTextarea);
    selectorContainer.appendChild(button);
    
    // 文本内容输入
    const textTextarea = createAutoExpandTextarea({
        placeholder: '要输入的文本 (可用 {{变量}} )',
        value: node.text || '',
        dataKey: 'text',
        minRows: 1,
        maxRows: 8
    });
    textTextarea.className = 'auto-expand-textarea';
    textTextarea.addEventListener('input', createSafeInputHandler(node, 'text', updateNodeField));
    
    container.appendChild(selectorContainer);
    container.appendChild(textTextarea);
    
    return container;
}

/**
 * 创建自动扩展多行文本输入
 * @param {Object} node 节点对象
 * @param {Function} updateNodeField 更新节点字段的回调函数
 * @returns {HTMLElement} 输入元素
 */
export function createAutoExpandTextareaInput(node, updateNodeField) {
    const container = document.createElement('div');
    container.className = 'input-with-picker';
    
    const textarea = createAutoExpandTextarea({
        placeholder: 'CSS 选择器 (每行一个)',
        value: node.selector || '',
        dataKey: 'selector',
        minRows: 2,
        maxRows: 10
    });
    textarea.className = 'auto-expand-textarea auto-expand-multi';
    textarea.addEventListener('input', createSafeInputHandler(node, 'selector', updateNodeField));
    
    const button = document.createElement('button');
    button.className = 'pick-element-btn';
    button.textContent = '选择';
    button.addEventListener('click', () => pickElement(node.type, 'selector', false, null, node.id));
    
    container.appendChild(textarea);
    container.appendChild(button);
    
    return container;
}