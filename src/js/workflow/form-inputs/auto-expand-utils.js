/**
 * 自动扩展输入框工具函数
 */

/**
 * 创建自动扩展的textarea
 * @param {Object} options 配置选项
 * @param {string} options.placeholder 占位符文本
 * @param {string} options.value 初始值
 * @param {string} options.dataKey 数据键名
 * @param {number} options.minRows 最小行数，默认为1
 * @param {number} options.maxRows 最大行数，默认为10
 * @returns {HTMLTextAreaElement} 自动扩展的textarea元素
 */
export function createAutoExpandTextarea(options = {}) {
    const {
        placeholder = '',
        value = '',
        dataKey = '',
        minRows = 1,
        maxRows = 10
    } = options;

    const textarea = document.createElement('textarea');
    textarea.placeholder = placeholder;
    textarea.value = value;
    if (dataKey) {
        textarea.dataset.key = dataKey;
    }
    
    // 设置基础样式
    textarea.style.resize = 'none';
    textarea.style.overflow = 'hidden';
    textarea.style.minHeight = `${minRows * 1.5}em`;
    textarea.style.maxHeight = `${maxRows * 1.5}em`;
    textarea.style.lineHeight = '1.5';
    textarea.style.transition = 'height 0.1s ease';
    
    // 自动调整高度的函数
    function adjustHeight() {
        // 重置高度以获取正确的scrollHeight
        textarea.style.height = 'auto';
        
        // 计算内容高度
        const scrollHeight = textarea.scrollHeight;
        const minHeight = minRows * 1.5 * 16; // 假设字体大小为16px
        const maxHeight = maxRows * 1.5 * 16;
        
        // 设置新高度
        const newHeight = Math.max(minHeight, Math.min(maxHeight, scrollHeight));
        textarea.style.height = newHeight + 'px';
        
        // 如果内容超过最大高度，显示滚动条
        if (scrollHeight > maxHeight) {
            textarea.style.overflowY = 'auto';
        } else {
            textarea.style.overflowY = 'hidden';
        }
    }
    
    // 监听输入事件
    textarea.addEventListener('input', adjustHeight);
    textarea.addEventListener('paste', () => {
        // 粘贴后稍微延迟调整高度
        setTimeout(adjustHeight, 0);
    });
    
    // 初始调整高度
    setTimeout(adjustHeight, 0);
    
    return textarea;
}

/**
 * 为现有的textarea添加自动扩展功能
 * @param {HTMLTextAreaElement} textarea 现有的textarea元素
 * @param {Object} options 配置选项
 */
export function makeTextareaAutoExpand(textarea, options = {}) {
    const { minRows = 1, maxRows = 10 } = options;
    
    // 设置样式
    textarea.style.resize = 'none';
    textarea.style.overflow = 'hidden';
    textarea.style.minHeight = `${minRows * 1.5}em`;
    textarea.style.maxHeight = `${maxRows * 1.5}em`;
    textarea.style.lineHeight = '1.5';
    textarea.style.transition = 'height 0.1s ease';
    
    // 自动调整高度的函数
    function adjustHeight() {
        textarea.style.height = 'auto';
        const scrollHeight = textarea.scrollHeight;
        const minHeight = minRows * 1.5 * 16;
        const maxHeight = maxRows * 1.5 * 16;
        
        const newHeight = Math.max(minHeight, Math.min(maxHeight, scrollHeight));
        textarea.style.height = newHeight + 'px';
        
        if (scrollHeight > maxHeight) {
            textarea.style.overflowY = 'auto';
        } else {
            textarea.style.overflowY = 'hidden';
        }
    }
    
    // 添加事件监听器
    textarea.addEventListener('input', adjustHeight);
    textarea.addEventListener('paste', () => {
        setTimeout(adjustHeight, 0);
    });
    
    // 初始调整
    setTimeout(adjustHeight, 0);
    
    return textarea;
}