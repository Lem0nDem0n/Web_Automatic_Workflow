// background.js - 扩展后台服务

// 导入工作流状态管理器
import { workflowStateManager, MessageType, WorkflowStatus, LogLevel } from './workflow-state-manager.js';

// 当用户点击扩展图标时打开侧边栏
chrome.action.onClicked.addListener(async (tab) => {
  // 打开侧边栏
  chrome.sidePanel.open({ windowId: tab.windowId });
  
  // 注意：content.js 已被移除，不再需要注入
});

// 监听标签页更新，自动检查是否需要注入悬浮按钮
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  // 只在页面完全加载后处理
  if (changeInfo.status === 'complete' && tab.url) {
    console.log('[Background] 标签页更新完成:', tab.url);
    checkAutoInjectForTab(tab);
  }
});

// 监听新标签页创建
chrome.tabs.onCreated.addListener((tab) => {
  if (tab.url) {
    console.log('[Background] 新标签页创建:', tab.url);
    // 延迟检查，确保页面加载完成
    setTimeout(() => {
      chrome.tabs.get(tab.id, (updatedTab) => {
        if (updatedTab && updatedTab.status === 'complete') {
          checkAutoInjectForTab(updatedTab);
        }
      });
    }, 1000);
  }
});

// 处理来自content script的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  const { action, data, type } = request || {};
  
  // 添加调试日志
  console.log('[Background] 收到消息:', { action, type, data, sender });
  
  // 处理工作流状态管理相关消息
  if (handleWorkflowMessages(request, sender, sendResponse)) {
    return true;
  }
  
  if (action === 'ELEMENT_SELECTED') {
    console.log('[Background] 处理ELEMENT_SELECTED消息:', data);
    // 使用 chrome.runtime.sendMessage 广播消息给所有扩展页面
    chrome.runtime.sendMessage({
      type: 'ELEMENT_SELECTED',
      workflowId: data.workflowId,
      data: data
    }).then(() => {
      console.log('[Background] ELEMENT_SELECTED消息已广播');
    }).catch(err => {
      console.log('[Background] 广播ELEMENT_SELECTED消息失败:', err);
    });
    
    sendResponse({ status: 'forwarded' });
    return true;
  }
  
  // 新增：处理来自扩展页面的PICK_ELEMENT请求
  if (action === 'PICK_ELEMENT' || type === 'PICK_ELEMENT') {
    console.log('[Background] 处理PICK_ELEMENT消息:', data);
    // 转发到当前活动标签页的content script
    chrome.tabs.query({active: true, currentWindow: true}, (tabs) => {
      console.log('[Background] 查询到的活动标签页:', tabs);
      if (tabs[0]) {
        console.log('[Background] 向标签页发送PICK_ELEMENT消息:', tabs[0].id, data);
        chrome.tabs.sendMessage(tabs[0].id, {
          action: 'PICK_ELEMENT',
          data: data
        }).then(() => {
          console.log('[Background] PICK_ELEMENT消息已发送到content script');
        }).catch(err => {
          console.log('[Background] 发送PICK_ELEMENT到content script失败:', err);
        });
      } else {
        console.log('[Background] 未找到活动标签页');
      }
    });
    
    sendResponse({ status: 'forwarded' });
    return true;
  }
  
  // 处理创建悬浮按钮请求
  if (action === 'CREATE_FLOATING_BUTTON') {
    console.log('[Background] 处理CREATE_FLOATING_BUTTON消息:', data);
    handleCreateFloatingButton(data, sendResponse);
    return true;
  }
  
  // 处理启用自动悬浮按钮请求
  if (action === 'ENABLE_AUTO_FLOATING_BUTTON') {
    console.log('[Background] 处理ENABLE_AUTO_FLOATING_BUTTON消息:', data);
    handleEnableAutoFloatingButton(data, sendResponse);
    return true;
  }
  
  // 处理禁用自动悬浮按钮请求
  if (action === 'DISABLE_AUTO_FLOATING_BUTTON') {
    console.log('[Background] 处理DISABLE_AUTO_FLOATING_BUTTON消息:', data);
    handleDisableAutoFloatingButton(data, sendResponse);
    return true;
  }
  
  // 新增：处理来自扩展页面的EXECUTE_NODE请求
  if (action === 'EXECUTE_NODE' || type === 'EXECUTE_NODE') {
    // 获取当前活动标签页并转发消息
    chrome.tabs.query({active: true, currentWindow: true}, async (tabs) => {
      if (tabs.length === 0) {
        sendResponse({ status: 'error', message: '未找到活动标签页' });
        return;
      }
      
      const activeTab = tabs[0];
      
      // 检查标签页URL是否有效
      if (!activeTab.url) {
        sendResponse({ status: 'error', message: '无法获取标签页URL' });
        return;
      }
      
      if (isRestrictedUrl(activeTab.url)) {
        sendResponse({ status: 'error', message: '无法在Chrome内部页面执行脚本' });
        return;
      }
      
      try {
        // 首先尝试注入content script（如果还没有注入的话）
        try {
          await chrome.scripting.executeScript({
            target: { tabId: activeTab.id },
            files: ['src/js/content.js']
          });
          // 给content script一些时间来初始化
          await new Promise(resolve => setTimeout(resolve, 500));
        } catch (injectError) {
          // 如果注入失败，可能是因为已经注入过了，继续尝试发送消息
          console.log('Content script可能已经注入:', injectError.message);
        }
        
        // 向content.js发送执行节点的消息
        const response = await chrome.tabs.sendMessage(activeTab.id, {
          action: 'executeNode',
          data: data
        });
        
        sendResponse({ status: 'success', data: response });
      } catch (error) {
        console.error('执行节点时出错:', error);
        sendResponse({ status: 'error', message: error.message });
      }
    });
    
    return true; // 保持消息通道开放以进行异步响应
  }
  
  return false;
});

/**
 * 处理工作流相关消息
 */
function handleWorkflowMessages(request, sender, sendResponse) {
  const { action, type, data } = request;
  
  switch (action || type) {
    case MessageType.START_WORKFLOW:
      return handleStartWorkflow(data, sendResponse);
      
    case MessageType.PAUSE_WORKFLOW:
      return handlePauseWorkflow(data, sendResponse);
      
    case MessageType.RESUME_WORKFLOW:
      return handleResumeWorkflow(data, sendResponse);
      
    case MessageType.STOP_WORKFLOW:
      return handleStopWorkflow(data, sendResponse);
      
    case 'GET_WORKFLOW_STATE':
      return handleGetWorkflowState(data, sendResponse);
      
    case 'GET_ALL_WORKFLOW_STATES':
      return handleGetAllWorkflowStates(sendResponse);
      
    case 'WORKFLOW_NODE_COMPLETED':
      return handleWorkflowNodeCompleted(data, sendResponse);
      
    case 'WORKFLOW_NODE_ERROR':
      return handleWorkflowNodeError(data, sendResponse);
      
    case 'workflowEnded':
      return handleWorkflowEnded(data, sendResponse);
      
    case 'ENABLE_AUTO_INJECT':
      return handleEnableAutoInject(request, sendResponse);
      
    case 'DISABLE_AUTO_INJECT':
      return handleDisableAutoInject(request, sendResponse);
      
    case 'CHECK_AUTO_INJECT':
      return handleCheckAutoInject(request, sender, sendResponse);
      
    default:
      return false;
  }
}

/**
 * 处理启动工作流
 */
function handleStartWorkflow(data, sendResponse) {
  const { workflowId, workflow } = data;
  
  try {
    // 验证输入参数
    if (!workflowId || !workflow) {
      throw new Error('缺少必要的工作流参数');
    }
    
    // 创建或更新工作流状态
    let state = workflowStateManager.getWorkflowState(workflowId);
    if (!state) {
      state = workflowStateManager.createWorkflowState(workflowId, workflow.nodes || []);
    }
    
    // 更新状态为运行中
    workflowStateManager.updateWorkflowStatus(workflowId, WorkflowStatus.RUNNING);
    workflowStateManager.addLog(workflowId, LogLevel.INFO, `开始执行工作流: ${workflow.name || '未命名工作流'}`);
    
    // 开始执行工作流
    executeWorkflowInContentScript(workflowId, workflow)
      .then(result => {
        console.log('[Background] 工作流执行完成:', result);
        workflowStateManager.addLog(workflowId, LogLevel.INFO, '工作流启动成功');
      })
      .catch(error => {
        console.error('[Background] 工作流执行失败:', error);
        const errorMessage = error.message || '工作流执行失败';
        workflowStateManager.setWorkflowError(workflowId, errorMessage);
        workflowStateManager.addLog(workflowId, LogLevel.ERROR, `工作流执行失败: ${errorMessage}`);
      });
    
    sendResponse({ status: 'success', state });
  } catch (error) {
    console.error('[Background] 启动工作流失败:', error);
    const errorMessage = error.message || '启动工作流失败';
    workflowStateManager.setWorkflowError(workflowId, errorMessage);
    workflowStateManager.addLog(workflowId, LogLevel.ERROR, `启动失败: ${errorMessage}`);
    sendResponse({ status: 'error', message: errorMessage });
  }
  
  return true;
}

/**
 * 处理暂停工作流
 */
function handlePauseWorkflow(data, sendResponse) {
  const { workflowId } = data;
  
  try {
    workflowStateManager.updateWorkflowStatus(workflowId, WorkflowStatus.PAUSED);
    workflowStateManager.addLog(workflowId, LogLevel.INFO, '工作流已暂停');
    
    // 通知content script暂停执行
    sendMessageToActiveTab({
      action: 'pauseWorkflow',
      workflowId
    });
    
    sendResponse({ status: 'success' });
  } catch (error) {
    sendResponse({ status: 'error', message: error.message });
  }
  
  return true;
}

/**
 * 处理恢复工作流
 */
function handleResumeWorkflow(data, sendResponse) {
  const { workflowId } = data;
  
  try {
    workflowStateManager.updateWorkflowStatus(workflowId, WorkflowStatus.RUNNING);
    workflowStateManager.addLog(workflowId, LogLevel.INFO, '工作流已恢复');
    
    // 通知content script恢复执行
    sendMessageToActiveTab({
      action: 'resumeWorkflow',
      workflowId
    });
    
    sendResponse({ status: 'success' });
  } catch (error) {
    sendResponse({ status: 'error', message: error.message });
  }
  
  return true;
}

/**
 * 处理停止工作流
 */
function handleStopWorkflow(data, sendResponse) {
  const { workflowId } = data;
  
  try {
    workflowStateManager.updateWorkflowStatus(workflowId, WorkflowStatus.STOPPED);
    workflowStateManager.addLog(workflowId, LogLevel.INFO, '工作流已停止');
    
    // 通知content script停止执行
    sendMessageToActiveTab({
      action: 'stopWorkflow',
      workflowId
    });
    
    sendResponse({ status: 'success' });
  } catch (error) {
    sendResponse({ status: 'error', message: error.message });
  }
  
  return true;
}

/**
 * 处理获取工作流状态
 */
function handleGetWorkflowState(data, sendResponse) {
  const { workflowId } = data;
  const state = workflowStateManager.getWorkflowState(workflowId);
  sendResponse({ status: 'success', state });
  return true;
}

/**
 * 处理获取所有工作流状态
 */
function handleGetAllWorkflowStates(sendResponse) {
  const states = workflowStateManager.getAllWorkflowStates();
  sendResponse({ status: 'success', states });
  return true;
}

/**
 * 处理工作流节点完成
 */
function handleWorkflowNodeCompleted(data, sendResponse) {
  const { workflowId, nodeIndex, result } = data;
  
  try {
    workflowStateManager.updateCurrentNode(workflowId, nodeIndex);
    workflowStateManager.addLog(workflowId, LogLevel.INFO, `节点 ${nodeIndex + 1} 执行完成`, nodeIndex);
    
    sendResponse({ status: 'success' });
  } catch (error) {
    sendResponse({ status: 'error', message: error.message });
  }
  
  return true;
}

/**
 * 处理工作流节点错误
 */
function handleWorkflowNodeError(data, sendResponse) {
  const { workflowId, nodeIndex, error } = data;
  
  try {
    workflowStateManager.setWorkflowError(workflowId, error, nodeIndex);
    sendResponse({ status: 'success' });
  } catch (err) {
    sendResponse({ status: 'error', message: err.message });
  }
  
  return true;
}

/**
 * 处理工作流结束
 */
function handleWorkflowEnded(data, sendResponse) {
  try {
    // 从data中获取workflowId，如果没有则尝试从当前运行的工作流中获取
    let workflowId = data?.workflowId;
    
    // 如果没有提供workflowId，尝试从所有工作流状态中找到正在运行的工作流
    if (!workflowId) {
      const allStates = workflowStateManager.getAllWorkflowStates();
      const runningWorkflow = Object.values(allStates).find(state => 
        state.status === WorkflowStatus.RUNNING
      );
      if (runningWorkflow) {
        workflowId = runningWorkflow.workflowId;
      }
    }
    
    if (workflowId) {
      workflowStateManager.updateWorkflowStatus(workflowId, WorkflowStatus.COMPLETED);
      workflowStateManager.addLog(workflowId, LogLevel.INFO, '工作流执行完成');
      console.log('[Background] 工作流执行完成:', workflowId);
    } else {
      console.warn('[Background] 无法确定已完成的工作流ID');
    }
    
    sendResponse({ status: 'success' });
  } catch (error) {
    console.error('[Background] 处理工作流结束失败:', error);
    sendResponse({ status: 'error', message: error.message });
  }
  
  return true;
}

/**
 * 在content script中执行工作流
 */
async function executeWorkflowInContentScript(workflowId, workflow) {
  return new Promise((resolve, reject) => {
    chrome.tabs.query({active: true, currentWindow: true}, async (tabs) => {
      if (tabs.length === 0) {
        reject(new Error('未找到活动标签页'));
        return;
      }
      
      const activeTab = tabs[0];
      
      if (!activeTab.url || isRestrictedUrl(activeTab.url)) {
        reject(new Error('无法在当前页面执行工作流'));
        return;
      }
      
      try {
        // 确保content script已注入
        await ensureContentScriptInjected(activeTab.id);
        
        // 发送启动工作流消息
        const response = await chrome.tabs.sendMessage(activeTab.id, {
          action: 'startWorkflow',
          workflowId,
          workflow
        });
        
        resolve(response);
      } catch (error) {
        reject(error);
      }
    });
  });
}

/**
 * 确保content script已注入
 */
async function ensureContentScriptInjected(tabId) {
  try {
    // 尝试ping content script
    await chrome.tabs.sendMessage(tabId, { action: 'ping' });
  } catch (error) {
    // 如果ping失败，注入content script
    try {
      // 验证tabId
      if (!tabId || tabId < 0) {
        throw new Error('无效的标签页ID');
      }
      
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ['src/js/content.js']
      });
      
      console.log(`[Background] 内容脚本已成功注入到标签页 ${tabId}`);
      
      // 等待content script初始化
      await new Promise(resolve => setTimeout(resolve, 500));
    } catch (injectError) {
      console.error(`[Background] 注入内容脚本失败 (tabId: ${tabId}):`, injectError);
      
      if (injectError.message.includes('Cannot access')) {
        throw new Error('无法在此页面注入脚本，请尝试刷新页面或切换到其他页面');
      }
      if (injectError.message.includes('No tab with id')) {
        throw new Error('标签页不存在或已关闭');
      }
      if (injectError.message.includes('The extensions gallery cannot be scripted')) {
        throw new Error('无法在扩展商店页面执行脚本');
      }
      
      throw new Error(`注入脚本失败: ${injectError.message}`);
    }
  }
}

/**
 * 向活动标签页发送消息
 */
function sendMessageToActiveTab(message) {
  chrome.tabs.query({active: true, currentWindow: true}, (tabs) => {
    if (tabs[0]) {
      chrome.tabs.sendMessage(tabs[0].id, message).catch(error => {
        console.error('[Background] 发送消息到活动标签页失败:', error);
      });
    }
  });
}

// 监听工作流状态变化并广播给所有扩展页面
workflowStateManager.on(MessageType.WORKFLOW_STATUS_UPDATE, (data) => {
  // 广播状态更新给所有扩展页面
  chrome.runtime.sendMessage({
    type: MessageType.WORKFLOW_STATUS_UPDATE,
    data
  }).catch(() => {
    // 忽略没有监听器的错误
  });
});

workflowStateManager.on(MessageType.WORKFLOW_LOG_UPDATE, (data) => {
  // 广播日志更新给所有扩展页面
  chrome.runtime.sendMessage({
    type: MessageType.WORKFLOW_LOG_UPDATE,
    data
  }).catch(() => {
    // 忽略没有监听器的错误
  });
});

workflowStateManager.on(MessageType.WORKFLOW_ERROR, (data) => {
  // 广播错误给所有扩展页面
  chrome.runtime.sendMessage({
    type: MessageType.WORKFLOW_ERROR,
    data
  }).catch(() => {
    // 忽略没有监听器的错误
  });
});

// 检查URL是否是受限制的URL
function isRestrictedUrl(url) {
  // 检查是否是浏览器内部页面或本地文件
  // 但允许localhost和本地开发服务器
  if (url.startsWith('http://localhost:') || url.startsWith('https://localhost:') ||
      url.startsWith('http://127.0.0.1:') || url.startsWith('https://127.0.0.1:')) {
    return false;
  }
  
  return url.startsWith('chrome://') || 
         url.startsWith('chrome-extension://') || 
         url.startsWith('edge://') || 
         url.startsWith('about:') || 
         url.startsWith('file://') ||
         url.startsWith('view-source:') ||
         url.startsWith('data:');
}

// 注释：标签页更新监听器已在文件开头统一处理，包含自动注入检查功能

// 悬浮按钮管理相关函数

/**
 * 处理创建悬浮按钮请求
 */
function handleCreateFloatingButton(data, sendResponse) {
  try {
    const { workflow, pageUrl } = data;
    
    if (!workflow || !workflow.id) {
      sendResponse({ status: 'error', message: '工作流数据无效' });
      return;
    }
    
    // 存储悬浮按钮配置到chrome.storage.local
    const floatingButtonKey = `floating_button_${workflow.id}_${encodeURIComponent(pageUrl)}`;
    
    chrome.storage.local.set({
      [floatingButtonKey]: {
        workflowId: workflow.id,
        workflowName: workflow.name,
        workflowData: workflow,
        pageUrl: pageUrl,
        createdAt: Date.now(),
        enabled: true
      }
    }, () => {
      if (chrome.runtime.lastError) {
        console.error('[Background] 保存悬浮按钮配置失败:', chrome.runtime.lastError);
        sendResponse({ status: 'error', message: '保存悬浮按钮配置失败' });
      } else {
        console.log('[Background] 悬浮按钮配置已保存:', floatingButtonKey);
        sendResponse({ status: 'success', message: '悬浮按钮创建成功' });
      }
    });
    
  } catch (error) {
    console.error('[Background] 创建悬浮按钮失败:', error);
    sendResponse({ status: 'error', message: error.message });
  }
}

/**
 * 处理启用自动悬浮按钮请求
 */
function handleEnableAutoFloatingButton(data, sendResponse) {
  try {
    const { workflowId, workflowName, urlPattern } = data;
    
    if (!workflowId) {
      sendResponse({ status: 'error', message: '工作流ID无效' });
      return;
    }
    
    // 存储自动悬浮按钮配置
    const autoFloatingKey = `auto_floating_${workflowId}`;
    
    chrome.storage.local.set({
      [autoFloatingKey]: {
        workflowId: workflowId,
        workflowName: workflowName,
        urlPattern: urlPattern || '*',
        enabled: true,
        createdAt: Date.now()
      }
    }, () => {
      if (chrome.runtime.lastError) {
        console.error('[Background] 保存自动悬浮按钮配置失败:', chrome.runtime.lastError);
        sendResponse({ status: 'error', message: '保存自动悬浮按钮配置失败' });
      } else {
        console.log('[Background] 自动悬浮按钮配置已保存:', autoFloatingKey);
        sendResponse({ status: 'success', message: '自动悬浮按钮启用成功' });
      }
    });
    
  } catch (error) {
    console.error('[Background] 启用自动悬浮按钮失败:', error);
    sendResponse({ status: 'error', message: error.message });
  }
}

/**
 * 处理禁用自动悬浮按钮请求
 */
function handleDisableAutoFloatingButton(data, sendResponse) {
  try {
    const { workflowId } = data;
    
    if (!workflowId) {
      sendResponse({ status: 'error', message: '工作流ID无效' });
      return;
    }
    
    // 删除自动悬浮按钮配置
    const autoFloatingKey = `auto_floating_${workflowId}`;
    
    chrome.storage.local.remove([autoFloatingKey], () => {
      if (chrome.runtime.lastError) {
        console.error('[Background] 删除自动悬浮按钮配置失败:', chrome.runtime.lastError);
        sendResponse({ status: 'error', message: '删除自动悬浮按钮配置失败' });
      } else {
        console.log('[Background] 自动悬浮按钮配置已删除:', autoFloatingKey);
        sendResponse({ status: 'success', message: '自动悬浮按钮禁用成功' });
      }
    });
    
  } catch (error) {
    console.error('[Background] 禁用自动悬浮按钮失败:', error);
    sendResponse({ status: 'error', message: error.message });
  }
}

/**
 * 获取页面的悬浮按钮配置
 */
function getFloatingButtonsForPage(pageUrl) {
  return new Promise((resolve) => {
    chrome.storage.local.get(null, (items) => {
      if (chrome.runtime.lastError) {
        console.error('[Background] 获取悬浮按钮配置失败:', chrome.runtime.lastError);
        resolve([]);
        return;
      }
      
      const floatingButtons = [];
      
      // 查找匹配的悬浮按钮配置
      Object.keys(items).forEach(key => {
        if (key.startsWith('floating_button_') && items[key].pageUrl === pageUrl && items[key].enabled) {
          floatingButtons.push(items[key]);
        }
        
        // 检查自动悬浮按钮配置
        if (key.startsWith('auto_floating_') && items[key].enabled) {
          const config = items[key];
          if (matchesUrlPattern(pageUrl, config.urlPattern)) {
            floatingButtons.push({
              ...config,
              isAuto: true
            });
          }
        }
      });
      
      resolve(floatingButtons);
    });
  });
}

/**
 * 检查URL是否匹配模式
 */
function matchesUrlPattern(url, pattern) {
  if (!pattern || pattern === '*') {
    return true;
  }
  
  // 简单的通配符匹配
  const regex = new RegExp(pattern.replace(/\*/g, '.*'));
  return regex.test(url);
}

/**
 * 处理启用自动注入
 */
function handleEnableAutoInject(request, sendResponse) {
  const { workflowId, matchUrl, workflowData } = request;
  
  try {
    // 保存自动注入设置到storage，包含完整的工作流信息
    const autoInjectData = {
      enabled: true,
      matchUrl: matchUrl || '*',
      workflowData: workflowData || { id: workflowId }
    };
    
    chrome.storage.local.set({
      [`autoInject_${workflowId}`]: autoInjectData
    }, () => {
      console.log(`[Background] 已启用工作流 ${workflowId} 的自动注入，匹配URL: ${matchUrl}`);
      
      // 立即检查当前所有标签页，如果匹配则注入悬浮按钮
      checkAndInjectFloatingButtons(workflowId);
      
      sendResponse({ success: true });
    });
    
    return true;
  } catch (error) {
    console.error('[Background] 启用自动注入失败:', error);
    sendResponse({ success: false, error: error.message });
    return true;
  }
}

/**
 * 处理禁用自动注入
 */
function handleDisableAutoInject(request, sendResponse) {
  const { workflowId } = request;
  
  try {
    // 从storage中移除自动注入设置
    chrome.storage.local.remove([`autoInject_${workflowId}`], () => {
      console.log(`[Background] 已禁用工作流 ${workflowId} 的自动注入`);
      
      // 移除所有相关的自动注入悬浮按钮
      removeAutoInjectedButtons(workflowId);
      
      sendResponse({ success: true });
    });
    
    return true;
  } catch (error) {
    console.error('[Background] 禁用自动注入失败:', error);
    sendResponse({ success: false, error: error.message });
    return true;
  }
}

/**
 * 检查并注入悬浮按钮到匹配的标签页
 */
function checkAndInjectFloatingButtons(workflowId) {
  // 获取工作流信息
  chrome.storage.local.get([`workflow_${workflowId}`], (result) => {
    const workflow = result[`workflow_${workflowId}`];
    if (!workflow || !workflow.matchUrl) {
      return;
    }
    
    // 查询所有标签页
    chrome.tabs.query({}, (tabs) => {
      tabs.forEach(tab => {
        if (matchesUrlPattern(tab.url, workflow.matchUrl)) {
          // 向匹配的标签页发送注入悬浮按钮的消息
          chrome.tabs.sendMessage(tab.id, {
            action: 'INJECT_FLOATING_BUTTON',
            data: {
              workflowId: workflowId,
              workflow: workflow,
              isAuto: true
            }
          }).catch(err => {
            console.log(`[Background] 向标签页 ${tab.id} 发送注入消息失败:`, err);
          });
        }
      });
    });
  });
}

/**
 * 移除自动注入的悬浮按钮
 */
function removeAutoInjectedButtons(workflowId) {
  // 查询所有标签页
  chrome.tabs.query({}, (tabs) => {
    tabs.forEach(tab => {
      // 向所有标签页发送移除自动注入按钮的消息
      chrome.tabs.sendMessage(tab.id, {
        action: 'REMOVE_AUTO_INJECTED_BUTTON',
        data: {
          workflowId: workflowId
        }
      }).catch(err => {
        console.log(`[Background] 向标签页 ${tab.id} 发送移除消息失败:`, err);
      });
    });
  });
}

/**
 * 检查单个标签页是否需要自动注入悬浮按钮
 */
function checkAutoInjectForTab(tab) {
  if (!tab || !tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://')) {
    return;
  }
  
  // 获取所有启用了自动注入的工作流
  chrome.storage.local.get(null, (allData) => {
    const autoInjectKeys = Object.keys(allData).filter(key => key.startsWith('autoInject_'));
    
    autoInjectKeys.forEach(key => {
      const workflowId = key.replace('autoInject_', '');
      const autoInjectData = allData[key];
      
      if (autoInjectData && autoInjectData.enabled) {
        const matchUrl = autoInjectData.matchUrl || '*';
        const workflowData = autoInjectData.workflowData;
        
        if (matchesUrlPattern(tab.url, matchUrl)) {
          console.log(`[Background] 标签页 ${tab.id} (${tab.url}) 匹配工作流 ${workflowId} (${matchUrl})，准备注入悬浮按钮`);
          
          // 向标签页发送注入悬浮按钮的消息
          chrome.tabs.sendMessage(tab.id, {
            action: 'INJECT_FLOATING_BUTTON',
            data: {
              workflowId: workflowId,
              workflow: workflowData,
              isAuto: true
            }
          }).catch(err => {
            console.log(`[Background] 向标签页 ${tab.id} 发送自动注入消息失败:`, err);
          });
        }
      }
    });
  });
}

/**
 * 处理检查自动注入请求
 */
function handleCheckAutoInject(request, sender, sendResponse) {
  try {
    if (sender.tab) {
      console.log(`[Background] 收到自动注入检查请求，标签页: ${sender.tab.id}, URL: ${sender.tab.url}`);
      checkAutoInjectForTab(sender.tab);
      sendResponse({ success: true });
    } else {
      console.log('[Background] 无法获取发送者标签页信息');
      sendResponse({ success: false, error: '无法获取标签页信息' });
    }
    return true;
  } catch (error) {
    console.error('[Background] 处理自动注入检查请求失败:', error);
    sendResponse({ success: false, error: error.message });
    return true;
  }
}