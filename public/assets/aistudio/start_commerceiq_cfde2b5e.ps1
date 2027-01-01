$ErrorActionPreference = "Stop"

$Project = "G:\CommerceIQ"
$JavaHome = "G:\Java"
$HadoopHome = "G:\hadoop"
$KafkaHome = "G:\kafka_2.12-3.9.2"
$LogDir = Join-Path $Project "service-logs"

New-Item -ItemType Directory -Path $LogDir -Force | Out-Null

$env:JAVA_HOME = $JavaHome
$env:HADOOP_HOME = $HadoopHome
$env:HADOOP_CONF_DIR = "$HadoopHome\etc\hadoop"
$env:KAFKA_HEAP_OPTS = "-Xms256M -Xmx512M"
$env:Path = "$JavaHome\bin;$HadoopHome\bin;$env:Path"

function Test-ServiceProcess {
    param([string]$Pattern)
    return [bool](Get-CimInstance Win32_Process |
        Where-Object { $_.CommandLine -match $Pattern })
}

function Test-ServicePort {
    param([int]$Port)
    return [bool](Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue)
}

function Wait-ServicePort {
    param([int]$Port, [int]$TimeoutSeconds = 90)

    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)

    while ((Get-Date) -lt $deadline) {
        if (Test-ServicePort $Port) { return $true }
        Start-Sleep -Seconds 2
    }

    return $false
}

function Start-LoggedBatch {
    param(
        [string]$BatchPath,
        [string]$Arguments,
        [string]$LogName
    )

    $LogPath = Join-Path $LogDir $LogName
    $Command = "`"$BatchPath`" $Arguments > `"$LogPath`" 2>&1"

    Start-Process -FilePath $env:ComSpec `
        -ArgumentList @("/d", "/s", "/c", "`"$Command`"") `
        -WindowStyle Hidden
}

function Start-IfMissing {
    param(
        [string]$Name,
        [string]$Pattern,
        [int]$Port,
        [string]$BatchPath,
        [string]$Arguments,
        [string]$LogName
    )

    Write-Host "`nChecking $Name..." -ForegroundColor Cyan

    if ((Test-ServiceProcess $Pattern) -and (Test-ServicePort $Port)) {
        Write-Host "$Name is already running." -ForegroundColor Green
        return
    }

    if (Test-ServicePort $Port) {
        throw "$Name port $Port is occupied by an unexpected process."
    }

    if (Test-ServiceProcess $Pattern) {
        throw "$Name process exists but its port is not listening."
    }

    Write-Host "Starting $Name..." -ForegroundColor Yellow

    Start-LoggedBatch -BatchPath $BatchPath `
        -Arguments $Arguments -LogName $LogName

    if (Wait-ServicePort $Port) {
        Write-Host "$Name started successfully." -ForegroundColor Green
    }
    else {
        throw "$Name failed to open port $Port. Check $LogDir\$LogName"
    }
}

try {
    Write-Host "`n========== COMMERCEIQ STARTUP ==========" -ForegroundColor Cyan

    Start-IfMissing -Name "HDFS NameNode" `
        -Pattern "org\.apache\.hadoop\.hdfs\.server\.namenode\.NameNode" `
        -Port 9000 -BatchPath "$HadoopHome\bin\hdfs.cmd" `
        -Arguments "namenode" -LogName "namenode-startup.log"

    Write-Host "`nChecking NameNode responsiveness..." -ForegroundColor Cyan

    $NameNodeReady = $false
    for ($i = 0; $i -lt 15; $i++) {
        & "$HadoopHome\bin\hdfs.cmd" dfsadmin -report *> $null
        if ($LASTEXITCODE -eq 0) {
            $NameNodeReady = $true
            break
        }
        Start-Sleep -Seconds 2
    }

    if (-not $NameNodeReady) {
        throw "NameNode is not responding to HDFS requests."
    }

    Start-IfMissing -Name "HDFS DataNode" `
        -Pattern "org\.apache\.hadoop\.hdfs\.server\.datanode\.DataNode" `
        -Port 9864 -BatchPath "$HadoopHome\bin\hdfs.cmd" `
        -Arguments "datanode" -LogName "datanode-startup.log"

    Start-IfMissing -Name "ZooKeeper" `
        -Pattern "org\.apache\.zookeeper\.server\.quorum\.QuorumPeerMain" `
        -Port 2181 `
        -BatchPath "$KafkaHome\bin\windows\zookeeper-server-start.bat" `
        -Arguments "`"$KafkaHome\config\zookeeper.properties`"" `
        -LogName "zookeeper-startup.log"

    Start-IfMissing -Name "Kafka Broker" `
        -Pattern "kafka\.Kafka" `
        -Port 9092 `
        -BatchPath "$KafkaHome\bin\windows\kafka-server-start.bat" `
        -Arguments "`"$KafkaHome\config\server.properties`"" `
        -LogName "kafka-startup.log"

    Write-Host "`n========== HDFS CONNECTIVITY ==========" -ForegroundColor Cyan

    $HdfsReport = & "$HadoopHome\bin\hdfs.cmd" dfsadmin -report

    if ($LASTEXITCODE -ne 0) {
        throw "HDFS connectivity verification failed."
    }

    $HdfsReport | Write-Host

    if (-not ($HdfsReport -match "Live datanodes\s*\(1\)")) {
        throw "HDFS has no confirmed live DataNode. Review the HDFS report."
    }

    Write-Host "`n========== KAFKA CONNECTIVITY ==========" -ForegroundColor Cyan

    & "$KafkaHome\bin\windows\kafka-topics.bat" --bootstrap-server localhost:9092 --list

    if ($LASTEXITCODE -ne 0) {
        throw "Kafka connectivity verification failed."
    }

    Write-Host "`nALL COMMERCEIQ SERVICES VERIFIED." -ForegroundColor Green
}
catch {
    Write-Host "`nSTARTUP VERIFICATION FAILED: $_" -ForegroundColor Red
    Write-Host "Review logs in $LogDir" -ForegroundColor Yellow
    exit 1
}
