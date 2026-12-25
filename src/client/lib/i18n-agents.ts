import { DEVIN_DESKTOP_ERRORS } from '../../shared/constants.js';

/**
 * Agent destination picker titles and delivery error copy for `i18n.ts`.
 *
 * Boundary: brand names (`Codex App`, `WorkBuddy`, `TRAE`, `Qoder`, …) remain untranslated per `AGENTS.md`. Every entry
 * carries both `zh` and `en` strings.
 */

export const AGENT_STRINGS: Record<string, { zh: string; en: string }> = {
    'agent.file.preview': { zh: '预览提示词', en: 'Preview prompt' },
    'agent.file.close': { zh: '继续选取', en: 'Continue picking' },
    [DEVIN_DESKTOP_ERRORS.view]: { zh: '请将 agents.devinIde.view 设为 "agents" 或 "ide"。', en: DEVIN_DESKTOP_ERRORS.view },
    [DEVIN_DESKTOP_ERRORS.submit]: {
        zh: 'Devin Desktop 会保留草稿。请将 agents.devinIde.submit 设为 false，或用 Devin CLI 直接提交。',
        en: DEVIN_DESKTOP_ERRORS.submit,
    },
    [DEVIN_DESKTOP_ERRORS.panel]: { zh: '无法打开 Devin Desktop 的 IDE 聊天面板。', en: DEVIN_DESKTOP_ERRORS.panel },
    [DEVIN_DESKTOP_ERRORS.focus]: { zh: '等待 Devin Desktop 的 IDE 聊天输入框就绪超时。', en: DEVIN_DESKTOP_ERRORS.focus },
    [DEVIN_DESKTOP_ERRORS.command]: { zh: '当前 Devin Desktop 版本没有可用的 IDE 聊天命令。', en: DEVIN_DESKTOP_ERRORS.command },
    [DEVIN_DESKTOP_ERRORS.draftLink]: { zh: 'Devin Desktop 草稿链接过长。请使用已保存的请求文件。', en: DEVIN_DESKTOP_ERRORS.draftLink },
    'agent.codexApp.title': {
        zh: '在 Codex App 中打开并预填本次 UI 修改意图。',
        en: 'Open Codex App with this UI change intent prefilled.',
    },
    'agent.claudeApp.title': {
        zh: '在 Claude App 中打开并预填本次 UI 修改意图。',
        en: 'Open Claude App with this UI change intent prefilled.',
    },
    'agent.cursorApp.title': {
        zh: '在 Cursor 中打开并预填本次 UI 修改意图。',
        en: 'Open Cursor with this UI change intent prefilled.',
    },
    'agent.grokBuild.title': {
        zh: '在终端打开 Grok Build，并预填本次 UI 修改意图。',
        en: 'Open Grok Build in Terminal with this UI change intent prefilled.',
    },
    'agent.claudeCli.title': {
        zh: '在终端打开 Claude Code CLI，并带上本次 UI 修改意图。',
        en: 'Open Claude Code CLI in a terminal with this UI change intent.',
    },
    'agent.opencode.title': {
        zh: '在 OpenCode 中新建会话，并带上本次 UI 修改意图。',
        en: 'Start a new OpenCode session with this UI change intent.',
    },
    'agent.antigravityIde.title': {
        zh: '在 Antigravity IDE 中打开聊天，并预填本次 UI 修改意图。',
        en: 'Open Antigravity IDE chat with this UI change intent prefilled.',
    },
    'agent.antigravity.title': {
        zh: '在终端打开 Antigravity CLI，并预填本次 UI 修改意图。',
        en: 'Open the Antigravity CLI in Terminal with this UI change intent prefilled.',
    },
    'agent.workbuddyApp.title': {
        zh: '在 WorkBuddy 中打开并预填本次 UI 修改意图。',
        en: 'Open WorkBuddy with this UI change intent prefilled.',
    },
    'agent.workbuddyCli.title': {
        zh: '在终端打开 WorkBuddy CLI，并带上本次 UI 修改意图。',
        en: 'Open WorkBuddy CLI in a terminal with this UI change intent.',
    },
    'agent.traeApp.title': {
        zh: '在 TRAE 中打开聊天，并预填本次 UI 修改意图。',
        en: 'Open TRAE chat with this UI change intent prefilled.',
    },
    'agent.traeCli.title': {
        zh: '在终端打开 TRAE CLI，并带上本次 UI 修改意图。',
        en: 'Open TRAE CLI in a terminal with this UI change intent.',
    },
    'agent.qoderApp.title': {
        zh: '在 Qoder 中打开聊天，并预填本次 UI 修改意图。',
        en: 'Open Qoder chat with this UI change intent prefilled.',
    },
    'agent.qoderCli.title': {
        zh: '在终端打开 Qoder CLI，并带上本次 UI 修改意图。',
        en: 'Open Qoder CLI in a terminal with this UI change intent.',
    },
    'agent.devinCli.title': {
        zh: '在终端打开 Devin，并预填本次 UI 修改意图。',
        en: 'Open Devin in a terminal with this UI change intent prefilled.',
    },
    'agent.devinIde.title': {
        zh: '在 Devin 中打开聊天，并预填本次 UI 修改意图。',
        en: 'Open Devin chat with this UI change intent prefilled.',
    },
    'agent.windsurfIde.title': {
        zh: '在 Windsurf 中打开聊天，并预填本次 UI 修改意图。',
        en: 'Open Windsurf chat with this UI change intent prefilled.',
    },
    'agent.custom.title': {
        zh: '把本次 UI 修改意图发送给 {label}。',
        en: 'Send this UI change intent to {label}.',
    },
    'deliver.noWindow': {
        zh: '无法发送给 {label}：当前页面没有被客户端嵌入（找不到目标窗口）。',
        en: 'Cannot reach {label}: this page is not embedded in the client (no target window).',
    },
    'deliver.failed': {
        zh: '发送给 {label} 失败：{error}',
        en: 'Failed to send to {label}: {error}',
    },
    'agent.file.paste': { zh: '{label} · 手动粘贴', en: '{label} · Paste' },
    'agent.file.open': { zh: '直接打开 {label}，需要已安装并支持应用链接。', en: 'Open {label}. Requires an installed app with link support.' },
    'agent.file.manual': { zh: '复制提示词后，请手动粘贴到 {label}。', en: 'Copy the prompt for manual paste into {label}.' },
    'agent.file.launch': { zh: '打开 {label}', en: 'Open {label}' },
    'agent.file.copy': { zh: '复制提示词以粘贴到 {label}', en: 'Copy prompt for {label}' },
    'agent.file.tip': { zh: '仅列出支持的目标，未检测本机安装状态。', en: 'Supported targets only. App installation is unverified.' },
    'agent.clipboard.label': { zh: '复制 Prompt', en: 'Copy prompt' },
    'clipboard.copied': { zh: '已复制', en: 'Copied' },
    'send.title': { zh: '发送到 {label}', en: 'Send to {label}' },
    'agent.menu.title': { zh: '发送到', en: 'Send to' },
    'agent.menu.choose': { zh: '切换发送目标', en: 'Change destination' },
    // Shown right after the destination label; the leading space (en) / full-width bracket (zh) is the gap.
    'agent.menu.unavailable': { zh: '（不可用）', en: ' (unavailable)' },
    'agent.menu.sessions': { zh: '选择已有会话', en: 'Choose an existing session' },
    // Toggle for the destinations that are not pinned; the count is drawn next to it.
    'agent.menu.more': { zh: '更多 Agent', en: 'More agents' },
    'agent.menu.pin': { zh: '加入常用', en: 'Pin to top' },
    'agent.menu.unpin': { zh: '移出常用', en: 'Unpin' },
    // {pin} becomes the pin glyph and {option} the literal option name; keep both tokens in every locale.
    'agent.menu.pinTip': {
        zh: '悬停行点 {pin} 调整常用，默认值见配置 {option}',
        en: 'Hover a row and click {pin} to pin it. Default: the {option} option',
    },
    'agent.menu.pinTipClose': { zh: '关闭提示', en: 'Dismiss tip' },
    // Sticky card shown when WorkBuddy becomes the destination. The quoted labels match WorkBuddy's own zh-CN / en UI
    // (its composer's group picker) so users can find them; update them if WorkBuddy renames those controls.
    'agent.notice.workbuddyGroup.title': {
        zh: 'WorkBuddy 可能需要手动创建分组',
        en: 'WorkBuddy may need a group first',
    },
    'agent.notice.workbuddyGroup.text': {
        zh: 'WorkBuddy 只会自动选中已有的分组。首次使用请在 WorkBuddy 输入框下方点「选择分组 → 选择本地文件夹」，为本项目根目录建一次分组，否则任务会落到临时目录。',
        en: 'WorkBuddy only auto-selects an existing group. On first use, click “Select Group → Select Local Folder” under its input and add this project’s root once, or the task runs in a scratch folder.',
    },
    'agent.notice.dismissOnce': { zh: '本次关闭', en: 'Dismiss' },
    'agent.notice.dismissForever': { zh: '不再提示', en: 'Don’t show again' },
    'clipboard.copyFailed': {
        zh: '自动复制失败，请全选下方内容并手动复制（⌘/Ctrl+C）。',
        en: 'Copy failed — select the text below and copy it manually (⌘/Ctrl+C).',
    },
    'agent.notEnabled': { zh: '{label} 未启用。', en: '{label} is not enabled.' },
    'agent.unavailable': { zh: '{label} 不可用。', en: '{label} is unavailable.' },
    'agent.checkSetup': {
        zh: '请检查适配器配置后重试。',
        en: 'Check the adapter setup and try again.',
    },
    'agent.notEnabledInConfig': {
        zh: '{label} 未在插件配置中启用。',
        en: '{label} is not enabled in the plugin config.',
    },
    'agent.currentlyUnavailable': {
        zh: '{label} 当前不可用。',
        en: '{label} is currently unavailable.',
    },
    'agent.failedHandle': {
        zh: '{label} 处理请求失败。',
        en: '{label} failed to handle the request.',
    },
};
