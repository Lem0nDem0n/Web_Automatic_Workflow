/**
 * 高级循环节点输入组件
 */
import { pickElement, requestWorkflowList, createSubWorkflow } from '../utils.js';

/**
 * 创建高级循环节点输入
 * @param {Object} node 节点对象
 * @param {Function} updateNodeField 更新节点字段的回调函数
 * @returns {HTMLElement} 输入元素
 */
export function createForEachAdvancedInput(node, updateNodeField) {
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
        updateNodeField('loopType', e.target.value);
        // 重新渲染表单以显示对应的输入字段
        const newContainer = createForEachAdvancedInput(node, updateNodeField);
        container.parentNode.replaceChild(newContainer, container);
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
        
        const selectorLabel = document.createElement('label');
        selectorLabel.textContent = '元素选择器:';
        selectorLabel.className = 'form-label';
        
        const selectorInput = document.createElement('input');
        selectorInput.dataset.key = 'selector';
        selectorInput.value = node.selector || '';
        selectorInput.placeholder = '要循环的元素集合 (CSS 选择器)';
        selectorInput.addEventListener('input', (e) => updateNodeField(node, 'selector', e.target.value));
        
        const button = document.createElement('button');
        button.className = 'pick-element-btn';
        button.textContent = '选择';
        button.addEventListener('click', () => pickElement(node.type, 'selector', false, null, node.id));
        
        selectorContainer.appendChild(selectorLabel);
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
        itemVarInput.addEventListener('input', (e) => updateNodeField(node, 'itemVariable', e.target.value));
        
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
        countInput.value = node.count || '1';
        countInput.addEventListener('input', (e) => updateNodeField(node, 'count', e.target.value));
        
        countContainer.appendChild(countLabel);
        countContainer.appendChild(countInput);
        container.appendChild(countContainer);
        
        // 当前索引变量名
        const indexVarContainer = document.createElement('div');
        indexVarContainer.className = 'form-group';
        
        const indexVarLabel = document.createElement('label');
        indexVarLabel.textContent = '当前索引变量名:';
        indexVarLabel.className = 'form-label';
        
        const indexVarInput = document.createElement('input');
        indexVarInput.dataset.key = 'indexVariable';
        indexVarInput.value = node.indexVariable || 'i';
        indexVarInput.placeholder = '循环中当前索引的变量名';
        indexVarInput.addEventListener('input', (e) => updateNodeField(node, 'indexVariable', e.target.value));
        
        indexVarContainer.appendChild(indexVarLabel);
        indexVarContainer.appendChild(indexVarInput);
        container.appendChild(indexVarContainer);
    }
    else if (loopType === 'array') {
        // 数组变量
        const arrayVarContainer = document.createElement('div');
        arrayVarContainer.className = 'form-group';
        
        const arrayVarLabel = document.createElement('label');
        arrayVarLabel.textContent = '数组变量:';
        arrayVarLabel.className = 'form-label';
        
        const arrayVarInput = document.createElement('input');
        arrayVarInput.dataset.key = 'arrayVariable';
        arrayVarInput.value = node.arrayVariable || '';
        arrayVarInput.placeholder = '要循环的数组变量名 (不含{{}}括号)';
        arrayVarInput.addEventListener('input', (e) => updateNodeField(node, 'arrayVariable', e.target.value));
        
        arrayVarContainer.appendChild(arrayVarLabel);
        arrayVarContainer.appendChild(arrayVarInput);
        container.appendChild(arrayVarContainer);
        
        // 当前项变量名
        const itemVarContainer = document.createElement('div');
        itemVarContainer.className = 'form-group';
        
        const itemVarLabel = document.createElement('label');
        itemVarLabel.textContent = '当前项变量名:';
        itemVarLabel.className = 'form-label';
        
        const itemVarInput = document.createElement('input');
        itemVarInput.dataset.key = 'itemVariable';
        itemVarInput.value = node.itemVariable || 'item';
        itemVarInput.placeholder = '循环中当前项的变量名';
        itemVarInput.addEventListener('input', (e) => updateNodeField(node, 'itemVariable', e.target.value));
        
        itemVarContainer.appendChild(itemVarLabel);
        itemVarContainer.appendChild(itemVarInput);
        container.appendChild(itemVarContainer);
    }
    else if (loopType === 'condition') {
        // 条件表达式
        const conditionContainer = document.createElement('div');
        conditionContainer.className = 'form-group';
        
        const conditionLabel = document.createElement('label');
        conditionLabel.textContent = '条件表达式:';
        conditionLabel.className = 'form-label';
        
        const conditionInput = document.createElement('input');
        conditionInput.dataset.key = 'condition';
        conditionInput.value = node.condition || '';
        conditionInput.placeholder = '循环继续的条件 (例如: {{i}} < 10)';
        conditionInput.addEventListener('input', (e) => updateNodeField(node, 'condition', e.target.value));
        
        conditionContainer.appendChild(conditionLabel);
        conditionContainer.appendChild(conditionInput);
        container.appendChild(conditionContainer);
    }
    
    // 添加子工作流选择
    const subWorkflowContainer = document.createElement('div');
    subWorkflowContainer.className = 'form-group';
    
    const subWorkflowLabel = document.createElement('label');
    subWorkflowLabel.textContent = '循环体子工作流:';
    subWorkflowLabel.className = 'form-label';
    
    const subWorkflowSelect = document.createElement('select');
    subWorkflowSelect.dataset.key = 'subWorkflowId';
    subWorkflowSelect.className = 'form-select';
    
    // 添加一个默认选项
    const defaultOption = document.createElement('option');
    defaultOption.value = '';
    defaultOption.textContent = '-- 选择子工作流 --';
    subWorkflowSelect.appendChild(defaultOption);
    
    // 请求获取可用的工作流列表
    requestWorkflowList(subWorkflowSelect, node.subWorkflowId);
    
    subWorkflowSelect.addEventListener('change', (e) => {
        updateNodeField(node, 'subWorkflowId', e.target.value);
    });
    
    // 创建新子工作流按钮
    const createSubWorkflowBtn = document.createElement('button');
    createSubWorkflowBtn.className = 'create-workflow-btn';
    createSubWorkflowBtn.textContent = '创建新子工作流';
    createSubWorkflowBtn.style.marginLeft = '10px';
    createSubWorkflowBtn.addEventListener('click', () => {
        createSubWorkflow(node);
    });
    
    // 创建一个包含选择框和按钮的容器
    const selectBtnContainer = document.createElement('div');
    selectBtnContainer.className = 'select-btn-container';
    selectBtnContainer.style.display = 'flex';
    selectBtnContainer.style.justifyContent = 'space-between';
    selectBtnContainer.style.alignItems = 'center';
    selectBtnContainer.style.gap = '10px';
    
    // 将选择框设置为占据大部分空间
    subWorkflowSelect.style.flexGrow = '1';
    
    selectBtnContainer.appendChild(subWorkflowSelect);
    selectBtnContainer.appendChild(createSubWorkflowBtn);
    
    subWorkflowContainer.appendChild(subWorkflowLabel);
    subWorkflowContainer.appendChild(selectBtnContainer);
    container.appendChild(subWorkflowContainer);
    
    return container;
}