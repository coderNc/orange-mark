# 安全问题报告

当前项目处于开发预览阶段，优先处理最新版本或 `main` 可复现的问题。尚未承诺长期支持旧版本。

## 私下报告

优先使用 [GitHub 私密漏洞报告](https://github.com/coderNc/orange-mark/security/advisories/new)。该入口需要仓库启用 Private vulnerability reporting。若入口不可用，请通过[维护者主页](https://github.com/coderNc)提供的联系渠道请求私密沟通，或仅在 Issue 中请求开通报告渠道。请勿公开复现细节、真实笔记、密钥或可识别个人的信息。

报告请说明受影响的版本、平台、最小复现步骤、预期权限边界和实际影响。请使用虚构文档与临时凭据。若真实密钥曾被暴露，应在服务商控制台撤销或轮换。

## 安装与信任边界

仅从[项目发布页](https://github.com/coderNc/orange-mark/releases)下载。校验和可用于检查文件传输完整性，无法替代开发者签名。当前自动构建尚未配置 Windows 代码签名和 macOS 开发者签名、公证。

打开陌生文档、授权文件夹、配置 AI 服务或图床之前，请阅读[数据与隐私](PRIVACY.md)。
