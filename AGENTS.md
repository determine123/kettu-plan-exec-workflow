# 维护约定

本仓库记录一套「Kettu + 强模型规划 + 国产订阅模型执行」的可复现工作流。后续维护请遵守：

## 内容边界

- **不得提交任何真实密钥**：AK/SK、API Key、token、Cookie、本机账号。凭证只存在于用户本机的 `~/.codeartsdoer/cli-credentials.json` 或环境变量中。
- **不得提交个人隐私数据**：真实文件路径中的用户名、会话记录、截图中的账号信息。示例一律用占位路径。
- MCP server 保持**零第三方依赖、单文件、stdio**，便于审计与移植。

## 完成工作后同步远端

任何一次实质修改（代码、文档、示例）完成后，必须提交并推送到 GitHub main 分支：

```bash
git add -A
git commit -m "描述这次更新"
git push origin main
```

推送前确认 GitHub 认证可用（`gh auth status`），不要强制推送。

## 验证要求

- 修改 `mcp-server/server.mjs` 后，用 `node mcp-server/test-client.mjs` 做冒烟测试（需本机已配置码道 CLI 与 `CODEARTS_MCP_CWD`）。
- 修改 README 的安装/配置步骤后，核对路径与配置键名与实际一致。
- 新增国产模型 ID 时，同步更新 `server.mjs` 的 `MODELS` 与 README 的模型说明。

## 版本

每次行为性变更递增 README 顶部的版本号，并在 commit message 中说明。
