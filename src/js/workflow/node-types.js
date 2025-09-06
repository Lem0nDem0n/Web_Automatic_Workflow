/**
 * 节点类型定义
 */
export const nodeInfo = {
    'click_element': { title: '🖱️ 点击元素', hasChildren: false },
    'enter_text': { title: '⌨️ 输入文本', hasChildren: false },
    'remove_element': { title: '🗑️ 删除元素', hasChildren: false },
    'print': { title: '🖨️ 打印元素', hasChildren: false },
    'if_element_exists': { title: '❔ 如果元素存在', hasChildren: true },
    'for_each_element': { title: '🔁 循环处理元素', hasChildren: true },
    'if_condition_advanced': { title: '🔍 高级判断', hasChildren: false },
    'for_each_advanced': { title: '🔄 高级循环', hasChildren: false },
    'wait': { title: '⏱️ 等待', hasChildren: false },
    'extract_data': { title: '📊 提取数据', hasChildren: false },
    'redirect': { title: '↪️ 跳转页面', hasChildren: false },
    'scroll_load': { title: '📜 滚动加载', hasChildren: false },
    'set_variable': { title: '🔧 设置变量', hasChildren: false },
    'wait_for_selector': { title: '🕵️ 等待元素出现', hasChildren: false },
    'ajax_request': { title: '🌐 AJAX 请求', hasChildren: false },
    'focus_element': { title: '🎯 聚焦元素', hasChildren: false },
    'hover_element': { title: '🫧 悬停元素', hasChildren: false },
    'extract_attribute': { title: '🏷️ 提取属性', hasChildren: false }
};

export const basicNodeTypes = [
    { value: 'click_element', label: '点击元素', icon: '🖱️' },
    { value: 'enter_text', label: '输入文本', icon: '⌨️' },
    { value: 'remove_element', label: '删除元素', icon: '🗑️' },
    { value: 'print', label: '打印元素', icon: '🖨️' }
];

export const logicNodeTypes = [
    { value: 'if_element_exists', label: '如果元素存在', icon: '❔' },
    { value: 'for_each_element', label: '循环处理元素', icon: '🔁' },
    { value: 'if_condition_advanced', label: '高级判断', icon: '🔍' },
    { value: 'for_each_advanced', label: '高级循环', icon: '🔄' }
];

export const advancedNodeTypes = [
    { value: 'wait', label: '等待', icon: '⏱️' },
    { value: 'extract_data', label: '提取数据', icon: '📊' },
    { value: 'redirect', label: '跳转页面', icon: '↪️' },
    { value: 'scroll_load', label: '滚动加载', icon: '📜' },
    { value: 'set_variable', label: '设置变量', icon: '🔧' },
    { value: 'wait_for_selector', label: '等待元素出现', icon: '🕵️' },
    { value: 'ajax_request', label: 'AJAX 请求', icon: '🌐' },
    { value: 'focus_element', label: '聚焦元素', icon: '🎯' },
    { value: 'hover_element', label: '悬停元素', icon: '🫧' },
    { value: 'extract_attribute', label: '提取属性', icon: '🏷️' }
];

/**
 * 获取节点标题
 * @param {string} type 节点类型
 * @returns {string} 节点标题
 */
export function getNodeTitle(type) {
    return nodeInfo[type]?.title || '未知节点';
}

/**
 * 判断节点是否有子节点
 * @param {string} type 节点类型
 * @returns {boolean} 是否有子节点
 */
export function hasChildren(type) {
    return nodeInfo[type]?.hasChildren || false;
}