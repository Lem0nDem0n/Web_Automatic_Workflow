/**
 * 节点表单构建器
 * 负责根据节点类型创建对应的表单
 */
import { createSelectorInput } from './form-inputs/selector-input.js';
import { createTextareaInput } from './form-inputs/textarea-input.js';
import { createTextInput } from './form-inputs/text-input.js';
import { createDataExtractInput } from './form-inputs/data-extract-input.js';
import { createWaitInput } from './form-inputs/wait-input.js';
import { createRedirectInput } from './form-inputs/redirect-input.js';
import { createSetVariableInput } from './form-inputs/set-variable-input.js';
import { createWaitForSelectorInput } from './form-inputs/wait-for-selector-input.js';
import { createAjaxRequestInput } from './form-inputs/ajax-request-input.js';
import { createExtractAttributeInput } from './form-inputs/extract-attribute-input.js';
import { createIfElementExistsInput } from './form-inputs/if-element-exists-input.js';
import { createIfConditionInput } from './form-inputs/if-condition-input.js';
import { createForEachInput } from './form-inputs/for-each-input.js';
import { createForEachAdvancedInput } from './form-inputs/for-each-advanced-input.js';
import { createIfConditionAdvancedInput } from './form-inputs/if-condition-advanced-input.js';

/**
 * 创建节点表单
 * @param {Object} node 节点对象
 * @param {Function} updateNodeField 更新节点字段的回调函数
 * @returns {HTMLElement} 表单元素
 */
export function createNodeForm(node, updateNodeField) {
    const updateField = (field, value) => {
        updateNodeField(field, value, node);  // 使用新的调用方式
    };
    
    switch (node.type) {
        case 'click_element':
            return createSelectorInput(node, updateField);
            
        case 'enter_text':
            return createTextInput(node, updateField);
            
        case 'remove_element':
            return createSelectorInput(node, updateField);
            
        case 'print':
            return createSelectorInput(node, updateField);
            
        case 'if_element_exists':
            return createIfElementExistsInput(node, updateField);
            
        case 'if_condition':
            return createIfConditionInput(node, updateField);
            
        case 'if_condition_advanced':
            return createIfConditionAdvancedInput(node, updateField);
            
        case 'for_each_element':
            return createForEachInput(node, updateField);
            
        case 'for_each':
        case 'for_each_advanced':
            return createForEachAdvancedInput(node, updateField);
            
        case 'wait':
            return createWaitInput(node, updateField);
            
        case 'extract_data':
            return createDataExtractInput(node, updateField);
            
        case 'redirect':
            return createRedirectInput(node, updateField);
            
        case 'scroll_load':
            return createSelectorInput(node, updateField);
            
        case 'set_variable':
            return createSetVariableInput(node, updateField);
            
        case 'wait_for_selector':
            return createWaitForSelectorInput(node, updateField);
            
        case 'ajax_request':
            return createAjaxRequestInput(node, updateField);
            
        case 'focus_element':
            return createSelectorInput(node, updateField);
            
        case 'hover_element':
            return createSelectorInput(node, updateField);
            
        case 'extract_attribute':
            return createExtractAttributeInput(node, updateField);
            
        default:
            const container = document.createElement('div');
            container.className = 'node-form';
            container.textContent = `未知节点类型: ${node.type}`;
            return container;
    }
}