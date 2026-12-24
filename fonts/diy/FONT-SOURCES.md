# 中文字体 DIY 字体资源

本目录使用 Google Fonts 源码仓库的固定版本 `ba5b6e57f9ba58c967fbe54dafb5eaa12fcc77c9`。

| 文件 | 上游目录 | 用途 |
|---|---|---|
| `notoserifsc-common.woff2` | `ofl/notoserifsc` | 思源宋体，保留可变字重 |
| `mashanzheng-common.woff2` | `ofl/mashanzheng` | 马善政楷书，毛笔预设 |
| `longcang-common.woff2` | `ofl/longcang` | 龙藏手写体，钢笔预设 |

分别附上游 SIL Open Font License 1.1 及版权声明。包内 WOFF2 是子集，保留常用简体、可用的常用繁体、标点及基本拉丁字符。CSS 中的 `unicode-range` 使用各文件实际字符覆盖生成。超出覆盖的字交给原有思源黑体或系统中文字体。浏览器仅在用到对应字体及字形时加载文件。
