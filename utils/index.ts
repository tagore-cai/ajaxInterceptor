/**
 * 请求和响应处理工具
 */

/**
 * 解析 URL 参数
 */
export function parseUrlParams(url: string): Record<string, string> {
  const params: Record<string, string> = {};
  try {
    const urlObj = new URL(url);
    const entries = urlObj.searchParams as any;
    for (const [key, value] of entries.entries()) {
      params[key] = value;
    }
  } catch (error) {
    // 如果 URL 无效，则尝试手动解析
    const queryString = url.split("?")[1];
    if (queryString) {
      queryString.split("&").forEach((param) => {
        const [key, value] = param.split("=");
        if (key) {
          params[decodeURIComponent(key)] = value
            ? decodeURIComponent(value)
            : "";
        }
      });
    }
  }
  return params;
}

/**
 * 解析请求体
 */
export function parseRequestBody(body: any, contentType?: string): any {
  if (!body) return body;

  try {
    // 如果是字符串且是 JSON 类型，解析为对象
    if (
      typeof body === "string" &&
      contentType &&
      contentType.includes("application/json")
    ) {
      return JSON.parse(body);
    }
    // 如果是 FormData，转换为对象
    else if (body instanceof FormData) {
      const formDataObj: Record<string, any> = {};
      const formDataEntries = body as any;
      for (const [key, value] of formDataEntries.entries()) {
        formDataObj[key] = value;
      }
      return formDataObj;
    }
    // 如果是 URLSearchParams，转换为对象
    else if (body instanceof URLSearchParams) {
      const paramsObj: Record<string, any> = {};
      const urlSearchParamsEntries = body as any;
      for (const [key, value] of urlSearchParamsEntries.entries()) {
        paramsObj[key] = value;
      }
      return paramsObj;
    }
    return body;
  } catch (error) {
    console.warn("解析请求体失败:", error);
    return body;
  }
}

/**
 * 解析响应数据
 */
export function parseResponseData(
  response: Response | XMLHttpRequest,
  contentType?: string,
): Promise<any> {
  if (response instanceof XMLHttpRequest) {
    // 对于 XMLHttpRequest，直接返回 responseText
    return Promise.resolve(response.responseText);
  } else if (response instanceof Response) {
    // 对于 fetch response，根据 content-type 解析
    const type = contentType || response.headers.get("content-type") || "";

    if (type.includes("application/json")) {
      return response.json().catch(() => response.text());
    } else if (type.includes("text/")) {
      return response.text();
    } else if (
      type.includes("application/octet-stream") ||
      type.includes("application/pdf")
    ) {
      return response.blob();
    } else {
      return response.text();
    }
  }
  return Promise.resolve(response);
}

/**
 * 格式化请求头
 */
export function formatHeaders(headers: any): Record<string, string> {
  const formatted: Record<string, string> = {};

  if (headers instanceof Headers) {
    headers.forEach((value, key) => {
      formatted[key] = value;
    });
  } else if (typeof headers.forEach === "function") {
    // 兼容其他类型
    headers.forEach((value: string, key: string) => {
      formatted[key] = value;
    });
  } else if (headers) {
    // 如果是普通对象
    Object.keys(headers).forEach((key) => {
      formatted[key] = headers[key];
    });
  }

  return formatted;
}

/**
 * 执行拦截器回调的通用方法
 * 统一处理异步执行、错误处理和返回值合并
 */
export async function executeInterceptor<T>(
  callback:
    | ((data: T) => Promise<T | void> | T | void)
    | undefined,
  data: T,
): Promise<T> {
  if (!callback) return data;
  try {
    const result = await Promise.resolve(callback(data));
    return result ? { ...data, ...result } : data;
  } catch (error) {
    console.error("执行拦截器回调时出错:", error);
    return data;
  }
}
