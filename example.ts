/**
 * Ajax 拦截器使用示例 - 支持泛型的类型安全示例
 */

import { AjaxInterceptor, Interceptor, AjaxRequest, AjaxResponse } from "./index";

// ========== 类型定义 ==========
// 定义用户数据类型
interface User {
  id: number;
  name: string;
  email: string;
}

// 定义 API 响应类型
interface ApiResponse<T> {
  code: number;
  message: string;
  data: T;
}

// 创建拦截器实例
const ajaxInterceptor = AjaxInterceptor.create();

// ========== 示例1: 泛型认证拦截器 - 对所有请求有效 ==========
const authInterceptor: Interceptor = {
  priority: -10, // 高优先级
  request: (request) => {
    // 为所有请求添加认证头
    request.headers["Authorization"] = "Bearer your-token-here";
    console.log(`请求被拦截: ${request.method} ${request.url}`);
    return request;
  },
};

// ========== 示例2: 错误处理拦截器 ==========
const errorHandlingInterceptor: Interceptor = {
  response: (response) => {
    if (response.status >= 400) {
      console.error(
        `请求失败: ${response.status} ${response.statusText} for ${response.url}`,
      );
    }
    return response;
  },
};

// ========== 示例3: API 请求头拦截器 ==========
const apiHeaderInterceptor: Interceptor = {
  condition: (request) => request.url.includes("/api/"),
  request: (request) => {
    request.headers["X-API-Version"] = "v1";
    request.headers["X-Client-Type"] = "web";
    return request;
  },
};

// ========== 示例4: 延迟拦截器 ==========
const delayInterceptor: Interceptor = {
  condition: (request) => request.url.includes("/slow-test/"),
  delay: 2000, // 2秒延迟
};

// ========== 示例5: 泛型数据转换拦截器 - 用户数据 ==========
// 这个拦截器特别关注 User 类型的数据，提供类型安全
const userDataTransformerInterceptor: Interceptor<User> = {
  condition: (request: AjaxRequest<User>) => request.url.includes("/api/users"),
  response: (response: AjaxResponse<User>) => {
    // TypeScript 现在知道 response.data 是 User 类型
    if (response.data && typeof response.data === "object") {
      // 类型安全：能够访问 User 的属性，带有完整的 IDE 代码补全
      console.log(`处理用户: ${response.data.name} (${response.data.email})`);
      response.data = {
        ...response.data,
        _processed: true,
        _processedAt: new Date().toISOString(),
      } as User & { _processed: boolean; _processedAt: string };
    }
    return response;
  },
};

// ========== 示例6: 泛型 API 响应格式转换器 ==========
// 将特定格式的 API 响应转换为标准格式
interface ApiResponseData {
  code: number;
  message: string;
  result: any;
}

const apiResponseTransformer: Interceptor<ApiResponseData> = {
  condition: (request: AjaxRequest<ApiResponseData>) =>
    request.url.includes("/api/v2/"),
  response: (response: AjaxResponse<ApiResponseData>) => {
    // 类型安全：response.data 是 ApiResponseData 类型
    if (response.data && response.data.code !== 0) {
      console.error(`API 错误: ${response.data.message}`);
    }
    return response;
  },
};

// ========== 示例7: 模拟 API 数据拦截器 - 泛型版本 ==========
const mockUserInterceptor: Interceptor<User> = {
  condition: (request: AjaxRequest<User>) =>
    request.url.includes("/mock-api/users"),
  serveWithoutRequest: true,
  response: (response: AjaxResponse<User>) => {
    // 类型安全：返回值必须是 AjaxResponse<User>
    return {
      url: response.url,
      status: 200,
      statusText: "OK",
      headers: { "Content-Type": "application/json" },
      data: {
        id: 1,
        name: "Mock User",
        email: "mock@example.com",
      } as User,
      originalResponse: null as any,
    };
  },
};

// ========== 示例8: 通知拦截器 ==========
const notificationInterceptor: Interceptor = {
  onBeforeRequest: (request) => {
    console.log("🚀 请求发送:", {
      url: request.url,
      method: request.method,
      headers: request.headers,
    });
  },
  onResponseProcessed: (response) => {
    console.log("✅ 响应接收:", {
      url: response.url,
      status: response.status,
      statusText: response.statusText,
    });
  },
};

// 添加所有拦截器
const authHandle = ajaxInterceptor.addInterceptor(authInterceptor);
const errorHandle = ajaxInterceptor.addInterceptor(errorHandlingInterceptor);
const apiHandle = ajaxInterceptor.addInterceptor(apiHeaderInterceptor);
const delayHandle = ajaxInterceptor.addInterceptor(delayInterceptor);
const transformHandle = ajaxInterceptor.addInterceptor(
  dataTransformerInterceptor,
);
const mockHandle = ajaxInterceptor.addInterceptor(
  serveWithoutRequestInterceptor,
);
const notificationHandle = ajaxInterceptor.addInterceptor(
  notificationInterceptor,
);

// 开始拦截
ajaxInterceptor.start();

console.log("AjaxInterceptor 已启动，开始拦截 XHR 和 Fetch 请求");

// 演示 "serve without request" 功能
console.log('\n--- "Serve without request" 功能演示 ---');
console.log('当请求匹配条件 "/mock-api/" 时，将返回预设的模拟数据');
console.log("而不会发起实际的网络请求");
console.log("通过设置 serveWithoutRequest: true 来实现");

// 使用示例（这些将在实际环境中执行）
// 这些是示例，实际运行需要在浏览器环境中

// Mock API 请求 - 将返回拦截器中定义的模拟数据，不发起实际请求
fetch("https://api.example.com/mock-api/data", {
  method: "GET",
  headers: {
    "Content-Type": "application/json",
  },
})
  .then((response) => {
    console.log("响应状态:", response.status);
    return response.json();
  })
  .then((data) => {
    console.log("Mock 响应数据:", data);
    // 输出: { id: 1, name: 'Mock User', email: 'mock@example.com', _mocked: true, ... }
    // 这个数据是拦截器直接返回的，没有发起实际网络请求
  });

// 普通 API 请求 - 将发起实际请求
fetch("https://api.example.com/api/users", {
  method: "GET",
  headers: {
    "Content-Type": "application/json",
  },
})
  .then((response) => response.json())
  .then((data) => console.log("API 响应数据:", data));

console.log("\n--- 功能演示说明 ---");
console.log(
  '1. "Serve without request" 通过 serveWithoutRequest: true 标记实现',
);
console.log("2. 当请求URL匹配条件且标记为 true 时，直接返回响应拦截器的数据");
console.log("3. 不会发起实际网络请求，提高性能并支持离线模式");
console.log("4. 从效果上看，与原始 requestly 的 serveWithoutRequest 功能一致");
