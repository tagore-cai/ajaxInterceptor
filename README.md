# Ajax Interceptor

一个功能完善、简单易用、鲁棒性高的 Ajax 请求和响应拦截库，支持 XHR 和 Fetch API。

## 特性

- ✅ 同时拦截 XHR 和 Fetch 请求
- ✅ 统一的拦截器管理，支持条件拦截、延迟、通知等功能
- ✅ 支持 "serve without request" 功能（直接返回响应而不发起实际请求）
- ✅ 支持拦截器优先级
- ✅ 类型安全（TypeScript）
- ✅ 代码拆分合理，易于维护
- ✅ 通用场景，支持多种用例

## 安装

将 utils 目录复制到您的项目中，然后按需导入：

```typescript
import { AjaxInterceptor } from './path/to/utils';
```

## 使用方法

### 基本使用

```typescript
import { AjaxInterceptor } from './utils';

// 创建拦截器实例
const interceptor = AjaxInterceptor.create();

// 添加请求拦截器
interceptor.addInterceptor({
  request: (request) => {
    request.headers['Authorization'] = 'Bearer your-token';
    console.log(`请求被拦截: ${request.method} ${request.url}`);
    return request;
  }
});

// 添加响应拦截器
interceptor.addInterceptor({
  response: (response) => {
    if (response.status >= 400) {
      console.error(`请求失败: ${response.status} ${response.statusText}`);
    }
    return response;
  }
});

// 开始拦截
interceptor.start();
```

### 束件拦截

```typescript
// 只拦截特定 URL 的请求
interceptor.addInterceptor({
  condition: (request) => request.url.includes('/api/users'),
  request: (request) => {
    request.headers['X-Custom-Header'] = 'value';
    return request;
  }
});
```

### "Serve without request" 功能

```typescript
// 直接返回响应而不发起实际请求（模拟 API 响应）
interceptor.addInterceptor({
  condition: (request) => request.url.includes('/mock-api/'),
  serveWithoutRequest: true, // 专门的标记
  response: (originalRequest) => {
    return {
      url: originalRequest.url,
      status: 200,
      statusText: 'OK',
      headers: {
        'Content-Type': 'application/json',
        'X-Mock-Response': 'true'
      },
      data: {
        id: 1,
        name: 'Mock User',
        email: 'mock@example.com',
        _mocked: true
      },
      originalResponse: null as any
    };
  }
});
```

### 延迟功能

```typescript
// 为特定请求添加延迟
interceptor.addInterceptor({
  condition: (request) => request.url.includes('/slow-api/'),
  delay: 2000, // 2秒延迟
});
```

### 通知功能

```typescript
// 添加请求/响应通知
interceptor.addInterceptor({
  onBeforeRequest: (request) => {
    console.log('请求即将发送:', request.url);
  },
  onResponseProcessed: (response) => {
    console.log('响应已处理:', response.url, response.status);
  }
});
```

### 拦截器优先级

```typescript
// 高优先级拦截器（数字越小优先级越高）
interceptor.addInterceptor({
  priority: -10, // 高优先级
  request: (request) => {
    // 首先执行
    return request;
  }
});

interceptor.addInterceptor({
  priority: 10, // 低优先级
  request: (request) => {
    // 最后执行
    return request;
  }
});
```

### 管理拦截器

```typescript
// 添加拦截器并获取句柄
const handle = interceptor.addInterceptor({
  request: (request) => {
    return request;
  }
});

// 稍后移除拦截器
handle.remove();
```

### 高级配置

```typescript
// 创建带配置的拦截器
const interceptor = new AjaxInterceptor({
  enableXHR: true,    // 启用 XHR 拦截（默认 true）
  enableFetch: true,  // 启用 Fetch 拦截（默认 true）
  globalInterceptors: [  // 初始拦截器
    {
      request: (request) => {
        console.log('全局请求拦截');
        return request;
      }
    }
  ]
});

interceptor.start();
```

## API

### AjaxInterceptor

主类，用于管理所有拦截器。

#### 方法

- `addInterceptor(interceptor)`: 添加拦截器，返回句柄
- `removeInterceptor(id)`: 根据 ID 移除拦截器
- `start()`: 开始拦截
- `stop()`: 停止拦截
- `isStarted()`: 检查是否正在拦截
- `getInterceptors()`: 获取所有拦截器
- `create(config)`: 静态方法，创建实例

### 拦截器接口

```typescript
interface Interceptor {
  id?: string;                    // 拦截器 ID（可选，自动生成）
  priority?: number;              // 优先级（数字越小优先级越高）
  condition?: (request) => boolean; // 执行条件
  request?: (request) => request | void;     // 请求拦截
  response?: (response) => response | void;  // 响应拦截
  error?: (error) => any;         // 错误处理
  delay?: number;                 // 延迟（毫秒）
  serveWithoutRequest?: boolean;  // 是否跳过实际请求（直接返回响应）
  onBeforeRequest?: (request) => void;       // 请求前通知
  onResponseProcessed?: (response) => void;  // 响应后通知
}
```

## 浏览器兼容性

- XHR 拦截：支持所有现代浏览器
- Fetch 拦截：需要支持 Fetch API 的浏览器

## 许可证

MIT