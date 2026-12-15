window.QUESTION_BANK = window.QUESTION_BANK || [];
window.QUESTION_BANK.push(
  {
    id: "M1-01",
    module: "M1",
    category: "看代码找坑",
    frequency: "必考 ⭐⭐⭐⭐⭐",
    title: "AI 写的接口自动重试脚本为什么会导致重复扣款与打挂服务？",
    scenario: "面试官把下面这段 AI 生成的接口重试代码推给你，不用你背语法重写，请你口述：这段代码直接拿去跑线上/预发自动化测试，藏着哪几个致命逻辑漏洞？正确逻辑该怎么定？",
    code: "def call_api(url, data):\n    for i in range(5):\n        try:\n            return requests.post(url, json=data)\n        except Exception:\n            continue",
    rubric: [
      { point: "不能无脑重试所有异常", desc: "只应重试网络超时、502/504、429 限流等临时故障，400 参数错/401 鉴权错重试毫无意义", keywords: ["400", "401", "状态码", "部分异常", "临时故障", "502", "429", "不能全重试", "区分异常"] },
      { point: "写接口非幂等会重复下单扣款", desc: "POST 支付/下单/扣配额等非幂等操作盲目重试会造成重复提交资损", keywords: ["幂等", "重复下单", "重复扣款", "重复提交", "资损", "写接口", "POST"] },
      { point: "缺少退避等待时间", desc: "失败后立刻 continue 瞬间狂发 5 次，相当于对故障服务做 DDOS 压垮下游", keywords: ["等待", "sleep", "退避", "间隔", "打挂", "压垮", "雪崩"] },
      { point: "没设 timeout 且未检查业务返回码", desc: "requests 没传 timeout 可能永久卡死，且 HTTP 500 不会抛异常需要主动判断 status_code", keywords: ["timeout", "超时", "卡死", "status_code", "返回码", "500不会抛异常", "吞掉异常"] }
    ],
    spokenAnswer: "先说结论：把所有报错都无脑连发重试，轻则打挂服务，重则造成重复扣款资损。\n1. 只重试临时故障：400 参数错、401 没权限重试没用，只该重试 429 限流或 502/504 超时。\n2. 写接口防重扣：POST 下单扣费没做幂等（防重复提交扣两次钱），绝不能自动重试。\n3. 必须加退避等待：失败立刻连发 5 次等于把故障服务压垮，必须加递增间隔。\n4. 设超时查状态码：不设 timeout 会卡死，且 HTTP 500 不会抛异常，得主动查 status_code。",
    followUp: {
      q: "如果业务确实要求支付/扣配额接口在超时后能安全重试，你会怎么让研发配合改？",
      a: "要求研发在请求头或参数里引入全局唯一的幂等键（Idempotency-Key / 请求单号），服务端通过 Redis 或数据库唯一索引记录该单号状态，重试进来直接返回上次处理结果，绝不重复扣款。"
    }
  },
  {
    id: "M1-02",
    module: "M1",
    category: "看代码找坑",
    frequency: "必考 ⭐⭐⭐⭐⭐",
    title: "批量生成异常用例时，为什么嵌套参数互相“串味污染”？",
    scenario: "团队用 AI 写了一段批量造接口异常用例的脚本，运行后发现后面几十条用例的 user.role 全被第一条用例改坏了，请看代码说出根因和修复逻辑。",
    code: "base = {'user': {'name': 'tom', 'role': 'admin'}, 'quota': 10}\ncases = []\nfor bad_role in ['', None, 'hacker']:\n    payload = dict(base)\n    payload['user']['role'] = bad_role\n    cases.append(payload)",
    rubric: [
      { point: "识别出浅拷贝漏洞", desc: "dict(base) 或 copy() 只是浅拷贝，只复制了最外层，内层字典 user 仍指向同一块内存", keywords: ["浅拷贝", "浅复制", "引用", "同一内存", "同一对象", "内层没复制", "共用"] },
      { point: "说明数据污染后果", desc: "循环里修改 payload['user']['role'] 会把 base 和之前放进 cases 的所有用例全改成最后一个值 hacker", keywords: ["污染", "覆盖", "串味", "全变", "最后一个", "改坏"] },
      { point: "给出深拷贝解法", desc: "必须使用 copy.deepcopy(base) 做深拷贝，彻底隔离每一条用例的嵌套结构", keywords: ["深拷贝", "deepcopy", "深复制", "彻底隔离", "独立副本"] },
      { point: "测试视角延伸：用例独立性原则", desc: "自动化用例之间绝不能共享可变全局数据，否则单跑通过、批量跑全挂", keywords: ["独立性", "隔离", "单跑", "批量", "全局变量", "相互影响"] }
    ],
    spokenAnswer: "先说结论：这是浅拷贝（只复制外壳、内层还共用数据）导致的用例互相污染，改用深拷贝就能解决。\n1. 根因是浅拷贝：dict(base) 只复制了最外层，内层 user 字典其实还指向内存里的同一对象。\n2. 导致全被覆盖：循环改 role 时会把 base 和前面塞进 cases 的用例全改坏，最后全变成 hacker。\n3. 改用深拷贝：直接用 copy.deepcopy(base) 给每条用例生成独立副本，谁改都不影响别人。\n4. 守住用例独立性：自动化绝不能共用可变全局变量，不然就会单跑全绿、批量一跑全挂。",
    followUp: {
      q: "除了字典浅拷贝，自动化测试里还有哪些常见的“用例互相污染”场景？",
      a: "常见还有：多个用例共用同一个测试账号导致互相顶号或余额扣成负数；前置用例改了全局配置开关未恢复；数据库脏数据没清理影响下一条列表计数断言。"
    }
  },
  {
    id: "M1-03",
    module: "M1",
    category: "看代码找坑",
    frequency: "必考 ⭐⭐⭐⭐⭐",
    title: "接口 JSON 断言直接写 expected == actual，有哪些隐蔽大坑？",
    scenario: "AI 帮写了一行接口结果比对代码 `assert resp.json() == expected_json`，上线跑 CI 后天天误报失败，有时候接口把布尔值改成了整数居然又漏测了，请讲清背后原理。",
    code: "expected = {'code': 0, 'is_vip': True, 'timestamp': 17000001}\nactual   = {'code': 0, 'is_vip': 1,    'timestamp': 17000099}\nassert actual == expected",
    rubric: [
      { point: "动态字段未忽略导致天天误报", desc: "timestamp、trace_id、request_id 等每次请求必变的字段不能直接全量等值比对", keywords: ["动态字段", "timestamp", "时间戳", "trace_id", "忽略", "每次都变", "误报"] },
      { point: "Python 中 True == 1 导致类型漏测", desc: "Python 里布尔是整数子类，True == 1 和 False == 0 为真，后端把布尔错改成数字 1 会被漏过", keywords: ["类型", "布尔", "True", "等于1", "漏测", "类型校验", "Schema"] },
      { point: "列表元素无序场景的误报", desc: "如果接口返回数组顺序不固定，直接 == 比对列表会因为顺序不同误报失败", keywords: ["顺序", "无序", "数组", "列表", "排序"] },
      { point: "正确断言分层逻辑", desc: "应做递归 Diff：支持黑名单忽略动态字段、严格校验字段类型（JSON Schema）、动态字段只校验格式非空", keywords: ["递归", "Diff", "JSON Schema", "格式校验", "非空", "契约"] }
    ],
    spokenAnswer: "先说结论：两个大 JSON 直接用双等号比对，线上既会因为动态字段天天误报，又会漏掉字段类型错误。\n1. 忽略动态字段：timestamp、trace_id 每次请求都变，直接比必然误报，只该验它非空且格式对。\n2. 严防布尔漏测：Python 里 True 等于 1，后端把布尔改成数字 1 会被漏测，必须上 JSON Schema 做类型校验。\n3. 处理无序数组：接口返回的列表如果不保序，直接比也会误报，要先按主键排序再对比。\n4. 改用分层 Diff：用递归 Diff 加忽略名单，既校验数据结构契约，又不误杀动态字段。",
    followUp: {
      q: "如果接口返回了文档里没约定的多余字段，你的自动化断言是应该报错还是放行？",
      a: "要看业务场景：对普通前后端向前兼容迭代，新增非敏感字段通常放行；但对严格对外 OpenAPI 或涉及隐私安全（防后端把内部密码/手机号字段意外透出）的接口，必须做白名单强校验并拦截报错。"
    }
  },
  {
    id: "M1-04",
    module: "M1",
    category: "看代码找坑",
    frequency: "高频 ⭐⭐⭐⭐",
    title: "用 f.readlines() 分析 10GB 线上日志为什么会把机器跑崩？",
    scenario: "同事让 AI 写了个统计线上服务报错日志的脚本，本地拿 1MB 测试文件跑得好好的，一放到测试机跑 10GB 真实日志直接把机器卡死重启了，问题出在哪？",
    code: "with open('server_10gb.log', 'r', encoding='utf-8') as f:\n    lines = f.readlines()\n    errors = [line for line in lines if 'ERROR' in line]",
    rubric: [
      { point: "readlines() 一次性加载全量进内存", desc: "把 10GB 文件全部读入内存列表，在 Python 里对象开销更大，瞬间触发内存溢出 OOM", keywords: ["一次性", "全量", "内存", "OOM", "撑爆", "爆内存", "readlines"] },
      { point: "列表推导式再次复制占用内存", desc: "如果报错行很多，生成新列表 errors 会二次吃光内存", keywords: ["列表", "二次", "复制", "占内存", "生成器"] },
      { point: "正确做法：逐行流式迭代读取", desc: "直接 for line in f: 一行一行读，读完统计完就释放当前行，内存占用恒定极低", keywords: ["逐行", "流式", "一行一行", "迭代器", "边读边处理", "for line in f"] },
      { point: "编码异常容错", desc: "线上日志常混入乱码字节，打开文件应加 errors='ignore' 防止中途 UnicodeDecodeError 中断", keywords: ["乱码", "编码", "ignore", "解码", "中断", "容错"] }
    ],
    spokenAnswer: "先说结论：一次性全读 10GB 日志会直接 OOM（内存撑爆），必须改逐行流式读。\n1. 别全量读内存：readlines 把 10GB 全加载成列表，Python 对象开销更大，瞬间爆内存。\n2. 别再二次拷贝：列表推导式再造一个 errors 列表，报错多时会把内存二次吃光。\n3. 改逐行流式读：直接 for line in f 一行一行边读边统计，百 G 日志也只占几兆内存。\n4. 加乱码容错：打开文件加 errors='ignore'，防止混入一条乱码就半路解码中断。",
    followUp: {
      q: "如果不仅要看 ERROR，还要把报错后紧跟着的 5 行堆栈信息一起抓出来，逐行读怎么实现？",
      a: "不需要回头重读：在 Linux 里直接用 grep -A 5 'ERROR' 最快；如果在 Python 脚本里，设一个倒计时计数器 remain = 0，遇到 ERROR 就把 remain 设为 5，接下来的 5 行边读边记录同时 remain 减 1。"
    }
  },
  {
    id: "M1-05",
    module: "M1",
    category: "看代码找坑",
    frequency: "高频 ⭐⭐⭐⭐",
    title: "为什么直接用字符串比较版本号 '1.10.0' > '1.2.0' 会判错？",
    scenario: "客户端强制升级测试脚本里，AI 写了 `if current_ver < min_ver: trigger_upgrade()`，结果 `1.10.0` 的新包一直被弹窗要求升级到 `1.2.0`，请讲清逻辑漏洞。",
    code: "current_ver = '1.10.0'\nmin_ver = '1.2.0'\nif current_ver < min_ver:\n    print('触发强制升级')",
    rubric: [
      { point: "字符串按字典序逐字符比较", desc: "字符串比较是逐个字符比 ASCII 码，第 3 位 '1' 小于 '2'，所以 '1.10.0' 被误判为小于 '1.2.0'", keywords: ["字典序", "ASCII", "逐字符", "按字符", "1小于2", "字符串比较"] },
      { point: "正确逻辑：按点切分转整数逐段比", desc: "用小数点拆分成数字段列表，把每一段转成整数 int 后从左往右逐段对比", keywords: ["切分", "split", "转整数", "int", "逐段", "数字比较"] },
      { point: "处理版本号段数不等长边界", desc: "如 1.0.0 与 1.0 或 1 对比时，短的一方缺失位应按 0 补齐，视为相等", keywords: ["不等长", "补零", "补0", "长度不同", "1.0.0"] },
      { point: "特殊后缀边界考量", desc: "实际发版常见 1.2.0-beta、v1.2.0 前缀或带空格，比对前需做清洗约定", keywords: ["beta", "alpha", "后缀", "前缀", "v开头", "清洗", "空格"] }
    ],
    spokenAnswer: "先说结论：字符串比大小是按字符逐个比，不是按数字大小比，版本号必须切分成整数再逐段对比。\n1. 字典序的坑：字符串按 ASCII 逐字符比，第 3 位字符 '1' 小于 '2'，所以 1.10.0 被误判成旧版本。\n2. 切分转整数比：用小数点 split 切开，把每段转成 int 整数，从左往右逐段比数字大小。\n3. 补齐不等长位：像 1.0.0 和 1.0 段数不等长，短的那边缺位按补 0 处理，两者才算相等。\n4. 清洗特殊前后缀：发版常带 v 开头、空格或 -beta 后缀，比对前要先清洗并专门测这些边界。",
    followUp: {
      q: "除了版本号，业务测试中还有哪些字段如果当成字符串排序/比较会出严重 Bug？",
      a: "最常见的是金额字符串（'100' < '20'）、未补零的日期（'2026-10-1' < '2026-2-1'）以及自增 ID 字符串，都是典型的类型错用陷阱。"
    }
  },
  {
    id: "M1-06",
    module: "M1",
    category: "看代码找坑",
    frequency: "高频 ⭐⭐⭐⭐",
    title: "在循环遍历列表的同时删除元素，为什么会漏删一半脏数据？",
    scenario: "数据清洗脚本想把列表中所有无效的空字符串删掉，AI 写了下面这段代码，结果 `['', '', 'ok']` 跑完居然还剩一个空字符串，请解释原因。",
    code: "items = ['', '', 'ok', '']\nfor x in items:\n    if x == '':\n        items.remove(x)",
    rubric: [
      { point: "遍历时修改原列表导致下标错位", desc: "删掉第 0 个元素后，后面的元素集体往前挪一位，但循环指针继续往后走到下标 1，直接跳过了原本第 1 个元素", keywords: ["下标", "索引", "错位", "跳过", "前移", "往前挪", "修改原列表"] },
      { point: "给出正确解法：新建过滤列表", desc: "不要原地删，遍历原列表把合法的非空元素放进新列表（或列表推导式）返回", keywords: ["新列表", "过滤", "新建", "不原地删", "保留合法"] },
      { point: "备选解法：倒序遍历或遍历副本", desc: "也可以遍历 items[:] 副本，或者从列表末尾倒着往前删就不会影响前面下标", keywords: ["倒序", "副本", "拷贝", "切片"] },
      { point: "测试场景联想", desc: "这种 Bug 在前端批量勾选删除、后台批量清理过期任务脚本里极高频，必须造连续两个待删元素紧挨着的用例才能测出来", keywords: ["连续", "相邻", "批量删除", "紧挨着", "边界用例"] }
    ],
    spokenAnswer: "先说结论：边遍历边删原列表会让下标错位跳过元素，千万别原地删，改成新建列表过滤才安全。\n1. 下标错位漏删：删掉第 0 个元素后，后面的集体往前挪一位，循环指针却直接走到第 1 位，把紧挨着的漏掉了。\n2. 新建列表过滤：最稳妥是不原地删，遍历原列表只把合法非空元素放进新列表返回。\n3. 倒序或遍历副本：如果非要原地改，就遍历它的切片副本，或者从末尾倒序往前删，不影响前面下标。\n4. 必测相邻用例：测批量删除功能时，一定要造连续两条待删数据紧挨着的边界用例抓这种 Bug。",
    followUp: {
      q: "如果是遍历字典（dict）的过程中删除键值对，Python 会怎样？",
      a: "比列表更直接，Python 会直接抛出 RuntimeError（dictionary changed size during iteration）报错中断，必须先用 list(d.keys()) 拿出键的副本再遍历删除。"
    }
  },
  {
    id: "M1-07",
    module: "M1",
    category: "看代码找坑",
    frequency: "高频 ⭐⭐⭐⭐",
    title: "Python 函数默认参数写 `cases=[]`，为什么第二次调用还带着第一次的脏数据？",
    scenario: "面试官展示下面这段测试结果收集函数，问你：为什么分别调了两次，第二次返回的结果里居然夹杂着第一次的数据？",
    code: "def collect_errors(err, bucket=[]):\n    bucket.append(err)\n    return bucket\n\nprint(collect_errors('E1'))  # ['E1']\nprint(collect_errors('E2'))  # 居然输出 ['E1', 'E2']！",
    rubric: [
      { point: "默认参数只在函数定义时创建一次", desc: "Python 中默认参数 bucket=[] 在函数加载定义时只初始化一次，不会每次调用重新新建空列表", keywords: ["定义时", "只创建一次", "只初始化一次", "不会新建", "共用"] },
      { point: "可变对象在多次调用间持续累积", desc: "列表、字典属于可变对象，每次 append 都在往同一个内存列表里追加，导致数据跨调用泄漏", keywords: ["可变对象", "列表", "字典", "累积", "泄漏", "污染", "同一个"] },
      { point: "标准修复写法：默认设为 None", desc: "把参数默认值写成 bucket=None，在函数体第一行写 if bucket is None: bucket = []", keywords: ["None", "判断None", "函数内部", "重新初始化"] },
      { point: "代码审查警觉性", desc: "审查 AI 生成的 Python 工具函数时，凡是看到 def xxx(a=[], b={}): 都要第一时间拦下来改掉", keywords: ["代码审查", "评审", "拦截", "禁止", "默认空列表"] }
    ],
    spokenAnswer: "先说结论：Python 默认参数只在定义时建一次，写空列表会导致数据串味，必须改成默认 None。\n1. 只初始化一次：函数加载定义时 bucket=[] 只建一次，后面再调用不会重新给你新建空列表。\n2. 可变对象污染：列表和字典都是可变对象，每次 append 都往同一个列表里累积，数据直接跨调用泄漏。\n3. 标准改法用 None：把默认值改成 bucket=None，在函数内部判断如果是 None 再重新初始化空列表。\n4. 代码评审必拦：审 AI 写的工具函数，看到默认空列表或空字典直接拦截改掉。",
    followUp: {
      q: "如果默认参数是数字 `count=0` 或字符串 `name=''`，会有这个问题吗？",
      a: "不会，因为整数、字符串、元组在 Python 里是不可变对象，修改它们不会污染默认值本身；只有 list、dict、set 这类可变容器才会踩坑。"
    }
  },
  {
    id: "M1-08",
    module: "M1",
    category: "看代码找坑",
    frequency: "必考 ⭐⭐⭐⭐⭐",
    title: "计费 / Token 费用自动化断言 `0.1 + 0.2 == 0.3` 为什么报错失败？",
    scenario: "AI 产品的按 Token 计费接口测试中，脚本断言 `assert cost_a + cost_b == 0.3`（其中 `cost_a=0.1, cost_b=0.2`）竟然报 AssertionError 失败了，这是怎么回事？生产与测试该怎么处理金额？",
    code: "cost_a = 0.1\ncost_b = 0.2\nassert cost_a + cost_b == 0.3  # AssertionError!",
    rubric: [
      { point: "二进制浮点数精度丢失原理", desc: "计算机底层用二进制表示小数，0.1 和 0.2 在二进制下是无限循环小数，相加结果是 0.30000000000000004", keywords: ["二进制", "浮点", "精度", "精度丢失", "0.30000000000000004", "无限循环"] },
      { point: "金额计算/断言必须用 Decimal 或整型“分”", desc: "涉及钱和配额精算，后端和测试应使用 Decimal('0.1') 字符串构造，或者统一转成最小单位整数（分/厘）计算", keywords: ["Decimal", "分", "整数", "字符串", "精确计算"] },
      { point: "非金融指标允许误差范围比对", desc: "如果是模型评分、耗时等非金额浮点指标，断言应使用误差容忍如 pytest.approx() 或 abs(a-b) < 1e-6", keywords: ["误差", "approx", "容忍", "差值", "abs", "阈值"] },
      { point: "6年+测试经验：必测 0.01 与四舍五入规则", desc: "计费测试除了防浮点坑，还要明确财务舍入规则（四舍五入 vs 银行家舍入 vs 向上取整）", keywords: ["四舍五入", "取整", "舍入", "0.01", "分账", "对账"] }
    ],
    spokenAnswer: "先说结论：二进制存小数天生有精度误差，算钱绝不能用浮点，必须用 Decimal 或整数“分”。\n1. 二进制精度丢失：0.1 加 0.2 在二进制里是无限循环小数，结果带尾数，直接等值比必挂。\n2. 算钱用 Decimal：金额或 Token 计费，用字符串构造 Decimal 精确计算，或转整数“分”来算。\n3. 普通小数容误差：模型打分、耗时这类非金额指标，用 pytest.approx 或差值阈值来比。\n4. 核对舍入规则：测计费还要盯死 0.01 边界和四舍五入、向上取整，防止对账不平。",
    followUp: {
      q: "如果研发在数据库 MySQL 里把金额字段类型建成了 FLOAT 或 DOUBLE，你评审表结构时会怎么提？",
      a: "坚决打回！MySQL 存金额必须用 DECIMAL(10, 2) 定点数类型，或者用 BIGINT 存整数“分”，绝不能用 FLOAT/DOUBLE。"
    }
  },
  {
    id: "M1-09",
    module: "M1",
    category: "看代码找坑",
    frequency: "高频 ⭐⭐⭐⭐",
    title: "压测脚本循环调 `requests.get()` 几千次，为什么端口耗尽且登录态老丢？",
    scenario: "用 AI 写了个循环调 5000 次接口的脚本，跑了一半报大量 `Cannot assign requested address` 且每次都要重新登录，请看代码指出架构问题。",
    code: "for i in range(5000):\n    resp = requests.get('https://api.demo.com/v1/profile', headers=headers)",
    rubric: [
      { point: "未复用 TCP 连接导致频繁三次握手/四次挥手", desc: "每次 requests.get() 都新建独立连接用完就关，产生大量 TIME_WAIT 耗尽本机临时端口且极慢", keywords: ["复用", "连接", "TCP", "三次握手", "TIME_WAIT", "端口耗尽", "长连接", "Keep-Alive"] },
      { point: "应使用 requests.Session() 会话对象", desc: "Session 底层自带连接池（HTTP Keep-Alive），既能复用连接大幅提速，又能自动保存和携带 Cookie", keywords: ["Session", "连接池", "Cookie", "会话", "自动携带"] },
      { point: "HTTPS 重复 TLS 握手开销巨大", desc: "每次新建 HTTPS 连接都要重做加密握手，极大拉低客户端发压能力", keywords: ["HTTPS", "TLS", "SSL", "握手", "性能", "开销"] },
      { point: "资源释放规范", desc: "建议配合 with requests.Session() as s: 确保脚本结束时安全关闭连接池", keywords: ["with", "关闭", "释放", "资源"] }
    ],
    spokenAnswer: "先说结论：裸调请求每次都新建连接，会耗光端口还丢登录态，必须用 Session 复用。\n1. 未复用 TCP 连接：每次都重走三次握手，留下海量 TIME_WAIT 把本机端口耗尽。\n2. 用 Session 池化：循环外建 requests.Session()，自带长连接池提速，还能自动携带 Cookie。\n3. 省掉 TLS 握手：HTTPS 每次重建都要重做加密握手，复用连接能大幅拉高发压性能。\n4. 规范释放资源：用 with 写法包住 Session，跑完自动关闭连接池释放资源。",
    followUp: {
      q: "如果在高并发压测中，客户端本机端口还是不够用，除了复用连接还能怎么解决？",
      a: "调整压测机内核参数允许 TIME_WAIT 复用、扩大本地临时端口范围，或者使用分布式压测（多台施压机如 Locust Master-Worker 模式）分摊发压。"
    }
  },
  {
    id: "M1-10",
    module: "M1",
    category: "看代码找坑",
    frequency: "高频 ⭐⭐⭐⭐",
    title: "多线程并发跑自动化用例，共用一个全局 Token 刷新为什么会互相踢下线？",
    scenario: "团队用多线程同时跑 200 条接口用例，共用一个测试账号的 Token。跑了 15 分钟 Token 过期时，几十个线程同时报 401 并去调登录接口刷新 Token，结果用例大面积失败，原因是什么？",
    code: "if resp.status_code == 401:\n    GLOBAL_TOKEN = login_and_get_token()\n    retry_request()",
    rubric: [
      { point: "并发竞态条件（同时触发多次登录）", desc: "几十个线程同时收到 401，同时去调登录接口，导致新 Token 反复把前一个 Token 顶掉失效", keywords: ["并发", "竞态", "同时登录", "顶掉", "互踢", "覆盖", "失效"] },
      { point: "核心解法：加互斥锁 + 双重检查", desc: "刷新 Token 前必须加锁（Lock），抢到锁的第一个线程去登录刷新，后面排队的线程进来发现 Token 已经更新就直接用新的，不再重复登录", keywords: ["锁", "Lock", "互斥锁", "排队", "双重检查", "只刷新一次"] },
      { point: "更优解：提前在后台定时刷新或账号池隔离", desc: "在 Token 过期前 5 分钟主动预刷新，或者给并发线程分配独立测试账号池彻底避免互踢", keywords: ["提前刷新", "账号池", "隔离", "多账号", "预刷新"] },
      { point: "测试视角：这也是一道真实线上安全并发用例", desc: "不仅自动化框架会踩这个坑，真实 App 前端同时发 5 个接口遇到 Token 过期同样要测“无感单次刷新”", keywords: ["前端", "无感刷新", "App", "真实业务", "并发用例"] }
    ],
    spokenAnswer: "先说结论：这是多线程并发竞态（大家同时抢着干同一件事）导致互相顶号，要加互斥锁或用账号池隔离。\n1. 并发同时登录互踢：Token 过期瞬间几十个线程同时报 401 去登录，新 Token 反复把前一个顶失效。\n2. 加锁加双重检查：刷新前加互斥锁 Lock，抢到锁的只刷新一次，后面排队的发现已换新就直接复用。\n3. 账号池或提前刷新：工程上更好是配多账号池按线程隔离，或者过期前后台提前刷新。\n4. 顺手测真实前端：App 并发发请求遇过期，同样要设计并发用例测前端能不能无感单次刷新。",
    followUp: {
      q: "怎么专门设计测试用例去测前端 App 的“Token 过期无感刷新”功能有没有做好？",
      a: "把测试账号 Token 有效期临时改成 30 秒，过期瞬间在页面触发同时并发发出 5 个接口请求，抓包检查：1) 后端刷新接口是不是只被调用了 1 次；2) 5 个业务接口是否全部自动重放成功、页面没弹登录框。"
    }
  },
  {
    id: "M1-11",
    module: "M1",
    category: "看代码找坑",
    frequency: "必考 ⭐⭐⭐⭐⭐",
    title: "Pytest 里 `fixture(scope='session')` 和 `function` 用反了会出什么事故？",
    scenario: "面试官看你简历写了用过 Pytest 做接口自动化，问你：平时 AI 帮你写的 `conftest.py` 里，fixture 的作用域（function / class / module / session）到底起什么作用？用错了会怎样？",
    code: "@pytest.fixture(scope='session')\ndef test_order():\n    order_id = create_order()\n    yield order_id\n    delete_order(order_id)",
    rubric: [
      { point: "讲清作用域生命周期区别", desc: "function 是每条用例都重新执行一次，session 是整个测试套件从头到尾只执行一次", keywords: ["每条用例", "一次", "整个", "全局", "生命周期", "作用域", "session", "function"] },
      { point: "yield 前后代表前置准备与后置清理", desc: "yield 之前是 setup 造数据/登录，yield 之后是 teardown 无论用例成败都会执行的清理动作", keywords: ["yield", "前置", "后置", "清理", "setup", "teardown", "回收"] },
      { point: "指出代码中用错 session 的后果", desc: "把会修改状态的订单数据设成 session 级，第一条用例把订单取消或支付后，后面依赖该订单的用例全挂", keywords: ["状态", "污染", "影响后面", "改坏", "取消", "全挂"] },
      { point: "正确分工原则", desc: "只读且耗时的操作（如登录拿 Token、连数据库连接）放 session；会被用例修改的业务数据（如订单）放 function", keywords: ["登录", "Token", "数据库连接", "只读", "耗时", "业务数据", "隔离"] }
    ],
    spokenAnswer: "先说结论：把会被修改的订单数据设成 session 作用域，会导致用例间状态互相污染、后面全挂。\n1. 区分作用域周期：function 是每条用例重新跑一次，session 是整套测试从头到尾只跑一次。\n2. yield 管准备与清理：yield 前面做前置造数据，后面做后置清理，哪怕用例失败也会照常回收。\n3. 订单用 session 必挂：第一条用例把订单支付或取消后，后面复用同一订单的用例状态全错。\n4. 动静分离原则：登录拿 Token、连数据库连接这类只读耗时操作放 session，业务数据放 function 隔离。",
    followUp: {
      q: "如果用例执行到一半断言失败报错了，yield 后面的 delete_order 清理代码还会执行吗？",
      a: "会的，Pytest 保证了只要 yield 之前的 setup 成功，哪怕用例主体抛异常失败，yield 后面的 teardown 清理代码依然会执行；但如果 setup 自己就报错了，yield 后面则不会执行。"
    }
  },
  {
    id: "M1-12",
    module: "M1",
    category: "底层逻辑口述",
    frequency: "必考 ⭐⭐⭐⭐⭐",
    title: "Pytest 数据驱动（parametrize）与失败重跑机制原理口述",
    scenario: "面试官问：你平时用 AI 生成 Pytest 接口自动化，如果要用同一套测试逻辑跑 50 组不同的输入数据和期望结果，Pytest 是怎么做到数据与代码分离的？偶发网络抖动怎么配置失败重跑？",
    code: "@pytest.mark.parametrize('query, expect_code', [\n    ('正常提问', 200),\n    ('', 400),\n    ('超长文本'*5000, 413)\n])\ndef test_chat(query, expect_code):\n    ...",
    rubric: [
      { point: "parametrize 自动裂变为独立用例", desc: "装饰器会把列表里的每组数据动态生成一条独立测试用例，互不干扰，单条失败不影响其余数据继续执行", keywords: ["独立", "裂变", "动态生成", "互不影响", "继续执行", "数据驱动"] },
      { point: "外部化管理测试数据（YAML/JSON/CSV）", desc: "真实项目不会把 50 组数据硬编码在代码里，而是抽离到 YAML/JSON/Excel 文件读取后传给 parametrize，方便不懂代码的成员也能维护用例", keywords: ["YAML", "JSON", "Excel", "CSV", "抽离", "分离", "外部文件", "维护"] },
      { point: "配合 ids 参数让测试报告可读", desc: "通过 ids 指定每条数据的中文用例名，否则报告里只显示乱码或索引看不懂哪条挂了", keywords: ["ids", "报告", "可读", "中文名", "定位"] },
      { point: "失败重跑插件与防掩盖真 Bug", desc: "通过 pytest-rerunfailures 插件配置 --reruns 重跑缓解环境抖动，但必须监控“重跑才通过的抖动用例（Flaky Test）”，不能靠重跑掩盖偶现真 Bug", keywords: ["rerun", "重跑", "插件", "抖动", "Flaky", "掩盖", "偶现"] }
    ],
    spokenAnswer: "先说结论：parametrize 把数据裂变成独立用例实现分离，重跑只抗抖动、绝不掩盖真 Bug。\n1. 自动裂变独立用例：每组参数动态生成独立用例，某组挂了不影响后面继续执行，不会像 for 循环半路中断。\n2. 测试数据外部抽离：实际项目把数据放到 YAML 或 JSON 外部文件，不懂代码也能轻松维护。\n3. 配 ids 让报告可读：加上 ids 给每组数据起中文名，报告里一眼就能定位哪条场景挂了。\n4. 盯紧重跑抖动用例：用 rerun 插件抗环境抖动，但要统计 Flaky 抖动榜单，绝不掩盖偶现真 Bug。",
    followUp: {
      q: "为什么不直接在一条 test 函数里写个 for 循环跑 50 组数据，非要用 parametrize？",
      a: "因为在函数里写 for 循环，一旦第 5 组 assert 失败就会直接抛出异常中断整个函数，后面 45 组数据根本没跑就被跳过；而且测试报告里只会统计成 1 条用例，无法精准统计通过率和针对单条失败用例重跑。"
    }
  },
  {
    id: "M1-13",
    module: "M1",
    category: "看代码找坑",
    frequency: "必考 ⭐⭐⭐⭐⭐",
    title: "AI 写的异步并发压测脚本，为什么 100 并发跑得和单线程一样慢？",
    scenario: "你想压测大模型接口 100 并发，让 AI 写了个 Python `asyncio` 异步脚本，结果跑 100 个耗时 1 秒的请求居然花了整整 100 秒（完全没并发），看代码找出致命逻辑错在哪。",
    code: "async def send_one(url):\n    time.sleep(1)\n    return requests.get(url)\n\nasync def main():\n    tasks = [send_one(url) for _ in range(100)]\n    await asyncio.gather(*tasks)",
    rubric: [
      { point: "在异步协程中混用了同步阻塞库", desc: "time.sleep 和 requests.get 都是同步阻塞调用，会霸占整个事件循环线程，别人全得干等它结束", keywords: ["同步", "阻塞", "time.sleep", "requests", "事件循环", "霸占", "卡死", "假并发"] },
      { point: "解释异步并发的核心原理", desc: "协程并发靠的是“等待网络返回时主动交出控制权（await）让别的请求先发”，必须全链路使用异步库", keywords: ["交出控制权", "让出", "await", "切换", "等待IO", "非阻塞"] },
      { point: "给出正确替换方案", desc: "把 time.sleep 换成 await asyncio.sleep()，把 requests 换成支持异步的 httpx.AsyncClient 或 aiohttp", keywords: ["asyncio.sleep", "httpx", "aiohttp", "异步客户端", "替换"] },
      { point: "测试验证手段", desc: "验证压测脚本是不是真并发，最简单的方法是看 100 个 1 秒接口的总耗时是否接近 1~2 秒而不是 100 秒", keywords: ["总耗时", "验证", "1秒", "100秒", "真并发"] }
    ],
    spokenAnswer: "先说结论：异步协程里混用了同步阻塞库，等于写了个“假并发”，必须全链路换成异步库。\n1. 同步库卡死循环：time.sleep 和 requests 都是同步阻塞的，霸占整个事件循环，后面全干等。\n2. 异步靠等待切走：协程并发核心是等待 IO 时用 await 交出控制权，让别的请求先发。\n3. 换真异步客户端：等待换 await asyncio.sleep，发请求换 httpx 或 aiohttp 异步客户端。\n4. 看总耗时验并发：跑 100 个 1 秒接口，总耗时接近 1 秒才算真并发，100 秒就是假的。",
    followUp: {
      q: "既然多线程也能并发，为什么大模型压测和评测脚本越来越倾向用异步协程（asyncio）而不是开 500 个线程？",
      a: "大模型接口属于极典型的 IO 密集型且单次等待时间极长（几秒到几十秒），开几百上千个线程内存开销大、上下文切换耗 CPU；而协程极其轻量，单进程就能轻松维持几千个并发流式连接。"
    }
  },
  {
    id: "M1-14",
    module: "M1",
    category: "看代码找坑",
    frequency: "高频 ⭐⭐⭐⭐",
    title: "跑 2000 条大模型评测集时直接 `asyncio.gather` 全并发，会发生什么事故？",
    scenario: "上面那道题改成了真正的异步 `httpx`，于是你兴冲冲地把 2000 条评测题一次性 `asyncio.gather(*tasks)` 全部发给大模型网关，3 秒钟后几乎全军覆没报 429 和连接超时，怎么改逻辑？",
    code: "tasks = [call_llm_async(q) for q in dataset_2000]\nresults = await asyncio.gather(*tasks)",
    rubric: [
      { point: "无并发上限打爆网关限流（429）与连接数", desc: "瞬间发出 2000 个请求直接触发大模型 API 的 RPM/TPM 限流，或耗尽本机文件句柄与内存", keywords: ["限流", "429", "并发上限", "RPM", "TPM", "打爆", "连接数", "瞬间"] },
      { point: "核心解法：引入信号量（Semaphore）控制最大并发度", desc: "比如设 Semaphore(20)，保证同一时刻最多只有 20 个请求在飞，完成一个再放行下一个", keywords: ["信号量", "Semaphore", "控制并发", "限速", "排队", "池子", "最大并发"] },
      { point: "断点续跑与分批落盘", desc: "2000 条评测跑一半断网或报错，如果全攒在内存最后一起写文件会全白跑，必须每跑完一条就追加写入 JSONL 并支持跳过已跑 ID", keywords: ["断点续跑", "落盘", "JSONL", "追加", "白跑", "中途失败", "保存进度"] },
      { point: "单条异常隔离", desc: "gather 默认某一条抛异常会直接打断全部任务，必须传 return_exceptions=True 或在单条任务内部 try-except 兜底", keywords: ["异常隔离", "单条失败", "return_exceptions", "不影响其他", "try"] }
    ],
    spokenAnswer: "先说结论：一把发 2000 个请求会瞬间触发 429 限流打爆网关，必须控并发、做隔离、加续跑。\n1. 瞬间打爆限流：2000 并发同时发会撞碎 RPM/TPM 限流，直接报 429 或耗光连接数。\n2. 信号量控并发：用 Semaphore 把最大并发锁在 10~20 个，跑完一个再放行下一个。\n3. 单条异常隔离：任务内部 try 兜底或开 return_exceptions，防止一条超时把整批带崩。\n4. 实时落盘续跑：跑完一条就追加写 JSONL，断网重跑直接跳过已跑 ID，不白烧钱。",
    followUp: {
      q: "除了控制并发数（Concurrency），大模型 API 还有按分钟 Token 总数限流（TPM），评测脚本怎么适配？",
      a: "可以引入令牌桶限速器（Token Bucket），或者在收到 429 响应时优先读取响应头里的 Retry-After 字段按服务端指示的时间休眠重试。"
    }
  },
  {
    id: "M1-15",
    module: "M1",
    category: "看代码找坑",
    frequency: "必考 ⭐⭐⭐⭐⭐",
    title: "为什么解析大模型返回的 JSON 时直接 `json.loads()` 经常崩掉？",
    scenario: "你用 LLM-as-a-Judge 让大模型按 JSON 格式返回打分，结果跑 100 条评测总有 8 条报 `JSONDecodeError` 导致脚本崩溃，请看模型实际返回内容说出防坑清洗逻辑。",
    code: "raw = '''好的，综合评估如下：\n```json\n{\"score\": 4, \"reason\": \"回答准确\",}\n```\n希望有帮助！'''\ndata = json.loads(raw)  # JSONDecodeError!",
    rubric: [
      { point: "大模型喜欢自带废话前后缀与 Markdown 围栏", desc: "模型常在 JSON 外面套 ```json ... ``` 或加“好的，如下”等自然语言，导致标准 json.loads 解析失败", keywords: ["Markdown", "```", "围栏", "代码块", "前后缀", "废话", "多余文字"] },
      { point: "末尾多余逗号或单引号语法不规范", desc: "如 \"回答准确\",} 里的尾逗号不符合严格 JSON 标准，需正则清洗或用 json-repair 修复", keywords: ["逗号", "尾逗号", "单引号", "格式不规范", "清洗", "修复", "json-repair"] },
      { point: "三步容错提取逻辑 + 异常兜底", desc: "先提取代码块或最外层 {}，再清理尾逗号，最后放 try-except 里解析失败记录为格式违规而非让整个评测任务崩溃", keywords: ["提取", "最外层", "try", "兜底", "不崩溃", "格式违规"] },
      { point: "从源头治本：开启 Structured Outputs / JSON Mode", desc: "调模型 API 时启用 response_format JSON Schema 强约束模式，把格式错误率压到极低", keywords: ["JSON Mode", "Structured Outputs", "Schema", "强约束", "源头", "response_format"] }
    ],
    spokenAnswer: "先说结论：大模型常带 Markdown 围栏和脏标点，直接解析必崩，要“源头约束+容错提取”。\n1. 常带废话代码块：模型爱在 JSON 外套 ```json 围栏或加客套前后缀，直接解析必报错。\n2. 语法常多尾逗号：输出常多出尾逗号或单引号，得先清洗或用 json-repair 修复。\n3. 容错提取加兜底：抠出最外层大括号再包 try 兜底，失败标为格式违规，绝不崩脚本。\n4. 开启源头强约束：调 API 直接开 JSON Mode 或 Structured Outputs 锁死格式。",
    followUp: {
      q: "如果模型因为 max_tokens 设太小，JSON 输出到一半被硬生生截断了（缺了右括号），评测系统应该自动补全还是判失败？",
      a: "在业务功能测试或评测里应该直接判失败并告警！因为截断意味着信息丢失或参数配置过小，偷偷补全反而掩盖了线上截断 Bug。"
    }
  },
  {
    id: "M1-16",
    module: "M1",
    category: "看代码找坑",
    frequency: "必考 ⭐⭐⭐⭐⭐",
    title: "SSE 流式接口自动化测试，为什么把“半截断掉的回答”误判成了通过？",
    scenario: "同事写了个测大模型 SSE 流式输出的脚本，只要收到了文本块且 HTTP 状态码是 200 就判用例通过，结果线上频繁出现“回答说到一半突然中断”被客户投诉，脚本漏测了什么？",
    code: "resp = requests.post(url, json=body, stream=True)\nassert resp.status_code == 200\nchunks = [line for line in resp.iter_lines() if line]\nassert len(chunks) > 0",
    rubric: [
      { point: "SSE 协议下 HTTP 200 只代表通道建连成功", desc: "流式推送一旦开始，头信息就已经返回 200 了，中途大模型推理崩溃或超时也不会变成 HTTP 500", keywords: ["200", "建连", "头信息", "中途崩溃", "不会变500", "通道"] },
      { point: "必须校验结束标志 [DONE] 与 finish_reason", desc: "必须检查最后一个包是否正常收到 data: [DONE] 结束符，且 finish_reason 应为 stop 而非 length（被截断）或 error", keywords: ["DONE", "结束符", "finish_reason", "stop", "length", "截断", "完整"] },
      { point: "校验分片内容非空与流内错误事件", desc: "流式过程中服务端常通过 event: error 或 JSON 里的 error 字段报错，脚本必须逐帧解析内容", keywords: ["error", "逐帧", "解析", "报错事件", "内容"] },
      { point: "校验首字延迟 TTFT 与帧间超时", desc: "不仅要测总时长，还要断言首字返回时间以及两个分片之间不能卡顿超过阈值", keywords: ["首字", "TTFT", "卡顿", "帧间", "超时", "延迟"] }
    ],
    spokenAnswer: "先说结论：SSE 返回 HTTP 200 只代表连上了，防半截断流必须逐帧解析并查结束标志。\n1. 200 不代表成功：流式建连头信息先回 200，中途模型崩了或超时也不会变 500。\n2. 逐帧查流内报错：服务端常在流里塞 error 事件包，脚本必须逐帧解析内容，不能只看有数据。\n3. 核对结束与截断：末尾必须收到 [DONE] 结束符，且 finish_reason 是 stop 而非 length 截断。\n4. 卡死首字与卡顿：还要断言首字延迟 TTFT 和帧间超时，防止吐字卡死。",
    followUp: {
      q: "用户反馈前端页面看到模型“吐字一卡一卡的，最后整段瞬间蹦出来”，大概率是哪个环节的问题？",
      a: "极有可能是中间代理网关（如 Nginx）开启了缓冲（proxy_buffering on），把流式数据攒够缓冲区大小才一次性发给前端，需要关掉 Nginx 缓冲并加 X-Accel-Buffering: no 响应头。"
    }
  },
  {
    id: "M1-17",
    module: "M1",
    category: "看代码找坑",
    frequency: "高频 ⭐⭐⭐⭐",
    title: "只断言 HTTP 200 漏掉全部业务软报错，完整的接口断言应该有哪几层？",
    scenario: "国内大量后端接口即使业务逻辑报错（如余额不足、权限拦截），HTTP 状态码依然统一返回 200，只在 JSON 体里写 `{\"code\": 40003, \"msg\": \"余额不足\"}`。一套合格的自动化断言应该分哪几层？",
    code: "resp = session.post(url, json=payload)\nassert resp.status_code == 200  # 仅此一行",
    rubric: [
      { point: "第一层：协议与响应时间断言", desc: "HTTP 状态码符合预期（200/201/4xx）且接口响应耗时在 SLA 阈值内", keywords: ["状态码", "协议", "耗时", "响应时间", "SLA"] },
      { point: "第二层：业务错误码与结构契约断言", desc: "断言业务 code == 0/success，且返回体符合预期 JSON Schema 字段类型结构", keywords: ["业务码", "code", "Schema", "结构", "字段类型", "msg"] },
      { point: "第三层：核心业务数据值校验", desc: "核对关键业务字段计算结果是否正确（如扣减后的余额、返回列表条数与筛选条件一致）", keywords: ["业务数据", "数值", "计算", "准确", "内容"] },
      { point: "第四层：数据落库/状态副作用校验（闭环）", desc: "对写接口不能只信接口嘴上说“成功”，还要查数据库或再调查询接口确认数据真的落库生效", keywords: ["落库", "数据库", "查询验证", "副作用", "闭环", "真成功"] }
    ],
    spokenAnswer: "先说结论：只断言 HTTP 200 是假自动化，业务报错常包在 200 里，断言必须分四层验到底。\n1. 协议与耗时：先验 HTTP 状态码符合预期，再卡住响应耗时没超 SLA。\n2. 业务码与结构：校验返回体里的业务 code 正常，且 JSON 字段类型符合 Schema 结构。\n3. 核心业务数据：核对关键数值计算是否准确，比如扣完后的余额、列表条数对不对。\n4. 查库验真落库：写接口不能只信嘴上返回成功，必须再调查询接口或查数据库，确认数据真落库才算完。",
    followUp: {
      q: "接口自动化直接连数据库查表校验，有什么缺点？什么情况下不建议直连数据库？",
      a: "缺点是和底层表结构强耦合，研发一改字段名或分库分表，自动化脚本就全挂；且很多微服务跨团队不开放数据库直连权限。优先通过公开的查询接口验证闭环，只在核心资金/对账或无查询接口时查库。"
    }
  },
  {
    id: "M1-18",
    module: "M1",
    category: "看代码找坑",
    frequency: "高频 ⭐⭐⭐⭐",
    title: "正则提取贪婪匹配 `.*` 把两段 JSON 吞并成一段导致解析失败",
    scenario: "模型输出里包含两段提示信息：`第1步：{\"a\": 1}，第2步：{\"b\": 2}`。AI 写了个正则 `re.findall(r'\\{.*\\}', text)` 想把两段 JSON 分别抠出来，结果只抠出 1 个大字符串解析报错了，为什么？",
    code: "text = '第1步：{\"a\": 1}，第2步：{\"b\": 2}'\nmatches = re.findall(r'\\{.*\\}', text)\n# 结果竟是 ['{\"a\": 1}，第2步：{\"b\": 2}']",
    rubric: [
      { point: "识别正则默认“贪婪匹配”机制", desc: ".* 会尽可能往后多吃字符，直接从第一个左括号吞到全篇最后一个右括号", keywords: ["贪婪", "尽量多", "吞并", "最后一个", ".*"] },
      { point: "给出非贪婪匹配改法", desc: "在量词后面加问号变成 .*?（非贪婪/懒惰匹配），遇到第一个匹配的右括号就收手", keywords: ["非贪婪", "懒惰", "问号", ".*?", "最短"] },
      { point: "指出正则解析嵌套 JSON 的先天局限", desc: "如果 JSON 内部还有嵌套大括号，简单 .*? 依然会提前截断出错，此时应改用括号栈计数或专用解析器", keywords: ["嵌套", "局限", "提前截断", "栈", "解析器"] },
      { point: "日志与大模型输出提取防坑意识", desc: "涉及多行文本时注意 . 默认不匹配换行符（需加 re.S 或 [\\s\\S]），且上线前必须用多段嵌套脏数据验证正则", keywords: ["多行", "换行", "re.S", "多段", "脏数据"] }
    ],
    spokenAnswer: "先说结论：正则 .* 默认贪婪匹配会把两段 JSON 吞成一段，简单改 .*?，复杂嵌套改用栈。\n1. 贪婪模式吞并：.* 会尽量多吃字符，直接从第一个左括号吞到全文最后一个右括号。\n2. 加问号变非贪婪：改成 .*? 非贪婪模式，遇到第一个右括号就收手，就能把两段拆开。\n3. 嵌套结构别硬写正则：如果 JSON 里面还有嵌套大括号，.*? 会提前截断出错，要改用括号栈或专用解析器。\n4. 防跨行和多段脏数据：跨行文本要加 re.S 匹配换行，上线前拿多段脏数据测一遍。",
    followUp: {
      q: "正则写得不好除了提取错，在服务端高并发下还可能引发什么安全性能问题？",
      a: "灾难性回溯（ReDoS 正则拒绝服务攻击）：复杂嵌套量词的正则遇到特定构造的恶意长字符串时，CPU 会陷入指数级回溯直接飙到 100% 卡死服务。"
    }
  },
  {
    id: "M1-19",
    module: "M1",
    category: "看代码找坑",
    frequency: "高频 ⭐⭐⭐⭐",
    title: "AI 评测脚本算 Precision / Recall / F1 时为什么线上突然报除零崩溃？",
    scenario: "评测内容审核模型时，AI 写了一段算精确率和召回率的代码。某天模型版本退化，对测试集里 100 条违规样本全部误判成了“正常”（全预测为 0），结果评测流水线直接报 `ZeroDivisionError` 挂了，怎么改？",
    code: "precision = tp / (tp + fp)\nrecall = tp / (tp + fn)\nf1 = 2 * precision * recall / (precision + recall)",
    rubric: [
      { point: "定位分母为 0 的触发场景", desc: "当模型全预测为 0 时 tp=0 且 fp=0，计算 precision 分母为 0；同理全为负样本或 precision+recall=0 时算 F1 也会除零崩溃", keywords: ["分母为0", "除零", "ZeroDivisionError", "全预测为0", "tp+fp"] },
      { point: "所有除法前必须做分母零值保护", desc: "判断分母 > 0 才相除，否则安全返回 0.0 并输出告警日志", keywords: ["判断", "保护", "返回0", "安全", "大于0", "告警"] },
      { point: "理解 Precision（防误杀）与 Recall（防漏放）业务含义", desc: "精确率看抓出来的对不对，召回率看真坏人漏放了多少，样本极度不均衡时绝不能只看总准确率 Accuracy", keywords: ["误杀", "漏放", "误报", "漏报", "不均衡", "Accuracy"] },
      { point: "评测异常结果要触发 CI 阻断而非静默归零", desc: "防崩溃返回 0.0 后，不能静默放过发版，模型全猜 0 必须触发严重质量退化门禁报警", keywords: ["阻断", "门禁", "退化", "不能静默", "报警"] }
    ],
    spokenAnswer: "先说结论：模型全猜 0 会触发除零崩溃，除法前要加保护，且指标归零必须阻断发版。\n1. 定位除零场景：样本全预测为 0 时 tp 和 fp 都是 0，算精确率分母为 0，算 F1 同样会崩。\n2. 除法前加保护：所有除法先判断分母大于 0 再除，否则安全返回 0 并打告警日志。\n3. 盯紧业务指标：审核场景样本极不均衡，不能只看总准确率 Accuracy，要分清防误杀（精确率）和防漏放（召回率）。\n4. 触发门禁阻断：指标跌到 0 说明模型严重退化，必须触发 CI 门禁报警阻断发版。",
    followUp: {
      q: "风控/安全审核场景和垃圾邮件拦截场景，分别是 Recall 更重要还是 Precision 更重要？",
      a: "涉黄涉政安全审核或重大金融欺诈通常是 Recall（宁可误杀人工复核，绝不能漏放上线）；而给 VIP 用户推送广告或拦截正常客户邮件则更看重 Precision（尽量别误杀打扰正常用户）。"
    }
  },
  {
    id: "M1-20",
    module: "M1",
    category: "看代码找坑",
    frequency: "高频 ⭐⭐⭐⭐",
    title: "测试脚本操作数据库后没放 `finally` 清理，导致预发环境垃圾数据堆满",
    scenario: "自动化用例先往数据库插了一条测试用户，中间断言失败直接抛出异常退出了，最后一句清理数据的代码根本没执行，久而久之预发环境脏数据爆满，请讲清正确工程规范。",
    code: "def test_create_user():\n    uid = db.insert_user('test_001')\n    resp = call_api(uid)\n    assert resp['status'] == 'active'  # 这里一旦失败，下一行永不执行\n    db.delete_user(uid)",
    rubric: [
      { point: "断言失败会直接中断函数跳过后续清理代码", desc: "assert 抛出 AssertionError 后函数立即退出，写在末尾的 delete 根本执行不到", keywords: ["中断", "跳过", "执行不到", "抛出异常", "assert"] },
      { point: "用 try...finally 或 Pytest fixture yield 兜底清理", desc: "把清理动作放进 finally 块或 fixture 的 yield 之后，确保无论用例成败都会回收脏数据", keywords: ["finally", "yield", "fixture", "teardown", "兜底", "无论成败"] },
      { point: "测试数据加专属标识前缀与前置清理", desc: "测试账号/数据统一带特定前缀（如 autotest_）和唯一时间戳，甚至在测试前也做幂等清理，防止上次断电残留", keywords: ["前缀", "标识", "时间戳", "唯一", "断电", "残留"] },
      { point: "环境隔离意识", desc: "自动化绝不能在未隔离的生产库里直接删改，必要时使用事务回滚、独立测试库或影子表", keywords: ["隔离", "事务回滚", "测试库", "影子表", "生产环境"] }
    ],
    spokenAnswer: "先说结论：断言失败会直接中断跳过末尾清理，清理逻辑必须放 finally 或 yield 里兜底。\n1. 失败跳过清理：中间 assert 抛出异常后函数立刻退出，后面的 delete 根本执行不到。\n2. 用后置机制兜底：把清理放进 finally 或 Pytest fixture 的 yield 后面，保证无论成败都回收。\n3. 加专属前缀标识：测试数据统一带 autotest_ 前缀和时间戳，方便清理断电残留。\n4. 严守环境隔离：绝不在生产环境乱删数据，优先用独立测试库、影子表或事务回滚。",
    followUp: {
      q: "如果测试失败了，有时候研发需要保留现场脏数据去排查原因，清理和留现场怎么平衡？",
      a: "可以加一个命令行开关（如 --keep-on-fail），日常 CI 流水线默认全清理，只有本地调试排查难复现 Bug 时开启保留现场；同时优先把失败瞬间的请求入参、响应和关键库表快照自动打进测试报告附件里，比留脏数据更干净。"
    }
  }
);
