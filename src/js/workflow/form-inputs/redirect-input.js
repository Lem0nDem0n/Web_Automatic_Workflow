/**
 * 重定向输入组件
 */

/**
 * 创建重定向输入
 * @param {Object} node 节点对象
 * @param {Function} updateNodeField 更新节点字段的回调函数
 * @returns {HTMLElement} 输入元素
 */
export function createRedirectInput(node, updateNodeField) {
    const container = document.createElement('div');
    container.className = 'node-form';
    
    const fromInput = document.createElement('input');
    fromInput.dataset.key = 'from';
    fromInput.value = node.from || '';
    fromInput.placeholder = 'From (正则表达式)';
    fromInput.addEventListener('input', (e) => updateNodeField('from', e.target.value)); // 修复：移除node参数
    
    const toInput = document.createElement('input');
    toInput.dataset.key = 'to';
    toInput.value = node.to || '';
    toInput.placeholder = 'To (替换字符串)';
    toInput.addEventListener('input', (e) => updateNodeField('to', e.target.value)); // 修复：移除node参数
    
    container.appendChild(fromInput);
    container.appendChild(toInput);
    
    return container;
}