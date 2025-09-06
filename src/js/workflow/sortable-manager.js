/**
 * 排序管理器
 * 负责处理节点的拖拽排序功能
 */
export class SortableManager {
    /**
     * 构造函数
     * @param {Function} updateCallback 更新回调函数
     */
    constructor(updateCallback) {
        this.updateCallback = updateCallback;
        this.sortableInstances = [];
    }
    
    /**
     * 初始化排序功能
     */
    initSortable() {
        // 销毁现有的排序实例
        this.destroySortable();
        
        // 检查Sortable库是否可用
        if (typeof Sortable === 'undefined') {
            console.error('Sortable library is not loaded');
            return;
        }
        
        // 查找所有节点列表并初始化
        const allNodeLists = document.querySelectorAll('.node-list');
        console.log('Found node lists:', allNodeLists.length);
        
        allNodeLists.forEach((list, index) => {
            console.log(`Processing list ${index}:`, list.className, list.id);
            
            // 确保列表有正确的类名
            if (!list.classList.contains('sortable-list')) {
                list.classList.add('sortable-list');
            }
            
            // 检查列表是否在分支容器中
            const branch = list.closest('.if-branch, .else-branch, .loop-branch');
            if (branch) {
                console.log('Found nested list in branch:', branch.className);
            }
            
            // 创建Sortable实例
            const sortableInstance = this.createSortableInstance(list);
            if (sortableInstance) {
                this.sortableInstances.push(sortableInstance);
                console.log(`Successfully created sortable instance for list ${index}`);
            } else {
                console.error(`Failed to create sortable instance for list ${index}`);
            }
        });
        
        console.log('Created sortable instances:', this.sortableInstances.length);
        
        // 额外检查：确保所有分支容器都被正确处理
        const branches = document.querySelectorAll('.if-branch, .else-branch, .loop-branch');
        console.log('Found branch containers:', branches.length);
        branches.forEach((branch, index) => {
            const nestedList = branch.querySelector('.node-list');
            if (nestedList) {
                console.log(`Branch ${index} has nested list:`, nestedList.className);
            } else {
                console.warn(`Branch ${index} has no nested list`);
            }
        });
    }
    
    /**
     * 创建Sortable实例
     * @param {HTMLElement} element 要初始化的元素
     * @returns {Sortable|null} Sortable实例或null
     */
    createSortableInstance(element) {
        if (!element) return null;
        
        try {
            console.log('Creating Sortable instance for:', element.className, element.id);
            
            // 检查是否有拖拽手柄
            const handles = element.querySelectorAll('.node-drag-handle');
            console.log('Found drag handles:', handles.length);
            
            // 确保元素有最小高度，便于拖拽
            if (element.children.length === 0) {
                element.style.minHeight = '40px';
                element.style.border = '1px dashed #ccc';
            }
            
            // 检查是否为空的嵌套容器
            const isEmptyNestedContainer = element.children.length === 0 && 
                                         element.closest('.if-branch, .else-branch, .loop-branch');
            
            const config = {
                group: 'shared',
                animation: 150,
                ghostClass: 'sortable-ghost',
                chosenClass: 'sortable-chosen',
                dragClass: 'sortable-drag',
                emptyInsertThreshold: 10,
                forceFallback: false,
                onStart: (evt) => {
                    console.log('Drag started:', evt);
                    document.querySelectorAll('.node-list').forEach(list => {
                        list.style.backgroundColor = 'rgba(74, 108, 247, 0.1)';
                        list.style.border = '2px dashed #4a6cf7';
                        list.style.minHeight = '40px';
                    });
                },
                onEnd: (evt) => {
                    console.log('Drag ended:', evt);
                    console.log('From:', evt.from);
                    console.log('To:', evt.to);
                    console.log('Item:', evt.item);
                    console.log('Old index:', evt.oldIndex);
                    console.log('New index:', evt.newIndex);
                    
                    // 移除高亮样式
                    document.querySelectorAll('.node-list').forEach(list => {
                        list.style.backgroundColor = '';
                        list.style.border = '';
                        list.style.minHeight = '';
                    });
                    
                    // 延迟调用更新回调，确保DOM操作完成
                    setTimeout(() => {
                        this.updateCallback();
                    }, 10);
                },
                onMove: (evt) => {
                    console.log('Drag move:', evt);
                    return true;
                }
            };
            
            // 对于非空容器，使用拖拽手柄
            if (!isEmptyNestedContainer) {
                config.handle = '.node-drag-handle';
            }
            
            const sortableInstance = Sortable.create(element, config);
            
            console.log('Sortable instance created successfully');
            return sortableInstance;
        } catch (error) {
            console.error('Failed to create Sortable instance:', error);
            return null;
        }
    }
    
    /**
     * 销毁排序实例
     */
    destroySortable() {
        this.sortableInstances.forEach(instance => {
            if (instance && typeof instance.destroy === 'function') {
                instance.destroy();
            }
        });
        this.sortableInstances = [];
    }
    
    /**
     * 更新排序实例
     * 当DOM结构发生变化时调用
     */
    updateSortable() {
        console.log('Updating sortable instances...');
        
        // 短暂延迟以确保DOM已更新
        setTimeout(() => {
            this.initSortable();
        }, 50);
    }
}