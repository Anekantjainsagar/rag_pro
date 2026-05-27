import os
from collections import defaultdict
from datetime import datetime, timezone, timedelta
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException
from auth import get_admin_user
from langsmith import Client

router = APIRouter(prefix="/admin/langsmith", tags=["langsmith"])

client = Client()

PROJECT = os.getenv("LANGSMITH_PROJECT", "rag_chatbot")


@router.get("/stats")
def get_langsmith_stats(admin: dict = Depends(get_admin_user)):
    now = datetime.now(timezone.utc)
    runs = list(client.list_runs(
        project_name=PROJECT,
        execution_order=1,
        filter=f"and(gt(start_time, '{now - timedelta(days=7)}'))",
    ))

    total = len(runs)
    error_count = sum(1 for r in runs if r.status == "error")
    error_rate = round(error_count / total, 4) if total else 0

    latencies = []
    total_tokens = 0
    for r in runs:
        if r.end_time and r.start_time:
            latencies.append((r.end_time - r.start_time).total_seconds())
        total_tokens += (r.prompt_tokens or 0) + (r.completion_tokens or 0)

    latencies.sort()
    n = len(latencies)
    avg_latency = round(sum(latencies) / n, 2) if n else 0
    p50 = round(latencies[n // 2], 2) if n else 0
    p99 = round(latencies[int(n * 0.99)], 2) if n else 0

    # Daily trends
    daily_tokens: dict[str, int] = defaultdict(int)
    daily_runs: dict[str, int] = defaultdict(int)
    daily_errors: dict[str, int] = defaultdict(int)
    for r in runs:
        if r.start_time:
            day = r.start_time.strftime("%Y-%m-%d")
            daily_runs[day] += 1
            daily_tokens[day] += (r.prompt_tokens or 0) + (r.completion_tokens or 0)
            if r.status == "error":
                daily_errors[day] += 1

    trends = [
        {
            "date": day,
            "runs": daily_runs[day],
            "tokens": daily_tokens[day],
            "errors": daily_errors[day],
        }
        for day in sorted(daily_runs)
    ]

    cost_per_1k_input = 0.0
    cost_per_1k_output = 0.0
    estimated_cost = (
        sum(r.prompt_tokens or 0 for r in runs) / 1000 * cost_per_1k_input
        + sum(r.completion_tokens or 0 for r in runs) / 1000 * cost_per_1k_output
    )

    return {
        "total_runs": total,
        "error_count": error_count,
        "error_rate": error_rate,
        "total_tokens": total_tokens,
        "avg_latency": avg_latency,
        "p50_latency": p50,
        "p99_latency": p99,
        "estimated_cost": round(estimated_cost, 4),
        "trends": trends,
    }


@router.get("/runs")
def list_runs(admin: dict = Depends(get_admin_user)):
    runs = []
    for run in client.list_runs(
        project_name=PROJECT,
        execution_order=1,
        limit=50,
    ):
        latency = None
        if run.end_time and run.start_time:
            latency = round((run.end_time - run.start_time).total_seconds(), 2)
        runs.append({
            "id": str(run.id),
            "name": run.name,
            "run_type": run.run_type,
            "status": run.status,
            "latency_seconds": latency,
            "tokens": (run.prompt_tokens or 0) + (run.completion_tokens or 0),
            "error": run.error,
            "start_time": run.start_time.isoformat() if run.start_time else None,
        })

    return {"runs": runs}


@router.post("/share/{run_id}")
def share_run(run_id: str, admin: dict = Depends(get_admin_user)):
    try:
        UUID(run_id)
        url = client.share_run(run_id)
        return {"url": url}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
