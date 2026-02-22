"""
shadowAIBlackwall — Enhanced Centralized Logger
================================================
Provides a rich, colour-coded console logger and a structured rotating
JSON file logger for every module in the backend.

Usage
-----
    from src.logger import get_logger
    log = get_logger(__name__)
    log.info("Something happened")
    log.debug("Detail: %s", value)

The module also exposes helper context-managers / utilities:

    from src.logger import log_timing, log_llm_call, log_score_delta

Environment variables
---------------------
    LOG_LEVEL          Override the console log level (default: DEBUG)
    LOG_FILE_LEVEL     Override the file log level   (default: DEBUG)
    LOG_DIR            Directory for rotating log files (default: <project_root>/data/logs)
    LOG_NO_COLOR       Set to "1" to disable ANSI colors in console output
"""

from __future__ import annotations

import contextlib
import json
import logging
import logging.handlers
import os
import sys
import time
import traceback
from pathlib import Path
from typing import Any, Generator, Optional

# ---------------------------------------------------------------------------
# ANSI color helpers
# ---------------------------------------------------------------------------

_NO_COLOR = os.environ.get("LOG_NO_COLOR", "").strip() == "1" or not sys.stderr.isatty()

_RESET = "" if _NO_COLOR else "\033[0m"
_BOLD = "" if _NO_COLOR else "\033[1m"
_DIM = "" if _NO_COLOR else "\033[2m"

# Foreground colors
_BLACK = "" if _NO_COLOR else "\033[30m"
_RED = "" if _NO_COLOR else "\033[31m"
_GREEN = "" if _NO_COLOR else "\033[32m"
_YELLOW = "" if _NO_COLOR else "\033[33m"
_BLUE = "" if _NO_COLOR else "\033[34m"
_MAGENTA = "" if _NO_COLOR else "\033[35m"
_CYAN = "" if _NO_COLOR else "\033[36m"
_WHITE = "" if _NO_COLOR else "\033[37m"

# Bright foreground colors
_BRIGHT_RED = "" if _NO_COLOR else "\033[91m"
_BRIGHT_GREEN = "" if _NO_COLOR else "\033[92m"
_BRIGHT_YELLOW = "" if _NO_COLOR else "\033[93m"
_BRIGHT_BLUE = "" if _NO_COLOR else "\033[94m"
_BRIGHT_MAGENTA = "" if _NO_COLOR else "\033[95m"
_BRIGHT_CYAN = "" if _NO_COLOR else "\033[96m"
_BRIGHT_WHITE = "" if _NO_COLOR else "\033[97m"

# Background
_BG_RED = "" if _NO_COLOR else "\033[41m"
_BG_YELLOW = "" if _NO_COLOR else "\033[43m"

# ---------------------------------------------------------------------------
# Level → color + icon mapping
# ---------------------------------------------------------------------------

_LEVEL_STYLES: dict[int, tuple[str, str]] = {
    logging.DEBUG: (_DIM + _CYAN, "·DBG "),
    logging.INFO: (_BRIGHT_GREEN, "·INF "),
    logging.WARNING: (_BRIGHT_YELLOW, "⚠ WRN"),
    logging.ERROR: (_BRIGHT_RED, "✖ ERR"),
    logging.CRITICAL: (_BOLD + _BG_RED + _WHITE, "✖✖CRT"),
}

# Module-name accent colors (rotated by hash)
_MODULE_COLORS = [
    _BRIGHT_CYAN,
    _BRIGHT_BLUE,
    _BRIGHT_MAGENTA,
    _YELLOW,
    _GREEN,
    _BRIGHT_WHITE,
]


def _module_color(name: str) -> str:
    if _NO_COLOR:
        return ""
    idx = abs(hash(name)) % len(_MODULE_COLORS)
    return _MODULE_COLORS[idx]


# ---------------------------------------------------------------------------
# Console formatter
# ---------------------------------------------------------------------------


class _ConsoleFormatter(logging.Formatter):
    """Pretty, color-coded formatter for stderr."""

    _FMT_TIME = "%H:%M:%S"

    def format(self, record: logging.LogRecord) -> str:  # noqa: A003
        color, icon = _LEVEL_STYLES.get(record.levelno, (_WHITE, "·???"))
        ts = self.formatTime(record, self._FMT_TIME)

        # Shorten logger name to last two segments for readability
        parts = record.name.split(".")
        short_name = ".".join(parts[-2:]) if len(parts) >= 2 else record.name
        mod_color = _module_color(short_name)

        # Build prefix
        prefix = (
            f"{_DIM}{ts}{_RESET} "
            f"{color}{_BOLD}{icon}{_RESET} "
            f"{mod_color}{short_name:<28}{_RESET} "
        )

        # Format message
        msg = record.getMessage()

        # Append exception info
        if record.exc_info:
            exc_lines = traceback.format_exception(*record.exc_info)
            exc_text = "".join(exc_lines).rstrip()
            # Indent each line of the traceback
            indented = "\n".join(
                f"    {_RED}{ln}{_RESET}" for ln in exc_text.splitlines()
            )
            msg = f"{msg}\n{indented}"

        # Extra structured fields (injected via the `extra=` kwarg)
        extras = {
            k: v
            for k, v in record.__dict__.items()
            if k not in logging.LogRecord.__dict__
            and not k.startswith("_")
            and k
            not in {
                "message",
                "msg",
                "args",
                "levelname",
                "levelno",
                "pathname",
                "filename",
                "module",
                "exc_info",
                "exc_text",
                "stack_info",
                "lineno",
                "funcName",
                "created",
                "msecs",
                "relativeCreated",
                "thread",
                "threadName",
                "processName",
                "process",
                "name",
                "taskName",
            }
        }
        extra_str = ""
        if extras:
            pairs = "  ".join(
                f"{_DIM}{k}{_RESET}={_BRIGHT_WHITE}{v!r}{_RESET}"
                for k, v in extras.items()
            )
            extra_str = f"\n    {pairs}"

        return f"{prefix}{msg}{extra_str}"


# ---------------------------------------------------------------------------
# JSON file formatter
# ---------------------------------------------------------------------------


class _JSONFormatter(logging.Formatter):
    """Newline-delimited JSON formatter for file logs."""

    def format(self, record: logging.LogRecord) -> str:  # noqa: A003
        payload: dict[str, Any] = {
            "ts": self.formatTime(record, "%Y-%m-%dT%H:%M:%S"),
            "ms": int(record.msecs),
            "level": record.levelname,
            "logger": record.name,
            "func": record.funcName,
            "line": record.lineno,
            "msg": record.getMessage(),
        }

        if record.exc_info:
            payload["exc"] = traceback.format_exception(*record.exc_info)

        # Carry through any extra= fields
        skip = {
            "message",
            "msg",
            "args",
            "levelname",
            "levelno",
            "pathname",
            "filename",
            "module",
            "exc_info",
            "exc_text",
            "stack_info",
            "lineno",
            "funcName",
            "created",
            "msecs",
            "relativeCreated",
            "thread",
            "threadName",
            "processName",
            "process",
            "name",
            "taskName",
        }
        for k, v in record.__dict__.items():
            if (
                k not in logging.LogRecord.__dict__
                and not k.startswith("_")
                and k not in skip
            ):
                try:
                    json.dumps(v)  # serialisability check
                    payload[k] = v
                except (TypeError, ValueError):
                    payload[k] = repr(v)

        return json.dumps(payload, ensure_ascii=False)


# ---------------------------------------------------------------------------
# Root logger bootstrap (runs once at import time)
# ---------------------------------------------------------------------------

_BOOTSTRAPPED = False

# Resolved log directory (set during _bootstrap())
LOG_DIR: Path | None = None


def _bootstrap() -> None:
    global _BOOTSTRAPPED, LOG_DIR

    if _BOOTSTRAPPED:
        return
    _BOOTSTRAPPED = True

    # ---- resolve log directory ----
    env_dir = os.environ.get("LOG_DIR", "").strip()
    if env_dir:
        LOG_DIR = Path(env_dir)
    else:
        # <project>/data/logs
        here = Path(__file__).resolve()
        LOG_DIR = here.parent.parent / "data" / "logs"

    LOG_DIR.mkdir(parents=True, exist_ok=True)

    # ---- log levels ----
    console_level = getattr(
        logging, os.environ.get("LOG_LEVEL", "DEBUG").upper(), logging.DEBUG
    )
    file_level = getattr(
        logging, os.environ.get("LOG_FILE_LEVEL", "DEBUG").upper(), logging.DEBUG
    )

    root = logging.getLogger()
    root.setLevel(min(console_level, file_level))

    # Remove any handlers already attached (e.g. uvicorn defaults)
    root.handlers.clear()

    # ---- console handler ----
    ch = logging.StreamHandler(sys.stderr)
    ch.setLevel(console_level)
    ch.setFormatter(_ConsoleFormatter())
    root.addHandler(ch)

    # ---- rotating JSON file handler (10 MB × 10 files) ----
    log_file = LOG_DIR / "shadowai.jsonl"
    fh = logging.handlers.RotatingFileHandler(
        log_file,
        maxBytes=10 * 1024 * 1024,  # 10 MB
        backupCount=10,
        encoding="utf-8",
    )
    fh.setLevel(file_level)
    fh.setFormatter(_JSONFormatter())
    root.addHandler(fh)

    # Suppress noisy third-party loggers
    for noisy in (
        "httpx",
        "httpcore",
        "urllib3",
        "asyncio",
        "h11",
        "grpc",
        "google.auth",
        "google.api_core",
    ):
        logging.getLogger(noisy).setLevel(logging.WARNING)

    # Log startup banner
    _startup_banner()


def _startup_banner() -> None:
    log = logging.getLogger("shadowai.logger")
    sep = "─" * 60
    log.info(
        "\n%s\n  shadowAIBlackwall  ·  Enhanced Logging Active\n"
        "  Console  → stderr  (color=%s)\n"
        "  File     → %s\n%s",
        sep,
        "off" if _NO_COLOR else "on",
        LOG_DIR / "shadowai.jsonl",
        sep,
    )


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------


def get_logger(name: str) -> logging.Logger:
    """Return (and implicitly bootstrap) a named logger.

    Always call this at module level::

        log = get_logger(__name__)
    """
    _bootstrap()
    return logging.getLogger(name)


# ---------------------------------------------------------------------------
# Timing context-manager
# ---------------------------------------------------------------------------


@contextlib.contextmanager
def log_timing(
    logger: logging.Logger,
    label: str,
    level: int = logging.DEBUG,
) -> Generator[None, None, None]:
    """Context manager that logs how long a block took.

    Example::

        with log_timing(log, "LLM call"):
            result = chain.invoke(...)
    """
    t0 = time.perf_counter()
    logger.log(level, "⏱  START  %s", label)
    try:
        yield
    except Exception:
        elapsed = time.perf_counter() - t0
        logger.log(level, "⏱  FAIL   %s  (%.3fs)", label, elapsed)
        raise
    else:
        elapsed = time.perf_counter() - t0
        logger.log(level, "⏱  DONE   %s  (%.3fs)", label, elapsed)


# ---------------------------------------------------------------------------
# LLM call logger helper
# ---------------------------------------------------------------------------


def log_llm_call(
    logger: logging.Logger,
    model: str,
    agent: str,
    prompt_preview: str,
    max_chars: int = 200,
) -> None:
    """Log the start of an LLM call with a clipped prompt preview."""
    preview = (prompt_preview or "")[:max_chars]
    if len(prompt_preview or "") > max_chars:
        preview += "..."
    logger.debug(
        "🤖 LLM CALL  model=%s  agent=%s  prompt_preview=%r",
        model,
        agent,
        preview,
    )


def log_llm_response(
    logger: logging.Logger,
    agent: str,
    response_preview: str,
    elapsed_sec: float,
    max_chars: int = 200,
) -> None:
    """Log the completion of an LLM call."""
    preview = (response_preview or "")[:max_chars]
    if len(response_preview or "") > max_chars:
        preview += "..."
    logger.debug(
        "🤖 LLM RESP  agent=%s  elapsed=%.3fs  preview=%r",
        agent,
        elapsed_sec,
        preview,
    )


# ---------------------------------------------------------------------------
# Score delta logger
# ---------------------------------------------------------------------------


def log_score_delta(
    logger: logging.Logger,
    iteration: int,
    prev_q: Optional[float],
    new_q: float,
    privacy: float,
    utility: float,
) -> None:
    """Log scoring results with a visual delta indicator."""
    if prev_q is None:
        delta_str = f"{_BRIGHT_WHITE}(first){_RESET}" if not _NO_COLOR else "(first)"
    else:
        delta = new_q - prev_q
        if delta >= 0:
            arrow = (
                f"{_BRIGHT_GREEN}▲+{delta:+.4f}{_RESET}"
                if not _NO_COLOR
                else f"▲+{delta:+.4f}"
            )
        else:
            arrow = (
                f"{_BRIGHT_RED}▼{delta:+.4f}{_RESET}"
                if not _NO_COLOR
                else f"▼{delta:+.4f}"
            )
        delta_str = arrow

    q_color = (
        _BRIGHT_GREEN
        if new_q >= 0.8
        else (_BRIGHT_YELLOW if new_q >= 0.5 else _BRIGHT_RED)
    )
    q_str = f"{q_color}{new_q:.4f}{_RESET}" if not _NO_COLOR else f"{new_q:.4f}"

    logger.info(
        "📊 SCORE  iter=%d  Q=%s  P=%.4f  U=%.4f  %s",
        iteration,
        q_str,
        privacy,
        utility,
        delta_str,
    )


# ---------------------------------------------------------------------------
# Workflow / node transition logger
# ---------------------------------------------------------------------------


def log_node_enter(logger: logging.Logger, node_name: str, iteration: int) -> None:
    """Log entry into a LangGraph node."""
    icon = {"redactor": "✏️ ", "scraper": "🔍", "supervisor": "🧑‍⚖️"}.get(node_name, "▶ ")
    logger.info(
        "%s NODE ENTER  %-12s  iter=%d",
        icon,
        node_name.upper(),
        iteration,
    )


def log_node_exit(
    logger: logging.Logger,
    node_name: str,
    iteration: int,
    elapsed_sec: float,
    extra_summary: str = "",
) -> None:
    """Log exit from a LangGraph node."""
    icon = {"redactor": "✏️ ", "scraper": "🔍", "supervisor": "🧑‍⚖️"}.get(node_name, "◀ ")
    summary = f"  {extra_summary}" if extra_summary else ""
    logger.info(
        "%s NODE EXIT   %-12s  iter=%d  elapsed=%.3fs%s",
        icon,
        node_name.upper(),
        iteration,
        elapsed_sec,
        summary,
    )


# ---------------------------------------------------------------------------
# Manifest / findings summary helpers
# ---------------------------------------------------------------------------


def log_manifest_summary(
    logger: logging.Logger, manifest: list, label: str = "Manifest"
) -> None:
    """Summarise redaction manifest entries at DEBUG level."""
    if not manifest:
        logger.debug("📋 %s — empty", label)
        return
    categories: dict[str, int] = {}
    for entry in manifest:
        cat = (
            entry.get("category", "UNKNOWN")
            if isinstance(entry, dict)
            else getattr(entry, "category", "UNKNOWN")
        )
        categories[cat] = categories.get(cat, 0) + 1
    cat_str = "  ".join(f"{c}×{n}" for c, n in sorted(categories.items()))
    logger.debug("📋 %s — %d entries  [%s]", label, len(manifest), cat_str)


def log_findings_summary(
    logger: logging.Logger, findings: list, label: str = "PHI Findings"
) -> None:
    """Summarise descrambler findings at DEBUG level."""
    if not findings:
        logger.debug("🔍 %s — none", label)
        return
    high = [
        f
        for f in findings
        if (
            f.get("confidence", 0)
            if isinstance(f, dict)
            else getattr(f, "confidence", 0)
        )
        >= 0.7
    ]
    medium = [
        f
        for f in findings
        if 0.3
        <= (
            f.get("confidence", 0)
            if isinstance(f, dict)
            else getattr(f, "confidence", 0)
        )
        < 0.7
    ]
    low = [
        f
        for f in findings
        if (
            f.get("confidence", 0)
            if isinstance(f, dict)
            else getattr(f, "confidence", 0)
        )
        < 0.3
    ]
    logger.debug(
        "🔍 %s — %d total  high=%d  med=%d  low=%d",
        label,
        len(findings),
        len(high),
        len(medium),
        len(low),
    )
    for f in high[:5]:
        val = f.get("value", "?") if isinstance(f, dict) else getattr(f, "value", "?")
        conf = (
            f.get("confidence", 0)
            if isinstance(f, dict)
            else getattr(f, "confidence", 0)
        )
        logger.debug("   ↳ HIGH  conf=%.2f  value=%r", conf, val)


# ---------------------------------------------------------------------------
# Memory operation logger
# ---------------------------------------------------------------------------


def log_memory_store(
    logger: logging.Logger,
    agent: str,
    iteration: int,
    text_preview: str,
    max_chars: int = 120,
) -> None:
    """Log a Mem0 store operation."""
    preview = (text_preview or "")[:max_chars]
    logger.debug(
        "🧠 MEM STORE  agent=%-12s  iter=%d  text=%r", agent, iteration, preview
    )


def log_memory_retrieve(
    logger: logging.Logger,
    agent: str,
    query: str,
    count: int,
    max_chars: int = 80,
) -> None:
    """Log a Mem0 retrieve operation."""
    q = (query or "")[:max_chars]
    logger.debug("🧠 MEM FETCH  agent=%-12s  count=%d  query=%r", agent, count, q)


# ---------------------------------------------------------------------------
# HTTP request/response logger helper (for use in FastAPI middleware)
# ---------------------------------------------------------------------------


def log_http_request(
    logger: logging.Logger,
    method: str,
    path: str,
    client: str = "?",
) -> float:
    """Log an incoming HTTP request and return the start timestamp."""
    t0 = time.perf_counter()
    logger.info("🌐 HTTP  %-6s  %s  client=%s", method, path, client)
    return t0


def log_http_response(
    logger: logging.Logger,
    method: str,
    path: str,
    status: int,
    t0: float,
) -> None:
    """Log an HTTP response."""
    elapsed = time.perf_counter() - t0
    color = (
        _BRIGHT_GREEN
        if status < 300
        else _BRIGHT_YELLOW
        if status < 400
        else _BRIGHT_RED
    )
    status_str = f"{color}{status}{_RESET}" if not _NO_COLOR else str(status)
    logger.info(
        "🌐 HTTP  %-6s  %s  status=%s  elapsed=%.3fs",
        method,
        path,
        status_str,
        elapsed,
    )


# ---------------------------------------------------------------------------
# WebSocket event logger
# ---------------------------------------------------------------------------


def log_ws_event(
    logger: logging.Logger,
    event: str,
    detail: str = "",
) -> None:
    """Log a WebSocket lifecycle event."""
    logger.info("🔌 WS  %-14s  %s", event.upper(), detail)


# ---------------------------------------------------------------------------
# Job / background task logger
# ---------------------------------------------------------------------------


def log_job_event(
    logger: logging.Logger,
    doc_id: str,
    event: str,
    detail: str = "",
) -> None:
    """Log a background redaction job event."""
    logger.info("📦 JOB  %-10s  doc_id=%s  %s", event.upper(), doc_id, detail)


# ---------------------------------------------------------------------------
# Optimizer step logger
# ---------------------------------------------------------------------------


def log_optimizer_step(
    logger: logging.Logger,
    agent: str,
    step: str,
    detail: str = "",
) -> None:
    """Log a GEPA optimizer step."""
    logger.debug("⚙️  GEPA  %-10s  agent=%-12s  %s", step.upper(), agent, detail)


# Run bootstrap eagerly when the module is imported so that log handlers
# are in place before any other module calls get_logger().
_bootstrap()
