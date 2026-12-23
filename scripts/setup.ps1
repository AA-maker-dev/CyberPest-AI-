<# 
.SYNOPSIS
    Setup script for Qwen 3.5:9B Expert Modes.
    Creates three specialized Ollama models from qwen3.5:9b base model.
    Does NOT modify or delete the original model.

.DESCRIPTION
    This script:
    1. Verifies Ollama is running and qwen3.5:9b is available
    2. Creates qwen-frontend, qwen-cybersecurity, qwen-fullstack models
    3. Verifies the new models are listed

.NOTES
    Run in Windows PowerShell. Requires Ollama installed and running.
#>

[CmdletBinding()]
param(
    [switch]$Force
)

$ErrorActionPreference = "Stop"
$baseModel = "qwen3.5:9b"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$projectRoot = Split-Path -Parent $scriptDir
$modelsDir = Join-Path $projectRoot "models"

Write-Host "=== Qwen 3.5:9B Expert Mode Setup ===" -ForegroundColor Cyan
Write-Host ""

# Function to check if Ollama is responding
function Test-Ollama {
    try {
        $response = Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags" -TimeoutSec 5 -ErrorAction Stop
        return $true
    } catch {
        Write-Warning "Ollama API is not responding at http://127.0.0.1:11434. Start Ollama and try again."
        return $false
    }
}

# Function to check if a model exists
function Test-ModelExists {
    param([string]$ModelName)
    try {
        $tags = Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags" -TimeoutSec 5 -ErrorAction Stop
        return ($tags.models | Where-Object { $_.name -eq $ModelName }).Count -gt 0
    } catch {
        return $false
    }
}

# Step 1: Verify Ollama
Write-Host "[1/5] Checking Ollama service..." -ForegroundColor Yellow
if (-not (Test-Ollama)) {
    Write-Host "Ollama is not running. Please start Ollama and re-run this script." -ForegroundColor Red
    exit 1
}
Write-Host "Ollama is running." -ForegroundColor Green

# Step 2: Verify base model
Write-Host "[2/5] Verifying base model '$baseModel'..." -ForegroundColor Yellow
if (-not (Test-ModelExists $baseModel)) {
    Write-Host "Base model '$baseModel' not found. Pulling it now (6.6 GB)..." -ForegroundColor Yellow
    ollama pull $baseModel
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Failed to pull base model." -ForegroundColor Red
        exit 1
    }
}
Write-Host "Base model '$baseModel' is available." -ForegroundColor Green

# Step 3: Create expert models
$expertModels = @(
    @{ name = "qwen-frontend"; file = "Modelfile.frontend" },
    @{ name = "qwen-cybersecurity"; file = "Modelfile.cybersecurity" },
    @{ name = "qwen-fullstack"; file = "Modelfile.fullstack" }
)

foreach ($expert in $expertModels) {
    $modelfilePath = Join-Path $modelsDir $expert.file
    if (-not (Test-Path $modelfilePath)) {
        Write-Host "Modelfile not found: $modelfilePath" -ForegroundColor Red
        continue
    }

    $modelName = $expert.name
    Write-Host "[3/5] Creating model '$modelName'..." -ForegroundColor Yellow

    if ((Test-ModelExists $modelName) -and -not $Force) {
        Write-Host "  Model '$modelName' already exists. Use -Force to recreate." -ForegroundColor Cyan
        continue
    }

    if ((Test-ModelExists $modelName) -and $Force) {
        Write-Host "  Removing existing '$modelName'..." -ForegroundColor Cyan
        ollama rm $modelName | Out-Null
    }

    # Create the model using the Modelfile
    ollama create $modelName -f $modelfilePath
    if ($LASTEXITCODE -ne 0) {
        Write-Host "  Failed to create '$modelName'." -ForegroundColor Red
        continue
    }
    Write-Host "  Model '$modelName' created successfully." -ForegroundColor Green
}

# Step 4: Verify all models
Write-Host "[4/5] Verifying created models..." -ForegroundColor Yellow
$allGood = $true
foreach ($expert in $expertModels) {
    $modelName = $expert.name
    if (Test-ModelExists $modelName) {
        Write-Host "  [OK] $modelName" -ForegroundColor Green
    } else {
        Write-Host "  [MISSING] $modelName" -ForegroundColor Red
        $allGood = $false
    }
}

# Step 5: Summary
Write-Host ""
Write-Host "=== Setup Complete ===" -ForegroundColor Cyan
if ($allGood) {
    Write-Host "All three expert models are ready:" -ForegroundColor Green
    Write-Host "  qwen-frontend    - Premium frontend engineer & UI/UX designer"
    Write-Host "  qwen-cybersecurity - Cybersecurity expert & ethical hacker"
    Write-Host "  qwen-fullstack   - Senior full-stack software engineer"
    Write-Host ""
    Write-Host "Original model '$baseModel' is untouched." -ForegroundColor Green
} else {
    Write-Host "Some models failed to create. Review errors above." -ForegroundColor Red
    exit 1
}