/**
 * Ajax 拦截器主类
 */

import {
  RequestInterceptorCallback,
  ResponseInterceptorCallback,
  ErrorInterceptorCallback,
} from "../types";

import { FetchInterceptor } from "../interceptors/fetchInterceptor";
import { XhrInterceptor } from "../interceptors/xhrInterceptor";
import { InterceptorManager, InterceptorHandle } from "./interceptorManager";
import {
  AjaxInterceptorConfig,
  Interceptor,
  AjaxRequest,
  AjaxResponse,
} from "../types";

export class AjaxInterceptor {
  private xhrInterceptor: XhrInterceptor;
  private fetchInterceptor: FetchInterceptor;
  private config: AjaxInterceptorConfig;
  private started: boolean = false;

  // 统一的拦截器管理器
  private interceptorManager: InterceptorManager;

  constructor(config: AjaxInterceptorConfig = {}) {
    this.config = {
      enableXHR: true,
      enableFetch: true,
      ...config,
    };

    this.xhrInterceptor = new XhrInterceptor();
    this.fetchInterceptor = new FetchInterceptor();

    // 使用统一的拦截器管理器
    this.interceptorManager = new InterceptorManager();

    // 注册全局拦截器
    if (config.globalInterceptors) {
      config.globalInterceptors.forEach((interceptor) => {
        this.addInterceptor(interceptor);
      });
    }
  }

  /**
   * 添加拦截器
   * 支持普通拦截器、条件拦截器、延迟拦截器、通知拦截器等
   */
  addInterceptor(interceptor: Omit<Interceptor, "id">): InterceptorHandle {
    return this.interceptorManager.addInterceptor(interceptor);
  }

  /**
   * 移除拦截器
   */
  removeInterceptor(id: string): boolean {
    return this.interceptorManager.removeInterceptor(id);
  }

  /**
   * 更新拦截器回调到核心拦截器
   */
  private updateInterceptorCallbacks(): void {
    // 创建请求拦截器回调
    const requestInterceptor: RequestInterceptorCallback = async (
      request: AjaxRequest,
    ) => {
      return this.interceptorManager.runRequestInterceptors(request);
    };

    // 创建响应拦截器回调
    const responseInterceptor: ResponseInterceptorCallback = async (
      response: AjaxResponse,
    ) => {
      return this.interceptorManager.runResponseInterceptors(response);
    };

    // 创建错误拦截器回调
    const errorInterceptor: ErrorInterceptorCallback = (error: any) => {
      return this.interceptorManager.runErrorInterceptors(error);
    };

    // 设置回调到核心拦截器
    this.xhrInterceptor.setRequestInterceptor(requestInterceptor);
    this.xhrInterceptor.setResponseInterceptor(responseInterceptor);
    this.xhrInterceptor.setErrorInterceptor(errorInterceptor);

    this.fetchInterceptor.setRequestInterceptor(requestInterceptor);
    this.fetchInterceptor.setResponseInterceptor(responseInterceptor);
    this.fetchInterceptor.setErrorInterceptor(errorInterceptor);
  }

  /**
   * 获取拦截器管理器
   */
  getInterceptorManager(): InterceptorManager {
    return this.interceptorManager;
  }

  /**
   * 开始拦截
   */
  start(): void {
    if (this.started) {
      console.warn("AjaxInterceptor is already started");
      return;
    }

    // 设置拦截器回调到核心拦截器
    this.updateInterceptorCallbacks();

    // 启动核心拦截器
    if (this.config.enableXHR) {
      this.xhrInterceptor.start();
    }

    if (this.config.enableFetch) {
      this.fetchInterceptor.start();
    }

    this.started = true;
    console.log("AjaxInterceptor started");
  }

  /**
   * 停止拦截
   */
  stop(): void {
    if (this.config.enableXHR) {
      this.xhrInterceptor.stop();
    }

    if (this.config.enableFetch) {
      this.fetchInterceptor.stop();
    }

    this.started = false;
    console.log("AjaxInterceptor stopped");
  }

  /**
   * 检查是否正在拦截
   */
  isStarted(): boolean {
    return this.started;
  }

  /**
   * 获取当前所有拦截器
   */
  getInterceptors(): readonly Interceptor[] {
    return this.interceptorManager.getInterceptors();
  }

  /**
   * 创建一个预配置的拦截器实例
   */
  static create(config?: AjaxInterceptorConfig): AjaxInterceptor {
    return new AjaxInterceptor(config);
  }
}
