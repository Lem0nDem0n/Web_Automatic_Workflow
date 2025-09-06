/**
 * 工作流状态管理器
 * 统一管理工作流的执行状态、日志和事件通信
 */

// 工作流状态枚举
export const WorkflowStatus = {
    IDLE: 'idle',           // 空闲
    RUNNING: 'running',     // 运行中
    PAUSED: 'paused',       // 已暂停
    COMPLETED: 'completed', // 已完成
    ERROR: 'error',         // 执行错误
    STOPPED: 'stopped'      // 已停止
};

// 日志级别枚举
export const LogLevel = {
    INFO: 'info',
    WARNING: 'warning',
    ERROR: 'error',
    SUCCESS: 'success'
};

// 消息类型枚举
export const MessageType = {
    START_WORKFLOW: 'START_WORKFLOW',
    PAUSE_WORKFLOW: 'PAUSE_WORKFLOW',
    RESUME_WORKFLOW: 'RESUME_WORKFLOW',
    STOP_WORKFLOW: 'STOP_WORKFLOW',
    WORKFLOW_STATUS_UPDATE: 'WORKFLOW_STATUS_UPDATE',
    WORKFLOW_LOG_UPDATE: 'WORKFLOW_LOG_UPDATE',
    WORKFLOW_ERROR: 'WORKFLOW_ERROR',
    WORKFLOW_COMPLETED: 'WORKFLOW_COMPLETED'
};

/**
 * 工作流状态管理器类
 */
export class WorkflowStateManager {
    constructor() {
        this.workflowStates = new Map(); // workflowId -> WorkflowState
        this.listeners = new Map(); // eventType -> Set<callback>
        this.storageKey = 'workflowStates';
        
        // 初始化时从存储中恢复状态
        this.loadStatesFromStorage();
    }

    /**
     * 创建新的工作流状态
     */
    createWorkflowState(workflowId, nodes = []) {
        const state = {
            id: workflowId,
            status: WorkflowStatus.IDLE,
            nodes: nodes,
            currentNodeIndex: -1,
            startTime: null,
            endTime: null,
            error: null,
            logs: [],
            context: {
                variables: {}
            }
        };
        
        this.workflowStates.set(workflowId, state);
        this.saveStatesToStorage();
        return state;
    }

    /**
     * 获取工作流状态
     */
    getWorkflowState(workflowId) {
        return this.workflowStates.get(workflowId);
    }

    /**
     * 更新工作流状态
     */
    updateWorkflowStatus(workflowId, status, additionalData = {}) {
        const state = this.workflowStates.get(workflowId);
        if (!state) {
            console.warn(`[StateManager] 工作流 ${workflowId} 不存在`);
            return false;
        }

        const oldStatus = state.status;
        state.status = status;
        
        // 更新时间戳
        if (status === WorkflowStatus.RUNNING && oldStatus !== WorkflowStatus.RUNNING) {
            state.startTime = new Date();
            state.endTime = null;
        } else if ([WorkflowStatus.COMPLETED, WorkflowStatus.ERROR, WorkflowStatus.STOPPED].includes(status)) {
            state.endTime = new Date();
        }

        // 合并额外数据
        Object.assign(state, additionalData);

        this.saveStatesToStorage();
        this.emit(MessageType.WORKFLOW_STATUS_UPDATE, {
            workflowId,
            status,
            state: { ...state },
            ...additionalData
        });

        console.log(`[StateManager] 工作流 ${workflowId} 状态更新: ${oldStatus} -> ${status}`);
        return true;
    }

    /**
     * 更新当前执行节点
     */
    updateCurrentNode(workflowId, nodeIndex) {
        const state = this.workflowStates.get(workflowId);
        if (!state) return false;

        state.currentNodeIndex = nodeIndex;
        this.saveStatesToStorage();
        
        this.emit(MessageType.WORKFLOW_STATUS_UPDATE, {
            workflowId,
            currentNodeIndex: nodeIndex,
            state: { ...state }
        });

        return true;
    }

    /**
     * 添加日志
     */
    addLog(workflowId, level, message, nodeIndex = null) {
        const state = this.workflowStates.get(workflowId);
        if (!state) {
            console.warn(`[StateManager] 工作流 ${workflowId} 不存在，无法添加日志`);
            return false;
        }

        const timestamp = new Date();
        const logEntry = {
            timestamp,
            level,
            message,
            nodeIndex,
            workflowStatus: state.status,
            currentNodeIndex: state.currentNodeIndex,
            workflowId
        };

        state.logs.push(logEntry);
        
        // 限制日志数量，避免内存溢出
        if (state.logs.length > 1000) {
            state.logs = state.logs.slice(-500); // 保留最新的500条
        }

        // 控制台输出日志（根据级别使用不同的输出方法）
        const logPrefix = `[StateManager] 工作流 ${workflowId}`;
        const logMessage = nodeIndex !== null 
            ? `${logPrefix} [节点${nodeIndex}] ${message}`
            : `${logPrefix} ${message}`;
            
        switch (level) {
            case LogLevel.ERROR:
                console.error(logMessage);
                break;
            case LogLevel.WARNING:
                console.warn(logMessage);
                break;
            case LogLevel.SUCCESS:
                console.log(`✅ ${logMessage}`);
                break;
            default:
                console.log(logMessage);
        }

        this.saveStatesToStorage();
        this.emit(MessageType.WORKFLOW_LOG_UPDATE, {
            workflowId,
            logEntry,
            logs: [...state.logs]
        });

        return true;
    }

    /**
     * 设置工作流错误
     */
    setWorkflowError(workflowId, error, nodeIndex = null) {
        const state = this.workflowStates.get(workflowId);
        if (!state) {
            console.warn(`[StateManager] 工作流 ${workflowId} 不存在，无法设置错误状态`);
            return false;
        }
        
        const errorMessage = typeof error === 'string' ? error : (error?.message || '未知错误');
        const timestamp = new Date();
        
        console.error(`[StateManager] 工作流 ${workflowId} 发生错误:`, {
            error: errorMessage,
            nodeIndex,
            timestamp: timestamp.toISOString(),
            currentStatus: state.status
        });

        state.error = errorMessage;
        state.status = WorkflowStatus.ERROR;
        state.endTime = timestamp;
        
        // 添加详细的错误日志
        const logMessage = nodeIndex !== null 
            ? `节点 ${nodeIndex} 执行失败: ${errorMessage}`
            : `工作流执行失败: ${errorMessage}`;
        
        this.addLog(workflowId, LogLevel.ERROR, logMessage, nodeIndex);
        this.saveStatesToStorage();
        
        this.emit(MessageType.WORKFLOW_ERROR, {
            workflowId,
            error: errorMessage,
            nodeIndex,
            state: { ...state }
        });

        return true;
    }

    /**
     * 清除工作流状态
     */
    clearWorkflowState(workflowId) {
        const deleted = this.workflowStates.delete(workflowId);
        if (deleted) {
            this.saveStatesToStorage();
            console.log(`[StateManager] 已清除工作流 ${workflowId} 的状态`);
        }
        return deleted;
    }

    /**
     * 获取所有工作流状态
     */
    getAllWorkflowStates() {
        const states = {};
        for (const [id, state] of this.workflowStates) {
            states[id] = { ...state };
        }
        return states;
    }

    /**
     * 事件监听
     */
    on(eventType, callback) {
        if (!this.listeners.has(eventType)) {
            this.listeners.set(eventType, new Set());
        }
        this.listeners.get(eventType).add(callback);
    }

    /**
     * 移除事件监听
     */
    off(eventType, callback) {
        const callbacks = this.listeners.get(eventType);
        if (callbacks) {
            callbacks.delete(callback);
        }
    }

    /**
     * 触发事件
     */
    emit(eventType, data) {
        const callbacks = this.listeners.get(eventType);
        if (callbacks) {
            callbacks.forEach(callback => {
                try {
                    callback(data);
                } catch (error) {
                    console.error(`[StateManager] 事件回调执行失败:`, error);
                }
            });
        }
    }

    /**
     * 从存储中加载状态
     */
    async loadStatesFromStorage() {
        try {
            // 优先从 chrome.storage.local 加载
            if (typeof chrome !== 'undefined' && chrome.storage) {
                const result = await new Promise(resolve => {
                    chrome.storage.local.get([this.storageKey], resolve);
                });
                
                if (result[this.storageKey]) {
                    const states = result[this.storageKey];
                    for (const [id, state] of Object.entries(states)) {
                        this.workflowStates.set(parseInt(id), state);
                    }
                    console.log(`[StateManager] 从 chrome.storage.local 恢复了 ${Object.keys(states).length} 个工作流状态`);
                    return;
                }
            }
            
            // 降级到 localStorage (仅在非Service Worker环境中)
            if (typeof localStorage !== 'undefined') {
                const stored = localStorage.getItem(this.storageKey);
                if (stored) {
                    const states = JSON.parse(stored);
                    for (const [id, state] of Object.entries(states)) {
                        this.workflowStates.set(parseInt(id), state);
                    }
                    console.log(`[StateManager] 从 localStorage 恢复了 ${Object.keys(states).length} 个工作流状态`);
                }
            }
        } catch (error) {
            console.error('[StateManager] 加载状态失败:', error);
        }
    }

    /**
     * 保存状态到存储
     */
    async saveStatesToStorage() {
        try {
            const states = this.getAllWorkflowStates();
            
            // 优先保存到 chrome.storage.local
            if (typeof chrome !== 'undefined' && chrome.storage) {
                chrome.storage.local.set({ [this.storageKey]: states });
            }
            
            // 同时保存到 localStorage 作为备份 (仅在非Service Worker环境中)
            if (typeof localStorage !== 'undefined') {
                localStorage.setItem(this.storageKey, JSON.stringify(states));
            }
        } catch (error) {
            console.error('[StateManager] 保存状态失败:', error);
        }
    }

    /**
     * 获取状态显示文本
     */
    static getStatusText(status) {
        switch (status) {
            case WorkflowStatus.IDLE: return '待运行';
            case WorkflowStatus.RUNNING: return '运行中';
            case WorkflowStatus.PAUSED: return '已暂停';
            case WorkflowStatus.COMPLETED: return '已完成';
            case WorkflowStatus.ERROR: return '执行错误';
            case WorkflowStatus.STOPPED: return '已停止';
            default: return status;
        }
    }

    /**
     * 检查状态是否为活动状态（正在执行或暂停）
     */
    static isActiveStatus(status) {
        return [WorkflowStatus.RUNNING, WorkflowStatus.PAUSED].includes(status);
    }

    /**
     * 检查状态是否为终止状态（完成、错误或停止）
     */
    static isTerminalStatus(status) {
        return [WorkflowStatus.COMPLETED, WorkflowStatus.ERROR, WorkflowStatus.STOPPED].includes(status);
    }
}

// 创建全局单例实例
export const workflowStateManager = new WorkflowStateManager();

// 默认导出
export default workflowStateManager;