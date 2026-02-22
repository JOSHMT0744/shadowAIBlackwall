"""FastAPI backend for the shadowAIBlackwall Redaction Engine."""

import json
import time
from pathlib import Path
from typing import List, Optional

from dotenv import load_dotenv

load_dotenv()

from fastapi import (
    BackgroundTasks,
    FastAPI,
    HTTPException,
    Request,
    Response,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from starlette.middleware.base import BaseHTTPMiddleware

from src.graph.flow import create_arl_workflow
from src.logger import (
    get_logger,
    log_findings_summary,
    log_http_request,
    log_http_response,
    log_job_event,
    log_manifest_summary,
    log_timing,
    log_ws_event,
)
from src.memory.agent_memory import get_memory_store
from src.prompts.store import get_prompt

log = get_logger(__name__)

# ---------------------------------------------------------------------------
# App bootstrap
# ---------------------------------------------------------------------------

log.info("🚀 STARTUP  initialising shadowAIBlackwall Redaction API…")

app = FastAPI(
    title="shadowAIBlackwall Redaction API",
    description="API for the LangGraph-based Adversarial Redaction Engine",
    version="1.0.0",
)

log.info(
    "🚀 STARTUP  CORS configured for http://localhost:3000 and http://127.0.0.1:3000"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# HTTP Logging Middleware
# ---------------------------------------------------------------------------


class LoggingMiddleware(BaseHTTPMiddleware):
    """Log every HTTP request and response with timing."""

    async def dispatch(self, request: Request, call_next) -> Response:
        client = request.client.host if request.client else "unknown"
        t0 = log_http_request(log, request.method, request.url.path, client)

        try:
            response = await call_next(request)
        except Exception as exc:
            elapsed = time.perf_counter() - t0
            log.error(
                "✖  HTTP  %-6s  %s  UNHANDLED EXCEPTION after %.3fs: %s",
                request.method,
                request.url.path,
                elapsed,
                exc,
                exc_info=True,
            )
            raise

        log_http_response(
            log, request.method, request.url.path, response.status_code, t0
        )
        return response


app.add_middleware(LoggingMiddleware)

# ---------------------------------------------------------------------------
# Eager initialisation
# ---------------------------------------------------------------------------

log.info("🚀 STARTUP  initialising Mem0 memory store (eager)…")
try:
    get_memory_store()
    log.info("✅ STARTUP  memory store ready")
except Exception as exc:
    log.error("✖  STARTUP  memory store init failed: %s", exc, exc_info=True)

log.info("🚀 STARTUP  compiling ARL LangGraph workflow…")
try:
    workflow = create_arl_workflow()
    log.info("✅ STARTUP  ARL workflow compiled and ready")
except Exception as exc:
    log.error("✖  STARTUP  workflow compilation failed: %s", exc, exc_info=True)
    raise

# Ensure background jobs directory exists
JOBS_DIR = Path(__file__).resolve().parent.parent / "data" / "jobs"
JOBS_DIR.mkdir(parents=True, exist_ok=True)
log.info("📦 JOBS DIR  %s", JOBS_DIR)


# ---------------------------------------------------------------------------
# Pydantic models
# ---------------------------------------------------------------------------


class RedactRequest(BaseModel):
    """Request model for text redaction."""

    text: str = Field(..., description="The original text to redact")
    max_iterations: Optional[int] = Field(
        3, description="Maximum number of scrambler-descrambler-supervisor iterations"
    )
    framework: Optional[str] = Field(
        "HIPAA", description="The compliance framework to use: HIPAA or GDPR"
    )


class RedactAsyncRequest(BaseModel):
    """Request model for long-running async redaction."""

    doc_id: str = Field(..., description="Unique document ID to store the results")
    text: str = Field(..., description="The original text to redact")
    max_iterations: Optional[int] = Field(3)
    framework: Optional[str] = Field("HIPAA")


class RedactionEntryModel(BaseModel):
    """Model for a single redaction entry."""

    original: str
    redacted: str
    category: str
    reasoning: str


class PHICandidateModel(BaseModel):
    """Model for a PHI candidate finding."""

    value: str
    confidence: float


class RedactResponse(BaseModel):
    """Response model for redaction results."""

    original_text: str
    redacted_text: Optional[str]
    redaction_manifest: List[RedactionEntryModel] = []
    descrambler_findings: List[PHICandidateModel] = []
    privacy_score: Optional[float]
    utility_score: Optional[float]
    combined_score: Optional[float]
    iteration: int
    converged: bool


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _build_initial_state(text: str, max_iterations: int, framework: str) -> dict:
    """Construct a clean initial ARL workflow state dict."""
    log.debug(
        "🔧 STATE  building initial state  text_len=%d  max_iter=%d  framework=%s",
        len(text),
        max_iterations,
        framework,
    )
    return {
        "original_text": text,
        "max_iterations": max_iterations,
        "iteration": 0,
        "framework": framework,
        "redactor_prompt": get_prompt("scrambler"),
        "scraper_prompt": get_prompt("descrambler"),
        "converged": False,
        "redacted_text": None,
        "redaction_manifest": [],
        "scraper_findings": [],
        "ground_truth_phi": [],
        "privacy_score": None,
        "utility_score": None,
        "combined_score": None,
        "best_q_score": None,
        "best_redacted_text": None,
        "best_redaction_manifest": None,
        "supervisor_feedback": None,
        "scrambler_memories": None,
        "descrambler_memories": None,
        "prompt_history": None,
        "messages": [],
    }


def _log_workflow_result(result: dict, elapsed: float, context: str = "") -> None:
    """Log a high-level summary of a completed workflow result."""
    q = result.get("best_q_score") or result.get("combined_score")
    p = result.get("privacy_score")
    u = result.get("utility_score")
    iters = result.get("iteration", 0)
    converged = result.get("converged", False)
    manifest_len = len(
        result.get("best_redaction_manifest") or result.get("redaction_manifest") or []
    )
    findings_len = len(result.get("scraper_findings") or [])

    log.info(
        "🏁 WORKFLOW DONE%s  elapsed=%.3fs  iters=%d  converged=%s  "
        "Q=%s  P=%s  U=%s  manifest=%d  findings=%d",
        f"  [{context}]" if context else "",
        elapsed,
        iters,
        converged,
        f"{q:.4f}" if q is not None else "n/a",
        f"{p:.4f}" if p is not None else "n/a",
        f"{u:.4f}" if u is not None else "n/a",
        manifest_len,
        findings_len,
    )

    manifest = (
        result.get("best_redaction_manifest") or result.get("redaction_manifest") or []
    )
    findings = result.get("scraper_findings") or []
    log_manifest_summary(log, manifest, label="Final Manifest")
    log_findings_summary(log, findings, label="Final Findings")


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------


@app.post("/api/redact", response_model=RedactResponse)
async def redact_content(request: RedactRequest):
    """Redact sensitive information from input text (synchronous)."""
    log.info(
        "📥 POST /api/redact  text_len=%d  max_iter=%d  framework=%s",
        len(request.text),
        request.max_iterations,
        request.framework,
    )

    initial_state = _build_initial_state(
        request.text, request.max_iterations, request.framework
    )

    t0 = time.perf_counter()
    try:
        log.debug("▶  Invoking ARL workflow (sync)…")
        result = workflow.invoke(initial_state)
        elapsed = time.perf_counter() - t0
        _log_workflow_result(result, elapsed, context="POST /api/redact")
    except Exception as exc:
        elapsed = time.perf_counter() - t0
        log.error(
            "✖  POST /api/redact  workflow failed after %.3fs: %s",
            elapsed,
            exc,
            exc_info=True,
        )
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    response = RedactResponse(
        original_text=result.get("original_text", request.text),
        redacted_text=result.get("best_redacted_text") or result.get("redacted_text"),
        redaction_manifest=result.get("best_redaction_manifest")
        or result.get("redaction_manifest", []),
        descrambler_findings=result.get("scraper_findings", []),
        privacy_score=result.get("privacy_score"),
        utility_score=result.get("utility_score"),
        combined_score=result.get("best_q_score") or result.get("combined_score"),
        iteration=result.get("iteration", 0),
        converged=result.get("converged", False),
    )

    log.info(
        "📤 POST /api/redact  RESPONSE  redacted_len=%d  manifest=%d  findings=%d  "
        "Q=%s  converged=%s",
        len(response.redacted_text or ""),
        len(response.redaction_manifest),
        len(response.descrambler_findings),
        f"{response.combined_score:.4f}"
        if response.combined_score is not None
        else "n/a",
        response.converged,
    )

    return response


@app.websocket("/api/ws/redact")
async def redact_content_ws(websocket: WebSocket):
    """WebSocket endpoint for streaming redaction state node-by-node."""
    await websocket.accept()
    log_ws_event(log, "connected", f"client={websocket.client}")

    t_session = time.perf_counter()
    node_count = 0

    try:
        # Wait for the initial payload configuring the redact task
        log_ws_event(log, "waiting_payload", "awaiting initial JSON payload…")
        data = await websocket.receive_text()
        payload = json.loads(data)

        text = payload.get("text", "")
        max_iterations = payload.get("max_iterations", 3)
        framework = payload.get("framework", "HIPAA")

        log_ws_event(
            log,
            "payload_received",
            f"text_len={len(text)}  max_iter={max_iterations}  framework={framework}",
        )
        log.info(
            "🔌 WS  starting streaming workflow  text_len=%d  max_iter=%d  framework=%s",
            len(text),
            max_iterations,
            framework,
        )

        initial_state = _build_initial_state(text, max_iterations, framework)
        
        # Broadcast initial state immediately so frontend can render original text
        await websocket.send_json({
            "_status": "INITIAL_STATE",
            "state": initial_state
        })
        log_ws_event(log, "sent", "INITIAL_STATE broadcast")

        t_workflow = time.perf_counter()

        # Stream events from LangGraph
        for event in workflow.stream(initial_state):
            for node_name, state_update in event.items():
                node_count += 1

                # Exclude non-serializable objects
                clean_update = {
                    k: v for k, v in state_update.items() if k != "messages"
                }
                clean_update["_source_node"] = node_name

                # Log key metrics from each streamed node
                q = state_update.get("best_q_score") or state_update.get(
                    "combined_score"
                )
                iter_num = state_update.get("iteration", "?")
                manifest_len = len(state_update.get("redaction_manifest") or [])
                findings_len = len(state_update.get("scraper_findings") or [])

                log.debug(
                    "🔌 WS STREAM  node=%-12s  iter=%s  Q=%s  manifest=%d  findings=%d",
                    node_name,
                    iter_num,
                    f"{q:.4f}" if q is not None else "n/a",
                    manifest_len,
                    findings_len,
                )

                await websocket.send_json(clean_update)
                log_ws_event(log, "sent", f"node={node_name}  iter={iter_num}")

        workflow_elapsed = time.perf_counter() - t_workflow
        log.info(
            "🔌 WS  workflow stream complete  nodes_emitted=%d  elapsed=%.3fs",
            node_count,
            workflow_elapsed,
        )

        # Signal completion to the client
        await websocket.send_json({"_status": "COMPLETED"})
        log_ws_event(
            log,
            "completed",
            f"nodes_emitted={node_count}  elapsed={workflow_elapsed:.3f}s",
        )

    except WebSocketDisconnect:
        session_elapsed = time.perf_counter() - t_session
        log_ws_event(
            log,
            "disconnected",
            f"client disconnected early  session_elapsed={session_elapsed:.3f}s  nodes_emitted={node_count}",
        )
        log.warning(
            "⚠️  WS  client disconnected before completion  "
            "session_elapsed=%.3fs  nodes_emitted=%d",
            session_elapsed,
            node_count,
        )
    except Exception as exc:
        session_elapsed = time.perf_counter() - t_session
        log.error(
            "✖  WS  unhandled error after %.3fs: %s",
            session_elapsed,
            exc,
            exc_info=True,
        )
        log_ws_event(log, "error", str(exc))
        try:
            await websocket.send_json({"error": str(exc)})
            log.debug("🔌 WS  error payload sent to client")
        except Exception as send_exc:
            log.warning("⚠️  WS  could not send error payload to client: %s", send_exc)
    finally:
        try:
            await websocket.close()
            session_elapsed = time.perf_counter() - t_session
            log_ws_event(
                log,
                "closed",
                f"total_session_elapsed={session_elapsed:.3f}s",
            )
        except Exception as close_exc:
            log.warning("⚠️  WS  error while closing socket: %s", close_exc)


def run_redaction_job(doc_id: str, text: str, max_iterations: int, framework: str):
    """Background task: run the ARL workflow and persist the result to disk."""
    job_path = JOBS_DIR / f"{doc_id}.json"

    print(f"\n======== [TRACKING] Redaction Backend Job START ========")
    print(f"[TRACKING] -> doc_id: {doc_id}")
    print(f"[TRACKING] -> Length: {len(text)} characters")

    log_job_event(
        log,
        doc_id,
        "start",
        f"text_len={len(text)}  max_iter={max_iterations}  framework={framework}",
    )

    # Write initial running state
    job_path.write_text(json.dumps({"status": "running", "iteration": 0}))
    log.debug("📦 JOB  wrote initial state to %s", job_path)

    t0 = time.perf_counter()

    try:
        initial_state = _build_initial_state(text, max_iterations, framework)

        log.debug("📦 JOB  doc_id=%s  invoking ARL workflow…", doc_id)
        print(f"[TRACKING] -> Entering LangGraph workflow.invoke()...")
        result = workflow.invoke(initial_state)
        print(f"[TRACKING] -> LangGraph workflow.invoke() COMPLETED.")
        
        elapsed = time.perf_counter() - t0

        _log_workflow_result(result, elapsed, context=f"job:{doc_id}")
        log_job_event(log, doc_id, "workflow_done", f"elapsed={elapsed:.3f}s")

        # Serialize the final state
        redaction_manifest = result.get("best_redaction_manifest") or result.get(
            "redaction_manifest", []
        )
        scraper_findings = result.get("scraper_findings", [])

        final_state = {
            "status": "completed",
            "original_text": result.get("original_text", text),
            "redacted_text": result.get("best_redacted_text")
            or result.get("redacted_text"),
            "redaction_manifest": [
                m
                if isinstance(m, dict)
                else (m.model_dump() if hasattr(m, "model_dump") else m.dict())
                for m in redaction_manifest
            ],
            "descrambler_findings": [
                f
                if isinstance(f, dict)
                else (f.model_dump() if hasattr(f, "model_dump") else f.dict())
                for f in scraper_findings
            ],
            "privacy_score": result.get("privacy_score"),
            "utility_score": result.get("utility_score"),
            "combined_score": result.get("best_q_score")
            or result.get("combined_score"),
            "iteration": result.get("iteration", 0),
            "converged": result.get("converged", False),
        }

        job_path.write_text(json.dumps(final_state))

        print(f"[TRACKING] -> Background job {doc_id} successfully saved.")
        print(f"======== [TRACKING] Redaction Backend Job COMPLETE ========\n")

        log.info(
            "📦 JOB COMPLETE  doc_id=%s  elapsed=%.3fs  converged=%s  "
            "Q=%s  manifest=%d  findings=%d",
            doc_id,
            elapsed,
            final_state["converged"],
            f"{final_state['combined_score']:.4f}"
            if final_state["combined_score"] is not None
            else "n/a",
            len(final_state["redaction_manifest"]),
            len(final_state["descrambler_findings"]),
        )
        log_job_event(log, doc_id, "saved", f"path={job_path}")

    except Exception as exc:
        elapsed = time.perf_counter() - t0
        log.error(
            "✖  JOB FAILED  doc_id=%s  elapsed=%.3fs  error=%s",
            doc_id,
            elapsed,
            exc,
            exc_info=True,
        )
        log_job_event(log, doc_id, "failed", str(exc))
        try:
            job_path.write_text(json.dumps({"status": "failed", "error": str(exc)}))
            log.debug("📦 JOB  wrote failure state to %s", job_path)
        except Exception as write_exc:
            log.error(
                "✖  JOB  could not write failure state for doc_id=%s: %s",
                doc_id,
                write_exc,
            )


@app.post("/api/redact/async")
async def redact_content_async(
    request: RedactAsyncRequest, background_tasks: BackgroundTasks
):
    """Trigger an async (background) redaction job."""
    print(f"\n[TRACKING] === API POST /api/redact/async ===")
    print(f"[TRACKING] Received request to redact doc_id: {request.doc_id}")
    
    log.info(
        "📥 POST /api/redact/async  doc_id=%s  text_len=%d  framework=%s",
        request.doc_id,
        len(request.text),
        request.framework,
    )

    job_path = JOBS_DIR / f"{request.doc_id}.json"
    if job_path.exists():
        log.warning(
            "⚠️  POST /api/redact/async  doc_id=%s  job already exists — skipping",
            request.doc_id,
        )
        return {"message": "Job already exists", "doc_id": request.doc_id}

    print(f"[TRACKING] Dispatching run_redaction_job to background tasks...")
    background_tasks.add_task(
        run_redaction_job,
        request.doc_id,
        request.text,
        request.max_iterations,
        request.framework,
    )
    print(f"[TRACKING] Background task appended. Returning 200 response to caller.")

    log_job_event(
        log,
        request.doc_id,
        "queued",
        f"framework={request.framework}  max_iter={request.max_iterations}",
    )
    log.info("📤 POST /api/redact/async  doc_id=%s  job accepted", request.doc_id)

    return {"message": "Job accepted", "doc_id": request.doc_id}


@app.get("/api/redact/status/{doc_id}")
async def get_redact_status(doc_id: str):
    """Check the status of an async redaction job."""
    print(f"[TRACKING] -> Frontend polling status for {doc_id}...")
    log.debug("📥 GET /api/redact/status/%s", doc_id)

    job_path = JOBS_DIR / f"{doc_id}.json"
    if not job_path.exists():
        log.warning("⚠️  GET /api/redact/status/%s  job not found", doc_id)
        raise HTTPException(status_code=404, detail="Job not found")

    try:
        data = json.loads(job_path.read_text())
        status = data.get("status", "unknown")
        if status == "completed":
            print(f"[TRACKING] -> {doc_id} is COMPLETE. Returning payload back to frontend!")
        log.debug(
            "📤 GET /api/redact/status/%s  status=%s",
            doc_id,
            status,
        )
        return data
    except Exception as exc:
        log.error(
            "✖  GET /api/redact/status/%s  error reading job state: %s",
            doc_id,
            exc,
            exc_info=True,
        )
        raise HTTPException(status_code=500, detail="Error reading job state") from exc


@app.get("/health")
async def health_check():
    """Health check endpoint."""
    log.debug("🩺 GET /health  responding OK")
    return {"status": "ok"}


# ---------------------------------------------------------------------------
# Startup / shutdown lifecycle events
# ---------------------------------------------------------------------------


@app.on_event("startup")
async def on_startup():
    log.info(
        "🚀 APP STARTUP COMPLETE  "
        "title=%r  version=%r  "
        "endpoints=[/api/redact, /api/redact/async, /api/redact/status/{id}, /api/ws/redact, /health]",
        app.title,
        app.version,
    )


@app.on_event("shutdown")
async def on_shutdown():
    log.info("🛑 APP SHUTDOWN  cleaning up resources…")
    from src.memory.agent_memory import close_memory_store

    try:
        close_memory_store()
        log.info("✅ APP SHUTDOWN  memory store closed cleanly")
    except Exception as exc:
        log.warning("⚠️  APP SHUTDOWN  error closing memory store: %s", exc)
    log.info("🛑 APP SHUTDOWN COMPLETE")
