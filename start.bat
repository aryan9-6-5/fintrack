@echo off
title FinTrack Launcher
cls

echo ===================================================
echo               FinTrack Launcher
echo ===================================================
echo.
echo [1] Start All (Docker Backend + Database + Next.js Frontend)
echo [2] Start Backend and Database only (Docker Compose)
echo [3] Start Frontend only (Next.js Dev Server)
echo [4] Start Backend natively (Maven / Spring Boot)
echo [5] Stop and remove Docker containers
echo [6] Exit
echo.
set /p choice="Select an option (1-6) [Default: 1]: "

if "%choice%"=="" set choice=1
if "%choice%"=="1" goto start_all
if "%choice%"=="2" goto start_docker_backend
if "%choice%"=="3" goto start_frontend
if "%choice%"=="4" goto start_native_backend
if "%choice%"=="5" goto stop_docker
if "%choice%"=="6" goto exit_launcher

echo Invalid choice. Exiting...
goto exit_launcher

:start_all
echo.
echo [FinTrack] Starting Docker containers (PostgreSQL & Spring Boot backend)...
docker-compose up -d --build
if errorlevel 1 (
    echo [ERROR] Failed to start Docker containers. Make sure Docker Desktop is running.
    pause
    goto exit_launcher
)
echo [FinTrack] Backend and Database are starting up...
echo - Backend / Swagger: http://localhost:8080/swagger-ui.html
echo - Health Check: http://localhost:8080/actuator/health
echo.
echo [FinTrack] Starting Frontend in a new terminal window...
start "FinTrack Frontend" cmd /k "cd frontend && npm run dev"
echo.
echo [FinTrack] Frontend starting at: http://localhost:3000
echo.
echo All services launched!
pause
goto exit_launcher

:start_docker_backend
echo.
echo [FinTrack] Starting Docker containers (PostgreSQL & Spring Boot backend)...
docker-compose up -d --build
if errorlevel 1 (
    echo [ERROR] Failed to start Docker containers. Make sure Docker Desktop is running.
    pause
    goto exit_launcher
)
echo.
echo [FinTrack] Backend and Database running!
echo - Swagger UI: http://localhost:8080/swagger-ui.html
echo - Health Check: http://localhost:8080/actuator/health
echo.
pause
goto exit_launcher

:start_frontend
echo.
echo [FinTrack] Starting Frontend dev server...
cd frontend
npm run dev
goto exit_launcher

:start_native_backend
echo.
echo [FinTrack] Starting Backend via Maven...
mvn spring-boot:run
goto exit_launcher

:stop_docker
echo.
echo [FinTrack] Stopping Docker containers...
docker-compose down
echo [FinTrack] Containers stopped.
pause
goto exit_launcher

:exit_launcher
exit /b
