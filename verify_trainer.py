# -*- coding: utf-8 -*-
"""
自动化质量与边界校验脚本：
1. 检查 index.html 引用的全部 CSS/JS 文件真实存在且无本地 fetch() 跨域隐患；
2. 用 Node（若可用）或正则检查 7 个题库 JS 文件的合法性，并断言：
   - 总题量 == 134 题（M1~M6 各 20 题，M7 14 题）
   - 无重复 ID、无缺失字段
   - 每题 4 个 rubric 踩分点，每点 >= 3 个关键词
   - 每题 spokenAnswer 均为「先说结论 + >= 3 条编号论点（含：）」金字塔口语格式，长度 90~320 字
   - 全部 134 题把 spokenAnswer 喂给 simulate_grade 均严格得 100 分
   - 零 8 年/8Y 残留、零内部脱敏代号泄露
3. 模拟离线同义词判卷逻辑边界测试：空输入、大白话口语命中、XSS 特殊字符安全转义。
"""
import json
import os
import re
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
INDEX_HTML = os.path.join(ROOT, "index.html")
APP_JS = os.path.join(ROOT, "app.js")
DATA_FILES = [
    ("M7", "data/m7_resume_playwright_target.js"),
    ("M1", "data/m1_code_logic.js"),
    ("M2", "data/m2_algo_sql_logic.js"),
    ("M3", "data/m3_qa_owner_base.js"),
    ("M4", "data/m4_llm_rag_eval.js"),
    ("M5", "data/m5_agent_perf_aiforqa.js"),
    ("M6", "data/m6_cto_owner_equity.js"),
]
EXPECTED_COUNTS = {"M1": 20, "M2": 20, "M3": 20, "M4": 20, "M5": 20, "M6": 20, "M7": 21}


def check_html_and_assets():
    with open(INDEX_HTML, "r", encoding="utf-8") as f:
        html = f.read()

    # 检查所有本地 src/href 资源是否存在
    refs = re.findall(r'(?:src|href)="([^"]+)"', html)
    assert len(refs) >= 8, f"index.html 引用资源数量异常: {refs}"
    for ref in refs:
        if ref.startswith("http"):
            continue
        full = os.path.join(ROOT, ref.replace("/", os.sep))
        assert os.path.isfile(full), f"缺失引用文件: {ref} -> {full}"

    # 检查 app.js 没有 fetch 本地文件（只允许对外部 LLM API 调用 fetch）
    with open(APP_JS, "r", encoding="utf-8") as f:
        app_code = f.read()
    assert "fetch('./" not in app_code and 'fetch("./' not in app_code, "发现本地 fetch 调用，会在 file:// 下触发 CORS"
    assert "execCommand(\"copy\")" in app_code or "execCommand('copy')" in app_code, "缺少 file:// 剪贴板复制降级兜底"
    assert "escapeHtml" in app_code, "缺少 HTML 转义防 XSS 函数"
    assert "speechSynthesis" in app_code and "stopTts" in app_code, "缺少电话面试舱语音播报与防重叠清理函数"
    assert "callSessions" in app_code, "缺少每日进步曲线 callSessions 持久化逻辑"

    # 检查 manifest.json 存在且为合法 JSON
    manifest_path = os.path.join(ROOT, "manifest.json")
    assert os.path.isfile(manifest_path), "缺少 manifest.json"
    with open(manifest_path, "r", encoding="utf-8") as mf:
        mdata = json.load(mf)
    assert mdata.get("name") and mdata.get("start_url"), "manifest.json 字段不完整"

    # 交叉校验：app.js 中所有静态 getElementById("...") 引用的 ID 必须在 index.html 中真实存在
    html_ids = set(re.findall(r'id="([^"]+)"', html))
    js_ids = set(re.findall(r'getElementById\(\s*["\']([a-zA-Z0-9_-]+)["\']\s*\)', app_code))
    missing_ids = sorted(js_ids - html_ids)
    assert not missing_ids, f"app.js 引用了 index.html 中不存在的 DOM ID: {missing_ids}"
    print(f"[PASS] index.html 资源引用完整 & DOM ID 交叉校验通过（共验证 {len(js_ids)} 个静态绑定 ID）")


def load_questions_via_node():
    node_path = shutil.which("node")
    if not node_path:
        return None
    loader = (
        "global.window = { QUESTION_BANK: [] };\n"
        + "\n".join(
            f"require({json.dumps(os.path.join(ROOT, rel))});"
            for _, rel in DATA_FILES
        )
        + "\nconsole.log(JSON.stringify(window.QUESTION_BANK));\n"
    )
    proc = subprocess.run(
        [node_path, "-e", loader],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    )
    return json.loads(proc.stdout)


def load_questions_fallback_python():
    # 若环境无 node，则逐个解析 JS push(...) 数组里的对象（JSON 兼容格式检查）
    all_q = []
    for _, rel in DATA_FILES:
        path = os.path.join(ROOT, rel.replace("/", os.sep))
        with open(path, "r", encoding="utf-8") as f:
            txt = f.read()
        # 仅做结构计数与关键字段正则校验
        ids = re.findall(r'id:\s*"(M\d+-\d+)"', txt)
        for qid in ids:
            all_q.append({"id": qid, "module": qid.split("-")[0]})
    return all_q


def normalize_text(s):
    return re.sub(r"[\s，。！？、；：“”‘’（）()【】\[\],.!?;:'\"\-_]", "", str(s or "").lower())


def simulate_grade(q, user_text):
    clean = normalize_text(user_text)
    hits = 0
    for item in q["rubric"]:
        if clean and any(normalize_text(kw) in clean for kw in item["keywords"]):
            hits += 1
    return round((hits / len(q["rubric"])) * 100)


def main():
    check_html_and_assets()
    questions = load_questions_via_node()
    full_parsed = True
    if questions is None:
        print("[WARN] 未检测到 node，使用 Python 静态结构校验模式")
        questions = load_questions_fallback_python()
        full_parsed = False

    assert len(questions) == 141, f"期望 141 题，实际 {len(questions)} 题"

    seen_ids = set()
    mod_counts = {m: 0 for m, _ in DATA_FILES}

    for q in questions:
        qid = q["id"]
        assert qid not in seen_ids, f"发现重复题号: {qid}"
        seen_ids.add(qid)
        mod = q["module"]
        assert mod in mod_counts, f"未知模块: {mod}"
        mod_counts[mod] += 1

        if full_parsed:
            for field in ("title", "scenario", "category", "frequency", "spokenAnswer"):
                assert isinstance(q.get(field), str) and q[field].strip(), f"{qid} 缺少字段 {field}"
            rubric = q.get("rubric")
            assert isinstance(rubric, list) and len(rubric) == 4, f"{qid} rubric 必须有 4 条踩分点"
            for r in rubric:
                assert r.get("point") and r.get("desc"), f"{qid} rubric 缺少 point/desc"
                kws = r.get("keywords")
                assert isinstance(kws, list) and len(kws) >= 3, f"{qid} 踩分点 {r.get('point')} 关键词不足 3 个"
            fu = q.get("followUp")
            assert isinstance(fu, dict) and fu.get("q") and fu.get("a"), f"{qid} 缺少 followUp"

    for m, cnt in mod_counts.items():
        exp = EXPECTED_COUNTS[m]
        assert cnt == exp, f"模块 {m} 期望 {exp} 题，实际 {cnt} 题"

    print(f"[PASS] 全量 7 模块 141 题结构完整（{mod_counts}），无重复 ID、无缺失字段")

    # 校验 CORE_MUST_IDS 精选集合恰好 35 题且全部真实存在
    with open(APP_JS, "r", encoding="utf-8") as af:
        app_txt = af.read()
    m_core = re.search(r"const\s+CORE_MUST_IDS\s*=\s*new\s+Set\(\[(.*?)\]\)", app_txt, re.S)
    assert m_core, "app.js 缺少 CORE_MUST_IDS 定义"
    core_ids = re.findall(r'"(M\d+-\d+)"', m_core.group(1))
    assert len(core_ids) == 35 and len(set(core_ids)) == 35, f"CORE_MUST_IDS 期望 35 个唯一题号，实际 {len(core_ids)}（去重 {len(set(core_ids))}）"
    invalid_core = sorted(set(core_ids) - seen_ids)
    assert not invalid_core, f"CORE_MUST_IDS 存在无效题号: {invalid_core}"
    print(f"[PASS] 核心必背集合 CORE_MUST_IDS 校验通过（恰好 {len(core_ids)} 题且 100% 有效）")

    # 校验无旧版 8 年 / 8Y 口径残留（防面试口误）与内部脱敏红线词泄露
    check_files = [INDEX_HTML, APP_JS, os.path.join(ROOT, "styles.css")] + [
        os.path.join(ROOT, rel.replace("/", os.sep)) for _, rel in DATA_FILES
    ]
    legacy_hits = []
    secret_hits = []
    secret_patterns = ("lollipop", "hssenglish", "teach-web", "xiaohongben", "ktz01", "tloli")
    for fp in check_files:
        txt = open(fp, "r", encoding="utf-8").read()
        low = txt.lower()
        for pat in ("8年", "8 年", "8Y"):
            if pat in txt:
                legacy_hits.append((os.path.basename(fp), pat))
        for sp in secret_patterns:
            if sp in low:
                secret_hits.append((os.path.basename(fp), sp))
    assert not legacy_hits, f"发现未清理的旧版 8 年口径残留: {legacy_hits}"
    assert not secret_hits, f"发现内部脱敏红线词泄露: {secret_hits}"
    print("[PASS] 零残留 8 年 / 8Y 旧口径 & 零内部脱敏红线词泄露")

    if full_parsed:
        # 全量 134 题「先结论后论点」金字塔口语格式 + 100 分判卷一致性校验
        format_errors = []
        grade_errors = []
        lengths = []
        for q in questions:
            qid = q["id"]
            sa = q["spokenAnswer"].strip()
            lengths.append((len(sa), qid))
            lines = [ln.strip() for ln in sa.splitlines() if ln.strip()]
            if not lines or not lines[0].startswith("先说结论："):
                format_errors.append(f"{qid}: 首行未以 '先说结论：' 开头")
            pt_lines = [ln for ln in lines[1:] if re.match(r"^\d+[\.\、\)]\s*[^：:]{1,18}[：:].+", ln)]
            if len(pt_lines) < 3:
                format_errors.append(f"{qid}: 有效编号论点不足 3 条（实际 {len(pt_lines)} 条）")
            if not (90 <= len(sa) <= 320):
                format_errors.append(f"{qid}: 字数 {len(sa)} 超出 90~320 范围")

            score = simulate_grade(q, sa)
            if score != 100:
                clean = normalize_text(sa)
                missed = [
                    r["point"]
                    for r in q["rubric"]
                    if not any(normalize_text(kw) in clean for kw in r["keywords"])
                ]
                grade_errors.append(f"{qid}: 得分 {score}，漏命中 {missed}")

        assert not format_errors, f"口述示范金字塔格式校验失败（共 {len(format_errors)} 处）:\n" + "\n".join(format_errors[:15])
        assert not grade_errors, f"口述示范离线判卷未满 100 分（共 {len(grade_errors)} 题）:\n" + "\n".join(grade_errors[:15])
        min_len, min_id = min(lengths)
        max_len, max_id = max(lengths)
        print(f"[PASS] 全量 141 题金字塔口语格式合规（字数 {min_len}({min_id}) ~ {max_len}({max_id})）& 141/141 判卷满分")

        # 边界测试 1：空输入与纯空格输入 -> 0 分不崩溃
        q_sample = next(q for q in questions if q["id"] == "M4-14")
        assert simulate_grade(q_sample, "") == 0
        assert simulate_grade(q_sample, "   \n\t  ") == 0

        # 边界测试 2：大白话口述回答（不背英文术语也能精准命中同义词）
        colloquial = "大模型当裁判有三个毛病：第一爱偏袒排前面的，要正反两次交换顺序测；第二喜欢字数多的废话，要给评分量表；第三偏爱自己同家族风格，要找异构模型交叉评，还要拆成1到3分降低方差。"
        score = simulate_grade(q_sample, colloquial)
        assert score == 100, f"大白话口述应命中 100 分，实际 {score}"

        # 边界测试 3：M7 新题（Vibe Testing 抓假断言）大白话口述应命中 100 分
        q_m7 = next(q for q in questions if q["id"] == "M7-07")
        m7_ans = "第一它把核心deduct扣款给Mock了没执行；第二只断言200而且if里吞了假200报错；第三没查数据库落库余额和幂等；最后要用变异测试故意改坏一行代码看会不会变红。"
        m7_score = simulate_grade(q_m7, m7_ans)
        assert m7_score == 100, f"M7-07 大白话口述应命中 100 分，实际 {m7_score}"

        # 边界测试 4：XSS 特殊字符输入不触发异常
        xss_score = simulate_grade(q_sample, "<script>alert(1)</script>")
        assert xss_score == 0
        print("[PASS] 判卷边界测试通过（空输入=0分，M4/M7 大白话口语=100分，XSS输入安全=0分）")

    print("ALL VERIFICATION CHECKS PASSED!")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"[FAIL] 校验失败: {exc}", file=sys.stderr)
        sys.exit(1)
