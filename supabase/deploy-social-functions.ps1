# Deploys the Epix social OAuth edge functions to the hosted Supabase project.
#
#   .\deploy-social-functions.ps1 -AccessToken sbp_xxxxxxxx
#
# The token is a Supabase personal access token (Dashboard -> Account -> Access
# Tokens). It is read from the parameter only and never written to disk.
#
# social-callback must ship with verify_jwt = false (set in config.toml) because
# the provider redirects a browser straight to it with no Authorization header.

param(
    [Parameter(Mandatory = $true)]
    [string]$AccessToken,

    [string]$ProjectRef = "otcfegjzfipuyripbpjk"
)

$ErrorActionPreference = "Stop"

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
Push-Location $here
try {
    $env:SUPABASE_ACCESS_TOKEN = $AccessToken

    Write-Host "Deploying social-connect and social-callback to $ProjectRef ..."
    npx --yes supabase@3 functions deploy social-connect social-callback --project-ref $ProjectRef

    if ($LASTEXITCODE -ne 0) {
        throw "Function deploy failed with exit code $LASTEXITCODE"
    }

    Write-Host ""
    Write-Host "Verifying the functions answer:"
    foreach ($name in @("social-connect", "social-callback")) {
        $url = "https://$ProjectRef.supabase.co/functions/v1/$name"
        try {
            $resp = Invoke-WebRequest -Uri $url -Method Post -Body "{}" `
                -ContentType "application/json" -SkipHttpErrorCheck -TimeoutSec 15
            $status = [int]$resp.StatusCode
            # 404 means it never deployed; 4xx means it is live and rejecting.
            $state = if ($status -eq 404) { "MISSING" } else { "deployed" }
            Write-Host ("  {0,-16} HTTP {1}  -> {2}" -f $name, $status, $state)
        } catch {
            Write-Host ("  {0,-16} unreachable ({1})" -f $name, $_.Exception.Message)
        }
    }

    Write-Host ""
    Write-Host "Next: set the OAuth app credentials in platform_settings"
    Write-Host "  facebook_app_id, facebook_app_secret, tiktok_client_key, tiktok_client_secret"
} finally {
    Pop-Location
    Remove-Item -Path Env:\SUPABASE_ACCESS_TOKEN -ErrorAction SilentlyContinue
}
