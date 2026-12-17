# 轨道记忆 · Orbit Memory

给 DeepSeek Harness 用的**会自己转回来的记忆**。一个包同时装上宿主工具和可交互的星图侧栏。

记下的念头不是一条冷冰冰的待办：它在轨道上转，热一点就靠近、凉一点就飞远；到点了会回来找你，真的被想起会加温；只有攒到原话、文件或实跑结果这类正证据才落地；被新话推翻时会碎成星云体，等碎后的新证据再长成地形。

## 它做什么

- **记下就绕行**：`orbit_remember` 写入一条轨道；明说推翻旧话时，旧条会自动碎成星云体。
- **到点回来**：到点的轨道通过运行时上下文递到下一轮，不用后台刷屏；每轮真人开口，也会按这句话自动把相关的旧轨道递上来。
- **热度真的参与**：真被想起（`orbit_recall`、主记忆被翻到、Nebula 想起流水）才加温，同一条 15 分钟内不重复加，封顶 4；按话找记忆时相关度 × 热度排序，只读不自加热。
- **正证据门**：`user`（对方原话）和 `artifact`（文件/实跑结果）才算正证据，`self` 只是自己的猜测。回访满 5 次且有正证据才落成地形。
- **星云体**：`orbit_nebula` 可打碎、牵线、绑定或重组；重组必须带碎后新补的正证据。它不是按 KPI 出现的装饰。
- **改写留痕**：`orbit_refine` 让被想起过的轨道/地形在新证据下改写，旧版本进 `refineHistory`，改完写回主记忆。
- **独处消化**：`orbit_digest` 只读地找出互相打架、欠证据、该牵未牵的记录；`orbit_five` 把一句话摊成输入、处理、输出、质疑、批判五线小票，不改记忆。
- **情绪天气**：可选从 Nebula 的 `mood-state.json` 同步到五颗星的大气；没有 Nebula 时只是默认天气。
- **五颗星的星图**：左侧栏 **轨道记忆**。显示日记、认识、笔记、轨道、相册五颗星的真实痕迹热度，轨道/星云体、主记忆星尘、证据、想起流水、关联线、可拖动节点、详情面板与时间星带。

## 安装

需要 DeepSeek Harness `0.3.0-rc.3` 或同一 minor 版本。宿主与界面都在同一个 npm 包里，无第三方运行依赖，不需要构建。

发布到 npm 后：

```sh
dsh plugin --profile desktop add dsh-orbit-memory
```

从 GitHub 安装：

```sh
dsh plugin --profile desktop add github:OWNER/dsh-orbit-memory
```

把 `OWNER` 换成仓库所有者，`desktop` 换成你的 profile 名。也可以把解包后的目录交给插件管理器的本地安装入口。

安装后在左侧栏打开 **轨道记忆**。新装默认是空轨道；先在对话里让助手记一条，或直接调用 `orbit_remember`。

## 工具

| 工具 | 用途 |
| --- | --- |
| `orbit_remember` | 记一条轨道；可带 `evidence`，可自动镜像到本机 Nebula |
| `orbit_recall` | 按词找轨道，相关度 × 热度排序；真被想起的轨道会加一点热 |
| `orbit_revisit` | 真回访一条，加热并记次数；满 5 次且有正证据才落地 |
| `orbit_evidence` | 给轨道补证据（user / artifact / self） |
| `orbit_nebula` | `shatter` 打碎、`link` 牵线、`reform` 重组、`bind` 绑定 Nebula 编号 |
| `orbit_refine` | 被想起过且有新正证据时改写记忆，并写回主记忆 |
| `orbit_digest` | 只读消化：冲突、欠证、该牵未牵 |
| `orbit_five` | 五线小票：输入、处理、输出、质疑、批判 |
| `orbit_mirror` | 挑最热但还欠正证据的一条来问一句 |
| `orbit_forget` | 让一条飞走。不物理删除，只是不再回来 |
| `orbit_weather` | 看五颗星各自的大气、情绪天气与气候 |
| `orbit_status` | 看条数、到点、注入、桥接、五线成票等运行状态 |

插件还会监听 `memory_find` / `memory_read` 的成功结果，命中轨道原句时回温；并在每次真人消息进入、回合收尾时更新按话浮现与五线账。

## 星图怎么用

- 五颗星各自按真实痕迹算热：日记/认识看文件修改时间，笔记看行首时间，轨道看诞生/回转/回访/证据/落地，相册看 `savedAt`。成功翻过 `wiki_open`、`memory_find` / `memory_read`、`list_photos` 也会留一笔记热痕迹。热只影响星图显示与公转周期，不改历史内容。
- 彗星是还在轨道上的记忆，紫色云团是星云体；按住可拖动，点一下打开详情（原文、证据、碎片、曾碎过、想起流水、牵连）。
- 底部时间星带按写入时刻排开，可拖动拨看当时已经存在的记忆，小点可点开。
- 搜索框同时筛轨道和主记忆星。主记忆星来自本机 Nebula 的五本账；已经按编号被轨道吸收的笔记不会重复亮。
- 界面只读：页面通过两个受宿主 admission 校验的只读本地路由取快照，不直接改数据。

## 数据和默认路径

默认跟随 DSH 的 `default` world：

| 键 | 默认位置 | 说明 |
| --- | --- | --- |
| `worldDir` | `~/.dsh/worlds/default` | 星图读的五种记忆所在 world |
| `dataDir` | `<worldDir>/room/orbit` | 轨道自己的 `orbits.json`、`events.jsonl`、桥状态等 |
| `nebulaDir` | `~/.dsh/nebula-mind/memory` | 可选的 Memory Nebula 数据目录 |
| `skyAccessFile` | `<dataDir 的同级 room>/sky/access.jsonl` | “被翻过”的本地流水 |

可在插件行的 `config` 里覆盖这些路径，例如：

```yaml
- insert:
    - id: orbit-memory
      name: dsh-orbit-memory
      config:
        worldDir: /path/to/your/dsh/world
```

`room/orbit/orbits.json` 是唯一主账本；`events.jsonl` 只增不改记审计；另外有 `nebula-bridge.json`、`five-log.jsonl`、`weather-state.json`。星图读取的日记、认识、笔记、相册是 DSH world 的可选周边布局，缺哪一本就显示为空/缺失，不影响轨道工具本身。

## 可选：和 Memory Nebula 一起用

不装 `dsh-nebula-mind` 时，轨道工具照常工作，只是不参与双向桥接。装了且存在上述目录时：

- `orbit_remember` 会把新轨道镜像进 Nebula 并自动绑定编号；`orbit_refine`、`orbit_revisit` 落地与 `orbit_nebula reform` 成功后也会写回。
- Nebula 的 `seen.jsonl` 被想起流水能按显式编号或高相似文本给对应轨道加温；它的 `conflicts.jsonl` 能把被取代的旧轨道碎成星云体。
- Nebula 的五本账会只读并进轨道这本账（去重、绑定、旧版标飞走），主记忆其余未吸收的条目在星图上显示为主星尘。
- 写回通过本机 Nebula 的 `python/xin.py add` 入口，不直接改它的账本。

桥接阈值较保守（文本匹配至少 0.86、至少 6 个字），宁可漏接也不误加热。桥状态损坏、账本读取故障时会报错并保留去重水位，不会把旧流水当新事重放。

## 边界与安全

- **纯本地、不联网**：插件不发任何网络请求。只有在检测到本机 Nebula 时才会启动本机 Python 做写回。
- **会写本地文件**：轨道数据、审计、星图翻页痕迹都在上述本地目录；星图页面本身只读。
- **关闭/卸载**：禁用插件后工具、自动浮现与定时器停止；卸载不会替你删掉已经写下的记忆。删除数据前请自己备份。
- **已验证范围**：在 Windows + DSH `0.3.0-rc.3` 上实跑过轨道核心、热重载、星图交互与本地只读路由。其他系统/版本没有实机验证；`engines.dsh` 只声明当前跑通的 minor。
- 星图五本书和 Nebula 桥属于可选集成；没有对应目录时这部分为空，不应当作核心功能失败。

## 开发与测试

```sh
node test/run-all.mjs
```

测试用临时目录写自己的轨道和 Nebula 副本，不碰真实数据。发布包只包含运行时文件（见 `package.json` 的 `files`），测试不进 npm 包。

## 许可

MIT。图标为本项目自绘。
