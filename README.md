# captcha-examples

本项目演示如何在本地接入 [Cap](https://github.com/tiagozip/cap) 自托管验证码服务，并分别提供 React、Vue 和原生 HTML 三种 TypeScript 前端示例。

示例默认连接本机 Cap Standalone 服务：

* 服务地址：`http://localhost:3000`
* 管理后台：`http://localhost:3000`
* Swagger UI：`http://localhost:3000/swagger`
* Swagger JSON：`http://localhost:3000/swagger/json`
* 站点密钥：通过项目根目录 `.env.local` 配置
* 站点私钥：仅在 Vite 开发服务端中读取，不会打包进浏览器代码

## 项目说明

Cap 是一个开源、自托管的验证码方案。前端通过 `cap-widget` 或本地静态资源完成挑战，服务端再将令牌提交到 Cap 的服务端校验接口（`siteverify`）进行校验。

本仓库聚焦接入示例：

* React 示例：通过 pnpm 安装 `cap-widget`
* Vue 示例：通过 pnpm 安装 `cap-widget`
* HTML 示例：从本地 Cap 服务加载 `assets/widget.js` 和 `assets/floating.js`
* 三个示例均包含可见组件验证、浮动模式验证和程序化验证
* 三个示例均通过本地 `/api/verify` 完成服务端校验
* 开发环境内置 `/cap/*` 代理，减少本地 CORS 配置干扰
* 全部业务代码使用 TypeScript，并通过 ESLint + `@antfu/eslint-config` 统一代码风格

## 示例入口

| 示例 | 端口 | 组件来源 | 启动命令 |
| --- | --- | --- | --- |
| React | `5173` | `cap-widget` 依赖 | `pnpm dev:react` |
| Vue | `5174` | `cap-widget` 依赖 | `pnpm dev:vue` |
| HTML | `5175` | `http://localhost:3000/assets/widget.js`、`http://localhost:3000/assets/floating.js` | `pnpm dev:html` |

同时启动全部示例：

```sh
pnpm dev
```

## 环境要求

* Node.js `>=20.19.0`
* pnpm `>=11.0.0`
* Docker 与 Docker Compose，用于按示例启动 Cap Standalone 服务
* 已在 Cap 管理后台创建可用的站点密钥和站点私钥

## 快速开始

### 启动 Cap Standalone

项目根目录提供了 `docker-compose.example.yml`，可用于在本机启动 Cap Standalone 与 Valkey：

```sh
docker compose -f docker-compose.example.yml up -d
```

默认会启动两个容器：

* `cap`：Cap Standalone 服务，对外暴露 `http://localhost:3000`
* `cap-valkey`：Valkey 存储服务，用于保存 Cap 运行状态

首次使用前，建议先复制或按需修改 `docker-compose.example.yml` 中的 `ADMIN_KEY`：

```yaml
environment:
  ADMIN_KEY: your_secret_password
```

服务启动后，访问 `http://localhost:3000`，使用 `ADMIN_KEY` 登录管理后台，创建用于示例项目的站点密钥和站点私钥。

查看服务状态：

```sh
docker compose -f docker-compose.example.yml ps
```

停止服务：

```sh
docker compose -f docker-compose.example.yml down
```

### 启动示例项目

安装依赖：

```sh
pnpm install
```

启动全部示例：

```sh
pnpm dev
```

浏览器访问：

* React：`http://localhost:5173`
* Vue：`http://localhost:5174`
* HTML：`http://localhost:5175`

构建全部示例：

```sh
pnpm build
```

检查类型和代码风格：

```sh
pnpm check
```

## 配置说明

项目根目录提供 `.env.example`，复制为 `.env.local` 后填入自己的 Cap 配置：

```sh
VITE_CAP_BASE_URL=http://localhost:3000
VITE_CAP_API_ENDPOINT=/cap/
VITE_CAP_SITE_KEY=replace-with-site-key
CAP_SITE_SECRET=replace-with-site-secret
```

字段说明：

* `VITE_CAP_BASE_URL`：Cap 服务地址
* `VITE_CAP_API_ENDPOINT`：访问 Cap 服务接口路径前缀
* `VITE_CAP_SITE_KEY`：前端可公开的站点密钥
* `CAP_SITE_SECRET`：服务端校验时使用的站点私钥

注意：`CAP_SITE_SECRET` 只能放在服务端环境变量中，不能写入前端源码，也不能提交到 Git 仓库。

## 项目结构

```text
.
├── apps
│   ├── html
│   │   ├── index.html
│   │   └── src/main.ts
│   ├── react
│   │   └── src/main.tsx
│   └── vue
│       └── src/App.vue
├── shared
│   ├── cap-client-config.ts
│   ├── cap-env.ts
│   ├── cap-url.ts
│   ├── cap-vite-plugin.ts
│   ├── cap-widget-controls.ts
│   ├── cap-widget-floating.d.ts
│   └── demo.css
├── docker-compose.example.yml
├── eslint.config.mjs
├── package.json
├── pnpm-workspace.yaml
└── README.md
```

## 接入流程

### 前端生成令牌

React / Vue 示例通过依赖加载：

```ts
import 'cap-widget'
import 'cap-widget/cap-floating.min.js'
```

HTML 示例根据 `VITE_CAP_BASE_URL` 从本地 Cap 服务加载：

```ts
for (const asset of ['assets/widget.js', 'assets/floating.js']) {
  const script = document.createElement('script')
  script.src = new URL(asset, capBaseUrl).toString()
  document.head.append(script)
}
```

可见组件写法：

```html
<cap-widget data-cap-api-endpoint="/cap/replace-with-site-key/"></cap-widget>
```

浮动模式写法：

```html
<button data-cap-floating="#floating-cap">运行浮动验证</button>
<cap-widget id="floating-cap" data-cap-api-endpoint="/cap/replace-with-site-key/"></cap-widget>
```

在示例代码中，`.env.local` 只配置 `VITE_CAP_API_ENDPOINT=/cap/`，运行时会根据 `VITE_CAP_SITE_KEY` 拼接出实际组件接口地址。

组件完成验证后会触发 `solve` 事件，并在 `event.detail.token` 中返回令牌。浮动模式还会把令牌写入触发按钮的 `data-cap-token`，示例会读取该值后继续进行服务端校验。

### 服务端校验令牌

本项目使用 Vite 中间件提供本地接口：

```text
POST /api/verify
```

请求体：

```json
{
  "response": "cap-token"
}
```

中间件会使用 `CAP_SITE_SECRET` 调用 Cap Standalone 的：

```text
POST /{siteKey}/siteverify
```

只有校验返回 `success: true` 时，业务逻辑才应继续执行。

## 常用命令

```sh
docker compose -f docker-compose.example.yml up -d    # 启动本地 Cap Standalone 服务
docker compose -f docker-compose.example.yml down     # 停止本地 Cap Standalone 服务
pnpm dev          # 同时启动三个示例
pnpm dev:react    # 启动 React 示例
pnpm dev:vue      # 启动 Vue 示例
pnpm dev:html     # 启动 HTML 示例
pnpm typecheck    # 检查 TypeScript 类型
pnpm lint         # 检查代码风格
pnpm lint:fix     # 自动修复可修复的代码风格问题
pnpm build        # 构建全部示例
pnpm check        # 依次执行 lint、typecheck、build
```

## 常见问题

### 为什么示例使用 `/cap/*` 代理？

本地开发时，前端端口和 Cap 服务端口不同，可能遇到 CORS 限制。示例通过 Vite 中间件将 `/cap/*` 转发到 `http://localhost:3000/*`，让组件可以稳定访问 challenge、redeem 等接口。

### `docker-compose.example.yml` 中为什么需要 Valkey？

Cap Standalone 需要 Redis 兼容存储来保存挑战、令牌和运行状态。示例使用 Valkey 作为本地 Redis 兼容服务，并通过 `REDIS_URL=redis://valkey:6379` 让 Cap 容器连接它。

### 为什么要设置 `ENABLE_ASSETS_SERVER=true`？

HTML 示例直接从本地 Cap 服务加载 `http://localhost:3000/assets/widget.js` 和 `http://localhost:3000/assets/floating.js`。开启静态资源服务后，Cap 容器会提供这些文件。

### 为什么不能直接在前端调用 `siteverify`？

`siteverify` 需要站点私钥。私钥一旦进入浏览器就等同于公开，因此必须放在服务端或开发服务端中使用。

### HTML 示例为什么不安装 `cap-widget`？

HTML 示例用于演示无需打包工具接入组件的方式，因此直接从本地 Cap Standalone 服务加载 `http://localhost:3000/assets/widget.js` 和 `http://localhost:3000/assets/floating.js`。

## 来源与许可证

本仓库地址为 [liuqi6908/captcha-examples](https://github.com/liuqi6908/captcha-examples)。示例代码以 MIT License 发布。完整许可条款见 [LICENSE](./LICENSE)。

Cap 项目归其原作者所有，详见 [tiagozip/cap](https://github.com/tiagozip/cap)。
