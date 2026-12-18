# Recria do zero, no LocalDB, o banco dos roteiros (descartável). Instância e banco como no bases.ps1: E2E_INSTANCIA (padrão psc7) e E2E_BANCO
# (padrão ieadespa_local). Antes (até a #200, 18/12/2026) o nome era fixo: o "preparar" de quem trabalhava no banco próprio apagava o
# ieadespa_local de outro trabalho.
$ErrorActionPreference = 'Stop'
trap { Write-Output "FALHOU: $($_.Exception.Message)"; exit 1 }
Add-Type -AssemblyName System.Data
$instancia = if ($env:E2E_INSTANCIA) { $env:E2E_INSTANCIA } else { 'psc7' }
$banco = if ($env:E2E_BANCO) { $env:E2E_BANCO } else { 'ieadespa_local' }
if ($instancia -notmatch '^[A-Za-z0-9_-]+$' -or $banco -notmatch '^[A-Za-z0-9_]+$') { Write-Output "FALHOU: E2E_INSTANCIA ou E2E_BANCO com caractere inválido"; exit 1 }
$mestre = New-Object System.Data.SqlClient.SqlConnection("Server=(localdb)\$instancia;Database=master;Integrated Security=true;Connect Timeout=30")
$mestre.Open()
$c = $mestre.CreateCommand()
$c.CommandText = "IF DB_ID('$banco') IS NOT NULL BEGIN ALTER DATABASE [$banco] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [$banco]; END; CREATE DATABASE [$banco];"
$c.CommandTimeout = 120
[void]$c.ExecuteNonQuery()
$mestre.Close()
Write-Output "banco recriado: $banco"
