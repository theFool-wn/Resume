# Resume

[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-blue.svg)](https://www.gnu.org/licenses/agpl-3.0.html)  ![Made by Wang Nan](https://img.shields.io/badge/Made%20by-Wang%20Nan-brightgreen)  ![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-orange)  ![JavaScript](https://img.shields.io/badge/JavaScript-ES%20Modules-yellow)

Resume 是一个受 Gate 密码保护的 PDF 页面。访客通过站点验证后，页面自动加载 GitHub 私有仓库中的 PDF，由浏览器原生查看器显示。访客可使用查看器的保存按钮下载文件。

## 工作原理

1. 访客打开目标站点，通过 Gate 验密。Gate 经 `RESUME_CONTENT` Service Binding 取得页面模板，注入页面授权和启动脚本。
2. Gate 启动脚本自动请求 `pdf_path` 指定的受保护资源。Gate 验证页内授权，转发到 Resume Worker。
3. Resume Worker 检查配置的 GitHub 仓库确为 Private，使用服务端令牌从 Contents API 读取 PDF 原始字节。
4. Gate 校验响应类型、实际体积和 `%PDF-` 文件头。页面在指定容器内用 Blob URL 加载 PDF 查看器，离开或锁定时清理该 URL。

GitHub 令牌保存在 Worker 的 Secrets 中。浏览器只从 Gate 接收 PDF。

## GitHub 配置

| `wrangler.toml` 变量 | 示例 | 要求 |
|---|---|---|
| `GITHUB_REPO` | `owner/Resume-file` | 填拥有者和仓库名，仓库须为 Private。 |
| `GITHUB_REF` | `main` | 可以填分支、标签或提交 SHA。想让更新自动生效时配置分支，使用标签或 SHA 时需要同步更新配置。 |
| `PDF_PATH` | `resume.pdf` | 相对于仓库根目录的路径，也可用 `docs/resume.pdf`。路径以 `.pdf` 结尾，开头不加斜杠。 |

在 GitHub 创建 fine-grained PAT，仅授权这个私有仓库，Contents 权限选择 **Read-only**，保留 Metadata Read。将令牌配置为 Resume Worker 的 `GITHUB_TOKEN` Secret。上传实际 PDF，体积不超过 8 MiB，以普通 Git 文件保存，避免 Git LFS 指针。Resume 从 API 直接读取配置的文件，并禁止跟随重定向。 [GitHub Contents API](https://docs.github.com/en/rest/repos/contents)

## Gate 接入

默认的内容 Worker 名为 `resume`。Gate 的 `[[services]].service` 填该 Worker 的实际 `name`，`[[services]].binding` 和目标的 `binding` 均为 `RESUME_CONTENT`。Gate 上的目标配置包括 `private_page = "/private/page"`、`pdf_path = "/_app/resume.pdf"` 和以下 PDF 资源条目。

```toml
[[vars.GATE_TARGETS.resume.resources]]
public_path = "/_app/resume.pdf"
private_path = "/private/resume.pdf"
methods = ["GET"]
kind = "pdf"
max_bytes = 8388608
```

| Gate 对外路径 | Service Binding 内部路径 | 响应 |
|---|---|---|
| GET `/`，完成验密后 | GET `/private/page` | 带 Gate 注入标记的 HTML。 |
| GET `/_app/resume.pdf` | GET `/private/resume.pdf` | 指定 PDF 的原始字节。地址栏直接访问资源时缺少页面授权，会返回 401。 |

在 `page.html` 的 `<head>` 内保留一次 `<!-- GATE_BOOTSTRAP -->`。Gate 用它定位授权数据和浏览器脚本。在正文保留 `<main data-gate-pdf aria-label="Resume PDF">Loading PDF...</main>` 或等价的带 `data-gate-pdf` 属性的容器。 `pdf_path` 告诉 Gate 自动取得哪项 PDF 资源，`data-gate-pdf` 决定查看器放在哪里。浏览器脚本由 Gate 注入。

内容 Worker 的 `workers_dev` 和 `preview_urls` 均设为 `false`，保持无公开路由。目标站点地址绑定到 Gate。

## 文件结构

| 路径 | 用途 |
|---|---|
| `index.mjs` | Service Binding 请求入口、GitHub 仓库属性检查与 PDF 读取。 |
| `page.html` | PDF 展示模板、Gate 注入标记及查看器容器。 |
| `wrangler.toml` | Worker 名称、HTML Text 模块规则、GitHub 配置和 Secret 声明。 |
| `LICENSE` | 项目许可证。 |

## 验证与部署

在 Gate 项目运行 `npm run dev:local`，打开终端打印的 Resume 入口，验证口令、查看器加载和原生保存按钮。该预览使用模拟 PDF。 `npm test` 覆盖 Gate 的授权和内容 Worker PDF 接口联调。两个源码仓库放在不同位置时，可用 `GATE_CONTENT_CONFIGS` 指定 Resume 的 `wrangler.toml`。

部署真实内容前，先确认 PDF 已位于私有仓库对应分支与位置，设置 Resume 的 `GITHUB_TOKEN`。从已安装依赖的 Gate 目录执行以下 CMD 命令，按实际目录调整配置路径。

```cmd
npx wrangler secret put GITHUB_TOKEN --config ..\Resume\wrangler.toml
npx wrangler deploy --dry-run --config ..\Resume\wrangler.toml
npx wrangler deploy --config ..\Resume\wrangler.toml
npx wrangler deploy
```

生产验收时检查验密后自动打开 PDF、原生下载和无授权访问资源的结果。如果 PDF 加载失败，核对仓库可见性、令牌权限、`GITHUB_REF`、文件位置和 8 MiB 上限。后续只替换 PDF 时，在同一分支和路径提交文件即可。

## License

This project is released under the [**GNU Affero General Public License v3.0 (AGPL-3.0)**](https://www.gnu.org/licenses/agpl-3.0.html).

You are free to **use, modify, and distribute** this project, including for commercial purposes, provided that:

- You **retain the copyright and license notices**.
- You **distribute modified versions under the same license**.
- You **make the corresponding source code available** as required by the AGPL-3.0, including when modified software is used to provide a network service.

See the [LICENSE](./LICENSE) file for details.

Copyright (c) 2026 Wang Nan