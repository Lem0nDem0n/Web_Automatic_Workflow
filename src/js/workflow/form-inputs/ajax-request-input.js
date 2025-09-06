/**
 * AJAX请求输入组件
 */

/**
 * 创建AJAX请求输入
 * @param {Object} node 节点对象
 * @param {Function} updateNodeField 更新节点字段的回调函数
 * @returns {HTMLElement} 输入元素
 */
export function createAjaxRequestInput(node, updateNodeField) {
    const container = document.createElement('div');
    container.className = 'node-form';
    
    const methodInput = document.createElement('input');
    methodInput.dataset.key = 'method';
    methodInput.value = node.method || 'GET';
    methodInput.placeholder = '方法 (GET/POST)';
    methodInput.addEventListener('input', (e) => updateNodeField('method', e.target.value)); // 修复：移除node参数
    
    const urlInput = document.createElement('input');
    urlInput.dataset.key = 'url';
    urlInput.value = node.url || '';
    urlInput.placeholder = '请求 URL';
    urlInput.addEventListener('input', (e) => updateNodeField('url', e.target.value)); // 修复：移除node参数
    
    const bodyInput = document.createElement('input');
    bodyInput.dataset.key = 'body';
    bodyInput.value = node.body || '';
    bodyInput.placeholder = '请求体 (可选)';
    bodyInput.addEventListener('input', (e) => updateNodeField('body', e.target.value)); // 修复：移除node参数
    
    const resultVariableInput = document.createElement('input');
    resultVariableInput.dataset.key = 'resultVariable';
    resultVariableInput.value = node.resultVariable || '';
    resultVariableInput.placeholder = '结果存入变量名';
    resultVariableInput.addEventListener('input', (e) => updateNodeField('resultVariable', e.target.value)); // 修复：移除node参数
    
    container.appendChild(methodInput);
    container.appendChild(urlInput);
    container.appendChild(bodyInput);
    container.appendChild(resultVariableInput);
    
    return container;
}