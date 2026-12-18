"""相容 shim：排程 workflow 仍呼叫本檔，實際抓取改由 fetch_youwanc 負責。

Usage: python scripts/fetch_sheet.py <out_dir>

騰訊文件表格已停更，資料來源已改為 youwanc.com 的公開快照（見
fetch_youwanc.py）。但 Muse 的 GitHub App 沒有 workflows 寫入權限，
無法修改 .github/workflows/update.yml，排程仍以舊指令
`python scripts/fetch_sheet.py data/sheet` 執行，所以保留這個薄封裝，
把參數原樣轉給 fetch_youwanc.main()，快照會寫到 <out_dir>/
public-fashion-snapshot.json，build_weeks.py / check_weeks.py 讀
data/sheet 也照常運作。

待 workflow 能改指向 `fetch_youwanc.py data/youwanc` 後，刪除本檔即可。
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import fetch_youwanc  # noqa: E402

if __name__ == '__main__':
    fetch_youwanc.main()
