# 安全策略 Security Policy

## 架构安全性（为什么本站很难被"黑"）

本站是**纯静态站点**：

- ❌ 无后端服务器、无数据库、无用户系统、无 Cookie/Session
- ❌ 无任何密钥、令牌或私密信息入库（仓库已审计）
- ✅ 攻击面仅为浏览器端静态文件，不存在 SQL 注入 / 越权 / 服务端 RCE 等经典攻击面
- ✅ 所有来自外部 Wiki 的数据在渲染前统一经 HTML 转义（`esc()`），防存储型 XSS
- ✅ 无第三方运行时依赖 → 无供应链投毒面；无 CDN 外链脚本

## 已实施的保护措施

1. `main` 分支启用**分支保护**（禁止 force-push、禁止删除）
2. `.gitignore` 排除原始抓取缓存（`data/raw/`）、压缩包与本地临时文件
3. 本地开发服务器的写盘接口仅允许 `127.0.0.1` 来源，且仅限 `assets/img/**` 下的 `.webp` 文件
4. 仓库经安全审计：无密钥、无 token、无个人信息

## 给仓库所有者（管理员）的建议

- **开启 GitHub 两步验证（2FA）**：Settings → Password and authentication
- 使用强密码 + 独立的 GitHub Personal Access Token（最小权限 scope）
- 管理 `main` 分支保护规则：Settings → Branches → Add rule（require PR review 可选）
- 定期检查 Settings → Security → Dependabot / Secret scanning（本仓库无依赖，通常为空）
- 你是仓库 Owner，拥有全部管理权限；不要把 Owner 权限授予不必要的协作者

## 报告漏洞

如发现安全问题，请勿公开提 Issue，请联系仓库所有者。
