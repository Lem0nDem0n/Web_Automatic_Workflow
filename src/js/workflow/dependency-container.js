/**
 * 依赖注入容器
 * 统一管理工作流应用的所有依赖关系
 */
import { CommunicationManager } from './communication.js';
import { NodeManager } from './node-manager.js';
import { VariableManager } from './variable-manager.js';
import { SortableManager } from './sortable-manager.js';
import { WorkflowAPIManager } from './api-manager.js';

export class DependencyContainer {
    constructor() {
        this.services = new Map();
        this.singletons = new Map();
        this.factories = new Map();
    }

    /**
     * 注册单例服务
     * @param {string} name 服务名称
     * @param {Function} factory 工厂函数
     * @param {Array} dependencies 依赖列表
     */
    registerSingleton(name, factory, dependencies = []) {
        this.singletons.set(name, {
            factory,
            dependencies,
            instance: null
        });
    }

    /**
     * 注册瞬态服务
     * @param {string} name 服务名称
     * @param {Function} factory 工厂函数
     * @param {Array} dependencies 依赖列表
     */
    registerTransient(name, factory, dependencies = []) {
        this.factories.set(name, {
            factory,
            dependencies
        });
    }

    /**
     * 注册实例
     * @param {string} name 服务名称
     * @param {*} instance 实例对象
     */
    registerInstance(name, instance) {
        this.services.set(name, instance);
    }

    /**
     * 解析服务
     * @param {string} name 服务名称
     * @returns {*} 服务实例
     */
    resolve(name) {
        // 检查是否已注册的实例
        if (this.services.has(name)) {
            return this.services.get(name);
        }

        // 检查单例
        if (this.singletons.has(name)) {
            const singleton = this.singletons.get(name);
            if (!singleton.instance) {
                singleton.instance = this.createInstance(singleton);
            }
            return singleton.instance;
        }

        // 检查瞬态服务
        if (this.factories.has(name)) {
            const factory = this.factories.get(name);
            return this.createInstance(factory);
        }

        throw new Error(`Service '${name}' not found`);
    }

    /**
     * 创建实例
     * @param {Object} serviceConfig 服务配置
     * @returns {*} 创建的实例
     */
    createInstance(serviceConfig) {
        const { factory, dependencies } = serviceConfig;
        const resolvedDependencies = dependencies.map(dep => this.resolve(dep));
        return factory(...resolvedDependencies);
    }

    /**
     * 检查服务是否已注册
     * @param {string} name 服务名称
     * @returns {boolean} 是否已注册
     */
    has(name) {
        return this.services.has(name) || 
               this.singletons.has(name) || 
               this.factories.has(name);
    }

    /**
     * 获取所有已注册的服务名称
     * @returns {Array} 服务名称列表
     */
    getRegisteredServices() {
        const services = [];
        services.push(...this.services.keys());
        services.push(...this.singletons.keys());
        services.push(...this.factories.keys());
        return services;
    }

    /**
     * 清理容器
     */
    dispose() {
        // 清理单例实例
        for (const [name, singleton] of this.singletons) {
            if (singleton.instance && typeof singleton.instance.dispose === 'function') {
                singleton.instance.dispose();
            }
        }
        
        this.services.clear();
        this.singletons.clear();
        this.factories.clear();
    }
}

/**
 * 工作流依赖注入配置
 */
export class WorkflowDIConfig {
    /**
     * 配置依赖注入容器
     * @param {DependencyContainer} container 容器实例
     * @param {Object} options 配置选项
     */
    static configure(container, options = {}) {
        const { workflowId, nodes = [], variables = {}, updateNodesFromDOM } = options;

        // 注册基础数据
        container.registerInstance('workflowId', workflowId);
        container.registerInstance('nodes', nodes);
        container.registerInstance('variables', variables);

        // 注册通信管理器（单例）
        container.registerSingleton('CommunicationManager', (workflowId) => {
            return new CommunicationManager(workflowId);
        }, ['workflowId']);
        
        // 注册通知回调函数
        container.registerSingleton('notifyCallback', (communicationManager) => {
            return (type, data = {}) => {
                communicationManager.notifyParent(type, data);
            };
        }, ['CommunicationManager']);

        // 注册更新回调函数 - 修复：调用实际的updateNodesFromDOM函数
        container.registerInstance('updateCallback', () => {
            console.log('Nodes updated from DOM - calling updateNodesFromDOM');
            if (typeof updateNodesFromDOM === 'function') {
                updateNodesFromDOM();
            } else {
                console.warn('updateNodesFromDOM function not provided');
            }
        });

        // 注册节点管理器（单例）
        container.registerSingleton('nodeManager', (notifyCallback) => {
            return new NodeManager(notifyCallback);
        }, ['notifyCallback']);

        // 注册变量管理器（单例）
        container.registerSingleton('variableManager', (notifyCallback) => {
            return new VariableManager(notifyCallback);
        }, ['notifyCallback']);

        // 注册排序管理器（单例）
        container.registerSingleton('sortableManager', (updateCallback) => {
            return new SortableManager(updateCallback);
        }, ['updateCallback']);

        // 注册API管理器（单例）
        container.registerSingleton('apiManager', (workflowId, nodes, variables, containerRef) => {
            return new WorkflowAPIManager(workflowId, {
                nodes,
                variables,
                container: containerRef, // 传入容器引用
                enableGlobalCompat: true
            });
        }, ['workflowId', 'nodes', 'variables', 'container']);
        
        // 同时需要注册容器自身作为依赖
        container.registerInstance('container', container);
        return container;
    }
}

/**
 * 全局依赖注入容器实例
 */
export const globalContainer = new DependencyContainer();