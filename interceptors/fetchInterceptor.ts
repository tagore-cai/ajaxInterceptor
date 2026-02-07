/**
 * 核心 Fetch 拦截实现 - 完整版，支持原始实现的所有 API 拦截功能
 * 优化使用 Request 对象进行拦截
 */

import { AjaxRequest, AjaxResponse, RequestInterceptorCallback, ResponseInterceptorCallback, ErrorInterceptorCallback } from "../types";
import {
  parseRequestBody,
  parseResponseData,
  formatHeaders,
  parseUrlParams,
  executeInterceptor,
} from "../utils";

interface FetchInterceptorState {
  originalFetch: typeof fetch;
}

export class FetchInterceptor {
  private onRequestInterceptor?: RequestInterceptorCallback;
  private onResponseInterceptor?: ResponseInterceptorCallback;
  private onErrorInterceptor?: ErrorInterceptorCallback;
  private state: FetchInterceptorState | null = null;

  /**
   * 设置请求拦截器回调
   */
  setRequestInterceptor(
    interceptor: RequestInterceptorCallback | undefined,
  ): void {
    this.onRequestInterceptor = interceptor;
  }

  /**
   * 设置响应拦截器回调
   */
  setResponseInterceptor(
    interceptor: ResponseInterceptorCallback | undefined,
  ): void {
    this.onResponseInterceptor = interceptor;
  }

  /**
   * 设置错误拦截器回调
   */
  setErrorInterceptor(interceptor: ErrorInterceptorCallback | undefined): void {
    this.onErrorInterceptor = interceptor;
  }

  /**
   * 开始拦截
   */
  start(): void {
    if (this.state) {
      // 已经在拦截中，不重复启动
      return;
    }

    const self = this;
    const originalFetch = window.fetch;

    // 重写 fetch 方法，优化使用 Request 对象的方式
    window.fetch = async function (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> {
      // 从 input 构建或提取 Request 对象
      let requestObj: Request;

      // 如果 input 已经是 Request 对象，复制它以避免修改原始对象
      if (input instanceof Request) {
        requestObj = input;
      } else {
        // 如果 input 是 URL 或字符串，创建新的 Request 对象
        requestObj = new Request(input, init);
      }

      // 提取请求信息
      const url = requestObj.url;
      const method = requestObj.method;
      const headers = formatHeaders(requestObj.headers);
      const params = parseUrlParams(url);

      // 获取原始 body（注意：Request body 只能读取一次）
      let body: any;
      if (requestObj.body) {
        // 为了保留 body 用于后续的请求，我们需要克隆 Request 对象来获取 body
        const clonedRequest = requestObj.clone();
        try {
          // 尝试从克隆的请求中读取 body
          body = await clonedRequest.text();
          // 如果 Content-Type 是 JSON，解析为对象
          if (headers["Content-Type"] || headers["content-type"]) {
            body = parseRequestBody(
              body,
              headers["Content-Type"] || headers["content-type"],
            );
          }
        } catch (e) {
          // 如果无法读取 body，使用原始值
          body = requestObj.body;
        }
      }

      // 创建请求对象
      const request: AjaxRequest = {
        url,
        method: method.toUpperCase(),
        headers,
        params,
        body: body,
        originalRequest: requestObj,
      };

      // 执行请求拦截器回调
      const processedRequest = await executeInterceptor(
        self.onRequestInterceptor,
        request,
      );

      // 检查请求拦截器是否返回了 serveWithoutRequest 标记
      const shouldServeWithoutRequest =
        processedRequest.serveWithoutRequest === true;

      if (shouldServeWithoutRequest) {
        // 从请求拦截器返回的响应中获取数据
        const customResponse = processedRequest.response || {
          data: "OK",
          status: 200,
          statusText: "OK",
        };

        // 创建并返回自定义响应
        const response = new Response(
          typeof customResponse.data === "string"
            ? customResponse.data
            : JSON.stringify(customResponse.data || {}),
          {
            status: customResponse.status || 200,
            statusText: customResponse.statusText || "OK",
            headers: customResponse.headers || {},
          },
        );

        // 执行响应拦截器回调
        const ajaxResponse: AjaxResponse = {
          url: url,
          status: response.status,
          statusText: response.statusText,
          headers: formatHeaders(response.headers),
          data: customResponse.data,
          originalResponse: response,
        };

        await executeInterceptor(self.onResponseInterceptor, ajaxResponse);

        return response;
      } else {
        // 如果请求被修改，使用修改后的值构建新的 Request 对象
        if (processedRequest !== request) {
          // 构建新的 init 对象
          const newInit: RequestInit = {
            method: processedRequest.method || method,
            headers: processedRequest.headers || headers,
          };

          // 处理 body
          if (processedRequest.body !== undefined) {
            newInit.body =
              typeof processedRequest.body === "string"
                ? processedRequest.body
                : JSON.stringify(processedRequest.body);
          } else if (requestObj.body) {
            // 如果没有修改 body，使用原始的
            newInit.body = requestObj.clone().body;
          }

          // 处理其他 init 参数
          if (init) {
            // 保留原始 init 中的其他属性（如 mode, credentials, cache 等）
            Object.keys(init).forEach((key) => {
              if (!["method", "headers", "body"].includes(key)) {
                (newInit as any)[key] = (init as any)[key];
              }
            });
          }

          // 创建新的 Request 对象
          requestObj = new Request(processedRequest.url || url, newInit);
        }

        try {
          // 执行原始 fetch
          let response = await originalFetch(requestObj);

          // 解析响应数据
          const responseHeaders = formatHeaders(response.headers);
          const contentType =
            responseHeaders["content-type"] || responseHeaders["Content-Type"];
          const data = await parseResponseData(response.clone(), contentType);

          // 创建响应对象
          let ajaxResponse: AjaxResponse = {
            url: response.url,
            status: response.status,
            statusText: response.statusText,
            headers: responseHeaders,
            data,
            originalResponse: response,
          };

          // 执行响应拦截器回调
          ajaxResponse = await executeInterceptor(
            self.onResponseInterceptor,
            ajaxResponse,
          );

          // 如果响应被修改，创建新的响应
          const dataChanged = ajaxResponse.data !== data;
          const statusChanged = ajaxResponse.status !== response.status;
          const statusTextChanged =
            ajaxResponse.statusText !== response.statusText;

          if (dataChanged || statusChanged || statusTextChanged) {
            const requiresNullBody = [204, 205, 304].includes(
              ajaxResponse.status,
            );
            const newBody = requiresNullBody
              ? null
              : typeof ajaxResponse.data === "string"
                ? ajaxResponse.data
                : JSON.stringify(ajaxResponse.data);

            response = new Response(newBody, {
              status: ajaxResponse.status,
              statusText: ajaxResponse.statusText,
              headers: ajaxResponse.headers,
            });
          }

          return response;
        } catch (error) {
          // 执行错误拦截器回调
          await executeInterceptor(self.onErrorInterceptor, error);
          throw error;
        }
      }
    };

    // 保存状态
    this.state = {
      originalFetch,
    };
  }

  /**
   * 停止拦截
   */
  stop(): void {
    if (this.state) {
      window.fetch = this.state.originalFetch;
      this.state = null;
    }
  }
}
