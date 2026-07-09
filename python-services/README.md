# Python Services 🐍

This directory contains external utility services and background scripts written in Python to extend the capabilities of the EinsNode system.

## 📂 Contents

- **`sms.py`**: An integration script template for triggering SMS alerts (such as payment receipts, dues reminders, and announcement broadcasts) to association members via third-party SMS APIs (e.g., Twilio, Hubtel, or Arkesel).

---

## ⚙️ Suggested Setup

To run Python scripts in this directory, it is recommended to set up a virtual environment:

### 1. Create a Virtual Environment
From the `python-services` directory, run:
```bash
python -m venv venv
```

### 2. Activate the Virtual Environment
- **Windows (PowerShell):**
  ```powershell
  .\venv\Scripts\Activate.ps1
  ```
- **Linux / macOS:**
  ```bash
  source venv/bin/activate
  ```

### 3. Install Dependencies
You can create a `requirements.txt` file for any external APIs. For example, if you need to fetch from the database directly or send requests to the NestJS API:
```bash
pip install requests psycopg2-binary python-dotenv
```

---

## 📡 Integrating with NestJS & Database

The Python utilities can interact with EinsNode in two primary ways:

1. **Direct Database Read:** Using database adapters like `psycopg2` or `SQLAlchemy` to read member phone numbers and pending notifications from the PostgreSQL database directly.
2. **REST API Queries:** Making HTTP requests to the NestJS backend endpoints (e.g. `/api/members` or custom notification endpoints) using Python's `requests` library.

delete it later
