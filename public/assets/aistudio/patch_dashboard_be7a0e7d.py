"""Run from the project root: python patch_dashboard.py"""
import shutil, sys, time
from pathlib import Path

APP = Path("dashboard/app.py")
if not APP.exists():
    sys.exit("dashboard/app.py not found. Run this from G:\\CommerceIQ.")
src = APP.read_text(encoding="utf-8-sig")
problems = []

def swap(label, old, new):
    global src
    if src.count(old) != 1:
        problems.append(f"{label}: found {src.count(old)} matches")
    else:
        src = src.replace(old, new)

# 1 + 2: chart number formats and bar order
swap("chart signature", "height=320, colors=None):",
     'height=320, colors=None,\n          y_format="~s", tip_format=",.2f", x_sort="-y"):')
swap("line axis", 'y=alt.Y(f"{y}:Q", title=None, axis=alt.Axis(format="~s")),\n        )\n        area_grad',
     'y=alt.Y(f"{y}:Q", title=None, axis=alt.Axis(format=y_format)),\n        )\n        area_grad')
swap("line tooltip", 'tip = [alt.Tooltip(f"{x}:O"), alt.Tooltip(f"{y}:Q", format=",.2f")]',
     'tip = [alt.Tooltip(f"{x}:O"), alt.Tooltip(f"{y}:Q", format=tip_format)]')
swap("bar sort", 'x=alt.X(f"{x}:O", title=None, sort="-y",', 'x=alt.X(f"{x}:O", title=None, sort=x_sort,')
swap("silhouette", 'title="K-means silhouette scores", height=300)',
     'title="K-means silhouette scores", height=300,\n                  y_format=".3f", tip_format=".4f")')
swap("segment order", 'title="Customers per segment", height=340)',
     'title="Customers per segment", height=340, x_sort="ascending")')
swap("rating order", 'title="Review rating distribution", height=340)',
     'title="Review rating distribution", height=340, x_sort="ascending")')
swap("recency data", 'chart(retained, "recency_group",',
     'chart(retained.sort_values("recency_group", key=lambda s: pd.to_numeric(\n'
     '                      s.astype(str).str.extract(r"(\\d+)")[0], errors="coerce")),\n'
     '                  "recency_group",')
swap("recency order", 'title="Customer counts by recency group", height=340)',
     'title="Customer counts by recency group", height=340, x_sort=None)')

# 3: only known success words are green
start, end = src.find("def status_tone(status):"), src.find("# ---------- Session state")
if 0 <= start < end:
    src = src[:start] + '''def status_tone(status):
    s = str(status).strip().lower()
    if any(k in s for k in ("error", "fail", "reject", "invalid", "block")):
        return "bad"
    if any(k in s for k in ("skip", "not returned", "not_returned", "unknown", "none")):
        return "mute"
    good = {"success", "succeeded", "successful", "ok", "pass", "passed", "complete",
            "completed", "valid", "validated", "approved", "ready", "routed", "generated"}
    return "good" if s in good else "warn"


''' + src[end:]
else:
    problems.append("status_tone: not found")
swap("ran count", 'if status_tone(st_) in ("good", "warn"))', 'if status_tone(st_) != "mute")')

# 4: Insight agent reports its own status
swap("insight status", 'status = "completed" if payload else "skipped"',
     'status = ((payload.get("status") if isinstance(payload, dict) else None)\n'
     '                          or "completed") if payload else "skipped"')

# 5: wording
swap("real-time", "Real-time e-commerce", "Historical e-commerce")

# 6: don't cache failures, don't keep stale answers
swap("dataset loader", "def load_dataset(name):", "def _read_dataset(name):")
swap("dataset errors", '''    if not path.exists():
        return pd.DataFrame()
    try:
        return ds.dataset(str(path), format="parquet").to_table().to_pandas()
    except Exception:
        return pd.DataFrame()
''', '''    if not path.exists():
        raise FileNotFoundError(name)
    return ds.dataset(str(path), format="parquet").to_table().to_pandas()


def load_dataset(name):
    try:
        return _read_dataset(name)
    except Exception as exc:
        st.warning(f"Could not read dataset '{name}' ({type(exc).__name__}). Rerun to retry.")
        return pd.DataFrame()
''')
swap("review cache", 'show_spinner="Loading review intelligence...")',
     'show_spinner="Loading review intelligence...", ttl=600)')
swap("stale answer", 'st.error(f"Workflow failed: {exc}")',
     'st.session_state.last_result = None\n            st.error(f"Workflow failed: {exc}")')

if problems:
    sys.exit("Nothing changed.\n" + "\n".join(problems))
compile(src, str(APP), "exec")
backup = APP.with_name(f"app_backup_{time.strftime('%Y%m%d_%H%M%S')}.py")
shutil.copy2(APP, backup)
APP.write_text(src, encoding="utf-8")
print(f"Patched. Backup saved to {backup}")