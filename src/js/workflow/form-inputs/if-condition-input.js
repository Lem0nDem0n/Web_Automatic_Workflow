/**
 * 高级条件判断节点输入组件
 */

/**
 * 创建高级条件判断节点输入
 * @param {Object} node 节点对象
 * @param {Function} updateNodeField 更新节点字段的回调函数
 * @returns {HTMLElement} 输入元素
 */
export function createIfConditionInput(node, updateNodeField) {
    const container = document.createElement('div');
    container.className = 'node-form';
    
    // 条件表达式
    const conditionContainer = document.createElement('div');
    conditionContainer.className = 'form-group';
    
    const conditionLabel = document.createElement('label');
    conditionLabel.textContent = '条件表达式:';
    conditionLabel.className = 'form-label';
    
    const conditionInput = document.createElement('input');
    conditionInput.dataset.key = 'condition';
    conditionInput.value = node.condition || '';
    conditionInput.placeholder = '输入条件表达式 (例如: {{var1}} > 10)';
    conditionInput.addEventListener('input', (e) => updateNodeField('condition', e.target.value)); // 修复：移除node参数
    
    conditionContainer.appendChild(conditionLabel);
    conditionContainer.appendChild(conditionInput);
    container.appendChild(conditionContainer);
    
    return container;
}