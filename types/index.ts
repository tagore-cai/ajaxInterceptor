/**
 * Ajax 拦截器类型定义 - 支持泛型
 */

export interface AjaxRequest<T = any> {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: T;
  params?: Record<string, any>;
  originalRequest: XMLHttpRequest | Request | string | URL;
  serveWithoutRequest?: boolean;
  response?: {
    data?: T;
    status?: number;
    statusText?: string;
    headers?: Record<string, string>;
  };
}

export interface AjaxResponse<T = any> {
  url: string;
  status: number;
  statusText: string;
  headers: Record<string, string>;
  data: T;
  originalResponse: XMLHttpRequest | Response;
}

export interface InterceptorFunction<T = any> {
  (
    request?: AjaxRequest<T>,
    response?: AjaxResponse<T>,
  ):
    | Promise<AjaxRequest<T> | AjaxResponse<T> | void>
    | AjaxRequest<T>
    | AjaxResponse<T>
    | void;
}

export interface RequestInterceptorFunction<T = any> {
  (request: AjaxRequest<T>): Promise<AjaxRequest<T> | void> | AjaxRequest<T> | void;
}

export interface ResponseInterceptorFunction<T = any> {
  (response: AjaxResponse<T>): Promise<AjaxResponse<T> | void> | AjaxResponse<T> | void;
}

export interface BaseInterceptor {
  id?: string;
  priority?: number;
}

export interface RuleInterceptor<T = any> extends BaseInterceptor {
  condition: (request: AjaxRequest<T>) => boolean;
  requestAction?: (request: AjaxRequest<T>) => any;
  responseAction?: (response: AjaxResponse<T>) => any;
}

export interface DelayInterceptor<T = any> extends BaseInterceptor {
  condition: (request: AjaxRequest<T>) => boolean;
  delay: number;
}

export interface NotificationInterceptor<T = any> extends BaseInterceptor {
  onBeforeRequest?: (request: AjaxRequest<T>) => void | Promise<void>;
  onResponseProcessed?: (response: AjaxResponse<T>) => void | Promise<void>;
  onError?: (error: any) => void;
}

export interface ServeWithoutRequestInterceptor<T = any> extends BaseInterceptor {
  condition: (request: AjaxRequest<T>) => boolean;
  response: (response: AjaxResponse<T>) => AjaxResponse<T>;
  serveWithoutRequest: true;
}

export type Interceptor<T = any> = BaseInterceptor & {
  // 基本拦截器功能
  request?: RequestInterceptorFunction<T>;
  response?: ResponseInterceptorFunction<T>;
  error?: (error: any) => any;

  // 条件功能
  condition?: (request: AjaxRequest<T>) => boolean;

  // 延迟功能
  delay?: number;

  // 通知功能
  onBeforeRequest?: (request: AjaxRequest<T>) => void | Promise<void>;
  onResponseProcessed?: (response: AjaxResponse<T>) => void | Promise<void>;

  // Serve without request 标记
  serveWithoutRequest?: boolean;
} & Partial<RuleInterceptor<T>> &
  Partial<DelayInterceptor<T>> &
  Partial<NotificationInterceptor<T>> &
  Partial<ServeWithoutRequestInterceptor<T>>;

export interface AjaxInterceptorConfig<T = any> {
  enableXHR?: boolean;
  enableFetch?: boolean;
  globalInterceptors?: Interceptor<T>[];
}

// 拦截器回调类型
export type RequestInterceptorCallback<T = any> = (
  request: AjaxRequest<T>,
) => Promise<AjaxRequest<T> | void> | AjaxRequest<T> | void;

export type ResponseInterceptorCallback<T = any> = (
  response: AjaxResponse<T>,
) => Promise<AjaxResponse<T> | void> | AjaxResponse<T> | void;

export type ErrorInterceptorCallback = (error: any) => any;
