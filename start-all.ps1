# Smart Summaries GenAI - Start All Services
Write-Host "================================================" -ForegroundColor Cyan
Write-Host "      Smart Summaries GenAI - Starting          " -ForegroundColor Cyan
Write-Host "================================================" -ForegroundColor Cyan

# 1. Start FastAPI AI Engine
Write-Host "[1/3] Starting FastAPI AI Engine..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd fastapi; python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000"

# 2. Start NestJS Backend
Write-Host "[2/3] Starting NestJS Backend..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd nestjs-backend; npm run start:dev"

# 3. Start Frontend (Vite)
Write-Host "[3/3] Starting Frontend (Vite)..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd frontend; npm run dev"

Write-Host ""
Write-Host "All services triggered in separate windows!" -ForegroundColor Green
Write-Host " - Frontend: http://localhost:5173" -ForegroundColor Gray
Write-Host " - NestJS:   http://localhost:3001/api/v1" -ForegroundColor Gray
Write-Host " - FastAPI:  http://localhost:8000" -ForegroundColor Gray
Write-Host ""
