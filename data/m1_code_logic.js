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
    spokenAnswer: "这段代码我一眼能看出四个大坑：第一，它捕获了所有异常无脑重试，但像 400 参数错、401 没权限这种错重试一万次也没用，而且 requests 收到 500 状态码其实不会抛异常，代码根本没拦住；第二，POST 往往是下单、扣费这类写接口，没确认服务端做幂等控制就盲目重试，极易造成重复扣款资损；第三，失败后直接 continue 没加退避等待时间，等于故障时瞬间补刀打挂服务；第四，请求没设 timeout 超时时间，网络一卡住整个测试进程就死锁了。正确逻辑是加超时、只针对 429/502/504 等临时错误重试、加递增等待，并对非幂等写接口禁止自动重试。",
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
    spokenAnswer: "这是自动化造数据脚本里最经典的一个隐蔽坑——浅拷贝污染。代码里的 dict(base) 只拷贝了最外层字典，里面嵌套的 user 字典其实还是指向内存中同一个对象。所以每次循环改 payload['user']['role'] 时，实际上把 base 自己和之前已经塞进 cases 里的用例全覆盖了，最后 3 条用例里的 role 全变成了最后的 hacker。修复逻辑很简单，用深拷贝 copy.deepcopy(base) 为每条用例生成彻底隔离的独立副本。从测试原则上说，用例间绝不能共享可变测试数据，否则就会出现单跑全绿、批量一跑就莫名其妙失败的假报错。",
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
    spokenAnswer: "直接拿两个大 JSON 做双等号比对，在实际项目里基本没法用，主要有三个坑：第一，像 timestamp、trace_id 这种每次请求都在变的动态字段，不配置忽略名单就会天天误报，对这类字段应该只校验它存在且格式合法；第二，Python 语言有个隐蔽坑，True == 1 是成立的，如果后端把布尔字段错改成了数字 1，普通双等号会放过去导致线上前端解析崩溃，必须校验严格数据类型或上 JSON Schema 契约校验；第三，如果接口返回的数组本来就不保序，直接比对也会误报，需要先按主键排序再做字段级递归 Diff。",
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
    spokenAnswer: "根因非常明确：f.readlines() 会试图把 10GB 的文件一次性全部塞进内存里变成一个大列表，Python 对象的内存占用比原文件还要大，机器内存瞬间就被撑爆触发 OOM 卡死。正确的工程逻辑是改成流式逐行处理——直接用 for line in f 一行一行往下读，每读一行判断有没有 ERROR 并更新计数器，处理完这一行内存就立刻释放，哪怕 100GB 的日志也只占几兆内存。另外作为老测试，我还会加上 errors='ignore' 防止日志里夹杂一条乱码字符把跑了两小时的脚本中途搞崩。",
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
    spokenAnswer: "因为字符串比较走的是字典序（按字符 ASCII 码从左往右一个字一个字比），比到第三位时字符 '1' 比字符 '2' 小，程序就直接判定 '1.10.0' 小于 '1.2.0' 了，根本不会把 '10' 当成一个整数看。正确逻辑必须先按小数点切开，把每一段都转成整数再逐段比较；而且还要处理段数不一样长的边界，比如 '1.0.0' 和 '1'，短的那边后面要当成 0 补齐才算相等。真到发版测试时，我还会重点测带 v 前缀、带 -beta/-rc 测试版后缀以及两位数版本号跨越这几个边界。",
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
    spokenAnswer: "这是编程里经典的“边遍历边修改原列表导致索引跳过”Bug。当循环删掉第 0 个空字符串时，原来排第 1 的那个空字符串往前挪到了第 0 位，但循环的内部指针不管这些，下一步直接去读新的第 1 位（也就是 'ok'），于是第二个空字符串就被完美漏掉了。正确做法绝对不要原地删，而是新建一个空列表，把符合条件的合法元素放进去；或者遍历它的副本。作为测试，平时测批量删除功能时，一定要专门造“连续两条待删除数据紧挨在一起”的用例，一眼就能把研发这种代码 Bug 揪出来。",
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
    spokenAnswer: "这是 Python 最出名的坑之一：函数的默认参数只会在函数被定义的那一瞬间创建一次，而不是每次调用都重新给你建个新列表。因为列表是可变对象，第一次调用往里塞了 E1，第二次没传 bucket 时它用的还是上次那个列表，结果就成了 ['E1', 'E2']，测试数据直接串味。标准改法是把默认参数改成 bucket=None，然后在函数里面判断如果是 None 再新建一个空列表。平时我审 AI 帮我写的测试辅助函数时，只要看到参数里写了等于空列表或空字典，都会直接让它改成 None。",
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
    spokenAnswer: "这是因为计算机底层用二进制存储浮点数，0.1 和 0.2 转成二进制都是无限循环小数，存在天然精度误差，加起来其实是 0.30000000000000004，直接拿双等号比 0.3 必然报错。解决逻辑分两种场景：第一，只要涉及钱、充值、Token 扣费，绝不能用普通 float 浮点数算，后端和测试脚本都要用字符串初始化的 Decimal 做精确十进制运算，或者直接统一放大成整数“分”来算；第二，如果是模型打分、接口耗时这类普通小数，用误差范围比对（比如 pytest.approx 或差值小于 0.0001）。另外测计费我还会专门核对舍入规则，防止一分钱对账平不了。",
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
    spokenAnswer: "问题在于直接裸调 requests.get() 每次都会新建一个独立的 TCP 和 HTTPS 连接，请求完就关掉，循环 5000 次不仅反复做 TCP 和 TLS 握手拖慢速度，还会在本机留下成千上万个 TIME_WAIT 状态的连接把系统临时端口耗光；同时它不会自动保留服务端下发的 Cookie。正确做法是用 requests.Session() 创建一个会话对象放循环外面，它底层会自动开启连接池复用长连接，而且自动帮你管理 Cookie 和公共请求头，性能和稳定性完全不是一个量级。",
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
    spokenAnswer: "这是典型的多线程并发竞态问题。Token 过期的那一秒，几十个并发线程同时拿到 401，大家一起冲去调登录接口，如果服务端是单点互踢机制，后登录拿到的新 Token 会瞬间把前面线程刚拿到的 Token 顶失效，于是大家连环报错。解决逻辑有两层：第一，在刷新 Token 的代码段加一把互斥锁，并做双重检查——只有抢到锁的第一个线程去重新登录，后面等锁的线程发现 Token 已经被别人换新了就直接拿去重发；第二，从测试工程上更好的是准备一个测试账号池按线程隔离，或者在过期前提前静默刷新。",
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
    spokenAnswer: "Pytest 的 fixture 核心就管两件事：前置准备和后置清理，yield 前面造数据、yield 后面负责用例跑完清理环境。它的 scope 决定了存活周期：function 是每跑一条用例就重新造一次、清一次；session 是整套几百条用例从头到尾只跑一次。上面这段代码把“创建订单”设成了 session 级是个大坑——只要第一条用例把这个订单支付了或者取消了，后面所有复用这个 order_id 的用例全都会因为状态不对而挂掉。正确原则是：耗时且只读的资源（比如登录鉴权、初始化 DB 连接）放 session 提速；会被修改状态的业务数据必须放 function 保证每条用例干净隔离。",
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
    spokenAnswer: "Pytest 做数据驱动靠的是 @pytest.mark.parametrize，它的好处是能把数据列表里的每一组参数自动裂变成一条完全独立的用例——就算第 2 组数据断言失败了，第 3 到第 50 组依然会完整跑完，不会像写普通 for 循环那样挂在半路。实际落地时我们会把测试数据抽到 YAML 或 JSON 文件里和代码解耦，再配上 ids 参数让报告清晰显示每条中文场景名。至于网络抖动，可以用 pytest-rerunfailures 插件配重跑次数，但作为 6 年+ 测试我会专门拉一份“靠重跑才通过的 Flaky 用例榜单”，定期排查根因，绝不让重跑把真正的偶现并发 Bug 掩盖过去。",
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
    spokenAnswer: "这是用 AI 写异步压测脚本最容易踩的“假并发”大坑。Python 的 asyncio 异步协程本质是单线程切换——就像一个服务员同时照看 100 桌客人，某桌点完菜在等上菜时，服务员赶紧去给下一桌点菜。但代码里用了同步阻塞的 time.sleep 和 requests.get，相当于服务员站在第一桌旁边死等菜炒完才肯走，后面 99 桌全被堵死了，所以 100 个请求花了 100 秒。正确改法是把里面的等待和发请求全部换成真正的异步写法：await asyncio.sleep 和 aiohttp 或 httpx 异步客户端，并在前面加 await 让出控制权。",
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
    spokenAnswer: "一次性把 2000 个异步请求同时发射出去，等于拿评测脚本去攻击自己的大模型网关，瞬间就会触发 429 限流或者把连接池打爆。工程上跑批量大模型评测有三个必须加的保护机制：第一，加一个并发控制器（比如 asyncio.Semaphore 信号量），把同时在途的请求严格锁在 10 到 20 个；第二，单条请求内部做好异常捕获隔离，别因为 1 条超时把整批 2000 条全带崩；第三，最关键的是做断点续跑——每跑完一条就实时追加写到 JSONL 结果文件里，哪怕跑到第 1800 条断网了，重跑时也能自动跳过已完成的数据，绝不浪费几百块的 Token 费。",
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
    spokenAnswer: "大模型本质是概率生成文本，哪怕 Prompt 里千叮咛万嘱咐只输出 JSON，它还是经常在外面包一层 ```json 代码块、前后加两句客套话，或者在最后一个字段后面多打一个逗号，直接调 json.loads 肯定崩。我们在评测脚本里处理这个问题的标准逻辑分两步：治标是写一个容错解析器——先用正则把代码块或者最外层大括号抠出来、清掉末尾多余逗号，再包一层 try-except，实在解析不了就给这条标上“格式遵循失败”，绝不能让一条脏输出把整批评测搞崩；治本则是调用模型 API 时直接开启 JSON Mode 或 Structured Outputs 强格式约束。",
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
    spokenAnswer: "这是测流式大模型接口最经典的一个盲区：SSE 协议在连接刚建立时就会先返回 HTTP 200，哪怕后面模型推理到一半显存爆了或者超时断连，HTTP 状态码依然是 200，所以只断言 200 和 chunks 大于 0 完全兜不住半截断流！正确的校验逻辑必须逐帧解析流数据：第一，检查中途有没有夹杂 error 事件包；第二，检查末尾是不是正常收到了结束标志（比如 [DONE]）；第三，最关键的是检查 finish_reason 字段——必须是正常结束 stop，如果是 length 说明被最大长度硬截断了；第四，顺带卡住首字延迟 TTFT 和中途卡顿超时。",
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
    spokenAnswer: "只断言 HTTP 200 属于典型的“假自动化”，因为很多后端业务报错也会包在 HTTP 200 里返回。我带团队定接口自动化标准时，要求必须做四层断言：第一层校验 HTTP 状态码和响应耗时；第二层校验业务错误码（比如 code == 0）和 JSON Schema 字段结构类型；第三层校验核心业务数据值算得对不对；第四层也是 6 年+ 测试最看重的——对创建、修改、扣费这类写接口，绝不能只信接口返回的 success，必须再调一次查询接口或查数据库，验证数据确实落库、状态真的变更了才算闭环。",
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
    spokenAnswer: "这是因为正则表达式里的 .* 默认是“贪婪模式”，它会拼命往后吞，直接从第 1 个左大括号一路吞到整段话最后一个右大括号，把中间的中文和两个 JSON 全包在了一起。简单场景下只要加个问号改成非贪婪模式 .*?，它遇到第一个右大括号就会收手。不过还要注意两点：一是如果内容跨行，点号默认不匹配换行符，得开多行标志；二是如果 JSON 里面自己还嵌套了大括号，纯正则本来就不擅长处理嵌套结构，应该改用栈匹配大括号配对来精准截取。",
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
    spokenAnswer: "因为当模型偷懒把所有样本都预测成 0 时，TP 和 FP 全是 0，分母 (tp + fp) 等于 0 直接触发除零异常；算 F1 时如果精确率和召回率都是 0 也会崩。写评测统计脚本时，所有除法前都必须做分母是否为 0 的防御判断，分母为 0 就安全返回 0.0。但更重要的是后面的质量治理逻辑：脚本防崩溃之后，F1 跌成 0 必须立刻触发红线阻断发版并告警，而且在安全审核这种负样本极少的场景，绝不能只盯总准确率 Accuracy，必须盯死召回率 Recall 防止把违规内容漏放出去。",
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
    spokenAnswer: "这段代码只要中间 assert 断言失败抛出异常，函数就会立刻退出，写在最后那一行的 delete_user 永远不会执行，跑一个月预发环境全是僵尸测试数据。标准的测试工程做法是把清理逻辑放进 try...finally 的 finally 块里，或者直接交给 Pytest 的 fixture yield 后置清理机制，保证不管用例通过还是挂掉，脏数据都能稳稳回收。另外我还会要求所有自动化造的数据都带上统一的专属前缀和随机后缀，既方便一键扫除历史残留，又能一眼区分哪些是压测/自动化数据、哪些是真实业务数据。",
    followUp: {
      q: "如果测试失败了，有时候研发需要保留现场脏数据去排查原因，清理和留现场怎么平衡？",
      a: "可以加一个命令行开关（如 --keep-on-fail），日常 CI 流水线默认全清理，只有本地调试排查难复现 Bug 时开启保留现场；同时优先把失败瞬间的请求入参、响应和关键库表快照自动打进测试报告附件里，比留脏数据更干净。"
    }
  }
);
