#!/usr/bin/env python3
"""public/fallback-data.json 생성 스크립트.

GitHub Pages(정적 호스팅)에서 Cloudflare Workers 프록시가 없거나 응답이 없을 때
화면이 비지 않도록, 세 데이터셋의 스냅숏을 정적 JSON으로 만든다.

- 기업마당(중소기업 지원사업 공고): data/app.db 의 dfp_e4e69aa8 테이블 500건
- K-Startup 지원사업 공고: data.go.kr API 실시간 스냅숏(캐시 사용 가능)
- 창업공간플랫폼 등록센터: data.go.kr API 실시간 스냅숏(캐시 사용 가능)

사용법:
    DATA_GO_KR_KEY=<인증키> python3 scripts/export_fallback.py
    python3 scripts/export_fallback.py --offline      # 캐시만 사용
    python3 scripts/export_fallback.py --db data/app.db --out public/fallback-data.json

인증키는 코드에 저장하지 않고 환경변수(DATA_GO_KR_KEY)로만 받는다.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sqlite3
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timezone, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".cache"
KST = timezone(timedelta(hours=9))

BIZ_TABLE = "dfp_e4e69aa8"
BIZ_FIELDS = [
    "pblancNm", "pblancId", "pblancUrl", "jrsdInsttNm", "excInsttNm", "bsnsSumryCn",
    "pldirSportRealmLclasCodeNm", "lcategory", "trgetNm", "reqstBeginEndDe", "reqstDt",
    "reqstMthPapersCn", "refrncNm", "hashTags", "pubDate_19", "creatPnttm",
    "fileNm", "printFileNm", "rceptEngnHmpgUrl", "inqireCo",
]
BIZ_BODY_LIMIT = 1200

KSTARTUP_URL = "https://apis.data.go.kr/B552735/kisedKstartupService02/getAnnouncementInformation02"
SPACE_URL = "https://apis.data.go.kr/B552735/kisedSlpService/getCenterList"
KSTARTUP_FIELDS = [
    "pbanc_sn", "biz_pbanc_nm", "intg_pbanc_biz_nm", "intg_pbanc_yn", "rcrt_prgs_yn",
    "supt_regin", "supt_biz_clsfc", "aply_trgt", "aply_trgt_ctnt", "aply_excl_trgt_ctnt",
    "biz_enyy", "biz_trgt_age", "prfn_matr", "pbanc_ctnt", "support_ctnt", "eval_method",
    "pbanc_rcpt_bgng_dt", "pbanc_rcpt_end_dt", "pbanc_ntrp_nm", "sprv_inst",
    "biz_prch_dprt_nm", "prch_cnpl_no", "detl_pg_url", "biz_aply_url", "biz_gdnc_url",
    "aply_mthd_onli_rcpt_istc", "aply_mthd_vst_rcpt_istc", "aply_mthd_pssr_rcpt_istc",
    "aply_mthd_fax_rcpt_istc", "aply_mthd_eml_rcpt_istc", "aply_mthd_etc_istc",
]
SPACE_FIELDS = [
    "cntr_id", "cntr_nm", "cntr_type_nm", "regin_clss", "addr", "spce_cnt",
    "cntr_intrd_type_nm", "hmpg", "buld_id", "buld_nm", "pstno", "latde", "lgtde",
]
KSTARTUP_BODY_LIMIT = 1200
SPACE_BODY_LIMIT = 500


def clean(value, limit: int | None = None) -> str:
    if value is None:
        return ""
    text = re.sub(r"<[^>]*>", " ", str(value))
    text = text.replace("&nbsp;", " ").replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">")
    text = re.sub(r"\s+", " ", text).strip()
    if limit and len(text) > limit:
        text = text[:limit].rstrip() + "…"
    return text


def fetch(url: str, params: dict, key: str) -> dict:
    query = urllib.parse.urlencode({**params, "serviceKey": key}, safe="")
    request = urllib.request.Request(f"{url}?{query}", headers={"User-Agent": "youth-startup-pages/1.0"})
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.loads(response.read().decode("utf-8"))


def collect_pages(url: str, key: str, per_page: int, max_items: int, cache_name: str, offline: bool) -> list[dict]:
    CACHE.mkdir(exist_ok=True)
    cache_file = CACHE / cache_name
    if offline:
        if not cache_file.exists():
            raise SystemExit(f"오프라인 모드인데 캐시가 없습니다: {cache_file}")
        return json.loads(cache_file.read_text(encoding="utf-8"))

    rows: list[dict] = []
    page = 1
    total = None
    while len(rows) < max_items:
        payload = fetch(url, {"page": str(page), "perPage": str(per_page), "returnType": "json"}, key)
        data = payload.get("data") or []
        total = total if total is not None else int(payload.get("totalCount") or 0)
        if not data:
            break
        rows.extend(data)
        page += 1
        if total and len(rows) >= total:
            break
    cache_file.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
    print(f"  · {cache_name}: {len(rows)}건 수집 (전체 {total}건)")
    return rows


def load_db(path: Path) -> list[dict] | None:
    """DB 가 없으면 None — 이전 fallback-data.json 의 기업마당 항목을 재사용한다."""
    if not path.exists():
        print(f"  · DB 파일 없음({path}) → 기존 fallback 데이터 재사용 시도")
        return None
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    try:
        rows = conn.execute(f'SELECT * FROM "{BIZ_TABLE}" ORDER BY pubDate_19 DESC, rowid DESC').fetchall()
    finally:
        conn.close()
    print(f"  · {BIZ_TABLE}: {len(rows)}건 (기업마당 실데이터 스냅숏)")
    return [dict(row) for row in rows]


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--db", default=str(ROOT / "data" / "app.db"))
    parser.add_argument("--out", default=str(ROOT / "public" / "fallback-data.json"))
    parser.add_argument("--offline", action="store_true", help="캐시된 API 응답만 사용")
    parser.add_argument("--kstartup-max", type=int, default=300)
    parser.add_argument("--space-max", type=int, default=500)
    args = parser.parse_args()

    key = os.environ.get("DATA_GO_KR_KEY", "").strip()
    if not key and not args.offline:
        raise SystemExit("DATA_GO_KR_KEY 환경변수가 필요합니다(또는 --offline).")

    print("[1/3] 기업마당 공고 (DB)")
    out_path = Path(args.out)
    biz_rows = load_db(Path(args.db))
    business = []
    if biz_rows is None:
        previous = {}
        for candidate in (out_path, ROOT / "public" / "fallback-data.json"):
            if candidate.exists():
                previous = json.loads(candidate.read_text(encoding="utf-8"))
                if (previous.get("business") or {}).get("items"):
                    break
        business = list((previous.get("business") or {}).get("items") or [])
        print(f"  · 기존 fallback-data.json 의 기업마당 {len(business)}건 재사용")
        if not business:
            raise SystemExit("기업마당 데이터 원본이 없습니다. --db 로 data/app.db 경로를 지정하세요.")
    else:
        for row in biz_rows:
            item = {field: clean(row.get(field)) for field in BIZ_FIELDS if field not in ("bsnsSumryCn",)}
            item["bsnsSumryCn"] = clean(row.get("bsnsSumryCn") or row.get("description_17"), BIZ_BODY_LIMIT)
            if not item.get("pblancId"):
                item["pblancId"] = row.get("seq") or item.get("pblancNm", "")
            business.append(item)

    print("[2/3] K-Startup 공고 (data.go.kr)")
    ks_raw = collect_pages(KSTARTUP_URL, key, 100, args.kstartup_max, "kstartup_snapshot.json", args.offline)
    kstartup = []
    for row in ks_raw:
        item = {}
        for field in KSTARTUP_FIELDS:
            limit = KSTARTUP_BODY_LIMIT if field in ("pbanc_ctnt", "support_ctnt") else None
            item[field] = clean(row.get(field), limit)
        kstartup.append(item)

    print("[3/3] 창업공간 등록센터 (data.go.kr)")
    sp_raw = collect_pages(SPACE_URL, key, 100, args.space_max, "spaces_snapshot.json", args.offline)
    spaces = []
    for row in sp_raw:
        item = {}
        for field in SPACE_FIELDS:
            limit = SPACE_BODY_LIMIT if field == "cntr_intrd_type_nm" else None
            item[field] = clean(row.get(field), limit)
        spaces.append(item)

    payload = {
        "schemaVersion": 1,
        "generatedAt": datetime.now(KST).isoformat(timespec="seconds"),
        "notes": "GitHub Pages 정적 폴백 데이터. 실시간 값은 Cloudflare Workers 프록시(/api/*)에서 가져온다.",
        "counts": {"business": len(business), "kstartup": len(kstartup), "spaces": len(spaces)},
        "business": {"items": business, "total": len(business), "source": "기업마당 지원사업 공고 (data/app.db 실데이터 스냅숏)"},
        "kstartup": {"rows": kstartup, "total": len(kstartup), "source": "창업진흥원 K-Startup 지원사업 공고 (data.go.kr 스냅숏)"},
        "spaces": {"rows": spaces, "total": len(spaces), "source": "창업진흥원 창업공간플랫폼 등록센터 (data.go.kr 스냅숏)"},
    }

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    size_mb = out.stat().st_size / 1024 / 1024
    print(f"✔ {out}  ({size_mb:.2f} MB)  기업마당 {len(business)} · K-Startup {len(kstartup)} · 창업공간 {len(spaces)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
