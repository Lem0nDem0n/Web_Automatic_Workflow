/**
 * 文本区域输入组件
 */
import { pickElement } from '../utils.js';
import { createAutoExpandTextarea } from './auto-expand-utils.js';

/**
 * 创建文本区域输入
 * @param {Object} node 节点对象
 * @param {Function} updateNodeField 更新节点字段的回调函数
 * @returns {HTMLElement} 输入元素
 */
export function createTextareaInput(node, updateNodeField) {
    const container = document.createElement('div');
    container.className = 'input-with-picker';
    
    // 使用自动扩展的textarea
    const textarea = createAutoExpandTextarea({
        placeholder: 'CSS 选择器 (每行一个)',
        value: node.selector || '',
        dataKey: 'selector',
        minRows: 2,
        maxRows: 10
    });
    textarea.className = 'auto-expand-textarea auto-expand-multi';
    textarea.addEventListener('input', (e) => updateNodeField('selector', e.target.value));
    
    const button = document.createElement('button');
    button.className = 'pick-element-btn';
    button.textContent = '选择';
    button.addEventListener('click', () => pickElement(node.type, 'selector', false, null, node.id));
    
    container.appendChild(textarea);
    container.appendChild(button);
    
    return container;
}