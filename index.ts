/**
 * Ajax 拦截器库 - 入口文件
 */

export { AjaxInterceptor } from './core/ajaxInterceptor';
export { XhrInterceptor } from './interceptors/xhrInterceptor';
export { FetchInterceptor } from './interceptors/fetchInterceptor';
export { InterceptorManager } from './core/interceptorManager';
export { InterceptorHandle } from './core/interceptorManager';
export { parseUrlParams, parseRequestBody, parseResponseData, formatHeaders } from './utils';
export type { 
  AjaxRequest, 
  AjaxResponse, 
  InterceptorFunction, 
  RequestInterceptorFunction, 
  ResponseInterceptorFunction, 
  RequestInterceptorCallback,
  ResponseInterceptorCallback,
  ErrorInterceptorCallback,
  Interceptor,
  RuleInterceptor,
  DelayInterceptor,
  NotificationInterceptor,
  AjaxInterceptorConfig
} from './types';