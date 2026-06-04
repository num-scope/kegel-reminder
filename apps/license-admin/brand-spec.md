# 提肛了吗 License Admin Brand Spec

> 采集日期：2026-06-04
> 资产来源：项目内 `src-tauri/icons/icon-source.svg`
> 资产完整度：部分完整，已有 Logo 与主色，暂无独立字体规范

## 核心资产

### Logo

- 主版本：`apps/license-admin/src/assets/logo-mark.svg`
- 来源：`src-tauri/icons/icon-source.svg`
- 使用场景：授权后台左侧品牌区、移动端页头、必要的品牌露出
- 禁止：不要重新绘制，不要使用通用盾牌图标替代，不要添加炫彩背景

## 色板

- Primary：`#F5A623`，来自 Logo
- Ink：接近 `stone-950`，用于主文字和深色面
- Background：暖中性米色，降低医疗/工具产品的冷硬感
- Border：低对比暖灰，只承担结构分隔，不作为装饰

## 字型

- Body：`Avenir Next`、`HarmonyOS Sans SC`、`PingFang SC` fallback
- Number：使用 `tabular-nums` 保证数据列稳定
- 禁止：不要引入 Inter/Roboto 作为首选 display 字体

## 气质关键词

- 商业
- 克制
- 本地可信
- 操作明确
- 不炫技

## 设计禁区

- 不使用紫色、蓝紫渐变、霓虹科技感
- 不使用 emoji 作为图标
- 不编造数据填充页面
- 不把数据库、路径、PEM、SQLite 等实现信息暴露给用户
- 不用通用安全盾牌替代产品 Logo
