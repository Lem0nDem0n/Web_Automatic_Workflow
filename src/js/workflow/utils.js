/**
 * 工作流工具函数
 */

/**
 * 根据ID查找节点
 * @param {Array} nodes 节点数组
 * @param {string} id 节点ID
 * @returns {Object|null} 找到的节点或null
 */
export function findNodeById(nodes, id) {
    // 递归查找节点
    const findNode = (nodeArray) => {
        for (let i = 0; i < nodeArray.length; i++) {
            const node = nodeArray[i];
            
            // 找到匹配的节点
            if (node.id === id) {
                return node;
            }
            
            // 递归查找子节点
            if (node.if_branch && Array.isArray(node.if_branch)) {
                const ifResult = findNode(node.if_branch);
                if (ifResult) return ifResult;
            }
            
            if (node.else_branch && Array.isArray(node.else_branch)) {
                const elseResult = findNode(node.else_branch);
                if (elseResult) return elseResult;
            }
            
            if (node.loop_body && Array.isArray(node.loop_body)) {
                const loopResult = findNode(node.loop_body);
                if (loopResult) return loopResult;
            }
        }
        
        return null;
    };
    
    return findNode(nodes);
}

/**
 * 生成唯一ID
 * @returns {string} 唯一ID
 */
export function generateUniqueId() {
    return `node_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
}

/**
 * 深拷贝对象
 * @param {*} obj 要拷贝的对象
 * @returns {*} 拷贝后的对象
 */
export function deepClone(obj) {
    if (obj === null || typeof obj !== 'object') {
        return obj;
    }
    
    if (Array.isArray(obj)) {
        return obj.map(item => deepClone(item));
    }
    
    const clone = {};
    for (const key in obj) {
        if (Object.prototype.hasOwnProperty.call(obj, key)) {
            clone[key] = deepClone(obj[key]);
        }
    }
    
    return clone;
}

/**
 * 格式化日期时间
 * @param {Date} date 日期对象
 * @returns {string} 格式化后的日期时间字符串
 */
export function formatDateTime(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    
    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

/**
 * 选择页面元素
 * @param {string} nodeType 节点类型
 * @param {string} fieldName 字段名称
 * @param {boolean} multiSelect 是否启用多选模式
 * @param {Object} communicationManager 通信管理器实例（可选）
 * @param {string} nodeId 节点ID（用于精确匹配）
 * @returns {Promise<void>}
 */
export function pickElement(nodeType, fieldName, multiSelect = false, communicationManager = null, nodeId = null) {
    // 根据节点类型自动判断是否需要多选
    const shouldUseMultiSelect = multiSelect || 
        nodeType === 'for_each_element' || 
        nodeType === 'for_each_advanced' ||
        nodeType === 'remove_element';
    
    // 获取当前页面的workflowId
    const workflowId = new URLSearchParams(window.location.search).get('id');
    
    // 通过background.js转发消息给content script
    chrome.runtime.sendMessage({
        action: 'PICK_ELEMENT',
        data: {
            nodeType,
            fieldName,
            multiSelect: shouldUseMultiSelect,
            workflowId: workflowId,  // 添加workflowId
            nodeId: nodeId  // 添加nodeId
        }
    }).catch(err => {
        console.log('Could not send PICK_ELEMENT message:', err);
    });
    
    
    // 显示选择提示
    const pickerInfo = document.createElement('div');
    pickerInfo.className = 'picker-info';
    pickerInfo.textContent = shouldUseMultiSelect ? 
        '请在页面中选择多个元素（Ctrl+点击选择，Enter完成）...' : 
        '请在页面中点击要选择的元素...';
    pickerInfo.style.position = 'fixed';
    pickerInfo.style.top = '10px';
    pickerInfo.style.left = '50%';
    pickerInfo.style.transform = 'translateX(-50%)';
    pickerInfo.style.padding = '10px 20px';
    pickerInfo.style.backgroundColor = 'rgba(0, 0, 0, 0.7)';
    pickerInfo.style.color = 'white';
    pickerInfo.style.borderRadius = '4px';
    pickerInfo.style.zIndex = '10000';
    
    document.body.appendChild(pickerInfo);
    
    // 3秒后自动移除提示
    setTimeout(() => {
        if (document.body.contains(pickerInfo)) {
            document.body.removeChild(pickerInfo);
        }
    }, 3000);
}

/**
 * 请求工作流列表
 * @param {HTMLSelectElement} selectElement 选择框元素
 * @param {string} selectedId 已选择的工作流ID
 * @param {Object} communicationManager 通信管理器实例（可选）
 */
export function requestWorkflowList(selectElement, selectedId, communicationManager = null) {
    // 优先使用CommunicationManager进行通信
    if (communicationManager && typeof communicationManager.notifyParent === 'function') {
        communicationManager.notifyParent('REQUEST_WORKFLOW_LIST', {});
    } else if (window.parent && window.parent.postMessage) {
        // 回退到直接postMessage
        window.parent.postMessage({
            type: 'REQUEST_WORKFLOW_LIST'
        }, '*');
    }
    
    // 监听工作流列表响应
    const messageHandler = (event) => {
        const message = event.data;
        
        if (message.type === 'WORKFLOW_LIST_RESPONSE') {
            // 清空现有选项（除了默认选项）
            while (selectElement.options.length > 1) {
                selectElement.remove(1);
            }
            
            // 添加工作流选项
            if (message.workflows && Array.isArray(message.workflows)) {
                message.workflows.forEach(workflow => {
                    const option = document.createElement('option');
                    option.value = workflow.id;
                    option.textContent = workflow.name;
                    selectElement.appendChild(option);
                });
            }
            
            // 设置已选择的值
            if (selectedId) {
                selectElement.value = selectedId;
            }
            
            // 移除消息监听器
            window.removeEventListener('message', messageHandler);
        }
    };
    
    window.addEventListener('message', messageHandler);
}

/**
 * 创建新工作流
 * @param {Object} node 节点对象
 * @param {string} fieldKey 字段键名
 * @param {Object} communicationManager 通信管理器实例（可选）
 */
export function createSubWorkflow(node, fieldKey, communicationManager = null) {
    // 显示创建工作流的模态框
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.style.position = 'fixed';
    modal.style.top = '0';
    modal.style.left = '0';
    modal.style.width = '100%';
    modal.style.height = '100%';
    modal.style.backgroundColor = 'rgba(0, 0, 0, 0.5)';
    modal.style.display = 'flex';
    modal.style.justifyContent = 'center';
    modal.style.alignItems = 'center';
    modal.style.zIndex = '1000';
    
    const modalContent = document.createElement('div');
    modalContent.className = 'modal-content';
    modalContent.style.backgroundColor = 'white';
    modalContent.style.padding = '20px';
    modalContent.style.borderRadius = '5px';
    modalContent.style.width = '400px';
    
    const modalHeader = document.createElement('div');
    modalHeader.className = 'modal-header';
    modalHeader.style.marginBottom = '15px';
    
    const modalTitle = document.createElement('h3');
    modalTitle.textContent = '创建工作流'; // 修改标题
    modalTitle.style.margin = '0';
    
    const closeBtn = document.createElement('button');
    closeBtn.textContent = '×';
    closeBtn.style.float = 'right';
    closeBtn.style.border = 'none';
    closeBtn.style.background = 'none';
    closeBtn.style.fontSize = '20px';
    closeBtn.style.cursor = 'pointer';
    closeBtn.addEventListener('click', () => {
        document.body.removeChild(modal);
    });
    
    modalHeader.appendChild(modalTitle);
    modalHeader.appendChild(closeBtn);
    
    const form = document.createElement('form');
    
    const nameGroup = document.createElement('div');
    nameGroup.style.marginBottom = '15px';
    
    const nameLabel = document.createElement('label');
    nameLabel.textContent = '工作流名称:';
    nameLabel.style.display = 'block';
    nameLabel.style.marginBottom = '5px';
    
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.placeholder = '输入工作流名称';
    nameInput.style.width = '100%';
    nameInput.style.padding = '8px';
    nameInput.style.boxSizing = 'border-box';
    
    nameGroup.appendChild(nameLabel);
    nameGroup.appendChild(nameInput);
    
    // 修改：添加匹配网址输入栏，替换描述输入
    const urlGroup = document.createElement('div');
    urlGroup.style.marginBottom = '15px';
    
    const urlLabel = document.createElement('label');
    urlLabel.textContent = '匹配网址:';
    urlLabel.style.display = 'block';
    urlLabel.style.marginBottom = '5px';
    
    const urlInput = document.createElement('input');
    urlInput.type = 'text';
    urlInput.placeholder = '例如: *.example.com/*';
    urlInput.style.width = '100%';
    urlInput.style.padding = '8px';
    urlInput.style.boxSizing = 'border-box';
    
    urlGroup.appendChild(urlLabel);
    urlGroup.appendChild(urlInput);
    
    const submitBtn = document.createElement('button');
    submitBtn.type = 'submit';
    submitBtn.textContent = '创建';
    submitBtn.style.backgroundColor = '#007bff';
    submitBtn.style.color = 'white';
    submitBtn.style.border = 'none';
    submitBtn.style.padding = '8px 15px';
    submitBtn.style.borderRadius = '4px';
    submitBtn.style.cursor = 'pointer';
    
    form.appendChild(nameGroup);
    form.appendChild(urlGroup); // 使用匹配网址替换描述
    form.appendChild(submitBtn);
    
    form.addEventListener('submit', (e) => {
        e.preventDefault();
        
        const name = nameInput.value.trim();
        const matchUrl = urlInput.value.trim();
        
        if (!name) {
            alert('请输入工作流名称');
            return;
        }
        
        if (!matchUrl) {
            alert('请输入匹配网址');
            return;
        }
        
        // 优先使用CommunicationManager进行通信
        if (communicationManager && typeof communicationManager.notifyParent === 'function') {
            communicationManager.notifyParent('CREATE_SUB_WORKFLOW', {
                name,
                matchUrl,
                nodeId: node.id,
                fieldKey: fieldKey
            });
        } else if (window.parent && window.parent.postMessage) {
            // 回退到直接postMessage
            window.parent.postMessage({
                type: 'CREATE_SUB_WORKFLOW',
                name,
                matchUrl,
                nodeId: node.id,
                fieldKey: fieldKey
            }, '*');
        }
        
        // 关闭模态框
        document.body.removeChild(modal);
        
        // 显示加载提示
        const loadingToast = document.createElement('div');
        loadingToast.textContent = '正在创建工作流...';
        loadingToast.style.position = 'fixed';
        loadingToast.style.bottom = '20px';
        loadingToast.style.right = '20px';
        loadingToast.style.backgroundColor = '#333';
        loadingToast.style.color = 'white';
        loadingToast.style.padding = '10px 20px';
        loadingToast.style.borderRadius = '4px';
        loadingToast.style.zIndex = '1000';
        
        document.body.appendChild(loadingToast);
        
        // 3秒后移除加载提示
        setTimeout(() => {
            if (document.body.contains(loadingToast)) {
                document.body.removeChild(loadingToast);
            }
        }, 3000);
    });
    
    modalContent.appendChild(modalHeader);
    modalContent.appendChild(form);
    
    modal.appendChild(modalContent);
    document.body.appendChild(modal);
}