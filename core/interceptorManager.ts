/**
 * 拦截器管理器
 */

import { AjaxRequest, AjaxResponse, Interceptor } from '../types';

// 拦截器句柄，用于移除拦截器
export interface InterceptorHandle {
  id: string;
  remove: () => boolean;
}

export class InterceptorManager {
  private interceptors: Interceptor[] = [];

  /**
   * 添加拦截器
   * 支持普通拦截器、条件拦截器、延迟拦截器、通知拦截器等
   */
  addInterceptor(interceptor: Interceptor): InterceptorHandle {
    const id = interceptor.id || `interceptor_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const fullInterceptor: Interceptor = { 
      ...interceptor, 
      id,
      priority: interceptor.priority || 0
    };
    
    this.interceptors.push(fullInterceptor);
    this.sortInterceptors();
    
    return {
      id,
      remove: () => this.removeInterceptor(id)
    };
  }

  /**
   * 移除拦截器
   */
  removeInterceptor(id: string): boolean {
    const initialLength = this.interceptors.length;
    this.interceptors = this.interceptors.filter(interceptor => interceptor.id !== id);
    return initialLength > this.interceptors.length;
  }

  /**
   * 按优先级排序拦截器
   */
  private sortInterceptors(): void {
    this.interceptors.sort((a, b) => (a.priority || 0) - (b.priority || 0));
  }

  /**
   * 获取所有拦截器
   */
  getInterceptors(): readonly Interceptor[] {
    return [...this.interceptors];
  }

  /**
   * 检查是否应该跳过实际请求
   * 如果有拦截器标记了 serveWithoutRequest 且条件匹配，则跳过实际请求
   */
  shouldSkipRequest(request: AjaxRequest): boolean {
    for (const interceptor of this.interceptors) {
      if (interceptor.serveWithoutRequest && 
          interceptor.condition && 
          interceptor.condition(request)) {
        return true;
      }
    }
    return false;
  }

  /**
   * 获取应该返回的模拟响应
   * 用于 serveWithoutRequest 场景
   */
  getMockResponse(request: AjaxRequest) {
    for (const interceptor of this.interceptors) {
      if (interceptor.serveWithoutRequest && 
          interceptor.condition && 
          interceptor.condition(request) && 
          interceptor.response) {
        try {
          // 调用响应函数生成模拟响应
          const mockResponse = interceptor.response({} as any);
          return mockResponse;
        } catch (error) {
          console.error(`生成模拟响应时出错:`, error);
          // 返回默认响应
          return {
            url: request.url,
            status: 200,
            statusText: 'OK',
            headers: { 'Content-Type': 'application/json' },
            data: {},
            originalResponse: null as any
          };
        }
      }
    }
    return null;
  }

  /**
   * 执行请求拦截器链
   * 返回处理后的请求或 undefined（表示无修改）
   */
  async runRequestInterceptors(request: AjaxRequest): Promise<AjaxRequest | undefined> {
    let processedRequest = { ...request };
    let modified = false;

    for (const interceptor of this.interceptors) {
      // 检查条件（如果有的话）
      if (interceptor.condition && !interceptor.condition(processedRequest)) {
        continue;
      }

      // 跳过 serveWithoutRequest 拦截器的请求处理部分，因为它们在其他地方处理
      if (interceptor.serveWithoutRequest) {
        continue;
      }

      // 执行延迟（如果有的话）
      if (interceptor.delay !== undefined) {
        await new Promise(resolve => setTimeout(resolve, interceptor.delay));
      }

      // 执行请求处理（如果有的话）
      if (interceptor.request) {
        try {
          const result = await Promise.resolve(interceptor.request(processedRequest));
          if (result) {
            processedRequest = { ...processedRequest, ...result };
            modified = true;
          }
        } catch (error) {
          console.error(`执行请求拦截器 ${interceptor.id} 时出错:`, error);
          
          // 尝试错误处理器
          if (interceptor.error) {
            try {
              interceptor.error(error);
            } catch (err) {
              console.error(`执行错误拦截器 ${interceptor.id} 时出错:`, err);
            }
          }
        }
      }

      // 执行请求通知（如果有的话）
      if (interceptor.onBeforeRequest) {
        try {
          await Promise.resolve(interceptor.onBeforeRequest(processedRequest));
        } catch (error) {
          console.error(`执行请求通知 ${interceptor.id} 时出错:`, error);
        }
      }
    }

    return modified ? processedRequest : undefined;
  }

  /**
   * 执行响应拦截器链
   */
  async runResponseInterceptors(response: AjaxResponse): Promise<AjaxResponse | undefined> {
    let processedResponse = { ...response };
    let modified = false;

    // 响应拦截器按相反顺序执行（后进先出）
    for (let i = this.interceptors.length - 1; i >= 0; i--) {
      const interceptor = this.interceptors[i];
      
      // 跳过 serveWithoutRequest 拦截器的响应处理部分，因为它们在其他地方处理
      if (interceptor.serveWithoutRequest) {
        continue;
      }
      
      // 为响应拦截器创建一个简化的请求对象用于条件检查
      const mockRequest: AjaxRequest = {
        url: response.url,
        method: 'GET', // 无法确定原始方法
        headers: {},
        originalRequest: response.originalResponse as any
      };
      
      // 检查条件（如果有的话）
      if (interceptor.condition && !interceptor.condition(mockRequest)) {
        continue;
      }

      // 执行响应处理（如果有的话）
      if (interceptor.response) {
        try {
          const result = await Promise.resolve(interceptor.response(processedResponse));
          if (result) {
            processedResponse = { ...processedResponse, ...result };
            modified = true;
          }
        } catch (error) {
          console.error(`执行响应拦截器 ${interceptor.id} 时出错:`, error);
          
          // 尝试错误处理器
          if (interceptor.error) {
            try {
              interceptor.error(error);
            } catch (err) {
              console.error(`执行错误拦截器 ${interceptor.id} 时出错:`, err);
            }
          }
        }
      }

      // 执行响应通知（如果有的话）
      if (interceptor.onResponseProcessed) {
        try {
          await Promise.resolve(interceptor.onResponseProcessed(processedResponse));
        } catch (error) {
          console.error(`执行响应通知 ${interceptor.id} 时出错:`, error);
        }
      }
    }

    return modified ? processedResponse : undefined;
  }

  /**
   * 执行错误拦截器链
   */
  runErrorInterceptors(error: any): any {
    let processedError = error;
    let handled = false;

    // 错误拦截器按相反顺序执行（后进先出）
    for (let i = this.interceptors.length - 1; i >= 0; i--) {
      const interceptor = this.interceptors[i];
      
      // 跳过 serveWithoutRequest 拦截器的错误处理，因为它们在其他地方处理
      if (interceptor.serveWithoutRequest) {
        continue;
      }
      
      if (interceptor.error) {
        try {
          const result = interceptor.error(processedError);
          handled = true;
          if (result !== undefined) {
            processedError = result;
          }
        } catch (err) {
          console.error(`执行错误拦截器 ${interceptor.id} 时出错:`, err);
        }
      }
    }

    if (!handled) {
      console.error('未处理的错误:', processedError);
    }
    
    return processedError;
  }
}