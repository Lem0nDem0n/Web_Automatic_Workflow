/**
 * 高级判断节点输入组件
 */
import { pickElement, requestWorkflowList, createSubWorkflow } from '../utils.js';

/**
 * 创建高级判断节点输入
 * @param {Object} node 节点对象
 * @param {Function} updateNodeField 更新节点字段的回调函数
 * @returns {HTMLElement} 输入元素
 */
export function createIfConditionAdvancedInput(node, updateNodeField) {
    const container = document.createElement('div');
    container.className = 'node-form';
    
    // 判断类型选择
    const typeContainer = document.createElement('div');
    typeContainer.className = 'form-group';
    
    const typeLabel = document.createElement('label');
    typeLabel.textContent = '判断类型:';
    typeLabel.className = 'form-label';
    
    const typeSelect = document.createElement('select');
    typeSelect.dataset.key = 'conditionType';
    typeSelect.className = 'form-select';
    
    const typeOptions = [
        { value: 'element_exists', label: '元素存在' },
        { value: 'element_visible', label: '元素可见' },
        { value: 'text_contains', label: '文本包含' },
        { value: 'attribute_equals', label: '属性等于' },
        { value: 'variable_condition', label: '变量条件' },
        { value: 'custom_expression', label: '自定义表达式' }
    ];
    
    typeOptions.forEach(option => {
        const optionElement = document.createElement('option');
        optionElement.value = option.value;
        optionElement.textContent = option.label;
        typeSelect.appendChild(optionElement);
    });
    
    typeSelect.value = node.conditionType || 'element_exists';
    typeSelect.addEventListener('change', (e) => {
        updateNodeField('conditionType', e.target.value);
        // 重新渲染表单以显示对应的输入字段
        const newForm = createIfConditionAdvancedInput(node, updateNodeField);
        container.parentNode.replaceChild(newForm, container);
    });
    
    typeContainer.appendChild(typeLabel);
    typeContainer.appendChild(typeSelect);
    container.appendChild(typeContainer);
    
    // 根据判断类型显示不同的输入字段
    const conditionType = node.conditionType || 'element_exists';
    
    if (conditionType === 'element_exists' || conditionType === 'element_visible') {
        // 元素选择器
        const selectorContainer = document.createElement('div');
        selectorContainer.className = 'input-with-picker';
        
        const selectorLabel = document.createElement('label');
        selectorLabel.textContent = '元素选择器:';
        selectorLabel.className = 'form-label';
        
        const selectorInput = document.createElement('input');
        selectorInput.dataset.key = 'selector';
        selectorInput.value = node.selector || '';
        selectorInput.placeholder = '要判断的元素 (CSS 选择器)';
        selectorInput.addEventListener('input', (e) => updateNodeField(node, 'selector', e.target.value));
        
        const button = document.createElement('button');
        button.className = 'pick-element-btn';
        button.textContent = '选择';
        button.addEventListener('click', () => pickElement(node.type, 'selector', false, null, node.id));
        
        selectorContainer.appendChild(selectorLabel);
        selectorContainer.appendChild(selectorInput);
        selectorContainer.appendChild(button);
        container.appendChild(selectorContainer);
    }
    else if (conditionType === 'text_contains') {
        // 元素选择器
        const selectorContainer = document.createElement('div');
        selectorContainer.className = 'input-with-picker';
        
        const selectorLabel = document.createElement('label');
        selectorLabel.textContent = '元素选择器:';
        selectorLabel.className = 'form-label';
        
        const selectorInput = document.createElement('input');
        selectorInput.dataset.key = 'selector';
        selectorInput.value = node.selector || '';
        selectorInput.placeholder = '要检查文本的元素 (CSS 选择器)';
        selectorInput.addEventListener('input', (e) => updateNodeField(node, 'selector', e.target.value));
        
        const button = document.createElement('button');
        button.className = 'pick-element-btn';
        button.textContent = '选择';
        button.addEventListener('click', () => pickElement(node.type, 'selector', false, null, node.id));
        
        selectorContainer.appendChild(selectorLabel);
        selectorContainer.appendChild(selectorInput);
        selectorContainer.appendChild(button);
        container.appendChild(selectorContainer);
        
        // 包含文本
        const textContainer = document.createElement('div');
        textContainer.className = 'form-group';
        
        const textLabel = document.createElement('label');
        textLabel.textContent = '包含文本:';
        textLabel.className = 'form-label';
        
        const textInput = document.createElement('input');
        textInput.dataset.key = 'containsText';
        textInput.value = node.containsText || '';
        textInput.placeholder = '要检查的文本内容';
        textInput.addEventListener('input', (e) => updateNodeField(node, 'containsText', e.target.value));
        
        textContainer.appendChild(textLabel);
        textContainer.appendChild(textInput);
        container.appendChild(textContainer);
    }
    else if (conditionType === 'attribute_equals') {
        // 元素选择器
        const selectorContainer = document.createElement('div');
        selectorContainer.className = 'input-with-picker';
        
        const selectorLabel = document.createElement('label');
        selectorLabel.textContent = '元素选择器:';
        selectorLabel.className = 'form-label';
        
        const selectorInput = document.createElement('input');
        selectorInput.dataset.key = 'selector';
        selectorInput.value = node.selector || '';
        selectorInput.placeholder = '要检查属性的元素 (CSS 选择器)';
        selectorInput.addEventListener('input', (e) => updateNodeField(node, 'selector', e.target.value));
        
        const button = document.createElement('button');
        button.className = 'pick-element-btn';
        button.textContent = '选择';
        button.addEventListener('click', () => pickElement(node.type, 'selector', false, null, node.id));
        
        selectorContainer.appendChild(selectorLabel);
        selectorContainer.appendChild(selectorInput);
        selectorContainer.appendChild(button);
        container.appendChild(selectorContainer);
        
        // 属性名
        const attrContainer = document.createElement('div');
        attrContainer.className = 'form-group';
        
        const attrLabel = document.createElement('label');
        attrLabel.textContent = '属性名:';
        attrLabel.className = 'form-label';
        
        const attrInput = document.createElement('input');
        attrInput.dataset.key = 'attributeName';
        attrInput.value = node.attributeName || '';
        attrInput.placeholder = '要检查的属性名 (如: class, id, data-value)';
        attrInput.addEventListener('input', (e) => updateNodeField(node, 'attributeName', e.target.value));
        
        attrContainer.appendChild(attrLabel);
        attrContainer.appendChild(attrInput);
        container.appendChild(attrContainer);
        
        // 属性值
        const valueContainer = document.createElement('div');
        valueContainer.className = 'form-group';
        
        const valueLabel = document.createElement('label');
        valueLabel.textContent = '属性值:';
        valueLabel.className = 'form-label';
        
        const valueInput = document.createElement('input');
        valueInput.dataset.key = 'attributeValue';
        valueInput.value = node.attributeValue || '';
        valueInput.placeholder = '期望的属性值';
        valueInput.addEventListener('input', (e) => updateNodeField(node, 'attributeValue', e.target.value));
        
        valueContainer.appendChild(valueLabel);
        valueContainer.appendChild(valueInput);
        container.appendChild(valueContainer);
    }
    else if (conditionType === 'variable_condition') {
        // 变量名
        const varContainer = document.createElement('div');
        varContainer.className = 'form-group';
        
        const varLabel = document.createElement('label');
        varLabel.textContent = '变量名:';
        varLabel.className = 'form-label';
        
        const varInput = document.createElement('input');
        varInput.dataset.key = 'variableName';
        varInput.value = node.variableName || '';
        varInput.placeholder = '要检查的变量名 (不含{{}}括号)';
        varInput.addEventListener('input', (e) => updateNodeField(node, 'variableName', e.target.value));
        
        varContainer.appendChild(varLabel);
        varContainer.appendChild(varInput);
        container.appendChild(varContainer);
        
        // 比较操作符
        const operatorContainer = document.createElement('div');
        operatorContainer.className = 'form-group';
        
        const operatorLabel = document.createElement('label');
        operatorLabel.textContent = '比较操作符:';
        operatorLabel.className = 'form-label';
        
        const operatorSelect = document.createElement('select');
        operatorSelect.dataset.key = 'operator';
        operatorSelect.className = 'form-select';
        
        const operators = [
            { value: '==', label: '等于 (==)' },
            { value: '!=', label: '不等于 (!=)' },
            { value: '>', label: '大于 (>)' },
            { value: '<', label: '小于 (<)' },
            { value: '>=', label: '大于等于 (>=)' },
            { value: '<=', label: '小于等于 (<=)' },
            { value: 'contains', label: '包含' },
            { value: 'startsWith', label: '开始于' },
            { value: 'endsWith', label: '结束于' }
        ];
        
        operators.forEach(op => {
            const optionElement = document.createElement('option');
            optionElement.value = op.value;
            optionElement.textContent = op.label;
            operatorSelect.appendChild(optionElement);
        });
        
        operatorSelect.value = node.operator || '==';
        operatorSelect.addEventListener('change', (e) => updateNodeField(node, 'operator', e.target.value));
        
        operatorContainer.appendChild(operatorLabel);
        operatorContainer.appendChild(operatorSelect);
        container.appendChild(operatorContainer);
        
        // 比较值
        const compareContainer = document.createElement('div');
        compareContainer.className = 'form-group';
        
        const compareLabel = document.createElement('label');
        compareLabel.textContent = '比较值:';
        compareLabel.className = 'form-label';
        
        const compareInput = document.createElement('input');
        compareInput.dataset.key = 'compareValue';
        compareInput.value = node.compareValue || '';
        compareInput.placeholder = '要比较的值';
        compareInput.addEventListener('input', (e) => updateNodeField(node, 'compareValue', e.target.value));
        
        compareContainer.appendChild(compareLabel);
        compareContainer.appendChild(compareInput);
        container.appendChild(compareContainer);
    }
    else if (conditionType === 'custom_expression') {
        // 自定义表达式
        const expressionContainer = document.createElement('div');
        expressionContainer.className = 'form-group';
        
        const expressionLabel = document.createElement('label');
        expressionLabel.textContent = '条件表达式:';
        expressionLabel.className = 'form-label';
        
        const expressionInput = document.createElement('textarea');
        expressionInput.dataset.key = 'expression';
        expressionInput.value = node.expression || '';
        expressionInput.placeholder = '自定义条件表达式 (例如: {{variable1}} > 10 && {{variable2}} === "active")';
        expressionInput.rows = 3;
        expressionInput.addEventListener('input', (e) => updateNodeField(node, 'expression', e.target.value));
        
        expressionContainer.appendChild(expressionLabel);
        expressionContainer.appendChild(expressionInput);
        container.appendChild(expressionContainer);
    }
    
    // 添加真分支子工作流选择
    const trueBranchContainer = document.createElement('div');
    trueBranchContainer.className = 'form-group';
    
    // 创建新子工作流按钮 - 放在标题上方
    const createWorkflowBtn = document.createElement('button');
    createWorkflowBtn.className = 'create-workflow-btn';
    createWorkflowBtn.textContent = '创建新子工作流';
    createWorkflowBtn.style.marginBottom = '10px';
    createWorkflowBtn.style.width = '100%';
    createWorkflowBtn.addEventListener('click', () => {
        createSubWorkflow(node, 'trueBranchWorkflowId');
    });
    
    const trueBranchLabel = document.createElement('label');
    trueBranchLabel.textContent = '条件为真时执行的子工作流:';
    trueBranchLabel.className = 'form-label';
    
    const trueBranchSelect = document.createElement('select');
    trueBranchSelect.dataset.key = 'trueBranchWorkflowId';
    trueBranchSelect.className = 'form-select';
    
    // 添加一个默认选项
    const trueDefaultOption = document.createElement('option');
    trueDefaultOption.value = '';
    trueDefaultOption.textContent = '-- 选择子工作流 --';
    trueBranchSelect.appendChild(trueDefaultOption);
    
    // 请求获取可用的工作流列表
    requestWorkflowList(trueBranchSelect, node.trueBranchWorkflowId);
    
    trueBranchSelect.addEventListener('change', (e) => {
        updateNodeField(node, 'trueBranchWorkflowId', e.target.value);
    });
    
    // 按照新的顺序添加元素：按钮 -> 标题 -> 选择框
    trueBranchContainer.appendChild(createWorkflowBtn);
    trueBranchContainer.appendChild(trueBranchLabel);
    trueBranchContainer.appendChild(trueBranchSelect);
    container.appendChild(trueBranchContainer);
    
    // 添加假分支子工作流选择 - 移除创建按钮
    const falseBranchContainer = document.createElement('div');
    falseBranchContainer.className = 'form-group';
    
    const falseBranchLabel = document.createElement('label');
    falseBranchLabel.textContent = '条件为假时执行的子工作流 (可选):';
    falseBranchLabel.className = 'form-label';
    
    const falseBranchSelect = document.createElement('select');
    falseBranchSelect.dataset.key = 'falseBranchWorkflowId';
    falseBranchSelect.className = 'form-select';
    
    // 添加一个默认选项
    const falseDefaultOption = document.createElement('option');
    falseDefaultOption.value = '';
    falseDefaultOption.textContent = '-- 选择子工作流 (可选) --';
    falseBranchSelect.appendChild(falseDefaultOption);
    
    // 请求获取可用的工作流列表
    requestWorkflowList(falseBranchSelect, node.falseBranchWorkflowId);
    
    falseBranchSelect.addEventListener('change', (e) => {
        updateNodeField(node, 'falseBranchWorkflowId', e.target.value);
    });
    
    falseBranchContainer.appendChild(falseBranchLabel);
    falseBranchContainer.appendChild(falseBranchSelect);
    container.appendChild(falseBranchContainer);
    
    return container;
}