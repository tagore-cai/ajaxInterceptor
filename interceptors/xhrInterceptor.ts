/**
 * 核心 XHR 拦截实现 - 完整版，支持原始实现的所有 API 拦截功能
 */

import { AjaxRequest, AjaxResponse, RequestInterceptorCallback, ResponseInterceptorCallback, ErrorInterceptorCallback } from "../types";
import {
  parseRequestBody,
  parseResponseData,
  formatHeaders,
  parseUrlParams,
  executeInterceptor,
} from "../utils";

interface XhrInterceptorState {
  originalXMLHttpRequest: typeof XMLHttpRequest;
  originalOpen: typeof XMLHttpRequest.prototype.open;
  originalSend: typeof XMLHttpRequest.prototype.send;
  originalSetRequestHeader: typeof XMLHttpRequest.prototype.setRequestHeader;
  originalAbort: typeof XMLHttpRequest.prototype.abort;
}

export class XhrInterceptor {
  private onRequestInterceptor?: RequestInterceptorCallback;
  private onResponseInterceptor?: ResponseInterceptorCallback;
  private onErrorInterceptor?: ErrorInterceptorCallback;
  private state: XhrInterceptorState | null = null;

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
    const OriginalXMLHttpRequest = XMLHttpRequest;

    // 保存原始构造函数和方法
    this.state = {
      originalXMLHttpRequest: OriginalXMLHttpRequest,
      originalOpen: XMLHttpRequest.prototype.open,
      originalSend: XMLHttpRequest.prototype.send,
      originalSetRequestHeader: XMLHttpRequest.prototype.setRequestHeader,
      originalAbort: XMLHttpRequest.prototype.abort,
    };

    // 事件分发函数 - 提取到外部，供所有函数使用
    const dispatchEventToActualXHR = (
      xhr: XMLHttpRequest,
      type: string,
      e?: ProgressEvent,
    ) => {
      xhr.dispatchEvent(
        new ProgressEvent(type, {
          lengthComputable: e?.lengthComputable,
          loaded: e?.loaded,
          total: e?.total,
        }),
      );
    };

    // 更新 readyState 函数 - 提取到外部，供 resolveXHR 使用
    const updateXhrReadyState = (xhr: XMLHttpRequest, readyState: number) => {
      Object.defineProperty(xhr, "readyState", { writable: true });
      (xhr as any).readyState = readyState;
      xhr.dispatchEvent(new CustomEvent("readystatechange"));
    };

    // resolveXHR 函数 - 用于 serve without request
    const resolveXHR = (xhr: XMLHttpRequest, responseData: any) => {
      dispatchEventToActualXHR(xhr, "loadstart");

      // update response headers
      const contentType =
        typeof responseData === "object" ? "application/json" : "text/plain";
      (xhr as any).getResponseHeader = (key: string) => {
        if (key.toLowerCase() === "content-type") {
          return contentType;
        }
        return null;
      };
      updateXhrReadyState(xhr, xhr.HEADERS_RECEIVED);
      updateXhrReadyState(xhr, xhr.LOADING);

      // mark resolved
      updateXhrReadyState(xhr, xhr.DONE);
    };

    // 创建代理 XHR 对象的函数
    const createProxyXHRObject = function (this: any) {
      const actualXhr = this; // 这是外部创建的 xhr 对象
      const originalXhr = new OriginalXMLHttpRequest();

      // 保存请求相关信息
      actualXhr._method = null;
      actualXhr._requestURL = null;
      actualXhr._async = true;
      actualXhr._requestData = null;
      actualXhr._requestHeaders = {};
      actualXhr._abort = false;
      actualXhr.responseRule = null;

      const updateActualXHRReadyState = (readyState: number) => {
        updateXhrReadyState(actualXhr, readyState);
      };

      // readyStateChange 处理函数
      const onReadyStateChange = async function (this: XMLHttpRequest) {
        // 原始实现的 readyState 处理逻辑
        if (this.readyState === this.HEADERS_RECEIVED) {
          // 更新响应头和状态
          Object.defineProperties(actualXhr, {
            status: {
              get: () => this.status,
            },
            statusText: {
              get: () => this.statusText,
            },
            getResponseHeader: {
              value: this.getResponseHeader.bind(this),
            },
            getAllResponseHeaders: {
              value: this.getAllResponseHeaders.bind(this),
            },
          });

          updateActualXHRReadyState(this.HEADERS_RECEIVED);
        } else if (this.readyState === this.DONE) {
          // 处理响应完成
          try {
            const responseHeaders = formatHeaders(this.getAllResponseHeaders());
            const contentType =
              responseHeaders["content-type"] ||
              responseHeaders["Content-Type"];
            const data = await parseResponseData(this, contentType);

            // 创建响应对象
            let response: AjaxResponse = {
              url: this.responseURL || (actualXhr as any)._requestURL,
              status: this.status,
              statusText: this.statusText,
              headers: responseHeaders,
              data,
              originalResponse: this,
            };

            // 执行响应拦截器回调
            response = await executeInterceptor(
              self.onResponseInterceptor,
              response,
            );
            
            const processedResponse = response;

            // 原始实现中的 responseType 和响应数据处理逻辑
            const responseType = this.responseType;

            // 获取处理后的响应数据
            let customResponse = processedResponse.data;

            // 原始实现中的特殊处理：对某些类型进行 JSON 序列化
            const isUnsupportedResponseType =
              responseType && !["json", "text"].includes(responseType);

            // 如果不是不支持的响应类型，且响应数据是对象，且 content-type 是 JSON，则序列化
            if (
              !isUnsupportedResponseType &&
              typeof customResponse === "object" &&
              !(customResponse instanceof Blob) &&
              (responseType === "json" ||
                /application\/json/.test(contentType || ""))
            ) {
              customResponse = JSON.stringify(customResponse);
            }

            // 更新 response 属性 - 这是原始实现中的关键逻辑
            Object.defineProperty(actualXhr, "response", {
              get: function () {
                if (
                  responseType === "json" &&
                  typeof customResponse === "string"
                ) {
                  // 如果 responseType 是 json 且 customResponse 是字符串，则解析
                  try {
                    return JSON.parse(customResponse);
                  } catch (e) {
                    return customResponse;
                  }
                }
                return customResponse;
              },
            });

            // 更新 responseText 属性
            if (responseType === "" || responseType === "text") {
              Object.defineProperty(actualXhr, "responseText", {
                get: function () {
                  if (
                    typeof customResponse === "object" &&
                    customResponse !== null
                  ) {
                    // 如果 customResponse 是对象，序列化为字符串
                    return JSON.stringify(customResponse);
                  }
                  return customResponse;
                },
              });
            }

            const responseURL = this.responseURL;
            const responseXML = this.responseXML;

            // 更新其他响应相关属性
            Object.defineProperties(actualXhr, {
              responseType: {
                get: function () {
                  return this._responseType || this.responseType;
                },
              },
              responseURL: {
                get: function () {
                  return responseURL;
                },
              },
              responseXML: {
                get: function () {
                  return responseXML;
                },
              },
              status: {
                get: function () {
                  return processedResponse.status || this.status;
                },
              },
              statusText: {
                get: function () {
                  return processedResponse.statusText || this.statusText;
                },
              },
            });

            // 根据原始实现，发送完成事件
            const xhr = actualXhr as any;
            if (xhr._abort) {
              dispatchEventToActualXHR(actualXhr, "abort");
              dispatchEventToActualXHR(actualXhr, "loadend");
            } else {
              updateActualXHRReadyState(this.DONE);
              dispatchEventToActualXHR(actualXhr, "load");
              dispatchEventToActualXHR(actualXhr, "loadend");
            }
          } catch (error) {
            console.error("处理 XHR 响应时出错:", error);
            await executeInterceptor(self.onErrorInterceptor, error);
            dispatchEventToActualXHR(actualXhr, "error");
          }
        } else {
          updateActualXHRReadyState(this.readyState);
        }
      };

      // 监听原始 XHR 事件
      originalXhr.addEventListener(
        "readystatechange",
        onReadyStateChange.bind(originalXhr),
        false,
      );
      originalXhr.addEventListener(
        "abort",
        () => dispatchEventToActualXHR(actualXhr, "abort"),
        false,
      );
      originalXhr.addEventListener(
        "error",
        () => {
          const networkError = new Error(
            `Network error for ${(actualXhr as any)._requestURL}`,
          );
          executeInterceptor(self.onErrorInterceptor, networkError).finally(
            () => dispatchEventToActualXHR(actualXhr, "error"),
          );
        },
        false,
      );
      originalXhr.addEventListener(
        "timeout",
        () => dispatchEventToActualXHR(actualXhr, "timeout"),
        false,
      );
      originalXhr.addEventListener(
        "loadstart",
        () => dispatchEventToActualXHR(actualXhr, "loadstart"),
        false,
      );
      originalXhr.addEventListener(
        "progress",
        (e) => dispatchEventToActualXHR(actualXhr, "progress", e),
        false,
      );

      // 保存原始 xhr 引用
      const xhr = actualXhr as any;
      xhr.rqProxyXhr = originalXhr;

      // 复制原始 XHR 的属性到实际 XHR
      const descriptor = Object.getOwnPropertyDescriptor(
        Object.getPrototypeOf(actualXhr),
        "timeout",
      );
      if (descriptor) {
        Object.defineProperty(actualXhr, "timeout", {
          get: function () {
            return descriptor.get
              ? descriptor.get.call(originalXhr)
              : originalXhr.timeout;
          },
          set: function (value) {
            originalXhr.timeout = value;
            if (descriptor.set) {
              descriptor.set.call(originalXhr, value);
            }
          },
        });
      }

      const credentialsDescriptor = Object.getOwnPropertyDescriptor(
        Object.getPrototypeOf(actualXhr),
        "withCredentials",
      );
      if (credentialsDescriptor) {
        Object.defineProperty(actualXhr, "withCredentials", {
          get: function () {
            return credentialsDescriptor.get
              ? credentialsDescriptor.get.call(originalXhr)
              : originalXhr.withCredentials;
          },
          set: function (value) {
            originalXhr.withCredentials = value;
            if (credentialsDescriptor.set) {
              credentialsDescriptor.set.call(originalXhr, value);
            }
          },
        });
      }
    };

    // 重写 XMLHttpRequest 构造函数
    (window as any).XMLHttpRequest = function () {
      const xhr = new OriginalXMLHttpRequest();
      createProxyXHRObject.call(xhr);
      return xhr;
    };

    // 重写 XMLHttpRequest 原型方法
    const originalOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (
      method: string,
      url: string,
      async: boolean = true,
    ) {
      originalOpen.call(this, method, url, async);

      try {
        const xhr = this as any;
        xhr.rqProxyXhr._method = method;
        xhr.rqProxyXhr._requestURL = url;
        xhr.rqProxyXhr._async = async;
        originalOpen.call(xhr.rqProxyXhr, method, url, async);
      } catch (err) {
        console.error("[rqProxyXhr.open] error", err);
      }
    };

    const originalAbort = XMLHttpRequest.prototype.abort;
    XMLHttpRequest.prototype.abort = function () {
      console.log("abort called");
      originalAbort.call(this);
      try {
        const xhr = this as any;
        xhr.rqProxyXhr._abort = true;
        originalAbort.call(xhr.rqProxyXhr);
      } catch (err) {
        console.error("[rqProxyXhr.abort] error", err);
      }
    };

    const originalSetRequestHeader = XMLHttpRequest.prototype.setRequestHeader;
    XMLHttpRequest.prototype.setRequestHeader = function (
      header: string,
      value: string,
    ) {
      originalSetRequestHeader.call(this, header, value);
      try {
        const xhr = this as any;
        xhr.rqProxyXhr._requestHeaders = xhr.rqProxyXhr._requestHeaders || {};
        xhr.rqProxyXhr._requestHeaders[header] = value;
        originalSetRequestHeader.call(xhr.rqProxyXhr, header, value);
      } catch (err) {
        console.error("[rqProxyXhr.setRequestHeader] error", err);
      }
    };

    const originalSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = async function (data?: any) {
      try {
        const xhr = this as any;
        if (!xhr.rqProxyXhr._async) {
          console.log("Async disabled");
          return originalSend.call(this, data);
        }

        xhr.rqProxyXhr._requestData = data;

        // 创建请求对象用于拦截器
        const method = xhr.rqProxyXhr._method;
        const url = xhr.rqProxyXhr._requestURL;
        const requestHeaders = {
          ...((xhr.rqProxyXhr._requestHeaders || {}) as Record<string, string>),
        };
        const params = parseUrlParams(url);

        const request: AjaxRequest = {
          url,
          method: method?.toUpperCase() || "GET",
          headers: requestHeaders,
          params,
          body: data
            ? parseRequestBody(
                data,
                requestHeaders["Content-Type"] ||
                  requestHeaders["content-type"],
              )
            : undefined,
          originalRequest: this,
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
          // 使用 resolveXHR 来直接返回响应，而无需发起实际请求
          const responseValue =
            processedRequest.response?.data ||
            processedRequest.response ||
            "OK";
          resolveXHR(xhr.rqProxyXhr, responseValue);
        } else {
          // 如果请求被修改，使用修改后的值
          let finalData = data;
          if (processedRequest !== request) {
            if (processedRequest.url && processedRequest.url !== url) {
              // 需要重新打开连接
              originalOpen.call(this, method, processedRequest.url, true);
              xhr.rqProxyXhr._requestURL = processedRequest.url;
            }
            if (processedRequest.headers) {
              // 重新设置请求头
              Object.keys(processedRequest.headers).forEach((key) => {
                if (processedRequest && processedRequest.headers) {
                  xhr.rqProxyXhr._requestHeaders[key] =
                    processedRequest.headers[key];
                  originalSetRequestHeader.call(
                    this,
                    key,
                    processedRequest.headers[key],
                  );
                }
              });
            }
            if (processedRequest.body !== undefined) {
              finalData = processedRequest.body;
              xhr.rqProxyXhr._requestData = finalData;
            }
          }

          // 执行原始 send
          return originalSend.call(xhr.rqProxyXhr, finalData);
        }
      } catch (err) {
        console.error("[rqProxyXhr.send] error", err);
        await executeInterceptor(self.onErrorInterceptor, err);
        return originalSend.call(this, data);
      }
    };

    // 设置原型和静态属性
    (window as any).XMLHttpRequest.prototype = OriginalXMLHttpRequest.prototype;
    Object.entries(OriginalXMLHttpRequest).forEach(([key, val]) => {
      (window as any).XMLHttpRequest[key] = val;
    });
  }

  /**
   * 停止拦截
   */
  stop(): void {
    if (this.state) {
      (window as any).XMLHttpRequest = this.state.originalXMLHttpRequest;
      // 恢复原型方法
      XMLHttpRequest.prototype.open = this.state.originalOpen;
      XMLHttpRequest.prototype.send = this.state.originalSend;
      XMLHttpRequest.prototype.setRequestHeader =
        this.state.originalSetRequestHeader;
      XMLHttpRequest.prototype.abort = this.state.originalAbort;
      this.state = null;
    }
  }
}
