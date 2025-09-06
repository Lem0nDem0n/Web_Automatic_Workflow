/**
 * 循环节点输入组件
 */
import { pickElement } from '../utils.js';

/**
 * 创建循环节点输入
 * @param {Object} node 节点对象
 * @param {Function} updateNodeField 更新节点字段的回调函数
 * @returns {HTMLElement} 输入元素
 */
export function createForEachInput(node, updateNodeField) {
    // 如果是旧的for_each_element类型，确保有loopType属性
    if (node.type === 'for_each_element' && !node.loopType) {
        node.loopType = 'elements';
    }
    
    const container = document.createElement('div');
    container.className = 'node-form';
    
    // 循环类型选择
    const typeContainer = document.createElement('div');
    typeContainer.className = 'form-group';
    
    const typeLabel = document.createElement('label');
    typeLabel.textContent = '循环类型:';
    typeLabel.className = 'form-label';
    
    const typeSelect = document.createElement('select');
    typeSelect.dataset.key = 'loopType';
    typeSelect.className = 'form-select';
    
    const typeOptions = [
        { value: 'elements', label: '元素集合' },
        { value: 'count', label: '固定次数' },
        { value: 'array', label: '数组变量' },
        { value: 'condition', label: '条件循环' }
    ];
    
    typeOptions.forEach(option => {
        const optionElement = document.createElement('option');
        optionElement.value = option.value;
        optionElement.textContent = option.label;
        typeSelect.appendChild(optionElement);
    });
    
    typeSelect.value = node.loopType || 'elements';
    typeSelect.addEventListener('change', (e) => {
        updateNodeField('loopType', e.target.value); // 修复：移除node参数
    });
    
    typeContainer.appendChild(typeLabel);
    typeContainer.appendChild(typeSelect);
    container.appendChild(typeContainer);
    
    // 根据循环类型显示不同的输入字段
    const loopType = node.loopType || 'elements';
    
    if (loopType === 'elements') {
        // 元素选择器
        const selectorContainer = document.createElement('div');
        selectorContainer.className = 'input-with-picker';
        
        const selectorInput = document.createElement('input');
        selectorInput.dataset.key = 'selector';
        selectorInput.value = node.selector || '';
        selectorInput.placeholder = '要循环的元素集合 (CSS 选择器)';
        selectorInput.addEventListener('input', (e) => updateNodeField('selector', e.target.value)); // 修复：移除node参数
        
        const button = document.createElement('button');
        button.className = 'pick-element-btn';
        button.textContent = '选择';
        button.addEventListener('click', () => pickElement(node.type, 'selector', false, null, node.id));
        
        selectorContainer.appendChild(selectorInput);
        selectorContainer.appendChild(button);
        container.appendChild(selectorContainer);
        
        // 当前元素变量名
        const itemVarContainer = document.createElement('div');
        itemVarContainer.className = 'form-group';
        
        const itemVarLabel = document.createElement('label');
        itemVarLabel.textContent = '当前元素变量名:';
        itemVarLabel.className = 'form-label';
        
        const itemVarInput = document.createElement('input');
        itemVarInput.dataset.key = 'itemVariable';
        itemVarInput.value = node.itemVariable || 'item';
        itemVarInput.placeholder = '循环中当前元素的变量名';
        itemVarInput.addEventListener('input', (e) => updateNodeField('itemVariable', e.target.value)); // 修复：移除node参数
        
        itemVarContainer.appendChild(itemVarLabel);
        itemVarContainer.appendChild(itemVarInput);
        container.appendChild(itemVarContainer);
    } 
    else if (loopType === 'count') {
        // 循环次数
        const countContainer = document.createElement('div');
        countContainer.className = 'form-group';
        
        const countLabel = document.createElement('label');
        countLabel.textContent = '循环次数:';
        countLabel.className = 'form-label';
        
        const countInput = document.createElement('input');
        countInput.dataset.key = 'count';
        countInput.type = 'number';
        countInput.min = '1';
        countInput.value = node.count || '5';
        countInput.placeholder = '循环次数';
        countInput.addEventListener('input', (e) => updateNodeField('count', e.target.value)); // 修复：移除node参数
        
        countContainer.appendChild(countLabel);
        countContainer.appendChild(countInput);
        container.appendChild(countContainer);
        
        // 索引变量名
        const indexVarContainer = document.createElement('div');
        indexVarContainer.className = 'form-group';
        
        const indexVarLabel = document.createElement('label');
        indexVarLabel.textContent = '索引变量名:';
        indexVarLabel.className = 'form-label';
        
        const indexVarInput = document.createElement('input');
        indexVarInput.dataset.key = 'indexVariable';
        indexVarInput.value = node.indexVariable || 'i';
        indexVarInput.placeholder = '循环索引变量名';
        indexVarInput.addEventListener('input', (e) => updateNodeField('indexVariable', e.target.value)); // 修复：移除node参数
        
        indexVarContainer.appendChild(indexVarLabel);
        indexVarContainer.appendChild(indexVarInput);
        container.appendChild(indexVarContainer);
    }
    else if (loopType === 'array') {
        // 数组变量名
        const arrayVarContainer = document.createElement('div');
        arrayVarContainer.className = 'form-group';
        
        const arrayVarLabel = document.createElement('label');
        arrayVarLabel.textContent = '数组变量名:';
        arrayVarLabel.className = 'form-label';
        
        const arrayVarInput = document.createElement('input');
        arrayVarInput.dataset.key = 'arrayVariable';
        arrayVarInput.value = node.arrayVariable || '';
        arrayVarInput.placeholder = '要循环的数组变量名';
        arrayVarInput.addEventListener('input', (e) => updateNodeField('arrayVariable', e.target.value)); // 修复：移除node参数
        
        arrayVarContainer.appendChild(arrayVarLabel);
        arrayVarContainer.appendChild(arrayVarInput);
        container.appendChild(arrayVarContainer);
        
        // 当前元素变量名
        const itemVarContainer = document.createElement('div');
        itemVarContainer.className = 'form-group';
        
        const itemVarLabel = document.createElement('label');
        itemVarLabel.textContent = '当前元素变量名:';
        itemVarLabel.className = 'form-label';
        
        const itemVarInput = document.createElement('input');
        itemVarInput.dataset.key = 'itemVariable';
        itemVarInput.value = node.itemVariable || 'item';
        itemVarInput.placeholder = '循环中当前元素的变量名';
        itemVarInput.addEventListener('input', (e) => updateNodeField('itemVariable', e.target.value)); // 修复：移除node参数
        
        itemVarContainer.appendChild(itemVarLabel);
        itemVarContainer.appendChild(itemVarInput);
        container.appendChild(itemVarContainer);
    }
    else if (loopType === 'condition') {
        // 条件表达式
        const conditionContainer = document.createElement('div');
        conditionContainer.className = 'form-group';
        
        const conditionLabel = document.createElement('label');
        conditionLabel.textContent = '循环条件:';
        conditionLabel.className = 'form-label';
        
        const conditionInput = document.createElement('input');
        conditionInput.dataset.key = 'condition';
        conditionInput.value = node.condition || '';
        conditionInput.placeholder = '循环条件表达式 (例如: {{count}} < 10)';
        conditionInput.addEventListener('input', (e) => updateNodeField('condition', e.target.value)); // 修复：移除node参数
        
        conditionContainer.appendChild(conditionLabel);
        conditionContainer.appendChild(conditionInput);
        container.appendChild(conditionContainer);
        
        // 最大循环次数（防止无限循环）
        const maxIterContainer = document.createElement('div');
        maxIterContainer.className = 'form-group';
        
        const maxIterLabel = document.createElement('label');
        maxIterLabel.textContent = '最大循环次数:';
        maxIterLabel.className = 'form-label';
        
        const maxIterInput = document.createElement('input');
        maxIterInput.dataset.key = 'maxIterations';
        maxIterInput.type = 'number';
        maxIterInput.min = '1';
        maxIterInput.value = node.maxIterations || '100';
        maxIterInput.placeholder = '最大循环次数（防止无限循环）';
        maxIterInput.addEventListener('input', (e) => updateNodeField('maxIterations', e.target.value)); // 修复：移除node参数
        
        maxIterContainer.appendChild(maxIterLabel);
        maxIterContainer.appendChild(maxIterInput);
        container.appendChild(maxIterContainer);
    }
    
    return container;
}