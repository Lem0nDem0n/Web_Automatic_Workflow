/**
 * 悬浮按钮管理器
 * 负责自动悬浮按钮的启用、禁用和配置管理功能
 */
export class FloatingButtonManager {
    constructor(workflowDataManager, logManager) {
        this.workflowDataManager = workflowDataManager;
        this.logManager = logManager;
    }

    /**
     * 处理自动悬浮按钮开关切换
     * @param {boolean} enabled - 是否启用
     */
    async handleAutoFloatingToggle(enabled) {
        if (!this.workflowDataManager) {
            console.error('工作流数据管理器未初始化');
            return;
        }

        const workflow = this.workflowDataManager.getWorkflow();
        if (!workflow) {
            console.error('工作流数据未加载');
            return;
        }

        try {
            // 更新工作流配置
            workflow.autoFloatingEnabled = enabled;
            
            // 保存工作流数据
            await this.workflowDataManager.saveWorkflow();
            
            // 记录日志
            if (this.logManager) {
                this.logManager.addLog('info', `自动悬浮按钮已${enabled ? '启用' : '禁用'}`);
            }
            
            // 根据状态启用或禁用悬浮按钮
            if (enabled) {
                await this.enableAutoFloatingButton();
            } else {
                await this.disableAutoFloatingButton();
            }
            
        } catch (error) {
            console.error('处理自动悬浮按钮开关失败:', error);
            if (this.logManager) {
                this.logManager.addLog('error', `自动悬浮按钮配置失败: ${error.message}`);
            }
        }
    }

    /**
     * 启用自动悬浮按钮
     */
    async enableAutoFloatingButton() {
        if (!this.workflowDataManager) {
            console.error('工作流数据管理器未初始化');
            return;
        }

        const workflow = this.workflowDataManager.getWorkflow();
        if (!workflow) {
            console.error('工作流数据未加载');
            return;
        }

        try {
            // 通过chrome.runtime.sendMessage与background script通信
            const response = await chrome.runtime.sendMessage({
                action: 'ENABLE_AUTO_FLOATING_BUTTON',
                data: {
                    workflowId: workflow.id,
                    workflowName: workflow.name,
                    urlPattern: workflow.description || '*'
                }
            });
            
            if (response && response.status === 'success') {
                if (this.logManager) {
                    this.logManager.addLog('success', '自动悬浮按钮启用成功');
                }
            } else {
                throw new Error(response ? response.message : '启用失败');
            }
            
        } catch (error) {
            console.error('启用自动悬浮按钮失败:', error);
            if (this.logManager) {
                this.logManager.addLog('error', `启用自动悬浮按钮失败: ${error.message}`);
            }
        }
    }

    /**
     * 禁用自动悬浮按钮
     */
    async disableAutoFloatingButton() {
        if (!this.workflowDataManager) {
            console.error('工作流数据管理器未初始化');
            return;
        }

        const workflow = this.workflowDataManager.getWorkflow();
        if (!workflow) {
            console.error('工作流数据未加载');
            return;
        }

        try {
            // 通过chrome.runtime.sendMessage与background script通信
            const response = await chrome.runtime.sendMessage({
                action: 'DISABLE_AUTO_FLOATING_BUTTON',
                data: {
                    workflowId: workflow.id
                }
            });
            
            if (response && response.status === 'success') {
                if (this.logManager) {
                    this.logManager.addLog('success', '自动悬浮按钮禁用成功');
                }
            } else {
                throw new Error(response ? response.message : '禁用失败');
            }
            
        } catch (error) {
            console.error('禁用自动悬浮按钮失败:', error);
            if (this.logManager) {
                this.logManager.addLog('error', `禁用自动悬浮按钮失败: ${error.message}`);
            }
        }
    }

    /**
     * 获取悬浮按钮配置
     * @returns {Object} 悬浮按钮配置
     */
    getFloatingButtonConfig() {
        if (!this.workflowDataManager) {
            console.error('工作流数据管理器未初始化');
            return null;
        }

        const workflow = this.workflowDataManager.getWorkflow();
        if (!workflow) {
            console.error('工作流数据未加载');
            return null;
        }

        return {
            enabled: workflow.autoFloatingEnabled || false,
            workflowId: workflow.id,
            workflowName: workflow.name,
            urlPattern: workflow.description || '*'
        };
    }

    /**
     * 更新悬浮按钮配置
     * @param {Object} config - 配置对象
     */
    async updateFloatingButtonConfig(config) {
        if (!this.workflowDataManager) {
            console.error('工作流数据管理器未初始化');
            return;
        }

        const workflow = this.workflowDataManager.getWorkflow();
        if (!workflow) {
            console.error('工作流数据未加载');
            return;
        }

        try {
            // 更新配置
            if (config.hasOwnProperty('enabled')) {
                workflow.autoFloatingEnabled = config.enabled;
            }
            if (config.hasOwnProperty('urlPattern')) {
                workflow.description = config.urlPattern;
            }
            
            // 保存工作流数据
            await this.workflowDataManager.saveWorkflow();
            
            // 如果启用状态发生变化，更新悬浮按钮
            if (config.hasOwnProperty('enabled')) {
                if (config.enabled) {
                    await this.enableAutoFloatingButton();
                } else {
                    await this.disableAutoFloatingButton();
                }
            }
            
            if (this.logManager) {
                this.logManager.addLog('info', '悬浮按钮配置已更新');
            }
            
        } catch (error) {
            console.error('更新悬浮按钮配置失败:', error);
            if (this.logManager) {
                this.logManager.addLog('error', `更新悬浮按钮配置失败: ${error.message}`);
            }
        }
    }

    /**
     * 检查悬浮按钮状态
     * @returns {Promise<Object>} 悬浮按钮状态
     */
    async checkFloatingButtonStatus() {
        if (!this.workflowDataManager) {
            console.error('工作流数据管理器未初始化');
            return null;
        }

        const workflow = this.workflowDataManager.getWorkflow();
        if (!workflow) {
            console.error('工作流数据未加载');
            return null;
        }

        try {
            const response = await chrome.runtime.sendMessage({
                action: 'CHECK_FLOATING_BUTTON_STATUS',
                data: {
                    workflowId: workflow.id
                }
            });
            
            if (response && response.status === 'success') {
                return response.data;
            } else {
                throw new Error(response ? response.message : '检查状态失败');
            }
            
        } catch (error) {
            console.error('检查悬浮按钮状态失败:', error);
            return null;
        }
    }

    /**
     * 同步悬浮按钮状态
     * 确保UI状态与实际状态一致
     */
    async syncFloatingButtonStatus() {
        if (!this.workflowDataManager) {
            console.error('工作流数据管理器未初始化');
            return;
        }

        const workflow = this.workflowDataManager.getWorkflow();
        if (!workflow) {
            console.error('工作流数据未加载');
            return;
        }

        try {
            // 获取当前状态
            const status = await this.checkFloatingButtonStatus();
            
            if (status) {
                // 更新UI状态
                const autoFloatingToggle = document.getElementById('auto-floating-toggle');
                if (autoFloatingToggle) {
                    autoFloatingToggle.checked = status.enabled;
                }
                
                // 更新工作流配置（如果不一致）
                if (workflow.autoFloatingEnabled !== status.enabled) {
                    workflow.autoFloatingEnabled = status.enabled;
                    await this.workflowDataManager.saveWorkflow();
                }
                
                if (this.logManager) {
                    this.logManager.addLog('info', `悬浮按钮状态已同步: ${status.enabled ? '启用' : '禁用'}`);
                }
            }
            
        } catch (error) {
            console.error('同步悬浮按钮状态失败:', error);
            if (this.logManager) {
                this.logManager.addLog('error', `同步悬浮按钮状态失败: ${error.message}`);
            }
        }
    }

    /**
     * 重置悬浮按钮配置
     */
    async resetFloatingButtonConfig() {
        if (!this.workflowDataManager) {
            console.error('工作流数据管理器未初始化');
            return;
        }

        const workflow = this.workflowDataManager.getWorkflow();
        if (!workflow) {
            console.error('工作流数据未加载');
            return;
        }

        try {
            // 禁用悬浮按钮
            await this.disableAutoFloatingButton();
            
            // 重置配置
            workflow.autoFloatingEnabled = false;
            await this.workflowDataManager.saveWorkflow();
            
            // 更新UI
            const autoFloatingToggle = document.getElementById('auto-floating-toggle');
            if (autoFloatingToggle) {
                autoFloatingToggle.checked = false;
            }
            
            if (this.logManager) {
                this.logManager.addLog('info', '悬浮按钮配置已重置');
            }
            
        } catch (error) {
            console.error('重置悬浮按钮配置失败:', error);
            if (this.logManager) {
                this.logManager.addLog('error', `重置悬浮按钮配置失败: ${error.message}`);
            }
        }
    }

    /**
     * 验证URL模式
     * @param {string} pattern - URL模式
     * @returns {Object} 验证结果
     */
    validateUrlPattern(pattern) {
        const result = {
            valid: true,
            message: ''
        };

        if (!pattern || typeof pattern !== 'string') {
            result.valid = false;
            result.message = 'URL模式必须是非空字符串';
            return result;
        }

        if (pattern.trim() !== pattern) {
            result.valid = false;
            result.message = 'URL模式不能包含前后空格';
            return result;
        }

        if (pattern.length > 200) {
            result.valid = false;
            result.message = 'URL模式长度不能超过200个字符';
            return result;
        }

        // 检查是否包含有效的URL字符
        if (!/^[a-zA-Z0-9\-._~:/?#\[\]@!$&'()*+,;=*]+$/.test(pattern)) {
            result.valid = false;
            result.message = 'URL模式包含无效字符';
            return result;
        }

        return result;
    }

    /**
     * 获取所有启用悬浮按钮的工作流
     * @returns {Promise<Array>} 启用悬浮按钮的工作流列表
     */
    async getEnabledFloatingButtonWorkflows() {
        try {
            const response = await chrome.runtime.sendMessage({
                action: 'GET_ENABLED_FLOATING_BUTTON_WORKFLOWS'
            });
            
            if (response && response.status === 'success') {
                return response.data || [];
            } else {
                throw new Error(response ? response.message : '获取失败');
            }
            
        } catch (error) {
            console.error('获取启用悬浮按钮的工作流失败:', error);
            return [];
        }
    }

    /**
     * 清理资源
     */
    dispose() {
        this.workflowDataManager = null;
        this.logManager = null;
    }
}