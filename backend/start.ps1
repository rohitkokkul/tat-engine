# PowerShell start script
Write-Host "Starting TAT Engine Backend..."
& .venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn main:app --host 0.0.0
