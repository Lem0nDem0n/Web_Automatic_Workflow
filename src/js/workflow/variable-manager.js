/**
 * 变量管理器
 * 负责处理工作流变量的增删改查
 */
export class VariableManager {
    /**
     * 构造函数
     * @param {Function} notifyCallback 通知回调函数
     */
    constructor(notifyCallback) {
        this.notifyCallback = notifyCallback;
    }
    
    /**
     * 添加变量
     * @param {Object} variables 当前变量对象
     * @returns {Object} 更新后的变量对象
     */
    addVariable(variables) {
        // 生成唯一变量名
        let i = 1;
        while (variables && variables[`var${i}`]) i++;
        const newName = `var${i}`;
        
        // 更新变量
        return { ...variables, [newName]: '' };
    }
    
    /**
     * 删除变量
     * @param {Object} variables 当前变量对象
     * @param {string} name 变量名
     * @returns {Object} 更新后的变量对象
     */
    removeVariable(variables, name) {
        const updatedVariables = { ...variables };
        delete updatedVariables[name];
        return updatedVariables;
    }
    
    /**
     * 更新变量值
     * @param {Object} variables 当前变量对象
     * @param {string} name 变量名
     * @param {string} value 变量值
     * @returns {Object} 更新后的变量对象
     */
    updateVariableValue(variables, name, value) {
        return { ...variables, [name]: value };
    }
    
    /**
     * 准备重命名变量
     * @param {Event} event 事件对象
     * @param {string} oldName 旧变量名
     * @param {Object} variables 当前变量对象
     * @param {Array} nodes 节点数组
     * @returns {Object} 结果对象
     */
    prepareRename(event, oldName, variables, nodes) {
        const newName = event.target.value.trim();
        
        // 检查是否为空
        if (!newName) {
            return { error: '变量名不能为空' };
        }
        
        // 检查是否相同
        if (newName === oldName) {
            return { directRename: false };
        }
        
        // 检查是否已存在（不区分大小写）
        const newLower = newName.toLowerCase();
        const conflictKey = Object.keys(variables).find(k => 
            k.toLowerCase() === newLower && k !== oldName
        );
        
        if (conflictKey) {
            return { error: '已经存在同名变量（不区分大小写），请使用其他名字。' };
        }
        
        // 查找可能受影响的位置
        const occurrences = this.findRenameOccurrences(nodes, oldName);
        
        // 如果没有匹配项，直接执行替换
        if (!occurrences || occurrences.length === 0) {
            return { 
                directRename: true,
                renameData: {
                    oldName,
                    newName,
                    occurrences: []
                }
            };
        }
        
        return {
            directRename: false,
            renameData: {
                oldName,
                newName,
                occurrences
            }
        };
    }
    
    /**
     * 查找替换预览
     * @param {Array} nodes 节点数组
     * @param {string} oldName 旧变量名
     * @returns {Array} 匹配项数组
     */
    findRenameOccurrences(nodes, oldName) {
        const occurrences = [];
        if (!Array.isArray(nodes)) return occurrences;
        
        const tmplRegex = new RegExp(`{{\\s*${this.escapeRegExp(oldName)}\\s*}}`, 'gi');
        const dollarRegex = new RegExp(`\\$\\{\\s*${this.escapeRegExp(oldName)}\\s*\\}`, 'gi');
        
        const walk = (list) => {
            list.forEach(node => {
                Object.keys(node).forEach(key => {
                    const val = node[key];
                    if (typeof val === 'string') {
                        if (tmplRegex.test(val) || dollarRegex.test(val) || 
                            (['variableName','resultVariable','name'].includes(key) && 
                             val.toLowerCase() === oldName.toLowerCase())) {
                            occurrences.push({ nodeId: node.id, field: key, before: val });
                        }
                    } else if (Array.isArray(val)) {
                        walk(val);
                    } else if (val && typeof val === 'object') {
                        Object.keys(val).forEach(k2 => {
                            if (typeof val[k2] === 'string' && 
                                (tmplRegex.test(val[k2]) || dollarRegex.test(val[k2]))) {
                                occurrences.push({ 
                                    nodeId: node.id, 
                                    field: `${key}.${k2}`, 
                                    before: val[k2] 
                                });
                            }
                        });
                    }
                });
                
                if (node.if_branch) walk(node.if_branch);
                if (node.else_branch) walk(node.else_branch);
                if (node.loop_body) walk(node.loop_body);
            });
        };
        
        walk(nodes || []);
        return occurrences;
    }
    
    /**
     * 正则转义
     * @param {string} string 要转义的字符串
     * @returns {string} 转义后的字符串
     */
    escapeRegExp(string) {
        return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
    
    /**
     * 取消重命名
     * @param {string} oldName 旧变量名
     */
    cancelRename(oldName) {
        // 重置输入框值为原始值
        const row = document.querySelector(`.variable-row[data-original-name="${oldName}"]`);
        if (row) {
            const input = row.querySelector('.var-name');
            if (input) {
                input.value = oldName;
            }
        }
    }
    
    /**
     * 执行重命名
     * @param {Object} renameData 重命名数据
     * @param {Array} selectedIndices 选中的索引数组
     * @param {Object} variables 当前变量对象
     * @param {Array} nodes 节点数组
     * @returns {Object} 结果对象
     */
    performRename(renameData, selectedIndices, variables, nodes) {
        const { oldName, newName } = renameData;
        
        // 记录撤销信息
        const variablesBefore = JSON.parse(JSON.stringify(variables || {}));
        const changes = [];
        
        // 更新变量表
        const value = variables[oldName];
        const updatedVariables = { ...variables };
        delete updatedVariables[oldName];
        updatedVariables[newName] = value;
        
        // 更新DOM中的data-original-name属性
        const row = document.querySelector(`.variable-row[data-original-name="${oldName}"]`);
        if (row) {
            row.dataset.originalName = newName;
        }
        
        // 对选中的项执行替换并记录变更
        const occ = renameData.occurrences || [];
        const toReplace = selectedIndices || occ.map((_, i) => i);
        
        occ.forEach((it, idx) => {
            if (!toReplace.includes(idx)) return;
            
            // 查找节点并替换具体字段
            const findAndReplace = (nodes) => {
                if (!Array.isArray(nodes)) return false;
                for (const n of nodes) {
                    if (n.id === it.nodeId) {
                        const field = it.field;
                        let before = it.before;
                        let afterVal = before;
                        
                        if (field.includes('.')) {
                            const [k, sub] = field.split('.');
                            if (n[k] && typeof n[k] === 'object' && typeof n[k][sub] === 'string') {
                                afterVal = n[k][sub];
                                afterVal = afterVal.replace(
                                    new RegExp(`{{\\s*${this.escapeRegExp(oldName)}\\s*}}`, 'gi'), 
                                    `{{${newName}}}`
                                );
                                afterVal = afterVal.replace(
                                    new RegExp(`\\$\\{\\s*${this.escapeRegExp(oldName)}\\s*\\}`, 'gi'), 
                                    '${' + newName + '}'
                                );
                                const beforeVal = n[k][sub];
                                n[k][sub] = afterVal;
                                changes.push({ 
                                    nodeId: n.id, 
                                    field, 
                                    before: beforeVal, 
                                    after: afterVal 
                                });
                            }
                        } else {
                            if (typeof n[field] === 'string') {
                                const beforeVal = n[field];
                                let newVal = beforeVal.replace(
                                    new RegExp(`{{\\s*${this.escapeRegExp(oldName)}\\s*}}`, 'gi'), 
                                    `{{${newName}}}`
                                );
                                newVal = newVal.replace(
                                    new RegExp(`\\$\\{\\s*${this.escapeRegExp(oldName)}\\s*\\}`, 'gi'), 
                                    '${' + newName + '}'
                                );
                                
                                // 专用字段精确替换（不区分大小写）
                                if (['variableName','resultVariable','name'].includes(field) && 
                                    beforeVal.toLowerCase() === oldName.toLowerCase()) {
                                    newVal = newName;
                                }
                                
                                n[field] = newVal;
                                changes.push({ 
                                    nodeId: n.id, 
                                    field, 
                                    before: beforeVal, 
                                    after: newVal 
                                });
                            }
                        }
                        return true;
                    }
                    
                    if (findAndReplace(n.if_branch)) return true;
                    if (findAndReplace(n.else_branch)) return true;
                    if (findAndReplace(n.loop_body)) return true;
                }
                return false;
            };
            
            findAndReplace(nodes || []);
        });
        
        // 获取当前替换历史
        let replaceHistory = [];
        try {
            const data = localStorage.getItem('replaceHistory');
            if (data) {
                replaceHistory = JSON.parse(data);
            }
        } catch (err) {
            console.error('加载替换历史失败', err);
            replaceHistory = [];
        }
        
        // 推入历史堆栈以支持多级撤销
        replaceHistory.push({ 
            variablesBefore, 
            changes, 
            timestamp: Date.now() 
        });
        
        return {
            variables: updatedVariables,
            replaceHistory,
            changes
        };
    }
    
    /**
     * 高亮被替换的节点
     * @param {Array} changes 变更数组
     */
    highlightReplacedNodes(changes) {
        // 先移除旧的高亮
        document.querySelectorAll('.node-item.highlight-replaced').forEach(el => {
            el.classList.remove('highlight-replaced');
        });
        
        // 添加新的高亮
        changes.forEach(ch => {
            const li = document.querySelector(`.node-item[data-id="${ch.nodeId}"]`);
            if (li) {
                li.classList.add('highlight-replaced');
            }
        });
    }
    
    /**
     * 撤销重命名
     * @param {Array} replaceHistory 替换历史数组
     * @param {Object} variables 当前变量对象
     * @param {Array} nodes 节点数组
     * @returns {Object} 结果对象
     */
    undoRename(replaceHistory, variables, nodes) {
        if (replaceHistory.length === 0) {
            return { error: '没有可撤销的替换。' };
        }
        
        const record = replaceHistory.pop();
        
        // 恢复变量表
        const updatedVariables = record.variablesBefore || {};
        
        // 恢复节点字段
        record.changes.forEach(ch => {
            const findAndSet = (nodes) => {
                if (!Array.isArray(nodes)) return false;
                for (const n of nodes) {
                    if (n.id === ch.nodeId) {
                        if (ch.field.includes('.')) {
                            const [k, sub] = ch.field.split('.');
                            if (n[k] && typeof n[k] === 'object') {
                                n[k][sub] = ch.before;
                            }
                        } else {
                            n[ch.field] = ch.before;
                        }
                        return true;
                    }
                    
                    if (findAndSet(n.if_branch)) return true;
                    if (findAndSet(n.else_branch)) return true;
                    if (findAndSet(n.loop_body)) return true;
                }
                return false;
            };
            
            findAndSet(nodes || []);
        });
        
        // 清除高亮
        document.querySelectorAll('.node-item.highlight-replaced').forEach(el => {
            el.classList.remove('highlight-replaced');
        });
        
        return {
            variables: updatedVariables,
            replaceHistory
        };
    }
}