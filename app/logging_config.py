import logging
from logging.handlers import RotatingFileHandler
from pathlib import Path

# Resolve paths relative to the project, not the current shell directory.
PROJECT_DIR = Path(__file__).resolve().parent.parent
LOG_DIR = PROJECT_DIR / "logs"
LOG_DIR.mkdir(parents=True, exist_ok=True)

LOG_FILE = LOG_DIR / "app.log"

LOG_FORMAT = (
    "%(asctime)s | %(levelname)s | %(name)s | "
    "%(filename)s:%(lineno)d | %(message)s"
)


def configure_logging():
    """Configure console logging and rotating application log files."""

    root_logger = logging.getLogger()
    root_logger.setLevel(logging.INFO)

    # Avoid duplicate handlers if the app is imported more than once.
    if getattr(root_logger, "_ai_doc_logging_configured", False):
        return

    formatter = logging.Formatter(LOG_FORMAT)

    # Keep each log file under 5 MB and retain up to five backups.
    file_handler = RotatingFileHandler(
        LOG_FILE,
        maxBytes=5 * 1024 * 1024,
        backupCount=5,
        encoding="utf-8",
    )
    file_handler.setFormatter(formatter)

    console_handler = logging.StreamHandler()
    console_handler.setFormatter(formatter)

    root_logger.addHandler(file_handler)
    root_logger.addHandler(console_handler)

    # Reduce noise from routine HTTP client requests.
    logging.getLogger("httpx").setLevel(logging.WARNING)
    logging.getLogger("urllib3").setLevel(logging.WARNING)
    root_logger._ai_doc_logging_configured = True

configure_logging()